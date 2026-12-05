require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// Test wallets for the Sepolia deployment, in the same order as the local Hardhat accounts:
// regulator, Sanofi, Saidal, Pharma Est, Pharmacie El Amel, Pharmacie Ibn Sina.
// `npm run wallets` creates them in .env (never commit .env, never put real funds on these keys).
const ACTOR_KEYS = [
  "REGULATOR_KEY", "SANOFI_KEY", "SAIDAL_KEY", "DISTRIBUTOR_KEY", "AMEL_KEY", "IBNSINA_KEY",
].map(name => process.env[name]).filter(Boolean);

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    // `npm run node` starts this chain on 127.0.0.1:8545 (chainId 31337); deploy/seed target it.
    localhost: { url: "http://127.0.0.1:8545", chainId: 31337 },
    // Public Ethereum test network: every actor reaches the same contract from their own device.
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
      accounts: ACTOR_KEYS,
    },
  },
  // `npm run verify:sepolia` publishes the source code on Etherscan.
  etherscan: { apiKey: process.env.ETHERSCAN_API_KEY || "" },
  sourcify: { enabled: false },
  // `npm run gas` turns this on and prints the gas used by every function during the tests.
  gasReporter: {
    enabled: process.env.REPORT_GAS === "true",
    currency: "USD",
    noColors: false,
    showMethodSig: false,
  },
};
