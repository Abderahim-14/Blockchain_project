// Creates the demo story on the contract deployed by scripts/deploy.js and saves the plaintext
// serial lists (for printing QR labels) to frontend/public/serials/<batchId>.json.
// Same story as dev-chain/scripts/deploy-seed.js:
//   1. Doliprane 1000 mg (Sanofi), lot D2612A: full journey to Pharmacie El Amel, serials BX-0001..BX-0020
//   2. Amoxicilline 500 mg (Saidal), lot A2611B: at the distributor, serials AM-0001..AM-0020
//   3. Ibuprofène 400 mg (Saidal), lot I2612C: still at the factory, serials IB-0001..IB-0010
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const FRONT = path.resolve(__dirname, "../frontend");
const DEPLOYMENT = path.join(FRONT, "src/contract/PharmaRegistry.json");
const SERIALS_DIR = path.join(FRONT, "public/serials");
const DAY = 86400;

const batchIdOf = (manufacturer, lot) => hre.ethers.solidityPackedKeccak256(["address", "string"], [manufacturer, lot]);
const serialHashOf = (batchId, serial) => hre.ethers.solidityPackedKeccak256(["bytes32", "string"], [batchId, serial]);

async function main() {
  if (!fs.existsSync(DEPLOYMENT)) throw new Error("No deployment found. Run `npm run deploy` first.");
  const { address } = JSON.parse(fs.readFileSync(DEPLOYMENT, "utf8"));
  if ((await hre.ethers.provider.getCode(address)) === "0x") {
    throw new Error(`No contract at ${address}. The node was probably restarted: run \`npm run deploy\` again.`);
  }

  const [, sanofi, saidal, distributor, amel] = await hre.ethers.getSigners();
  const registry = await hre.ethers.getContractAt("PharmaRegistry", address);
  const now = (await hre.ethers.provider.getBlock("latest")).timestamp;
  fs.mkdirSync(SERIALS_DIR, { recursive: true });

  // Registers a batch, uploads the hash of every serial, saves the plaintext serials off-chain.
  async function createBatch(manufacturer, lot, productCode, productName, quantity, prefix) {
    const batchId = batchIdOf(manufacturer.address, lot);
    if ((await registry.getBatchIds()).includes(batchId)) {
      throw new Error(`Batch ${lot} already exists. The demo data is already seeded (restart the node to start over).`);
    }
    const as = registry.connect(manufacturer);
    await (await as.registerBatch(lot, productCode, productName, now - 30 * DAY, now + 730 * DAY, quantity)).wait();

    const serials = Array.from({ length: quantity }, (_, i) => `${prefix}${String(i + 1).padStart(4, "0")}`);
    await (await as.addSerials(batchId, serials.map(s => serialHashOf(batchId, s)))).wait();

    fs.writeFileSync(path.join(SERIALS_DIR, `${batchId}.json`),
      JSON.stringify({ batchId, lot, name: productName, serials }, null, 2));
    console.log(`${productName} (lot ${lot}): ${quantity} boxes, batchId ${batchId}`);
    return batchId;
  }

  async function send(from, to, batchId) {
    await (await registry.connect(from).sendBatch(batchId, to.address)).wait();
    await (await registry.connect(to).acceptBatch(batchId)).wait();
  }

  // 1. Doliprane: full journey to Pharmacie El Amel
  const doliprane = await createBatch(sanofi, "D2612A", "PARA-1000-TAB", "Doliprane 1000 mg", 20, "BX-");
  await send(sanofi, distributor, doliprane);
  await send(distributor, amel, doliprane);

  // 2. Amoxicilline: at the distributor
  const amox = await createBatch(saidal, "A2611B", "AMOX-500-CAP", "Amoxicilline 500 mg", 20, "AM-");
  await send(saidal, distributor, amox);

  // 3. Ibuprofène: still at the factory, ready to demo a transfer
  await createBatch(saidal, "I2612C", "IBU-400-TAB", "Ibuprofène 400 mg", 10, "IB-");

  console.log(`\nSeeded 3 batches. Try: http://localhost:5173/verify/${doliprane}/BX-0007`);
}

main().catch(err => {
  console.error(err.message || err);
  process.exitCode = 1;
});
