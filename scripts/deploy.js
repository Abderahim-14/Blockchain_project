// Deploys PharmaRegistry, approves the demo actors and writes the front-end's contract file.
// Usage: npm run node (terminal 1), then npm run deploy (terminal 2), then npm run seed.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(__dirname, "../frontend/src/contract/PharmaRegistry.json");

async function main() {
  // Hardhat default accounts #0-#5 (see docs/CONTRACT_SPEC.md, section 6)
  const [regulator, sanofi, saidal, distributor, amel, ibnsina] = await hre.ethers.getSigners();
  const { chainId } = await hre.ethers.provider.getNetwork();

  const registry = await hre.ethers.deployContract("PharmaRegistry");
  await registry.waitForDeployment();
  const address = await registry.getAddress();
  console.log(`PharmaRegistry deployed at ${address} (chainId ${chainId})`);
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

  // Hand-off file for the front-end: { address, chainId, abi }
  const { abi } = await hre.artifacts.readArtifact("PharmaRegistry");
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ address, chainId: Number(chainId), abi }, null, 2));
  console.log(`Wrote ${path.relative(process.cwd(), OUT)}`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
