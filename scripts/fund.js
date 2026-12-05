// Shares the regulator's test ETH with the other five actors so each can pay its own gas.
// Each actor gets enough for its part of the demo at twice the current gas price, and never less
// than at 5 gwei: Sepolia fees jump suddenly, and MetaMask asks for a fee reserve before each send.
// Usage: npm run fund:sepolia
const hre = require("hardhat");

// Rough gas each actor spends in deploy + seed + a live demo (see the gas table in the report)
const GAS_BUDGET = {
  sanofi: 1_400_000,      // register, 20 serials, send, register live + serials, recall
  saidal: 2_200_000,      // two batches with 30 serials, one send
  distributor: 400_000,   // accept and send several times
  amel: 400_000,          // accept, sell boxes
  ibnsina: 200_000,       // accept, sell
};
const REGULATOR_NEEDS = 2_600_000; // deployment + 5 approvals + a recall

async function main() {
  const [regulator, sanofi, saidal, distributor, amel, ibnsina] = await hre.ethers.getSigners();
  const fee = await hre.ethers.provider.getFeeData();
  const FLOOR = hre.ethers.parseUnits("5", "gwei");
  const current = (fee.maxFeePerGas ?? fee.gasPrice) * 2n;
  const price = current > FLOOR ? current : FLOOR;
  const fmt = v => `${hre.ethers.formatEther(v)} ETH`;

  const plan = [[sanofi, "Sanofi", GAS_BUDGET.sanofi], [saidal, "Saidal", GAS_BUDGET.saidal],
    [distributor, "Pharma Est", GAS_BUDGET.distributor], [amel, "Pharmacie El Amel", GAS_BUDGET.amel],
    [ibnsina, "Pharmacie Ibn Sina", GAS_BUDGET.ibnsina]];
  const total = plan.reduce((sum, [, , gas]) => sum + BigInt(gas) * price, 0n);
  const keep = BigInt(REGULATOR_NEEDS) * price;
  const balance = await hre.ethers.provider.getBalance(regulator.address);

  console.log(`Gas price used for the budget: ${hre.ethers.formatUnits(price, "gwei")} gwei`);
  console.log(`Regulator balance: ${fmt(balance)}; needs ${fmt(total + keep)} (${fmt(total)} to share + ${fmt(keep)} to deploy)`);
  if (balance < total + keep) {
    throw new Error(`Not enough test ETH. Get about ${fmt(total + keep - balance)} more from a Sepolia faucet for ${regulator.address}.`);
  }

  for (const [signer, name, gas] of plan) {
    const target = BigInt(gas) * price;
    const has = await hre.ethers.provider.getBalance(signer.address);
    if (has >= target) { console.log(`${name} already has ${fmt(has)}`); continue; }
    await (await regulator.sendTransaction({ to: signer.address, value: target - has })).wait();
    console.log(`Sent ${fmt(target - has)} to ${name} (${signer.address})`);
  }
  console.log("All actors funded. Next: npm run deploy:sepolia");
}

main().catch(err => {
  console.error(err.message || err);
  process.exitCode = 1;
});
