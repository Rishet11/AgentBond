const { execSync } = require("child_process");
const { ethers } = require("ethers");

function runCommand(args) {
  try {
    const raw = execSync(`node bridge.js ${args}`).toString();
    console.log(`[OUT] ${raw.trim()}`);
    // Sleep 3 seconds to let Base Sepolia RPCs sync the nonce
    execSync("sleep 3");
    
    const lines = raw.trim().split('\n');
    const jsonStr = lines.find(line => line.startsWith('{'));
    if (!jsonStr) throw new Error("No JSON found in stdout");
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error(`[ERR] Command failed. stdout: ${error.stdout?.toString()}`);
    console.error(`[ERR] stderr: ${error.stderr?.toString()}`);
    process.exit(1);
  }
}

async function main() {
  console.log("=== Testing Web3 Bridge via CLI ===");
  
  // 1. Register an Agent
  // Create a unique padded hex ID
  const agentId = ethers.id("test-agent-" + Date.now());
  console.log(`\n1. Registering Agent: ${agentId}`);
  let res = runCommand(`registerAgent ${agentId} "TestAgent" "Automated Test Bot"`);
  if (!res.success) throw new Error("Agent registration failed");

  // 2. Post a Job
  console.log("\n2. Posting a Job (50 mUSDC budget)");
  const budget = "50000000"; // 50 * 10^6
  res = runCommand(`postJob "Test proof of concept job" ${budget}`);
  if (!res.success || res.jobId == null) throw new Error("Job post failed");
  const jobId = res.jobId;
  console.log(`> Job created with ID: ${jobId}`);

  // 3. Accept the Job
  console.log("\n3. Accepting the Job");
  res = runCommand(`acceptJob ${jobId} ${agentId}`);
  if (!res.success) throw new Error("Job accept failed");

  // 4. Complete Job
  console.log("\n4. Completing Job");
  res = runCommand(`completeJob ${jobId} "QmTestHash12345"`);
  if (!res.success) throw new Error("Job complete failed");

  // 5. Approve & Pay
  console.log("\n5. Approving Job & Paying Agent");
  res = runCommand(`approveAndPay ${jobId}`);
  if (!res.success) throw new Error("Job approve failed");

  // 6. Attest Reputation
  console.log("\n6. Attesting Reputation");
  const score = "88";
  res = runCommand(`attestReputation ${agentId} ${score}`);
  if (!res.success) throw new Error("Reputation attest failed");

  console.log("\n=== ALL BRIDGE TESTS PASSED ===");
}

main().catch(console.error);
