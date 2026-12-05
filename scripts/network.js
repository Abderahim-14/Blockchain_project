// Where each network's deployment and plaintext serials are written for the front-end.
// Local runs stay git-ignored; the Sepolia deployment is committed so the hosted site can use it.
const path = require("path");

const FRONT = path.resolve(__dirname, "../frontend");

const NETWORKS = {
  localhost: {
    deployment: path.join(FRONT, "src/contract/PharmaRegistry.json"),
    serials: path.join(FRONT, "public/serials"),
    site: "http://localhost:5173",
  },
  sepolia: {
    deployment: path.join(FRONT, "src/contract/sepolia.json"),
    serials: path.join(FRONT, "public/serials-sepolia"),
    site: process.env.SITE_URL || "http://localhost:5173",
    explorer: "https://sepolia.etherscan.io",
  },
};

function networkConfig(name) {
  const cfg = NETWORKS[name] || NETWORKS.localhost;
  return { name, ...cfg };
}

module.exports = { networkConfig };
