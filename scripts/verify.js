// Publishes the contract's source code on Etherscan so anyone can read the rules it enforces.
// Usage: npm run verify:sepolia (needs ETHERSCAN_API_KEY in .env)
const hre = require("hardhat");
const fs = require("fs");
const { networkConfig } = require("./network");

async function main() {
  const net = networkConfig(hre.network.name);
  const { address } = JSON.parse(fs.readFileSync(net.deployment, "utf8"));
  await hre.run("verify:verify", { address, constructorArguments: [] });
  if (net.explorer) console.log(`Source published: ${net.explorer}/address/${address}#code`);
}

main().catch(err => {
  console.error(err.message || err);
  process.exitCode = 1;
});
