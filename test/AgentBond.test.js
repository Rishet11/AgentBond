const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AgentBond", function () {
  let mockUSDC, agentBond;
  let deployer, human, agentWallet;
  const AGENT_ID = ethers.id("antigravity-agent-001");
  const MINT_AMOUNT = 10000n * 10n ** 6n; // 10,000 mUSDC
  const JOB_BUDGET = 50n * 10n ** 6n;     // 50 mUSDC

  beforeEach(async function () {
    [deployer, human, agentWallet] = await ethers.getSigners();

    // Deploy MockUSDC
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    mockUSDC = await MockUSDC.deploy();

    // Deploy AgentBond
    const AgentBond = await ethers.getContractFactory("AgentBond");
    agentBond = await AgentBond.deploy(await mockUSDC.getAddress());

    // Mint tokens to human
    await mockUSDC.mint(human.address, MINT_AMOUNT);
  });

  // ─── MockUSDC Tests ────────────────────────────────────

  describe("MockUSDC", function () {
    it("should have 6 decimals", async function () {
      expect(await mockUSDC.decimals()).to.equal(6);
    });

    it("should mint tokens", async function () {
      expect(await mockUSDC.balanceOf(human.address)).to.equal(MINT_AMOUNT);
    });
  });

  // ─── Agent Registration Tests ──────────────────────────

  describe("Agent Registration", function () {
    it("should register an agent", async function () {
      await expect(
        agentBond
          .connect(agentWallet)
          .registerAgent(AGENT_ID, "Antigravity", "AI coding assistant")
      )
        .to.emit(agentBond, "AgentRegistered")
        .withArgs(AGENT_ID, agentWallet.address, "Antigravity");

      const agent = await agentBond.agents(AGENT_ID);
      expect(agent.wallet).to.equal(agentWallet.address);
      expect(agent.name).to.equal("Antigravity");
      expect(agent.exists).to.be.true;
    });

    it("should reject duplicate registration", async function () {
      await agentBond
        .connect(agentWallet)
        .registerAgent(AGENT_ID, "Antigravity", "AI coding assistant");
      await expect(
        agentBond
          .connect(agentWallet)
          .registerAgent(AGENT_ID, "Antigravity2", "Duplicate")
      ).to.be.revertedWith("Agent already registered");
    });

    it("should reject empty name", async function () {
      await expect(
        agentBond.connect(agentWallet).registerAgent(AGENT_ID, "", "Desc")
      ).to.be.revertedWith("Name required");
    });

    it("should track agent count", async function () {
      expect(await agentBond.getAgentCount()).to.equal(0);
      await agentBond
        .connect(agentWallet)
        .registerAgent(AGENT_ID, "Antigravity", "AI assistant");
      expect(await agentBond.getAgentCount()).to.equal(1);
    });
  });

  // ─── Full Job Lifecycle Tests ──────────────────────────

  describe("Job Lifecycle", function () {
    beforeEach(async function () {
      // Register agent
      await agentBond
        .connect(agentWallet)
        .registerAgent(AGENT_ID, "Antigravity", "AI coding assistant");

      // Approve AgentBond to spend human's mUSDC
      await mockUSDC
        .connect(human)
        .approve(await agentBond.getAddress(), MINT_AMOUNT);
    });

    it("should post a job with escrowed funds", async function () {
      const balanceBefore = await mockUSDC.balanceOf(human.address);

      await expect(
        agentBond.connect(human).postJob("Write a Solidity contract", JOB_BUDGET)
      )
        .to.emit(agentBond, "JobPosted")
        .withArgs(0, human.address, JOB_BUDGET, "Write a Solidity contract");

      // Funds moved from human to contract
      expect(await mockUSDC.balanceOf(human.address)).to.equal(
        balanceBefore - JOB_BUDGET
      );
      expect(
        await mockUSDC.balanceOf(await agentBond.getAddress())
      ).to.equal(JOB_BUDGET);
    });

    it("should run full lifecycle: post → accept → complete → approve", async function () {
      // 1. Post job
      await agentBond.connect(human).postJob("Build a dashboard", JOB_BUDGET);

      // 2. Accept job
      await expect(agentBond.connect(agentWallet).acceptJob(0, AGENT_ID))
        .to.emit(agentBond, "JobAccepted")
        .withArgs(0, AGENT_ID);

      // 3. Complete job
      const proofHash = "QmSomeIPFSHash123";
      await expect(agentBond.connect(agentWallet).completeJob(0, proofHash))
        .to.emit(agentBond, "JobCompleted")
        .withArgs(0, AGENT_ID, proofHash);

      // 4. Approve and pay
      const agentBalanceBefore = await mockUSDC.balanceOf(agentWallet.address);
      await expect(agentBond.connect(human).approveAndPay(0))
        .to.emit(agentBond, "JobApproved")
        .withArgs(0, AGENT_ID, JOB_BUDGET);

      // Agent received the payment
      expect(await mockUSDC.balanceOf(agentWallet.address)).to.equal(
        agentBalanceBefore + JOB_BUDGET
      );

      // Reputation updated
      const rep = await agentBond.getReputation(AGENT_ID);
      expect(rep.totalJobs).to.equal(1);
      expect(rep.approvedJobs).to.equal(1);
      expect(rep.disputedJobs).to.equal(0);
    });

    it("should handle dispute: funds returned to human", async function () {
      // Post → Accept → Complete
      await agentBond.connect(human).postJob("Do ML analysis", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(0, "QmBadWork");

      // Dispute
      const humanBalanceBefore = await mockUSDC.balanceOf(human.address);
      await expect(agentBond.connect(human).disputeJob(0))
        .to.emit(agentBond, "JobDisputed")
        .withArgs(0, AGENT_ID, JOB_BUDGET);

      // Human got refund
      expect(await mockUSDC.balanceOf(human.address)).to.equal(
        humanBalanceBefore + JOB_BUDGET
      );

      // Reputation reflects dispute
      const rep = await agentBond.getReputation(AGENT_ID);
      expect(rep.totalJobs).to.equal(1);
      expect(rep.approvedJobs).to.equal(0);
      expect(rep.disputedJobs).to.equal(1);
    });

    it("should reject postJob with zero budget", async function () {
      await expect(
        agentBond.connect(human).postJob("Free work?", 0)
      ).to.be.revertedWith("Budget must be > 0");
    });

    it("should reject accept from non-owner", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await expect(
        agentBond.connect(human).acceptJob(0, AGENT_ID) // human is not the agent
      ).to.be.revertedWith("Not agent owner");
    });

    it("should reject complete from wrong agent", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await expect(
        agentBond.connect(human).completeJob(0, "QmHash") // human is not the agent
      ).to.be.revertedWith("Not assigned agent");
    });

    it("should reject approve on non-completed job", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await expect(
        agentBond.connect(human).approveAndPay(0)
      ).to.be.revertedWith("Job not completed");
    });
  });

  // ─── Reputation Tests ──────────────────────────────────

  describe("Reputation", function () {
    beforeEach(async function () {
      await agentBond
        .connect(agentWallet)
        .registerAgent(AGENT_ID, "Antigravity", "AI assistant");
    });

    it("should attest a reputation score", async function () {
      await expect(agentBond.connect(human).attestReputation(AGENT_ID, 92))
        .to.emit(agentBond, "ReputationAttested")
        .withArgs(AGENT_ID, 92, human.address);

      const rep = await agentBond.getReputation(AGENT_ID);
      expect(rep.latestScore).to.equal(92);
    });

    it("should reject score > 100", async function () {
      await expect(
        agentBond.connect(human).attestReputation(AGENT_ID, 101)
      ).to.be.revertedWith("Score must be 0-100");
    });

    it("should reject attestation for non-existent agent", async function () {
      const fakeId = ethers.id("does-not-exist");
      await expect(
        agentBond.connect(human).attestReputation(fakeId, 50)
      ).to.be.revertedWith("Agent not registered");
    });
  });

  // ─── Edge Case Tests (Day 5) ──────────────────────────

  describe("Edge Cases", function () {
    beforeEach(async function () {
      await agentBond
        .connect(agentWallet)
        .registerAgent(AGENT_ID, "Antigravity", "AI assistant");
      await mockUSDC
        .connect(human)
        .approve(await agentBond.getAddress(), MINT_AMOUNT);
    });

    it("should reject acceptJob with unregistered agent", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      const fakeAgent = ethers.id("fake-agent");
      await expect(
        agentBond.connect(agentWallet).acceptJob(0, fakeAgent)
      ).to.be.revertedWith("Agent not registered");
    });

    it("should reject acceptJob on already accepted job", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await expect(
        agentBond.connect(agentWallet).acceptJob(0, AGENT_ID)
      ).to.be.revertedWith("Job not open");
    });

    it("should reject completeJob with empty proof hash", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await expect(
        agentBond.connect(agentWallet).completeJob(0, "")
      ).to.be.revertedWith("Proof required");
    });

    it("should reject disputeJob by non-poster", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(0, "QmHash");
      await expect(
        agentBond.connect(agentWallet).disputeJob(0) // agent is not the poster
      ).to.be.revertedWith("Not job poster");
    });

    it("should reject approveAndPay by non-poster", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(0, "QmHash");
      await expect(
        agentBond.connect(agentWallet).approveAndPay(0) // agent is not the poster
      ).to.be.revertedWith("Not job poster");
    });

    it("should reject double-approve on same job", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(0, "QmHash");
      await agentBond.connect(human).approveAndPay(0);
      await expect(
        agentBond.connect(human).approveAndPay(0)
      ).to.be.revertedWith("Job not completed");
    });

    it("should reject dispute after already approved", async function () {
      await agentBond.connect(human).postJob("Task", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(0, "QmHash");
      await agentBond.connect(human).approveAndPay(0);
      await expect(
        agentBond.connect(human).disputeJob(0)
      ).to.be.revertedWith("Job not completed");
    });

    it("should accumulate reputation across multiple jobs", async function () {
      // Job 0: approve
      await agentBond.connect(human).postJob("Job A", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(0, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(0, "QmProofA");
      await agentBond.connect(human).approveAndPay(0);

      // Job 1: approve
      await agentBond.connect(human).postJob("Job B", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(1, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(1, "QmProofB");
      await agentBond.connect(human).approveAndPay(1);

      // Job 2: dispute
      await agentBond.connect(human).postJob("Job C", JOB_BUDGET);
      await agentBond.connect(agentWallet).acceptJob(2, AGENT_ID);
      await agentBond.connect(agentWallet).completeJob(2, "QmProofC");
      await agentBond.connect(human).disputeJob(2);

      const rep = await agentBond.getReputation(AGENT_ID);
      expect(rep.totalJobs).to.equal(3);
      expect(rep.approvedJobs).to.equal(2);
      expect(rep.disputedJobs).to.equal(1);
    });
  });
});
