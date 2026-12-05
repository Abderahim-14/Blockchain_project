// Deploys PharmaRegistry, approves the demo actors and writes the front-end's contract file.
// Local:   npm run node (terminal 1), then npm run deploy, then npm run seed.
// Sepolia: npm run wallets, fund the regulator, npm run fund:sepolia, then npm run deploy:sepolia.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
const { networkConfig } = require("./network");

async function main() {
  const net = networkConfig(hre.network.name);
  const signers = await hre.ethers.getSigners();
  if (signers.length < 6) {
    throw new Error(`Need 6 actor accounts, found ${signers.length}. On Sepolia, run \`npm run wallets\` and check .env.`);
  }
  // Same order as the Hardhat default accounts #0-#5 (see docs/CONTRACT_SPEC.md, section 6)
  const [regulator, sanofi, saidal, distributor, amel, ibnsina] = signers;
  const { chainId } = await hre.ethers.provider.getNetwork();

  const balance = await hre.ethers.provider.getBalance(regulator.address);
  if (balance === 0n) {
    throw new Error(`The regulator account ${regulator.address} has no ETH on ${net.name}. Fund it from a faucet first.`);
  }

  console.log(`Deploying PharmaRegistry to ${net.name} (chainId ${chainId}) from ${regulator.address}…`);
  const registry = await hre.ethers.deployContract("PharmaRegistry");
  await registry.waitForDeployment();
  const address = await registry.getAddress();
  const receipt = await registry.deploymentTransaction().wait();
  console.log(`PharmaRegistry deployed at ${address} (block ${receipt.blockNumber})`);
  console.log(`Regulator (ANPP): ${regulator.address}`);

  const M = await registry.MANUFACTURER_ROLE();
  const D = await registry.DISTRIBUTOR_ROLE();
  const P = await registry.PHARMACY_ROLE();
  const actors = [
    [sanofi, M, "Sanofi Algérie"],
    [saidal, M, "Saidal"],
    [distributor, D, "Pharma Est"],
    [amel, P, "Pharmacie El Amel, Bab Ezzouar"],
    [ibnsina, P, "Pharmacie Ibn Sina, Hydra"],
  ];
  for (const [signer, role, name] of actors) {
    await (await registry.approveActor(signer.address, role, name)).wait();
    console.log(`Approved ${name}: ${signer.address}`);
  }

  // Hand-off file for the front-end. deployBlock lets the site read events from the deployment on,
  // instead of scanning the whole chain.
  const { abi } = await hre.artifacts.readArtifact("PharmaRegistry");
  fs.mkdirSync(path.dirname(net.deployment), { recursive: true });
  fs.writeFileSync(net.deployment, JSON.stringify({
    network: net.name,
    address,
    chainId: Number(chainId),
    deployBlock: receipt.blockNumber,
    explorer: net.explorer || null,
    abi,
  }, null, 2));
  console.log(`Wrote ${path.relative(process.cwd(), net.deployment)}`);
  if (net.explorer) console.log(`See it on ${net.explorer}/address/${address}`);
}

main().catch(err => {
  console.error(err.message || err);
  process.exitCode = 1;
});
