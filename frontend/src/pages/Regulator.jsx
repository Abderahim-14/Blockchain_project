import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { Package, Truck, ShoppingBag, Undo2, Clock, Users, ShieldCheck, ChevronRight, UserPlus, UserMinus, Factory, Store, Send } from "lucide-react";
import { useWallet, useTx } from "../lib/wallet";
import { useData, isPending, daysLeft, ago, DAY, soldCount, batchStatus } from "../lib/data";
import { ROLES, ROLE_LABEL, shortAddr } from "../lib/chain";
import { PageHeader } from "../components/Layout";
import { AuditNote, Badge, Button, Card, Field, KpiCard, Modal, PanelHeader, TxMessage, Eyebrow, inputCls } from "../components/ui";
import BatchSummary from "../components/BatchSummary";
import { ActivityList } from "../components/Activity";
import { RecallModal } from "../components/Queue";

const ROLE_UI = {
  [ROLES.MANUFACTURER]: { icon: Factory, tone: "blue" },
  [ROLES.DISTRIBUTOR]: { icon: Truck, tone: "violet" },
  [ROLES.PHARMACY]: { icon: Store, tone: "green" },
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Regulator() {
  const { contract, roles } = useWallet();
  const { batches, events, actors, names, now } = useData();
  const [approveOpen, setApproveOpen] = useState(false);
  const tx = useTx();

  const k = useMemo(() => {
    const today = e => now - e.time < DAY;
    const sold = events.filter(e => e.name === "BoxSold");
    const recalled = batches.filter(b => b.recalled);
    const pending = batches.filter(b => isPending(b) && !b.recalled);
    const expiring = batches.filter(b => !b.recalled && daysLeft(b, now) >= 0 && daysLeft(b, now) < 90);
    const serials = batches.reduce((s, b) => s + b.serialCount, 0);
    return {
      registered: batches.length, newToday: events.filter(e => e.name === "BatchRegistered" && today(e)).length,
      pending, sold: sold.length, soldToday: sold.filter(today).length, serials,
      recalled, recalledToday: events.filter(e => e.name === "BatchRecalled" && today(e)).length,
      expiring, roleCount: new Set(actors.map(a => a.role)).size,
    };
  }, [batches, events, actors, now]);

  // Which batch deserves the big card: latest recall with stock left, else oldest pending transfer, else newest batch.
  const focus = useMemo(() => {
    const recalls = events.filter(e => e.name === "BatchRecalled").reverse();
    for (const r of recalls) {
      const b = batches.find(x => x.id === r.args.batchId);
      const left = b ? b.serialCount - soldCount(events, b.id) : 0;
      if (b) return { b, alert: true, eyebrow: "Batch that needs your attention", sentence: `${names[r.args.by.toLowerCase()] || "The manufacturer"} recalled lot ${b.lotNumber} ${ago(r.time, now)} — “${r.args.reason}”. ${left} box${left === 1 ? " is" : "es are"} still in stock.` };
    }
    const p = k.pending[k.pending.length - 1];
    if (p) {
      const sent = [...events].reverse().find(e => e.name === "BatchSent" && e.args.batchId === p.id);
      return { b: p, alert: false, eyebrow: "Transfer waiting", sentence: `${names[p.currentHolder.toLowerCase()]} sent this batch to ${names[p.pendingHolder.toLowerCase()]} ${sent ? ago(sent.time, now) : ""}. It moves only when they accept.` };
    }
    if (batches[0]) return { b: batches[0], alert: false, eyebrow: "Latest batch", sentence: "Registered and tracked on-chain. Nothing needs your attention." };
    return null;
  }, [batches, events, names, now, k.pending]);

  const issues = [
    k.recalled.length && [`${k.recalled.length} recalled batch${k.recalled.length > 1 ? "es" : ""} still tracked`, 0.9, `/batch/${k.recalled[0].id}`, Undo2, `Review recall ${k.recalled[0].lotNumber}`],
    k.pending.length && [`${k.pending.length} transfer${k.pending.length > 1 ? "s" : ""} waiting for acceptance`, 0.6, `/batch/${k.pending[0].id}`, Send, `Chase transfer ${k.pending[0].lotNumber}`],
    k.expiring.length && [`${k.expiring.length} batch${k.expiring.length > 1 ? "es" : ""} expire within 90 days`, 0.4, `/batch/${k.expiring[0].id}`, Clock, `Check ${k.expiring[0].lotNumber} expiry`],
  ].filter(Boolean);

  return (
    <div>
      <PageHeader
        eyebrow={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + " · " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", hour12: false })}
        title={`${greeting()}, ${(roles?.name || "Regulator").replace(/\s*\(.*\)/, "")}`}
        subtitle="Here's what needs your attention across the medicine supply chain."
        action={<Button onClick={() => setApproveOpen(true)}><UserPlus className="h-4 w-4" /> Approve actor</Button>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Batches registered" value={k.registered} badge={k.newToday ? `+${k.newToday} today` : null} icon={Package} sub="all manufacturers" />
        <KpiCard label="In transit" value={k.pending.length} badge={k.pending.length ? `${k.pending.length} waiting` : null} tone="blue" icon={Truck} iconTone="blue" sub="awaiting acceptance" />
        <KpiCard label="Boxes sold" value={k.sold.toLocaleString("en")} badge={k.soldToday ? `+${k.soldToday} today` : null} icon={ShoppingBag} sub={`of ${k.serials} boxes registered`} />
        <KpiCard label="Recalled" value={k.recalled.length} badge={k.recalledToday ? `${k.recalledToday} today` : null} tone="red" icon={Undo2} iconTone="red" sub="visible to every scan" />
        <KpiCard label="Expiring soon" value={k.expiring.length} badge="< 90 days" tone="amber" icon={Clock} iconTone="amber" sub="review stock" />
        <KpiCard label="Approved actors" value={actors.length} badge={`${k.roleCount} roles`} tone="slate" icon={Users} iconTone="slate" sub="manufacturers, distributors, pharmacies" />
      </div>

      <div className="mt-4 grid gap-5 xl:grid-cols-[1fr_400px]">
        {focus ? <BatchSummary batch={focus.b} events={events} names={names} now={now} eyebrow={focus.eyebrow} sentence={focus.sentence} alert={focus.alert} />
          : <Card><p className="text-sm text-muted">No batch registered yet. Approve a manufacturer to get started.</p></Card>}

        <section className="flex flex-col gap-3 rounded-3xl border border-brand-100 bg-brand-50 p-[18px]">
          <PanelHeader icon={ShieldCheck} title="Supply chain brief" caption={`From on-chain events · block ${events.at(-1)?.block ?? 0}`} />
          <p className="text-[19px] font-normal leading-snug tracking-tight text-ink">
            {issues.length ? `${issues.length} thing${issues.length > 1 ? "s" : ""} need${issues.length > 1 ? "" : "s"} your attention. The rest of the network is on track.` : "Everything is on track. No recalls, no stuck transfers."}
          </p>
          {issues.length > 0 && <>
            <Eyebrow>What happened</Eyebrow>
            {issues.map(([t, w], i) => (
              <div key={t} className="flex items-center gap-2.5 text-[12.5px]">
                <span className="font-medium text-brand-600">0{i + 1}</span><span className="flex-1">{t}</span>
                <span className="h-1 rounded bg-brand-500" style={{ width: 56 * w }} />
              </div>
            ))}
            <Eyebrow>Suggested actions</Eyebrow>
            {issues.slice(0, 2).map(([, , to, Icon, label]) => (
              <Link key={label} to={to} className="flex items-center gap-2.5 rounded-[14px] border border-brand-100 bg-white px-3 py-2.5 text-[12.5px] font-medium text-ink hover:border-brand-500">
                <Icon className="h-[15px] w-[15px] text-brand-600" /><span className="flex-1">{label}</span><ChevronRight className="h-3.5 w-3.5 text-faint" />
              </Link>
            ))}
          </>}
          <div className="mt-auto flex items-center gap-3 pt-1">
            <Button onClick={() => setApproveOpen(true)}>Approve actor</Button>
            <a href="#activity" className="text-[12.5px] font-medium text-muted">View all events</a>
          </div>
        </section>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[470px_1fr]">
        <Card title="Approved actors" subtitle={`${actors.length} wallets can act in the supply chain`}
          action={<button onClick={() => setApproveOpen(true)} className="text-xs font-medium text-brand-600">Add →</button>}>
          <ul className="space-y-2">
            {actors.map(a => {
              const ui = ROLE_UI[a.role] || { icon: Users, tone: "slate" };
              return (
                <li key={a.address + a.role} className="flex items-center gap-2.5 rounded-[14px] bg-white px-3 py-2.5">
                  <span className="rounded-[10px] bg-surf p-[7px]"><ui.icon className="h-[15px] w-[15px]" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{a.name}</p><p className="font-mono text-[10.5px] text-faint">{shortAddr(a.address)}</p></div>
                  <Badge tone={ui.tone}>{ROLE_LABEL[a.role]}</Badge>
                  <button title="Revoke this role" className="rounded-full p-1.5 text-faint hover:bg-danger-50 hover:text-danger-500"
                    onClick={() => tx.run(`Revoke ${a.name}`, () => contract.revokeActor(a.address, a.role))}><UserMinus className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ul>
          <TxMessage tx={tx} />
        </Card>
        <section id="activity"><Card title="Live activity" subtitle="Every line is a signed transaction · newest first" className="h-full">
          <ActivityList events={events} names={names} batches={batches} limit={8} />
        </Card></section>
      </div>

      <AllBatches />

      <ApproveModal open={approveOpen} onClose={() => setApproveOpen(false)} />
    </div>
  );
}

function ApproveModal({ open, onClose }) {
  const { contract } = useWallet();
  const tx = useTx();
  const [form, setForm] = useState({ address: "", role: ROLES.PHARMACY, name: "" });
  const valid = ethers.isAddress(form.address) && form.name.trim();
  const close = () => { tx.clear(); onClose(); };
  const approve = () => tx.run("Approve actor", () => contract.approveActor(form.address, form.role, form.name.trim()),
    () => { setForm({ address: "", role: ROLES.PHARMACY, name: "" }); setTimeout(close, 900); });
  return (
    <Modal open={open} onClose={close} tag="Regulator action" title="Approve a new actor"
      description="Grant a role to a wallet. From now on the smart contract will let this address act in the supply chain."
      footer={<>
        <Button variant="danger" onClick={close}>Cancel</Button><div className="flex-1" />
        <Button variant="dark" onClick={approve} disabled={!valid} busy={tx.busy}>Approve &amp; sign</Button>
      </>}>
      <Field label="Wallet address"><input className={`${inputCls} font-mono`} placeholder="0x…" value={form.address} onChange={e => setForm({ ...form, address: e.target.value.trim() })} /></Field>
      <div>
        <span className="mb-1.5 block text-xs font-medium text-muted">Role</span>
        <div className="grid grid-cols-3 gap-2.5">
          {[ROLES.MANUFACTURER, ROLES.DISTRIBUTOR, ROLES.PHARMACY].map(r => {
            const ui = ROLE_UI[r]; const on = form.role === r;
            return (
              <button key={r} type="button" onClick={() => setForm({ ...form, role: r })}
                className={`flex flex-col items-start gap-2 rounded-2xl p-3.5 text-[13px] font-medium ${on ? "border-[1.5px] border-brand-500 bg-brand-50 text-brand-900" : "bg-surf text-ink"}`}>
                <ui.icon className={`h-[18px] w-[18px] ${on ? "text-brand-600" : "text-muted"}`} />{ROLE_LABEL[r]}
              </button>
            );
          })}
        </div>
      </div>
      <Field label="Display name"><input className={inputCls} placeholder="e.g. Pharmacie Ibn Sina, Hydra" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
      <AuditNote>Revocable at any time from the actors list. Revoking stops the address immediately.</AuditNote>
      <TxMessage tx={tx} />
    </Modal>
  );
}

// Every batch on the network. The regulator can force a recall on any of them.
function AllBatches() {
  const { batches, events, names, now } = useData();
  const tx = useTx();
  const [recall, setRecall] = useState(null);
  return (
    <Card className="mt-5" title="All batches" subtitle={`${batches.length} batches on the network · as regulator you can recall any of them`}>
      <div className="hidden grid-cols-[1.6fr_.7fr_1.2fr_.6fr_.7fr_auto] gap-3 px-3.5 text-[10.5px] font-medium uppercase tracking-eyebrow text-faint md:grid">
        <span>Medicine</span><span>Lot</span><span>Held by</span><span>Sold</span><span>Status</span><span className="w-[150px]" />
      </div>
      <div className="mt-2 space-y-2">
        {batches.map(b => {
          const st = batchStatus(b, now);
          return (
            <div key={b.id} data-batch={b.lotNumber} className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-[14px] bg-white px-3.5 py-2.5 text-[12.5px] md:grid-cols-[1.6fr_.7fr_1.2fr_.6fr_.7fr_auto]">
              <div className="min-w-0"><p className="truncate font-medium">{b.productName}</p><p className="truncate text-[11px] text-faint md:hidden">Lot {b.lotNumber} · {names[b.currentHolder.toLowerCase()] || shortAddr(b.currentHolder)}</p></div>
              <span className="hidden text-muted md:block">{b.lotNumber}</span>
              <span className="hidden truncate text-muted md:block">{names[b.currentHolder.toLowerCase()] || shortAddr(b.currentHolder)}</span>
              <span className="hidden text-muted md:block">{soldCount(events, b.id)} / {b.serialCount}</span>
              <span className="hidden md:block"><Badge tone={st.tone}>{st.label}</Badge></span>
              <div className="flex w-[150px] items-center justify-end gap-1.5">
                <Link to={`/batch/${b.id}`} className="rounded-full px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surf">Open</Link>
                {!b.recalled && <Button variant="danger" className="!px-3 !py-1.5 text-xs" onClick={() => setRecall(b)}><Undo2 className="h-3.5 w-3.5" /> Recall</Button>}
              </div>
            </div>
          );
        })}
      </div>
      <TxMessage tx={tx} />
      {recall && <RecallModal open={!!recall} onClose={() => setRecall(null)} batch={recall} tx={tx} />}
    </Card>
  );
}
