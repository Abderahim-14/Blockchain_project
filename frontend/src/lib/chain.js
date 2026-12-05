import { ethers } from "ethers";

// The deploy script writes one file per network:
//   src/contract/PharmaRegistry.json  local Hardhat node (git-ignored)
//   src/contract/sepolia.json         public Sepolia testnet (committed, used by the hosted site)
// VITE_NETWORK=sepolia picks the Sepolia deployment; anything else uses the local one.
// Loaded with a glob so the app still builds (and explains itself) before the first deploy.
const files = import.meta.glob("../contract/*.json", { eager: true });
export const NETWORK = import.meta.env.VITE_NETWORK === "sepolia" ? "sepolia" : "localhost";
const deployment = (NETWORK === "sepolia" ? files["../contract/sepolia.json"] : files["../contract/PharmaRegistry.json"])?.default ?? null;

export const isDeployed = Boolean(deployment?.address);
export const IS_LOCAL = NETWORK === "localhost";
export const CONTRACT_ADDRESS = deployment?.address;
export const CHAIN_ID = deployment?.chainId ?? (IS_LOCAL ? 31337 : 11155111);
export const ABI = deployment?.abi ?? [];
// Events are read from the deployment block on, not from the start of the chain.
export const DEPLOY_BLOCK = deployment?.deployBlock ?? 0;
export const EXPLORER = deployment?.explorer ?? null;
export const NETWORK_LABEL = IS_LOCAL ? "Hardhat local" : "Sepolia testnet";

// Local: phones on the same Wi-Fi reach the laptop's node through the page's own hostname.
// Sepolia: a free public endpoint, or your own (Alchemy, Infura...) through VITE_RPC_URL.
export const RPC_URL = import.meta.env.VITE_RPC_URL
  || (IS_LOCAL ? `http://${window.location.hostname}:8545` : "https://ethereum-sepolia-rpc.publicnode.com");
// How often the site checks for a new block (Sepolia makes one every ~12 s).
export const POLL_MS = IS_LOCAL ? 2000 : 6000;

export const ROLES = {
  REGULATOR: ethers.ZeroHash, // DEFAULT_ADMIN_ROLE
  MANUFACTURER: ethers.id("MANUFACTURER_ROLE"),
  DISTRIBUTOR: ethers.id("DISTRIBUTOR_ROLE"),
  PHARMACY: ethers.id("PHARMACY_ROLE"),
};
export const ROLE_LABEL = {
  [ROLES.REGULATOR]: "Regulator",
  [ROLES.MANUFACTURER]: "Manufacturer",
  [ROLES.DISTRIBUTOR]: "Distributor",
  [ROLES.PHARMACY]: "Pharmacy",
};

// Status enum, same order as the contract: Unknown, Genuine, Sold, Recalled, Expired
export const STATUS = ["Unknown", "Genuine", "Sold", "Recalled", "Expired"];

let readProvider;
export function getReadProvider() {
  if (!readProvider) readProvider = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true });
  return readProvider;
}
export function getReadContract() {
  return new ethers.Contract(CONTRACT_ADDRESS, ABI, getReadProvider());
}
export function getWriteContract(signer) {
  return new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
}

// Same formulas as the contract spec
export const batchIdOf = (manufacturer, lot) => ethers.solidityPackedKeccak256(["address", "string"], [manufacturer, lot]);
export const serialHashOf = (batchId, serial) => ethers.solidityPackedKeccak256(["bytes32", "string"], [batchId, serial]);

export function verifyUrl(batchId, serial) {
  return `${window.location.origin}/verify/${batchId}/${encodeURIComponent(serial)}`;
}

export function randomSerials(prefix, count) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const set = new Set();
  while (set.size < count) {
    let s = "";
    for (let i = 0; i < 8; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
    set.add(`${prefix}${s}`);
  }
  return [...set];
}

// Plaintext serials stay off-chain. Batches created in the UI keep them in this browser;
// seeded batches ship them in /public/serials/ (local) or /public/serials-sepolia/ (Sepolia).
export function saveSerials(batchId, data) {
  try { localStorage.setItem(`serials:${batchId}`, JSON.stringify(data)); } catch { /* storage unavailable */ }
}
export async function loadSerials(batchId) {
  try {
    const raw = localStorage.getItem(`serials:${batchId}`);
    if (raw) return JSON.parse(raw);
  } catch { /* storage unavailable */ }
  try {
    const res = await fetch(`/${IS_LOCAL ? "serials" : "serials-sepolia"}/${batchId}.json`);
    if (res.ok) return await res.json();
  } catch { /* not seeded */ }
  return null;
}

export function toBatch(b) {
  return {
    lotNumber: b.lotNumber, productCode: b.productCode, productName: b.productName,
    manufacturer: b.manufacturer, mfgDate: Number(b.mfgDate), expiryDate: Number(b.expiryDate),
    quantity: Number(b.quantity), serialCount: Number(b.serialCount),
    currentHolder: b.currentHolder, pendingHolder: b.pendingHolder,
    recalled: b.recalled, recallReason: b.recallReason,
  };
}

export async function fetchAllBatches(contract = getReadContract()) {
  const ids = await contract.getBatchIds();
  const list = await Promise.all(ids.map(async id => ({ id, ...toBatch(await contract.getBatch(id)) })));
  return list.reverse();
}

export const NO_ADDRESS = ethers.ZeroAddress;
export const shortAddr = a => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const fmtDate = ts => new Date(ts * 1000).toLocaleDateString("fr-DZ", { day: "2-digit", month: "2-digit", year: "numeric" });
export const fmtDateTime = ts => new Date(ts * 1000).toLocaleString("fr-DZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const ERROR_TEXT = {
  AccessControlUnauthorizedAccount: "Rejected by the smart contract: your account doesn't have the role for this action.",
  InvalidRole: "That role can't be granted.",
  DuplicateBatch: "You already registered a batch with this lot number.",
  InvalidDates: "Expiry date must be after the manufacturing date and in the future.",
  InvalidQuantity: "Quantity must be at least 1.",
  UnknownBatch: "This batch doesn't exist.",
  NotManufacturer: "Only the batch's manufacturer can do this.",
  NotHolder: "Rejected: you don't currently hold this batch.",
  NotPendingHolder: "This transfer isn't addressed to you.",
  TransferPending: "This batch already has a transfer waiting to be accepted.",
  WrongRecipient: "Wrong recipient: manufacturers send to distributors, distributors send to pharmacies.",
  BatchIsRecalled: "This batch has been recalled.",
  BatchIsExpired: "This batch has expired.",
  AlreadyRecalled: "This batch is already recalled.",
  TooManySerials: "More serial numbers than boxes in the batch.",
  DuplicateSerial: "One of these serial numbers is already registered.",
  UnknownSerial: "Unknown serial number: this box was never registered.",
  AlreadySold: "This box was already sold. It may be a copy.",
  NotAuthorized: "Only the manufacturer or the regulator can recall this batch.",
};

// Turns any wallet / RPC / revert error into one readable sentence.
export function readableError(err) {
  if (!err) return "Unknown error";
  if (err.code === "ACTION_REJECTED" || err.code === 4001) return "You cancelled the transaction in MetaMask.";
  const iface = new ethers.Interface(ABI);
  const candidates = [err.revert?.name, err.data, err.info?.error?.data, err.error?.data, err.info?.error?.data?.data];
  for (const c of candidates) {
    if (!c) continue;
    if (typeof c === "string" && ERROR_TEXT[c]) return ERROR_TEXT[c];
    if (typeof c === "string" && c.startsWith("0x")) {
      try {
        const parsed = iface.parseError(c);
        if (parsed && ERROR_TEXT[parsed.name]) return ERROR_TEXT[parsed.name];
        if (parsed) return `Rejected by the contract: ${parsed.name}`;
      } catch { /* not a known error */ }
    }
  }
  const msg = err.shortMessage || err.reason || err.message || String(err);
  const named = Object.keys(ERROR_TEXT).find(k => msg.includes(k));
  if (named) return ERROR_TEXT[named];
  if (/could not detect network|failed to fetch|ECONNREFUSED/i.test(msg)) {
    return IS_LOCAL ? "Can't reach the local blockchain. Is `npm run node` running?" : "Can't reach the Sepolia network right now. Check your connection and try again.";
  }
  if (/insufficient funds/i.test(msg)) return "This account has no test ETH left to pay for gas.";
  return msg;
}
