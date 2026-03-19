const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

// Load .env from root directory
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const args = process.argv.slice(2);
const command = args[0];

if (!command) {
  console.error(JSON.stringify({ error: "Missing command argument" }));
  process.exit(1);
}

// Load deployment addresses
const deployPath = path.resolve(__dirname, "../deployment.json");
if (!fs.existsSync(deployPath)) {
  console.error(JSON.stringify({ error: "deployment.json not found in root dir" }));
  process.exit(1);
}
const deployment = JSON.parse(fs.readFileSync(deployPath, "utf8"));

// Setup provider & wallet
const rpcUrl = process.env.BASE_SEPOLIA_RPC;
const privateKey = process.env.DEPLOYER_PRIVATE_KEY;

if (!rpcUrl || !privateKey) {
  console.error(JSON.stringify({ error: "BASE_SEPOLIA_RPC or DEPLOYER_PRIVATE_KEY missing in .env" }));
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(rpcUrl);
// Ensure private key has 0x prefix for ethers
const normalizedKey = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;
const wallet = new ethers.Wallet(normalizedKey, provider);

const agentBondAbi = [
  "function registerAgent(bytes32 agentId, string name, string description) external",
  "function postJob(string description, uint256 budget) external returns (uint256)",
  "function acceptJob(uint256 jobId, bytes32 agentId) external",
  "function completeJob(uint256 jobId, string proofHash) external",
  "function approveAndPay(uint256 jobId) external",
  "function disputeJob(uint256 jobId) external",
  "function attestReputation(bytes32 agentId, uint256 score) external",
  "function getJob(uint256 jobId) external view returns (address human, bytes32 agentId, string description, uint256 budget, string proofHash, uint8 status, uint256 createdAt, uint256 completedAt)",
  "event JobPosted(uint256 indexed jobId, address indexed human, uint256 budget, string description)"
];

const mockUsdcAbi = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)"
];

const agentBond = new ethers.Contract(deployment.agentBond, agentBondAbi, wallet);
const mockUsdc = new ethers.Contract(deployment.mockUSDC, mockUsdcAbi, wallet);

async function main() {
  try {
    let tx;
    let receipt;

    if (command === "registerAgent") {
      const agentId = args[1]; // bytes32 hex string
      const name = args[2];
      const desc = args[3];
      tx = await agentBond.registerAgent(agentId, name, desc);
      receipt = await tx.wait();
      console.log(JSON.stringify({ success: true, txHash: receipt.hash, agentId }));
    } 
    else if (command === "postJob") {
      const desc = args[1];
      const budget = args[2]; // expects raw uint256 string (e.g., 5000000 for 5 mUSDC limit)
      
      // Auto-approve MockUSDC so the contract can pull escrow
      const allowance = await mockUsdc.allowance(wallet.address, deployment.agentBond);
      if (BigInt(allowance) < BigInt(budget)) {
        const approveTx = await mockUsdc.approve(deployment.agentBond, ethers.MaxUint256);
        await approveTx.wait();
      }

      tx = await agentBond.postJob(desc, budget);
      receipt = await tx.wait();
      
      // Extract jobId from event
      let jobId = null;
      for (const log of receipt.logs) {
        try {
          // Attempt to parse log, ignore errors for other events
          const parsedLog = agentBond.interface.parseLog(log);
          if (parsedLog && parsedLog.name === "JobPosted") {
            jobId = parsedLog.args[0].toString(); // jobId is the first arg
            break;
          }
        } catch(e) {}
      }

      console.log(JSON.stringify({ success: true, txHash: receipt.hash, jobId }));
    }
    else if (command === "acceptJob") {
      const jobId = args[1];
      const agentId = args[2];
      tx = await agentBond.acceptJob(jobId, agentId);
      receipt = await tx.wait();
      console.log(JSON.stringify({ success: true, txHash: receipt.hash, jobId, agentId }));
    }
    else if (command === "completeJob") {
      const jobId = args[1];
      const proofHash = args[2];
      tx = await agentBond.completeJob(jobId, proofHash);
      receipt = await tx.wait();
      console.log(JSON.stringify({ success: true, txHash: receipt.hash, jobId }));
    }
    else if (command === "approveAndPay") {
      const jobId = args[1];
      // Since approveAndPay consumes gas and might fail if already approved, wrap nicely
      tx = await agentBond.approveAndPay(jobId);
      receipt = await tx.wait();
      console.log(JSON.stringify({ success: true, txHash: receipt.hash, jobId }));
    }
    else if (command === "disputeJob") {
      const jobId = args[1];
      tx = await agentBond.disputeJob(jobId);
      receipt = await tx.wait();
      console.log(JSON.stringify({ success: true, txHash: receipt.hash, jobId }));
    }
    else if (command === "attestReputation") {
      const agentId = args[1];
      const score = args[2];
      tx = await agentBond.attestReputation(agentId, score);
      receipt = await tx.wait();
      console.log(JSON.stringify({ success: true, txHash: receipt.hash, agentId, score }));
    }
    else {
      console.error(JSON.stringify({ error: `Unknown command: ${command}` }));
      process.exit(1);
    }
  } catch (error) {
    // If it's a contract revert, ether will bundle the info in error.reason
    const msg = error.reason || error.shortMessage || error.message || String(error);
    console.error(JSON.stringify({ error: msg }));
    process.exit(1);
  }
}

main();
