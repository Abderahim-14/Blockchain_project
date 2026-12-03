require("@nomicfoundation/hardhat-toolbox");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    // `npm run node` starts this chain on 127.0.0.1:8545 (chainId 31337); deploy/seed target it.
    localhost: { url: "http://127.0.0.1:8545", chainId: 31337 },
  },
  // `npm run gas` turns this on and prints the gas used by every function during the tests.
  gasReporter: {
    enabled: process.env.REPORT_GAS === "true",
    currency: "USD",
    noColors: false,
    showMethodSig: false,
  },
};
