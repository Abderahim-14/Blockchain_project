import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { CHAIN_ID, IS_LOCAL, ROLES, getReadContract, getWriteContract, isDeployed, readableError } from "./chain";

const WalletCtx = createContext(null);
const HEX_CHAIN = "0x" + CHAIN_ID.toString(16);

// Puts MetaMask on the network the contract lives on (Hardhat local or Sepolia).
async function ensureNetwork() {
  const current = await window.ethereum.request({ method: "eth_chainId" });
  if (current === HEX_CHAIN) return;
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEX_CHAIN }] });
  } catch (e) {
    if (e.code !== 4902) throw e;
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [IS_LOCAL
        ? { chainId: HEX_CHAIN, chainName: "Hardhat Local", rpcUrls: ["http://127.0.0.1:8545"],
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 } }
        : { chainId: HEX_CHAIN, chainName: "Sepolia", rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
            nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
            blockExplorerUrls: ["https://sepolia.etherscan.io"] }],
    });
  }
}

async function detectRoles(account) {
  const c = getReadContract();
  const [regulator, manufacturer, distributor, pharmacy, name] = await Promise.all([
    c.hasRole(ROLES.REGULATOR, account), c.hasRole(ROLES.MANUFACTURER, account),
    c.hasRole(ROLES.DISTRIBUTOR, account), c.hasRole(ROLES.PHARMACY, account), c.actorName(account),
  ]);
  return { regulator, manufacturer, distributor, pharmacy, name };
}

// Dry-runs every write call against the node before MetaMask sees it, so a revert comes back
// with the contract's own error name (wallets often hide it) and nothing is signed for nothing.
function withPreflight(write, account) {
  const read = getReadContract();
  return new Proxy(write, {
    get(target, prop) {
      const value = target[prop];
      if (typeof prop !== "string") return value;
      let fn = null;
      try { fn = target.interface.getFunction(prop); } catch { /* not a contract function */ }
      if (!fn || fn.constant) return value;
      return async (...args) => {
        await read[prop].staticCall(...args, { from: account });
        return value(...args);
      };
    },
  });
}

export function WalletProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [signer, setSigner] = useState(null);
  const [roles, setRoles] = useState(null);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);

  const load = useCallback(async (addr) => {
    if (!addr) { setAccount(null); setSigner(null); setRoles(null); return; }
    const provider = new ethers.BrowserProvider(window.ethereum);
    const s = await provider.getSigner(addr);
    setAccount(ethers.getAddress(addr));
    setSigner(s);
    setRoles(await detectRoles(addr));
  }, []);

  const connect = useCallback(async () => {
    setError("");
    if (!window.ethereum) { setError("MetaMask isn't installed in this browser."); return; }
    if (!isDeployed) { setError("The contract isn't deployed yet. Run the deploy script first."); return; }
    setConnecting(true);
    try {
      await ensureNetwork();
      const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
      await load(addr);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setConnecting(false);
    }
  }, [load]);

  const refreshRoles = useCallback(async () => { if (account) setRoles(await detectRoles(account)); }, [account]);

  useEffect(() => {
    if (!window.ethereum) return;
    const onAccounts = (accs) => load(accs[0]).catch(e => setError(readableError(e)));
    const onChain = () => window.location.reload();
    window.ethereum.on?.("accountsChanged", onAccounts);
    window.ethereum.on?.("chainChanged", onChain);
    window.ethereum.request({ method: "eth_accounts" })
      .then(accs => accs[0] && isDeployed && load(accs[0])).catch(() => {});
    return () => {
      window.ethereum.removeListener?.("accountsChanged", onAccounts);
      window.ethereum.removeListener?.("chainChanged", onChain);
    };
  }, [load]);

  const contract = useMemo(() => (signer ? withPreflight(getWriteContract(signer), account) : null), [signer, account]);

  return (
    <WalletCtx.Provider value={{ account, signer, contract, roles, error, setError, connect, connecting, refreshRoles }}>
      {children}
    </WalletCtx.Provider>
  );
}

export const useWallet = () => useContext(WalletCtx);

// Sends a transaction and reports progress: { run, busy, message, kind }
export function useTx() {
  const [state, setState] = useState({ busy: false, message: "", kind: "" });
  const run = useCallback(async (label, fn, onDone) => {
    setState({ busy: true, message: `${label}: confirm in MetaMask…`, kind: "pending" });
    try {
      const tx = await fn();
      setState({ busy: true, message: `${label}: waiting for the block…`, kind: "pending" });
      const receipt = await tx.wait();
      window.dispatchEvent(new Event("pharmachain:tx"));
      setState({ busy: false, message: `${label}: done ✓`, kind: "success" });
      await onDone?.(receipt);
      return receipt;
    } catch (e) {
      setState({ busy: false, message: readableError(e), kind: "error" });
      return null;
    }
  }, []);
  const clear = useCallback(() => setState({ busy: false, message: "", kind: "" }), []);
  return { ...state, run, clear };
}
