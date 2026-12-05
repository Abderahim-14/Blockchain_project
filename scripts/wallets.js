// Creates six fresh TEST wallets (one per demo actor) and saves their keys in .env.
// These keys are for Sepolia test ETH only: never send real funds to them.
// Usage: npm run wallets
const fs = require("fs");
const path = require("path");
const { Wallet } = require("ethers");

const ENV = path.resolve(__dirname, "../.env");
const ACTORS = [
  ["REGULATOR_KEY", "Regulator (ANPP)"],
  ["SANOFI_KEY", "Sanofi Algérie (manufacturer)"],
  ["SAIDAL_KEY", "Saidal (manufacturer)"],
  ["DISTRIBUTOR_KEY", "Pharma Est (distributor)"],
  ["AMEL_KEY", "Pharmacie El Amel (pharmacy)"],
  ["IBNSINA_KEY", "Pharmacie Ibn Sina (pharmacy)"],
];

const existing = fs.existsSync(ENV) ? fs.readFileSync(ENV, "utf8") : "";
if (ACTORS.some(([key]) => new RegExp(`^${key}=`, "m").test(existing))) {
  console.error(".env already has actor keys. Delete those lines first if you really want new wallets.");
  process.exit(1);
}

const lines = ["", "# Test wallets created by `npm run wallets` (Sepolia only, never real funds)"];
console.log("Actor wallets (import each private key into MetaMask for the demo):\n");
for (const [key, label] of ACTORS) {
  const w = Wallet.createRandom();
  lines.push(`${key}=${w.privateKey}`);
  console.log(`${label.padEnd(32)} ${w.address}`);
}
fs.writeFileSync(ENV, existing.trimEnd() + lines.join("\n") + "\n");
console.log(`\nSaved the private keys in ${path.relative(process.cwd(), ENV)} (git-ignored).`);
console.log("Next: send Sepolia test ETH from a faucet to the Regulator address above, then run `npm run fund:sepolia`.");
