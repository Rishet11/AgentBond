const hre = require("hardhat");
const fs = require("fs");

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env, fill it in, and make sure the deployer wallet has Base Sepolia ETH.`
    );
  }
}

function validateDeploymentEnv() {
  if (hre.network.name === "hardhat") {
    return;
  }

  requireEnv("DEPLOYER_PRIVATE_KEY");

  if (hre.network.name === "baseSepolia") {
    requireEnv("BASE_SEPOLIA_RPC");
  }

  if (hre.network.name === "baseMainnet") {
    requireEnv("BASE_MAINNET_RPC");
  }
}

async function main() {
  validateDeploymentEnv();

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying contracts with:", deployer.address);
  console.log("Balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "ETH");

  // ─── Deploy MockUSDC ─────────────────────────────────
  console.log("\n1. Deploying MockUSDC...");
  const MockUSDC = await hre.ethers.getContractFactory("MockUSDC");
  const mockUSDC = await MockUSDC.deploy();
  await mockUSDC.waitForDeployment();
  const mockUSDCAddress = await mockUSDC.getAddress();
  console.log("   MockUSDC deployed to:", mockUSDCAddress);

  // ─── Deploy AgentBond ─────────────────────────────────
  console.log("\n2. Deploying AgentBond...");
  const AgentBond = await hre.ethers.getContractFactory("AgentBond");
  const agentBond = await AgentBond.deploy(mockUSDCAddress);
  await agentBond.waitForDeployment();
  const agentBondAddress = await agentBond.getAddress();
  console.log("   AgentBond deployed to:", agentBondAddress);

  // ─── Mint demo tokens ────────────────────────────────
  console.log("\n3. Minting demo mUSDC tokens...");
  const mintAmount = 10000n * 10n ** 6n; // 10,000 mUSDC
  const tx = await mockUSDC.mint(deployer.address, mintAmount);
  await tx.wait();
  console.log("   Minted 10,000 mUSDC to deployer:", deployer.address);

  // ─── Summary ──────────────────────────────────────────
  console.log("\n═══════════════════════════════════════════════");
  console.log("  DEPLOYMENT COMPLETE");
  console.log("═══════════════════════════════════════════════");
  console.log("  MockUSDC:  ", mockUSDCAddress);
  console.log("  AgentBond: ", agentBondAddress);
  console.log("  Network:   ", hre.network.name);
  console.log("═══════════════════════════════════════════════");

  // Save addresses for frontend/backend consumption
  const deployData = {
    network: hre.network.name,
    chainId: (await hre.ethers.provider.getNetwork()).chainId.toString(),
    mockUSDC: mockUSDCAddress,
    agentBond: agentBondAddress,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    "deployment.json",
    JSON.stringify(deployData, null, 2)
  );
  console.log("\n  Addresses saved to deployment.json");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
