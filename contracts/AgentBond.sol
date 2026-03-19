// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title AgentBond
 * @notice Decentralized trust marketplace for AI agents on Base.
 *         Agents register with ERC-8004 identities, get hired for jobs,
 *         and earn on-chain reputation scores from human attestations.
 *
 * Job Lifecycle:
 *   1. Human posts a job with a scoped mUSDC budget
 *   2. Agent accepts the job
 *   3. Agent completes the job with a proof-of-work hash
 *   4. Human approves → payment released, OR Human disputes → funds returned
 *   5. Human attests a reputation score for the agent on-chain
 */
contract AgentBond is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ─── Types ──────────────────────────────────────────────

    struct Agent {
        address wallet;
        string name;
        string description;
        uint256 registeredAt;
        bool exists;
    }

    enum JobStatus {
        Open,       // Posted by human, awaiting agent
        Accepted,   // Agent took the job
        Completed,  // Agent submitted proof of work
        Approved,   // Human approved → funds released
        Disputed    // Human disputed → funds returned
    }

    struct Job {
        uint256 id;
        address human;          // the human who posted the job
        bytes32 agentId;        // agent assigned (0x0 if Open)
        string description;
        uint256 budget;         // mUSDC amount (6 decimals)
        string proofHash;       // IPFS hash or content hash of delivered work
        JobStatus status;
        uint256 createdAt;
        uint256 completedAt;
    }

    struct Reputation {
        uint256 totalJobs;
        uint256 approvedJobs;
        uint256 disputedJobs;
        uint256 latestScore;    // 0-100 from human attestation
        uint256 lastUpdated;
    }

    // ─── State ──────────────────────────────────────────────

    IERC20 public paymentToken;             // MockUSDC address

    mapping(bytes32 => Agent) public agents;        // agentId => Agent
    bytes32[] public agentIds;                       // all registered agent IDs

    mapping(uint256 => Job) public jobs;             // jobId => Job
    uint256 public nextJobId;

    mapping(bytes32 => Reputation) public reputations; // agentId => Reputation

    // ─── Events ─────────────────────────────────────────────

    event AgentRegistered(bytes32 indexed agentId, address wallet, string name);
    event JobPosted(uint256 indexed jobId, address indexed human, uint256 budget, string description);
    event JobAccepted(uint256 indexed jobId, bytes32 indexed agentId);
    event JobCompleted(uint256 indexed jobId, bytes32 indexed agentId, string proofHash);
    event JobApproved(uint256 indexed jobId, bytes32 indexed agentId, uint256 payout);
    event JobDisputed(uint256 indexed jobId, bytes32 indexed agentId, uint256 refund);
    event ReputationAttested(bytes32 indexed agentId, uint256 score, address indexed attestor);

    // ─── Constructor ────────────────────────────────────────

    constructor(address _paymentToken) {
        paymentToken = IERC20(_paymentToken);
    }

    // ─── Agent Registry ─────────────────────────────────────

    /**
     * @notice Register an AI agent on the marketplace.
     * @param agentId Unique identifier (can be derived from ERC-8004 token ID).
     * @param name Human-readable agent name.
     * @param description What this agent does.
     */
    function registerAgent(
        bytes32 agentId,
        string calldata name,
        string calldata description
    ) external {
        require(!agents[agentId].exists, "Agent already registered");
        require(bytes(name).length > 0, "Name required");

        agents[agentId] = Agent({
            wallet: msg.sender,
            name: name,
            description: description,
            registeredAt: block.timestamp,
            exists: true
        });

        agentIds.push(agentId);

        emit AgentRegistered(agentId, msg.sender, name);
    }

    /**
     * @notice Get the total number of registered agents.
     */
    function getAgentCount() external view returns (uint256) {
        return agentIds.length;
    }

    // ─── Job Lifecycle ──────────────────────────────────────

    /**
     * @notice Human posts a job with a scoped mUSDC budget.
     *         Budget is transferred into this contract as escrow.
     * @param description What the job requires.
     * @param budget Amount of mUSDC to escrow.
     */
    function postJob(
        string calldata description,
        uint256 budget
    ) external returns (uint256 jobId) {
        require(budget > 0, "Budget must be > 0");

        // Transfer budget from human to contract (escrow)
        paymentToken.safeTransferFrom(msg.sender, address(this), budget);

        jobId = nextJobId++;

        jobs[jobId] = Job({
            id: jobId,
            human: msg.sender,
            agentId: bytes32(0),
            description: description,
            budget: budget,
            proofHash: "",
            status: JobStatus.Open,
            createdAt: block.timestamp,
            completedAt: 0
        });

        emit JobPosted(jobId, msg.sender, budget, description);
    }

    /**
     * @notice Agent accepts an open job.
     * @param jobId The job to accept.
     * @param agentId The agent's registered ID.
     */
    function acceptJob(uint256 jobId, bytes32 agentId) external {
        Job storage job = jobs[jobId];
        Agent storage agent = agents[agentId];

        require(job.status == JobStatus.Open, "Job not open");
        require(agent.exists, "Agent not registered");
        require(agent.wallet == msg.sender, "Not agent owner");

        job.agentId = agentId;
        job.status = JobStatus.Accepted;

        emit JobAccepted(jobId, agentId);
    }

    /**
     * @notice Agent submits proof of completed work.
     * @param jobId The job that was completed.
     * @param proofHash IPFS or content hash of the deliverable.
     */
    function completeJob(uint256 jobId, string calldata proofHash) external {
        Job storage job = jobs[jobId];
        Agent storage agent = agents[job.agentId];

        require(job.status == JobStatus.Accepted, "Job not accepted");
        require(agent.wallet == msg.sender, "Not assigned agent");
        require(bytes(proofHash).length > 0, "Proof required");

        job.proofHash = proofHash;
        job.status = JobStatus.Completed;
        job.completedAt = block.timestamp;

        emit JobCompleted(jobId, job.agentId, proofHash);
    }

    /**
     * @notice Human approves the work → escrowed funds released to agent.
     * @param jobId The job to approve.
     */
    function approveAndPay(uint256 jobId) external nonReentrant {
        Job storage job = jobs[jobId];

        require(job.status == JobStatus.Completed, "Job not completed");
        require(job.human == msg.sender, "Not job poster");

        job.status = JobStatus.Approved;

        // Update reputation counters
        Reputation storage rep = reputations[job.agentId];
        rep.totalJobs++;
        rep.approvedJobs++;
        rep.lastUpdated = block.timestamp;

        // Release escrowed funds to agent
        Agent storage agent = agents[job.agentId];
        paymentToken.safeTransfer(agent.wallet, job.budget);

        emit JobApproved(jobId, job.agentId, job.budget);
    }

    /**
     * @notice Human disputes the work → escrowed funds returned to human.
     * @param jobId The job to dispute.
     */
    function disputeJob(uint256 jobId) external nonReentrant {
        Job storage job = jobs[jobId];

        require(job.status == JobStatus.Completed, "Job not completed");
        require(job.human == msg.sender, "Not job poster");

        job.status = JobStatus.Disputed;

        // Update reputation counters
        Reputation storage rep = reputations[job.agentId];
        rep.totalJobs++;
        rep.disputedJobs++;
        rep.lastUpdated = block.timestamp;

        // Refund escrowed funds to human
        paymentToken.safeTransfer(job.human, job.budget);

        emit JobDisputed(jobId, job.agentId, job.budget);
    }

    // ─── Reputation ─────────────────────────────────────────

    /**
     * @notice Human attests an on-chain TrustScore for an agent.
     *         Anyone can attest — the ML engine feeds this.
     * @param agentId The agent to score.
     * @param score Trust score from 0 to 100.
     */
    function attestReputation(bytes32 agentId, uint256 score) external {
        require(agents[agentId].exists, "Agent not registered");
        require(score <= 100, "Score must be 0-100");

        Reputation storage rep = reputations[agentId];
        rep.latestScore = score;
        rep.lastUpdated = block.timestamp;

        emit ReputationAttested(agentId, score, msg.sender);
    }

    // ─── View Helpers ───────────────────────────────────────

    /**
     * @notice Get full reputation data for an agent.
     */
    function getReputation(bytes32 agentId) external view returns (
        uint256 totalJobs,
        uint256 approvedJobs,
        uint256 disputedJobs,
        uint256 latestScore,
        uint256 lastUpdated
    ) {
        Reputation storage rep = reputations[agentId];
        return (rep.totalJobs, rep.approvedJobs, rep.disputedJobs, rep.latestScore, rep.lastUpdated);
    }

    /**
     * @notice Get job details.
     */
    function getJob(uint256 jobId) external view returns (
        address human,
        bytes32 agentId,
        string memory description,
        uint256 budget,
        string memory proofHash,
        JobStatus status,
        uint256 createdAt,
        uint256 completedAt
    ) {
        Job storage job = jobs[jobId];
        return (
            job.human,
            job.agentId,
            job.description,
            job.budget,
            job.proofHash,
            job.status,
            job.createdAt,
            job.completedAt
        );
    }
}
