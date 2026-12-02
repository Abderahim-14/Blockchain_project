// Test-only deploy + seed. Halla's real scripts must produce the same output file.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const FRONT = path.resolve(__dirname, "../../frontend");
const day = 86400;

async function main() {
  const [reg, sanofi, saidal, dist, amel, ibnsina] = await hre.ethers.getSigners();
  const C = await hre.ethers.getContractFactory("PharmaRegistry");
  const c = await C.deploy();
  await c.waitForDeployment();
  const address = await c.getAddress();

  const art = await hre.artifacts.readArtifact("PharmaRegistry");
  fs.mkdirSync(path.join(FRONT, "src/contract"), { recursive: true });
  fs.writeFileSync(path.join(FRONT, "src/contract/PharmaRegistry.json"),
    JSON.stringify({ address, chainId: 31337, abi: art.abi }, null, 2));
  console.log("PharmaRegistry:", address);

  const M = await c.MANUFACTURER_ROLE(), D = await c.DISTRIBUTOR_ROLE(), P = await c.PHARMACY_ROLE();
  await (await c.approveActor(sanofi.address, M, "Sanofi Algérie")).wait();
  await (await c.approveActor(saidal.address, M, "Saidal")).wait();
  await (await c.approveActor(dist.address, D, "Pharma Est")).wait();
  await (await c.approveActor(amel.address, P, "Pharmacie El Amel, Bab Ezzouar")).wait();
  await (await c.approveActor(ibnsina.address, P, "Pharmacie Ibn Sina, Hydra")).wait();

  const now = (await hre.ethers.provider.getBlock("latest")).timestamp;
  const serialsOut = path.join(FRONT, "public/serials");
  fs.mkdirSync(serialsOut, { recursive: true });

  async function batch(signer, lot, code, name, qty, prefix) {
    const cs = c.connect(signer);
    await (await cs.registerBatch(lot, code, name, now - 30 * day, now + 730 * day, qty)).wait();
    const id = hre.ethers.solidityPackedKeccak256(["address", "string"], [signer.address, lot]);
    const serials = Array.from({ length: qty }, (_, i) => `${prefix}${String(i + 1).padStart(4, "0")}`);
    const hashes = serials.map(s => hre.ethers.solidityPackedKeccak256(["bytes32", "string"], [id, s]));
    await (await cs.addSerials(id, hashes)).wait();
    fs.writeFileSync(path.join(serialsOut, `${id}.json`), JSON.stringify({ batchId: id, lot, name, serials }, null, 2));
    return id;
  }

  // 1. Doliprane: full journey to Pharmacie El Amel
  const b1 = await batch(sanofi, "D2612A", "PARA-1000-TAB", "Doliprane 1000 mg", 20, "BX-");
  await (await c.connect(sanofi).sendBatch(b1, dist.address)).wait();
  await (await c.connect(dist).acceptBatch(b1)).wait();
  await (await c.connect(dist).sendBatch(b1, amel.address)).wait();
  await (await c.connect(amel).acceptBatch(b1)).wait();

  // 2. Amoxicilline: at the distributor
  const b2 = await batch(saidal, "A2611B", "AMOX-500-CAP", "Amoxicilline 500 mg", 20, "AM-");
  await (await c.connect(saidal).sendBatch(b2, dist.address)).wait();
  await (await c.connect(dist).acceptBatch(b2)).wait();

  // 3. Ibuprofène: still at the factory (ready to demo a transfer)
  await batch(saidal, "I2612C", "IBU-400-TAB", "Ibuprofène 400 mg", 10, "IB-");

  console.log("Seeded 5 actors and 3 batches. Doliprane batch:", b1);
}

main().catch(e => { console.error(e); process.exit(1); });
