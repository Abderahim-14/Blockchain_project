import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, XCircle, AlertTriangle, Ban, Clock, ScanLine, Pill, Phone, ShieldAlert, ShoppingBag } from "lucide-react";
import { STATUS, fmtDate, getReadContract, readableError, serialHashOf, toBatch, NETWORK_LABEL } from "../lib/chain";
import { useData, eventsOf, hm } from "../lib/data";
import { Eyebrow } from "../components/ui";
import { Timeline } from "../components/Activity";

const VERDICT = {
  Genuine: [CheckCircle2, "bg-brand-600", "Genuine", "Registered by its manufacturer and delivered through approved hands."],
  Unknown: [XCircle, "bg-danger-500", "Unknown box: possible counterfeit", "This code was never registered by any approved manufacturer. Do not take it."],
  Sold: [AlertTriangle, "bg-warn-500", "Already sold: likely a copy", ""],
  Recalled: [Ban, "bg-danger-700", "Recalled: do not use", "The manufacturer recalled this batch. Return the box to your pharmacy."],
  Expired: [Clock, "bg-amberx-500", "Expired", "This medicine is past its expiry date. Don't take it."],
};

// Public page opened by the QR code. Read-only: no wallet needed. Mobile-first.
export default function Verify() {
  const { batchId, serial: rawSerial } = useParams();
  const serial = decodeURIComponent(rawSerial);
  const { events, names, block } = useData();
  const [st, setSt] = useState({ loading: true });

  useEffect(() => {
    (async () => {
      try {
        const c = getReadContract();
        const hash = serialHashOf(batchId, serial);
        const [s, realBatch] = await c.verify(hash);
        const status = STATUS[Number(s)];
        const batch = status === "Unknown" ? null : { id: realBatch, ...toBatch(await c.getBatch(realBatch)) };
        setSt({ loading: false, status, batch, hash });
      } catch (e) { setSt({ loading: false, error: readableError(e) }); }
    })();
  }, [batchId, serial, block]);

  if (st.loading) return <p className="py-20 text-center text-muted">Checking the blockchain…</p>;
  if (st.error) return <p className="py-20 text-center text-danger-500">{st.error}</p>;
  const { status, batch, hash } = st;
  const ev = batch ? eventsOf(events, batch.id).filter(e => e.name !== "BoxSold" || e.args.serialHash === hash) : [];
  const saleEv = ev.find(e => e.name === "BoxSold");
  const recallEv = ev.find(e => e.name === "BatchRecalled");
  const [Icon, bg, title, text0] = VERDICT[status];
  const text = status === "Sold" && saleEv
    ? `This box was sold on ${fmtDate(saleEv.time)} at ${names[saleEv.args.pharmacy.toLowerCase()] || "a pharmacy"}. If you just bought it sealed, its code was probably copied.` : text0 || "This box was already sold.";
  const facts = !batch ? [] : status === "Sold" && saleEv ? [["Sold", `${fmtDate(saleEv.time).slice(0, 5)} · ${hm(saleEv.time)}`, "text-warn-500"], ["Sold by", (names[saleEv.args.pharmacy.toLowerCase()] || "").replace(/^Pharmacie /, "")], ["Maker", (names[batch.manufacturer.toLowerCase()] || "").split(" ")[0]]]
    : status === "Recalled" && recallEv ? [["Recalled", `${fmtDate(recallEv.time).slice(0, 5)} · ${hm(recallEv.time)}`, "text-danger-700"], ["By", (names[recallEv.args.by.toLowerCase()] || "").split(" ")[0]], ["Expires", fmtDate(batch.expiryDate).slice(3)]]
    : [["Expires", fmtDate(batch.expiryDate), status === "Expired" ? "text-amberx-500" : ""], ["Maker", (names[batch.manufacturer.toLowerCase()] || "").split(" ")[0]], ["Status", status === "Genuine" ? "Not sold" : status, status === "Genuine" ? "text-brand-600" : ""]];

  return (
    <div className="mx-auto flex max-w-[420px] flex-col gap-3.5">
      <section className={`rounded-4xl p-[22px] text-white ${bg}`}>
        <Icon className="h-10 w-10" strokeWidth={1.75} />
        <h1 className="mt-2.5 text-[28px] font-normal leading-tight tracking-tightest">{title}</h1>
        <p className="mt-2 text-[13.5px] text-white/90">{text}</p>
        <span className="mt-3 inline-block rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em]">Serial {serial}</span>
      </section>

      {batch && (
        <section className="space-y-3 rounded-[22px] bg-surf p-4">
          <div className="flex items-center gap-2.5">
            <span className="rounded-[10px] bg-brand-600 p-[7px] text-white"><Pill className="h-4 w-4" /></span>
            <div><p className="text-[15px] font-medium">{batch.productName}</p><p className="text-[11.5px] text-faint">Lot {batch.lotNumber}</p></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {facts.map(([a, b, c]) => <div key={a} className="rounded-xl bg-white px-2.5 py-2"><Eyebrow>{a}</Eyebrow><p className={`mt-0.5 truncate text-xs font-medium ${c || ""}`}>{b}</p></div>)}
          </div>
          {status === "Sold" && <p className="rounded-xl bg-warn-50 px-2.5 py-2 text-[11.5px] font-medium text-warn-500">One genuine code is often copied onto many fake boxes. The first sale is the real one.</p>}
          {status === "Recalled" && <p className="rounded-xl bg-danger-50 px-2.5 py-2 text-[11.5px] font-medium text-danger-700">Reason: {batch.recallReason}</p>}
        </section>
      )}

      {batch ? (
        <section className="rounded-[22px] bg-surf p-4">
          <p className="mb-3 text-sm font-medium">Journey of this box</p>
          <Timeline events={ev.filter(e => e.name !== "SerialsAdded" && e.name !== "BatchSent")} names={names} batches={[batch]} />
        </section>
      ) : (
        <section className="space-y-3 rounded-[22px] bg-surf p-4">
          <p className="text-sm font-medium">What to do now</p>
          {[[Phone, "Tell your pharmacist", "Show them this screen"], [ShieldAlert, "Report it to ANPP", "The regulator can trace the seller"], [ShoppingBag, "Keep the box", "It is evidence"]].map(([I, a, b]) => (
            <div key={a} className="flex items-center gap-2.5"><span className="rounded-full bg-danger-50 p-1.5 text-danger-500"><I className="h-[13px] w-[13px]" /></span>
              <div><p className="text-[12.5px] font-medium text-danger-500">{a}</p><p className="text-[11px] text-faint">{b}</p></div></div>))}
        </section>
      )}

      <Link to="/scan" className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-ink py-3.5 text-sm font-medium text-white"><ScanLine className="h-4 w-4" /> Scan another box</Link>
      <p className="text-center text-[10.5px] text-faint">Verified on the PharmaChain ledger ({NETWORK_LABEL}){block ? ` · block ${block.toLocaleString("en")}` : ""}</p>
    </div>
  );
}
