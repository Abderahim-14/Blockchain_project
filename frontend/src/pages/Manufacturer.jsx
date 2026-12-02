import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Lock, Printer } from "lucide-react";
import products from "../../../data/products.json";
import { useWallet, useTx } from "../lib/wallet";
import { useData, isPending } from "../lib/data";
import { ROLES, batchIdOf, randomSerials, saveSerials, serialHashOf, loadSerials, fmtDate } from "../lib/chain";
import { PageHeader } from "../components/Layout";
import { Badge, Button, Field, TxMessage, inputCls, Empty } from "../components/ui";
import { BatchQueue, SendPanel } from "../components/Queue";
import QRLabel from "../components/QRLabel";

const today = () => new Date().toISOString().slice(0, 10);
const plusYears = n => { const d = new Date(); d.setFullYear(d.getFullYear() + n); return d.toISOString().slice(0, 10); };
const toUnix = s => Math.floor(new Date(s + "T00:00:00").getTime() / 1000);
const CHUNK = 100;

export default function Manufacturer() {
  const { account, roles } = useWallet();
  const { batches, actors } = useData();
  const mine = useMemo(() => batches.filter(b => b.manufacturer === account), [batches, account]);
  const [selected, setSelected] = useState(null);
  useEffect(() => { if (!selected && mine.length) setSelected((mine.find(b => b.currentHolder === account && !isPending(b) && !b.recalled) || mine[0]).id); }, [mine, selected, account]);
  const batch = mine.find(b => b.id === selected);
  const distributors = actors.filter(a => a.role === ROLES.DISTRIBUTOR);
  const ready = mine.filter(b => b.currentHolder === account && !isPending(b) && !b.recalled).length;

  return (
    <div>
      <PageHeader eyebrow={`${roles?.name || "Manufacturer"} / Batches`} title="Batches"
        action={<a href="#register"><Button><Plus className="h-4 w-4" /> New batch</Button></a>} />
      <div className="grid gap-5 xl:grid-cols-[340px_1fr_340px]">
        <BatchQueue batches={mine} selected={selected} onSelect={setSelected} title="Batch queue"
          subtitle={`${mine.length} batches · ${ready} ready to send`}
          filters={[["All", () => true], ["At factory", b => b.currentHolder === account && !isPending(b) && !b.recalled], ["In transit", b => isPending(b) && !b.recalled], ["Recalled", b => b.recalled]]} />
        <div className="flex min-w-0 flex-col gap-4">
          <RegisterForm onRegistered={setSelected} />
          <Labels batch={batch} />
        </div>
        <SendPanel batch={batch} recipients={distributors} recipientLabel="distributor" />
      </div>
    </div>
  );
}

function RegisterForm({ onRegistered }) {
  const { contract, account } = useWallet();
  const tx = useTx();
  const blank = { product: products[0].code, lot: "", mfg: today(), exp: plusYears(2), qty: 20 };
  const [form, setForm] = useState(blank);
  const [step, setStep] = useState(1);
  const product = products.find(p => p.code === form.product);
  const valid = form.lot.trim() && form.qty > 0 && form.qty <= 500 && form.exp > form.mfg;

  async function register() {
    const lot = form.lot.trim().toUpperCase();
    const qty = Number(form.qty);
    const id = batchIdOf(account, lot);
    setStep(1);
    const ok = await tx.run("Register batch", () => contract.registerBatch(lot, product.code, product.name, toUnix(form.mfg), toUnix(form.exp), qty));
    if (!ok) return;
    // Plaintext serials stay off-chain (printed on the boxes); only hashes go on-chain.
    const serials = randomSerials(`${lot.slice(0, 2)}-`, qty);
    saveSerials(id, { batchId: id, lot, name: product.name, serials });
    const hashes = serials.map(s => serialHashOf(id, s));
    setStep(2);
    for (let i = 0; i < hashes.length; i += CHUNK) {
      const part = hashes.slice(i, i + CHUNK);
      if (!(await tx.run(`Upload serials ${i + 1}–${i + part.length}`, () => contract.addSerials(id, part)))) return;
    }
    setForm(blank); setStep(1);
    onRegistered?.(id);
  }

  return (
    <section id="register" className="space-y-4 rounded-3xl bg-surf p-6">
      <div className="flex items-start justify-between">
        <div><h2 className="text-xl font-normal tracking-tight">Register a new batch</h2><p className="mt-1 text-xs text-faint">Two signed transactions: the batch, then one hash per box.</p></div>
        <Badge tone="white">Step {step} of 2</Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <Field label="Medicine">
          <select className={inputCls} value={form.product} onChange={e => setForm({ ...form, product: e.target.value })}>
            {products.map(p => <option key={p.code} value={p.code}>{p.name} · {p.form} · {p.pack}</option>)}
          </select>
        </Field>
        <Field label="Lot number"><input className={`${inputCls} uppercase placeholder:normal-case`} maxLength={20} placeholder="e.g. I2612C" value={form.lot} onChange={e => setForm({ ...form, lot: e.target.value })} /></Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Manufactured"><input type="date" className={inputCls} value={form.mfg} onChange={e => setForm({ ...form, mfg: e.target.value })} /></Field>
        <Field label="Expires"><input type="date" className={inputCls} value={form.exp} onChange={e => setForm({ ...form, exp: e.target.value })} /></Field>
        <Field label="Number of boxes"><input type="number" min={1} max={500} className={inputCls} value={form.qty} onChange={e => setForm({ ...form, qty: e.target.value })} /></Field>
      </div>
      <div className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-xs text-muted">
        <Lock className="h-[15px] w-[15px] shrink-0 text-brand-600" />Serial numbers stay off-chain and are printed on the boxes. Only keccak256(batchId, serial) is stored.
      </div>
      <div className="flex items-center gap-2.5">
        <span className="flex-1 text-[11.5px] text-faint">Gas paid by the local test account · no real money</span>
        <Button variant="outline" onClick={() => { setForm(blank); tx.clear(); }}>Reset</Button>
        <Button onClick={register} disabled={!valid} busy={tx.busy}>Register batch</Button>
      </div>
      <TxMessage tx={tx} className="!mt-0" />
    </section>
  );
}

function Labels({ batch }) {
  const [data, setData] = useState(null);
  useEffect(() => { setData(null); if (batch) loadSerials(batch.id).then(setData); }, [batch?.id, batch?.serialCount]);
  if (!batch) return null;
  const shown = data?.serials.slice(0, 8) || [];
  return (
    <section className="space-y-3.5 rounded-3xl bg-surf p-6">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-medium">QR labels · {batch.productName} {batch.lotNumber}</h2>
          <p className="mt-0.5 text-[11.5px] text-faint">One label per box · scanning it opens the public verify page{data ? ` · showing ${shown.length} of ${data.serials.length}` : ""}</p>
        </div>
        {data && <Link to={`/labels/${batch.id}`}><Button variant="dark"><Printer className="h-4 w-4" /> Print {data.serials.length} labels</Button></Link>}
      </div>
      {data ? (
        <div className="flex flex-wrap gap-2.5">{shown.map(s => <QRLabel key={s} batchId={batch.id} serial={s} expiry={fmtDate(batch.expiryDate).slice(3)} />)}</div>
      ) : <Empty>Serial numbers of this batch are only on the computer that registered it.</Empty>}
    </section>
  );
}
