import { useState } from "react";
import { Pill, Send, Undo2, ArrowRight, Factory, Truck } from "lucide-react";
import { useWallet, useTx } from "../lib/wallet";
import { useData, batchStatus, isPending, isExpired, eventsOf, hm, soldCount } from "../lib/data";
import { fmtDate, shortAddr } from "../lib/chain";
import { AuditNote, Badge, Button, CheckRow, Empty, Eyebrow, Field, KV, Modal, PanelHeader, TxMessage, inputCls } from "./ui";

// ---------- batch queue (left column) ----------
export function BatchQueue({ batches, selected, onSelect, filters, title, subtitle, action }) {
  const { names, events, now } = useData();
  const [filter, setFilter] = useState(filters[0][0]);
  const list = batches.filter(filters.find(f => f[0] === filter)[1]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div><p className="text-[15px] font-medium">{title}</p><p className="text-[11.5px] text-faint">{subtitle}</p></div>
        {action}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {filters.map(([label, fn]) => {
          const n = batches.filter(fn).length; const on = label === filter;
          return (
            <button key={label} onClick={() => setFilter(label)}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium ${on ? "bg-ink text-white" : "border border-line bg-white text-ink"}`}>
              {label}<span className={on ? "text-white/60" : "text-faint"}>{n}</span>
            </button>
          );
        })}
      </div>
      {list.length === 0 && <Empty>Nothing here.</Empty>}
      {list.map(b => {
        const st = batchStatus(b, now);
        const ev = eventsOf(events, b.id);
        const reg = ev.find(e => e.name === "BatchRegistered");
        const last = [...ev].reverse().find(e => e.name === "BatchAccepted" || e.name === "BatchSent");
        const sel = selected === b.id;
        const sold = soldCount(events, b.id);
        const to = isPending(b) ? b.pendingHolder : b.currentHolder !== b.manufacturer ? b.currentHolder : null;
        const foot = b.recalled ? ["Recall issued", "text-danger-500"] : isPending(b) ? ["Waiting for acceptance", "text-info-500"]
          : b.currentHolder === b.manufacturer ? (b.serialCount === b.quantity ? ["Ready to send", "text-brand-600"] : ["Serials missing", "text-amberx-500"]) : [`${sold} of ${b.serialCount} sold`, "text-brand-600"];
        return (
          <button key={b.id} onClick={() => onSelect(b.id)} data-lot={b.lotNumber}
            className={`flex flex-col gap-2.5 rounded-[18px] p-3.5 text-left transition ${sel ? "border-[1.5px] border-brand-500 bg-white" : "border border-transparent bg-surf hover:border-line"}`}>
            <div className="flex items-center justify-between"><span className="text-[11.5px] font-medium tracking-[0.04em] text-muted">LOT {b.lotNumber}</span><Badge tone={st.tone}>{st.label}</Badge></div>
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-brand-600 p-[5px] text-white"><Pill className="h-[13px] w-[13px]" /></span>
              <span className="text-[13.5px] font-semibold">{b.productName}</span><span className="text-[11.5px] text-faint">{b.quantity} boxes</span>
            </div>
            <div className={`space-y-2 rounded-xl px-3 py-2.5 ${sel ? "bg-surf" : "bg-white"}`}>
              <div className="flex items-center gap-2.5 text-[12.5px]"><span className="h-2 w-2 rounded-full bg-ink" /><span className="flex-1">{names[b.manufacturer.toLowerCase()] || shortAddr(b.manufacturer)}</span><span className="font-medium">{reg ? hm(reg.time) : ""}</span></div>
              <div className="flex items-center gap-2.5 text-[12.5px]"><span className="h-2 w-2 rounded-full border-2 border-brand-600" /><span className="flex-1">{to ? names[to.toLowerCase()] || shortAddr(to) : "Not sent yet"}</span>
                <span className={`font-medium ${isPending(b) ? "text-info-500" : "text-brand-600"}`}>{isPending(b) ? "waiting" : last ? hm(last.time) : "—"}</span></div>
            </div>
            <div className="flex items-center justify-between text-[11.5px]"><span className="text-muted">{b.serialCount}/{b.quantity} serials on-chain</span><span className={`font-medium ${foot[1]}`}>{foot[0]}</span></div>
          </button>
        );
      })}
    </div>
  );
}

// ---------- send panel (right column) ----------
export function SendPanel({ batch, recipients, recipientLabel, recipientIcon: RIcon = Truck }) {
  const { account, contract } = useWallet();
  const { names, now } = useData();
  const [to, setTo] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const tx = useTx();
  if (!batch) return <Panel><PanelHeader icon={Send} title="Send batch" caption="Select a batch" /><Empty>Pick a batch on the left.</Empty></Panel>;

  const caption = `${batch.productName} · lot ${batch.lotNumber}`;
  const canSend = batch.currentHolder === account && !isPending(batch) && !batch.recalled && !isExpired(batch, now);
  const target = recipients.find(r => r.address === to) || recipients[0];
  const canRecall = batch.manufacturer === account && !batch.recalled;
  const recallBtn = canRecall && <Button variant="danger" onClick={() => setRecallOpen(true)}><Undo2 className="h-4 w-4" /> Recall</Button>;

  let body;
  if (canSend) {
    body = <>
      <Eyebrow>Choose a {recipientLabel}</Eyebrow>
      {recipients.length === 0 && <Empty>No approved {recipientLabel} yet. Ask the regulator.</Empty>}
      {recipients.map(r => {
        const on = target?.address === r.address;
        return (
          <button key={r.address} onClick={() => setTo(r.address)} data-recipient={r.address}
            className={`flex items-center gap-2.5 rounded-[14px] bg-white p-3 text-left ${on ? "border-[1.5px] border-brand-500" : "border border-line"}`}>
            <span className={`h-3.5 w-3.5 rounded-full ${on ? "bg-brand-600 ring-4 ring-brand-100" : "border-2 border-line"}`} />
            <span className="flex-1"><span className="block text-[13px] font-medium">{r.name}</span><span className="font-mono text-[11px] text-faint">{shortAddr(r.address)}</span></span>
            <RIcon className={`h-4 w-4 ${on ? "text-brand-600" : "text-faint"}`} />
          </button>
        );
      })}
      <div className="rounded-[14px] bg-white px-3.5 py-1">
        <KV rows={[["Boxes", batch.quantity], ["Serials on-chain", `${batch.serialCount} / ${batch.quantity}`], ["Expires", fmtDate(batch.expiryDate)], ["After sending", target ? `${target.name} must accept` : "—"]]} />
      </div>
      <Eyebrow>Checked by the smart contract</Eyebrow>
      <CheckRow>You currently hold this batch</CheckRow>
      <CheckRow>Recipient is an approved {recipientLabel}</CheckRow>
      <CheckRow>Batch is not recalled or expired</CheckRow>
      <CheckRow>No other transfer is pending</CheckRow>
      <div className="mt-auto flex gap-2.5 pt-2">{recallBtn}<Button variant="dark" className="min-w-0 flex-1" disabled={!target} onClick={() => setConfirm(true)}><span className="truncate">Send to {target?.name?.replace(/\s*\(.*\)/, "").split(",")[0] || "…"}</span></Button></div>
    </>;
  } else {
    const why = batch.recalled ? ["This batch is recalled", `Reason: ${batch.recallReason}. It can no longer move or be sold.`, "red"]
      : isPending(batch) ? ["In transit", `Waiting for ${names[batch.pendingHolder.toLowerCase()] || shortAddr(batch.pendingHolder)} to accept it.`, "blue"]
      : isExpired(batch, now) ? ["Expired", "Expired batches can't be sent.", "amber"]
      : ["Not in your hands", `Now held by ${names[batch.currentHolder.toLowerCase()] || shortAddr(batch.currentHolder)}.`, "slate"];
    body = <>
      <div className="rounded-[14px] bg-white p-4"><Badge tone={why[2]}>{why[0]}</Badge><p className="mt-2 text-[13px] text-muted">{why[1]}</p></div>
      <div className="mt-auto flex gap-2.5 pt-2">{recallBtn}</div>
    </>;
  }

  return (
    <Panel>
      <PanelHeader icon={Send} title="Send batch" caption={caption} />
      {body}
      <TxMessage tx={tx} />
      <Modal open={confirm} onClose={() => setConfirm(false)} tag="Transfer · step 1 of 2" title={`Send batch to ${target?.name}?`}
        description={`${batch.productName}, lot ${batch.lotNumber}, will be marked as in transit. It moves to ${target?.name} only after they accept it with their own signature.`}
        footer={<><Button variant="danger" onClick={() => setConfirm(false)}>Cancel</Button><div className="flex-1" />
          <Button variant="dark" busy={tx.busy} onClick={async () => { setConfirm(false); await tx.run("Send batch", () => contract.sendBatch(batch.id, target.address)); }}>Confirm &amp; sign</Button></>}>
        <div className="flex items-center gap-3">
          <div className="flex-1 rounded-[18px] bg-surf p-4"><Eyebrow><Factory className="mr-1 inline h-3.5 w-3.5" />Now held by</Eyebrow><p className="mt-1.5 text-xl tracking-tight">{names[account?.toLowerCase()]}</p></div>
          <span className="rounded-full border border-line p-2"><ArrowRight className="h-4 w-4" /></span>
          <div className="flex-1 rounded-[18px] border-[1.5px] border-brand-500 bg-brand-50 p-4"><Eyebrow className="!text-brand-600"><RIcon className="mr-1 inline h-3.5 w-3.5" />Will go to</Eyebrow><p className="mt-1.5 text-xl tracking-tight">{target?.name}</p></div>
        </div>
        <KV rows={[["Boxes", `${batch.quantity} · all serials on-chain`], ["Expires", fmtDate(batch.expiryDate)], ["Recipient checked", `${recipientLabel} role ✓`], ["Network fee", "paid by local test account"]]} />
        <AuditNote>Recorded on-chain with your address, the time and the recipient. It can’t be edited later.</AuditNote>
      </Modal>
      <RecallModal open={recallOpen} onClose={() => setRecallOpen(false)} batch={batch} tx={tx} />
    </Panel>
  );
}

export function RecallModal({ open, onClose, batch, tx }) {
  const { contract } = useWallet();
  const [reason, setReason] = useState("");
  return (
    <Modal open={open} onClose={onClose} tag="Recall" title={`Recall ${batch.productName}?`}
      description={`Every box of lot ${batch.lotNumber} will show “Recalled: do not use” when scanned, everywhere, immediately. This can't be undone.`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><div className="flex-1" />
        <Button className="!bg-danger-500 hover:!bg-danger-700" disabled={!reason.trim()} busy={tx.busy}
          onClick={async () => { onClose(); await tx.run("Recall batch", () => contract.recallBatch(batch.id, reason.trim())); setReason(""); }}>Recall batch</Button></>}>
      <Field label="Reason (shown to patients)"><input className={inputCls} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Quality defect found in lab tests" /></Field>
      <AuditNote>The recall is signed by your address and visible in the batch history.</AuditNote>
    </Modal>
  );
}

const Panel = ({ children }) => <section className="flex min-h-[520px] flex-col gap-3.5 rounded-3xl border border-brand-100 bg-brand-50 p-5">{children}</section>;
