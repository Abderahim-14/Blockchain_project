import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ShieldCheck, LayoutGrid, Factory, Truck, Store, ScanLine, Search, Bell, Wallet, AlertTriangle } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { useData, isPending } from "../lib/data";
import { CHAIN_ID, CONTRACT_ADDRESS, EXPLORER, IS_LOCAL, NETWORK_LABEL, isDeployed, shortAddr } from "../lib/chain";
import { Button, Eyebrow, IconButton } from "./ui";

const NAV = [
  { to: "/regulator", icon: LayoutGrid, label: "Overview", role: "regulator" },
  { to: "/manufacturer", icon: Factory, label: "Manufacturer", role: "manufacturer" },
  { to: "/distributor", icon: Truck, label: "Distributor", role: "distributor" },
  { to: "/pharmacy", icon: Store, label: "Pharmacy", role: "pharmacy" },
  { to: "/scan", icon: ScanLine, label: "Verify a box" },
];

function Sidebar() {
  const { roles, account } = useWallet();
  const items = NAV.filter(n => !n.role || roles?.[n.role]);
  const initials = (roles?.name || "?").replace(/\s*\(.*\)/, "").split(/[\s,]+/).filter(Boolean);
  const initials2 = (initials.length > 1 ? initials.slice(0, 2).map(w => w[0]).join("") : (initials[0] || "?").slice(0, 2)).toUpperCase();
  return (
    <aside className="sticky top-6 hidden h-[calc(100vh-48px)] w-20 shrink-0 flex-col items-center gap-2.5 py-6 md:flex">
      <Link to="/" title="PharmaChain" className="rounded-[14px] bg-ink p-2.5 text-white"><ShieldCheck className="h-[22px] w-[22px]" /></Link>
      <div className="h-4" />
      {items.map(({ to, icon: Icon, label }) => (
        <NavLink key={to} to={to} title={label} className={({ isActive }) =>
          `group relative rounded-xl p-2.5 transition ${isActive ? "bg-brand-50 text-brand-600" : "text-faint hover:bg-surf hover:text-ink"}`}>
          <Icon className="h-5 w-5" />
          <span className="pointer-events-none absolute left-14 top-1/2 z-30 -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-white opacity-0 transition group-hover:opacity-100">{label}</span>
        </NavLink>
      ))}
      <div className="flex-1" />
      {account && (
        <div title={`${roles?.name || "Unregistered"} · ${account}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
          {initials2}
        </div>
      )}
    </aside>
  );
}

// Phones: the sidebar becomes a slim sticky bar at the top.
function TopBar() {
  const { roles, account } = useWallet();
  const items = NAV.filter(n => !n.role || roles?.[n.role]);
  const words = (roles?.name || "?").replace(/\s*\(.*\)/, "").split(/[\s,]+/).filter(Boolean);
  const initials = (words.length > 1 ? words.slice(0, 2).map(w => w[0]).join("") : (words[0] || "?").slice(0, 2)).toUpperCase();
  return (
    <div className="sticky top-0 z-40 flex items-center gap-1 border-b border-line bg-white/95 px-3 py-2 backdrop-blur md:hidden print:hidden">
      <Link to="/" title="PharmaChain" className="mr-1 rounded-[11px] bg-ink p-2 text-white"><ShieldCheck className="h-[18px] w-[18px]" /></Link>
      <nav className="flex flex-1 items-center gap-0.5 overflow-x-auto">
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} aria-label={label} className={({ isActive }) =>
            `flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-medium ${isActive ? "bg-brand-50 text-brand-600" : "text-faint"}`}>
            {({ isActive }) => <><Icon className="h-[18px] w-[18px]" />{isActive && <span>{label}</span>}</>}
          </NavLink>
        ))}
      </nav>
      {account && <div title={`${roles?.name || "Unregistered"} · ${account}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">{initials}</div>}
    </div>
  );
}

export default function Layout() {
  const { refreshRoles } = useWallet();
  const { block } = useData();
  useEffect(() => { refreshRoles().catch(() => {}); }, [block, refreshRoles]); // roles can change when the regulator approves/revokes
  return (
    <div className="min-h-screen bg-white md:bg-canvas md:p-6 print:bg-white print:p-0">
      <TopBar />
      <div className="mx-auto flex max-w-[1440px] bg-white md:min-h-[calc(100vh-48px)] md:rounded-4xl print:rounded-none">
        <div className="print:hidden"><Sidebar /></div>
        <main className="min-w-0 flex-1 px-4 py-5 md:px-5 md:py-7 md:pr-8 print:p-0">
          {!isDeployed && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl bg-amberx-50 px-4 py-3 text-sm text-amberx-500">
              <AlertTriangle className="h-4 w-4" /> {IS_LOCAL ? "No contract found. Start the local node and run the deploy script." : "No Sepolia deployment found. Run npm run deploy:sepolia and commit frontend/src/contract/sepolia.json."}
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// Page header: eyebrow, big title, search, chain status, page action, bell.
export function PageHeader({ eyebrow, title, subtitle, action }) {
  const { account, connect, connecting, error } = useWallet();
  const { block, batches } = useData();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const incoming = account ? batches.filter(b => isPending(b) && b.pendingHolder === account).length : 0;
  const go = e => {
    e.preventDefault();
    const hit = batches.find(b => b.lotNumber.toLowerCase() === q.trim().toLowerCase() || b.id === q.trim());
    if (hit) { nav(`/batch/${hit.id}`); setQ(""); }
  };
  return (
    <header className="mb-[18px] print:hidden">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 basis-full md:flex-1 md:basis-auto">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1 className="mt-1.5 text-[30px] font-normal leading-tight tracking-tightest text-ink md:text-[40px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-muted">{subtitle}</p>}
        </div>
        <form onSubmit={go} className="hidden w-[250px] items-center gap-2 rounded-full bg-surf px-3.5 py-2.5 lg:flex">
          <Search className="h-4 w-4 text-faint" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search a lot number…" className="w-full bg-transparent text-[13px] outline-none placeholder:text-faint" />
        </form>
        <a href={EXPLORER && CONTRACT_ADDRESS ? `${EXPLORER}/address/${CONTRACT_ADDRESS}` : undefined} target="_blank" rel="noreferrer"
          title={EXPLORER ? "Open the contract on Etherscan" : undefined}
          className="hidden items-center gap-2 rounded-full bg-brand-50 py-2 pl-2.5 pr-3.5 text-[13px] font-medium text-brand-900 md:inline-flex">
          <span className="h-2 w-2 rounded-full bg-brand-500" /> {IS_LOCAL ? "Local chain" : NETWORK_LABEL} · block {block.toLocaleString("en")}
          <span className="font-normal text-brand-600">{CHAIN_ID}</span>
        </a>
        {account ? action : <Button onClick={connect} busy={connecting}><Wallet className="h-4 w-4" /> Connect wallet</Button>}
        {account && (
          <span className="hidden md:block"><IconButton title={incoming ? `${incoming} delivery waiting for you` : "No deliveries waiting"} className="relative">
            <Bell className="h-[18px] w-[18px]" />
            {incoming > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-500 px-1 text-[10px] font-semibold text-white">{incoming}</span>}
          </IconButton></span>
        )}
      </div>
      {error && <div className="mt-3 rounded-xl bg-danger-50 px-4 py-2 text-sm text-danger-500">{error}</div>}
    </header>
  );
}

export function RoleGate({ allowed, children }) {
  const { account, roles, connect } = useWallet();
  if (!account) return (
    <div className="mx-auto mt-24 max-w-md rounded-4xl bg-surf p-10 text-center">
      <h1 className="text-2xl font-normal tracking-tight">Connect your wallet</h1>
      <p className="mt-2 text-sm text-muted">This dashboard is for actors approved by the regulator.</p>
      <Button className="mt-5" onClick={connect}><Wallet className="h-4 w-4" /> Connect MetaMask</Button>
    </div>
  );
  if (!roles?.[allowed]) return (
    <div className="mx-auto mt-24 max-w-md rounded-4xl bg-amberx-50 p-10 text-center">
      <h1 className="text-2xl font-normal tracking-tight text-ink">Not approved for this role</h1>
      <p className="mt-2 text-sm text-muted">{shortAddr(account)} hasn't been approved as {allowed} by the regulator. Switch account in MetaMask.</p>
    </div>
  );
  return children;
}
