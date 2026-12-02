import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, ShieldX, XCircle, AlertTriangle, Ban, Clock, Pill, Check } from "lucide-react";
import products from "../../../data/products.json";
import { useWallet, useTx } from "../lib/wallet";
import { useData, journey, soldCount, daysLeft } from "../lib/data";
import { STATUS, fmtDate, getReadContract, serialHashOf } from "../lib/chain";
import { PageHeader } from "../components/Layout";
import { Badge, Button, Eyebrow, TxMessage, inputCls, Empty } from "../components/ui";
import Scanner, { parseCode } from "../components/Scanner";
import Incoming from "../components/Incoming";

const VERDICT = {
  Genuine: [ShieldCheck, "bg-brand-600", "Genuine — ready to sell", "Registered by its manufacturer and received through approved hands"],
  Sold: [AlertTriangle, "bg-warn-500", "Already sold — likely a copy", "This code was already sold. Don't sell this box; keep it aside."],
  Unknown: [XCircle, "bg-danger-500", "Unknown box — possible counterfeit", "This code was never registered by an approved manufacturer."],
  Recalled: [Ban, "bg-danger-700", "Recalled — do not sell", "The manufacturer recalled this batch."],
  Expired: [Clock, "bg-amberx-500", "Expired — do not sell", "This batch is past its expiry date."],
};

export default function Pharmacy() {
  const { account, contract, roles } = useWallet();
  const { batches, events, names, now, block } = useData();
  const held = useMemo(() => batches.filter(b => b.currentHolder === account), [batches, account]);
  const [code, setCode] = useState({ batchId: "", serial: "" });
  const [status, setStatus] = useState(null);
  const tx = useTx();
  const testTx = useTx();

  const check = useCallback(async c => {
    if (!c.batchId || !c.serial) return setStatus(null);
    const [s] = await getReadContract().verify(serialHashOf(c.batchId, c.serial));
    setStatus(STATUS[Number(s)]);
  }, []);
  useEffect(() => { check(code); }, [code, check, block]);
  useEffect(() => { if (!code.batchId && held[0]) setCode(c => ({ ...c, batchId: held.find(b => !b.recalled)?.id || held[0].id })); }, [held, code.batchId]);

  const clearTx = tx.clear;
  const onScan = useCallback(c => { clearTx(); setCode(c); }, [clearTx]);
  const batch = batches.find(b => b.id === code.batchId);
  const product = batch && products.find(p => p.code === batch.productCode);
  const sell = () => tx.run("Mark as sold", () => contract.markSold(serialHashOf(code.batchId, code.serial)));
  const forbidden = () => testTx.run("Register a batch as a pharmacy",
    () => contract.registerBatch("FAKE-001", "PARA-1000-TAB", "Doliprane 1000 mg", 1700000000, 1900000000, 10));

  const v = status && VERDICT[status];
  const VIcon = v ? v[0] : null;
  const mineAtCounter = batch && batch.currentHolder === account;

  return (
    <div>
      <PageHeader eyebrow={`${roles?.name || "Pharmacy"} / Counter`} title="Counter" />
      <div className="grid gap-5 xl:grid-cols-[360px_1fr_330px]">
        {/* Scan */}
        <section className="flex flex-col gap-3.5 rounded-3xl bg-surf p-5">
          <div><p className="text-[15px] font-medium">Scan a box</p><p className="text-[11.5px] text-faint">Point the camera at the QR on the box</p></div>
          <Scanner onResult={onScan} />
          <Eyebrow>or type it</Eyebrow>
          <select className={inputCls} value={code.batchId} onChange={e => { tx.clear(); setCode({ ...code, batchId: e.target.value }); }} aria-label="Batch">
            <option value="">Choose a batch in stock…</option>
            {held.map(b => <option key={b.id} value={b.id}>{b.productName} · Lot {b.lotNumber}</option>)}
          </select>
          <input className={`${inputCls} font-medium ${code.serial ? "border-brand-500" : ""}`} placeholder="Serial, e.g. BX-0007" value={code.serial} aria-label="Serial"
            onChange={e => { tx.clear(); const p = parseCode(e.target.value); setCode(p || { ...code, serial: e.target.value.trim() }); }} />
        </section>

        {/* Result */}
        <section className="flex flex-col overflow-hidden md:min-h-[420px] rounded-3xl border border-line bg-white">
          {v ? (
            <div className={`flex items-center gap-3.5 px-[22px] py-[18px] text-white ${v[1]}`}>
              <span className="rounded-full bg-white/20 p-2"><VIcon className="h-[22px] w-[22px]" /></span>
              <div className="min-w-0 flex-1"><p className="text-[22px] font-normal tracking-tight">{v[2]}</p><p className="truncate text-xs text-white/80">{v[3]}</p></div>
              <span className="text-xs font-semibold tracking-[0.04em]">{code.serial}</span>
            </div>
          ) : (
            <div className="flex items-center gap-3.5 bg-surf px-[22px] py-[18px]"><span className="rounded-full bg-white p-2"><ShieldCheck className="h-[22px] w-[22px] text-faint" /></span>
              <div><p className="text-[22px] font-normal tracking-tight text-ink">Waiting for a box</p><p className="text-xs text-faint">Scan the QR or type the serial on the left</p></div></div>
          )}
          {batch && status && status !== "Unknown" ? (
            <div className="flex flex-1 flex-col gap-[18px] p-[22px]">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-brand-50 p-2.5 text-brand-600"><Pill className="h-5 w-5" /></span>
                <div><p className="text-lg font-medium tracking-tight">{batch.productName}</p>
                  <p className="text-xs text-faint">{product ? `${product.inn} · ${product.form} · ${product.pack} · ` : ""}Lot {batch.lotNumber}</p></div>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[["Manufacturer", names[batch.manufacturer.toLowerCase()]], ["Manufactured", fmtDate(batch.mfgDate)], ["Expires", fmtDate(batch.expiryDate)],
                  ["Box status", status === "Genuine" ? "Not sold yet" : status, status === "Genuine" ? "text-brand-600" : "text-danger-500"]].map(([a, b, c]) => (
                  <div key={a} className="rounded-[14px] bg-surf px-3.5 py-3"><Eyebrow>{a}</Eyebrow><p className={`mt-1 truncate text-[13.5px] font-medium ${c || ""}`}>{b}</p></div>))}
              </div>
              <Eyebrow>Journey of this box</Eyebrow>
              <div className="flex items-center">
                {journey(batch, events, names).slice(0, 3).filter(s => s.state === "done" || s.state === "now").map((s, i, arr) => (
                  <div key={s.key} className="flex flex-1 items-center gap-2">
                    <span className="rounded-full bg-brand-100 p-1 text-brand-600"><Check className="h-[11px] w-[11px]" strokeWidth={3} /></span>
                    <div className="min-w-0"><p className="truncate text-[12.5px] font-medium">{s.state === "now" && s.key === "pharmacy" && batch.currentHolder === account ? "You" : s.name}</p><p className="text-[11px] text-faint">{s.sub}</p></div>
                    {i < arr.length - 1 && <span className="mx-2 h-0.5 flex-1 bg-line" />}
                  </div>))}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2.5">
                <p className="min-w-[200px] flex-1 text-xs text-muted">{status === "Genuine" ? `Selling records ${code.serial} as sold. Any later scan of a copy will show “Already sold”.` : "This box can't be sold."}</p>
                <Link to={`/batch/${batch.id}`}><Button variant="outline">View history</Button></Link>
                <Button variant="dark" onClick={sell} busy={tx.busy} disabled={!mineAtCounter || status !== "Genuine"}>Mark as sold</Button>
              </div>
              <TxMessage tx={tx} className="!mt-0" />
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-center gap-3 p-[22px]">
              {status === "Unknown" ? <p className="text-sm text-muted">Keep this box aside and report it to the regulator. Its code isn't in any approved manufacturer's batch.</p>
                : <Empty>The result of each scan appears here.</Empty>}
              <TxMessage tx={tx} className="!mt-0" />
            </div>
          )}
        </section>

        {/* Right column */}
        <div className="flex flex-col gap-5">
          <Incoming />
          <section className="flex flex-col gap-2.5 rounded-3xl bg-surf p-[18px]">
            <div className="flex items-center gap-2"><ShieldX className="h-4 w-4 text-danger-500" /><p className="text-sm font-semibold">Access-control test</p></div>
            <p className="text-xs text-muted">For the demo: a pharmacy tries to register a batch. The UI would never offer this — the call is sent anyway, and the contract must refuse it.</p>
            <Button variant="outline" className="self-start" onClick={forbidden} busy={testTx.busy}>Try to register a fake batch</Button>
            <TxMessage tx={testTx} className="!mt-0" />
          </section>
        </div>
      </div>

      {/* Stock */}
      <section className="mt-5 rounded-3xl bg-surf p-[22px]">
        <p className="text-[15px] font-medium">In stock</p>
        <p className="text-[11.5px] text-faint">Batches you currently hold · sold boxes come from on-chain sales</p>
        <div className="mt-3 grid grid-cols-[1.4fr_1fr_.8fr] md:grid-cols-[1.6fr_.6fr_.7fr_1.4fr_.7fr] gap-3 px-3.5 text-[10.5px] font-medium uppercase tracking-eyebrow text-faint"><span>Medicine</span><span className="hidden md:block">Lot</span><span className="hidden md:block">Expires</span><span>Sold</span><span>Status</span></div>
        <div className="mt-2 space-y-2">
          {held.length === 0 && <Empty>No batch in stock. Accept a delivery first.</Empty>}
          {held.map(b => {
            const sold = soldCount(events, b.id); const pct = b.serialCount ? Math.round((sold / b.serialCount) * 100) : 0;
            const st = b.recalled ? ["Recalled", "red"] : daysLeft(b, now) < 0 ? ["Expired", "amber"] : daysLeft(b, now) < 90 ? ["Expires soon", "amber"] : ["Active", "green"];
            return (
              <button key={b.id} onClick={() => setCode({ batchId: b.id, serial: "" })}
                className="grid w-full grid-cols-[1.4fr_1fr_.8fr] md:grid-cols-[1.6fr_.6fr_.7fr_1.4fr_.7fr] items-center gap-3 rounded-[14px] bg-white px-3.5 py-[11px] text-left text-[12.5px]">
                <span className="flex items-center gap-2.5 font-medium"><span className="rounded-lg bg-brand-600 p-[5px] text-white"><Pill className="h-3 w-3" /></span>{b.productName}</span>
                <span className="hidden text-muted md:block">{b.lotNumber}</span><span className="hidden text-muted md:block">{fmtDate(b.expiryDate)}</span>
                <span className="flex items-center gap-2.5"><span className="h-1.5 w-full max-w-[200px] rounded bg-surf"><span className="block h-1.5 rounded bg-brand-500" style={{ width: `${pct}%` }} /></span><span className="whitespace-nowrap font-medium">{sold} / {b.serialCount}</span></span>
                <span><Badge tone={st[1]}>{st[0]}</Badge></span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
