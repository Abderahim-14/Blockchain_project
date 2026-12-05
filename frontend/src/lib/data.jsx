import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEPLOY_BLOCK, IS_LOCAL, NO_ADDRESS, POLL_MS, ROLES, getReadContract, getReadProvider, isDeployed, readableError, toBatch } from "./chain";

const DataCtx = createContext(null);
const EVENT_NAMES = new Set(["ActorApproved", "ActorRevoked", "BatchRegistered", "SerialsAdded", "BatchSent", "BatchAccepted", "BoxSold", "BatchRecalled"]);
const DAY = 86400;
// Public RPC endpoints cap how many blocks one log query may cover.
const LOG_CHUNK = IS_LOCAL ? Infinity : 9000;

// Fetches the contract's events from `from` to `to`, in chunks the RPC accepts.
async function fetchLogs(contract, from, to) {
  const out = [];
  for (let start = from; start <= to; start += LOG_CHUNK === Infinity ? to - from + 1 : LOG_CHUNK) {
    const end = LOG_CHUNK === Infinity ? to : Math.min(to, start + LOG_CHUNK - 1);
    out.push(...await contract.queryFilter("*", start, end));
  }
  return out;
}

// Loads everything the dashboards need in one pass and refreshes on every new block.
export function DataProvider({ children }) {
  const [state, setState] = useState({ loading: true, error: "", batches: [], events: [], actors: [], names: {}, block: 0, now: Math.floor(Date.now() / 1000) });
  const busy = useRef(false);
  // Events and block times already fetched, so each refresh only asks for the new blocks.
  const cache = useRef({ to: DEPLOY_BLOCK - 1, logs: [], times: {} });

  const reload = useCallback(async () => {
    if (!isDeployed || busy.current) return;
    busy.current = true;
    try {
      const c = getReadContract();
      const provider = getReadProvider();
      const latest = await provider.getBlock("latest");
      // A restarted local node starts again from block 0: forget what we had.
      if (latest.number < cache.current.to) cache.current = { to: DEPLOY_BLOCK - 1, logs: [], times: {} };
      const [ids, fresh] = await Promise.all([
        c.getBatchIds(),
        cache.current.to < latest.number ? fetchLogs(c, cache.current.to + 1, latest.number) : [],
      ]);
      const batches = await Promise.all(ids.map(async id => ({ id, ...toBatch(await c.getBatch(id)) })));

      const times = cache.current.times;
      await Promise.all([...new Set(fresh.map(l => l.blockNumber))].filter(n => !(n in times))
        .map(async n => { times[n] = Number((await provider.getBlock(n)).timestamp); }));
      cache.current = { to: latest.number, logs: [...cache.current.logs, ...fresh], times };
      const logs = cache.current.logs;
      const all = logs
        .filter(l => l.fragment)
        .map(l => ({ name: l.fragment.name, args: l.args, block: l.blockNumber, index: l.index, time: times[l.blockNumber], tx: l.transactionHash }));
      const events = all.filter(e => EVENT_NAMES.has(e.name)).sort((a, b) => a.block - b.block || a.index - b.index);

      // Actors = last approve/revoke per (account, role)
      const actorMap = new Map();
      for (const e of events) {
        const key = `${e.args.account}-${e.args.role}`;
        if (e.name === "ActorApproved") actorMap.set(key, { address: e.args.account, role: e.args.role, name: e.args.name, since: e.time });
        if (e.name === "ActorRevoked") actorMap.delete(key);
      }
      const actors = [...actorMap.values()];
      const names = Object.fromEntries(actors.map(a => [a.address.toLowerCase(), a.name]));
      const admins = all.filter(e => e.name === "RoleGranted" && e.args.role === ROLES.REGULATOR).map(e => e.args.account);
      for (const a of admins) names[a.toLowerCase()] = (await c.actorName(a)) || "Regulator";

      setState({ loading: false, error: "", batches: batches.reverse(), events, actors, names, block: latest.number, now: Number(latest.timestamp) });
    } catch (e) {
      setState(s => ({ ...s, loading: false, error: readableError(e) }));
    } finally {
      busy.current = false;
    }
  }, []);

  // Refresh when a new block appears (checked every 2 s locally, 6 s on Sepolia) and right after our own transactions.
  useEffect(() => {
    reload();
    if (!isDeployed) return;
    const provider = getReadProvider();
    let last = -1;
    const timer = setInterval(async () => {
      try { const n = await provider.getBlockNumber(); if (n !== last) { last = n; reload(); } } catch { /* node down */ }
    }, POLL_MS);
    const onTx = () => reload();
    window.addEventListener("pharmachain:tx", onTx);
    return () => { clearInterval(timer); window.removeEventListener("pharmachain:tx", onTx); };
  }, [reload]);

  const value = useMemo(() => ({ ...state, reload }), [state, reload]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export const useData = () => useContext(DataCtx);

// ---------- derived helpers (pure) ----------

export const isPending = b => b.pendingHolder !== NO_ADDRESS;
export const isExpired = (b, now) => now >= b.expiryDate;
export const eventsOf = (events, batchId) => events.filter(e => e.args?.batchId === batchId);
export const soldCount = (events, batchId) => events.filter(e => e.name === "BoxSold" && e.args.batchId === batchId).length;

export function batchStatus(b, now) {
  if (b.recalled) return { label: "Recalled", tone: "red" };
  if (isExpired(b, now)) return { label: "Expired", tone: "amber" };
  if (isPending(b)) return { label: "In transit", tone: "blue" };
  if (b.currentHolder === b.manufacturer) return { label: "At factory", tone: "slate" };
  return { label: "Active", tone: "green" };
}

// The four steps of a batch's journey, rebuilt from its events.
export function journey(b, events, names) {
  const ev = eventsOf(events, b.id);
  const nm = a => names[a?.toLowerCase()] || `${a?.slice(0, 6)}…${a?.slice(-4)}`;
  const reg = ev.find(e => e.name === "BatchRegistered");
  const accepts = ev.filter(e => e.name === "BatchAccepted");
  const sends = ev.filter(e => e.name === "BatchSent");
  const sold = ev.filter(e => e.name === "BoxSold").length;
  const dist = accepts[0];
  const pharm = accepts[1];
  const holder = b.currentHolder;
  const steps = [
    { key: "manufacturer", role: "Manufacturer", name: nm(b.manufacturer), sub: reg ? `Made ${b.quantity} boxes · ${hm(reg.time)}` : `${b.quantity} boxes`, state: holder === b.manufacturer ? "now" : "done" },
    dist
      ? { key: "distributor", role: "Distributor", name: nm(dist.args.to), sub: `Received · ${hm(dist.time)}`, state: holder === dist.args.to ? "now" : "done" }
      : { key: "distributor", role: "Distributor", name: sends[0] ? nm(sends[0].args.to) : "Not sent yet", sub: sends[0] ? "Waiting to accept" : "—", state: sends[0] ? "waiting" : "todo" },
    pharm
      ? { key: "pharmacy", role: "Pharmacy", name: nm(pharm.args.to), sub: `Received · ${hm(pharm.time)}`, state: holder === pharm.args.to ? "now" : "done" }
      : { key: "pharmacy", role: "Pharmacy", name: sends[1] ? nm(sends[1].args.to) : "Not yet", sub: sends[1] ? "Waiting to accept" : "—", state: sends[1] ? "waiting" : "todo" },
    { key: "patients", role: "Patients", name: `${sold} box${sold === 1 ? "" : "es"} sold`, sub: `${b.serialCount - sold} still in stock`, state: sold ? "done" : "todo" },
  ];
  return steps;
}

export const hm = ts => (ts ? new Date(ts * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", hour12: false }) : "");
export const ago = (ts, now) => {
  const s = Math.max(0, now - ts);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < DAY) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / DAY)} d ago`;
};
export const daysLeft = (b, now) => Math.floor((b.expiryDate - now) / DAY);
export { DAY };
