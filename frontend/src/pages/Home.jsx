import { Link } from "react-router-dom";
import { ScanLine, ShieldCheck, Landmark, Factory, Truck, Store, CheckCircle2, XCircle, AlertTriangle, Ban } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { Eyebrow } from "../components/ui";

const steps = [
  [Landmark, "Regulator", "Approves which companies may make, move and sell medicines."],
  [Factory, "Manufacturer", "Registers each batch and the serial number of every box."],
  [Truck, "Distributor", "Accepts batches and forwards them to pharmacies."],
  [Store, "Pharmacy", "Confirms receipt and marks each box as sold."],
];
const results = [
  [CheckCircle2, "Genuine", "bg-brand-600"], [XCircle, "Unknown: counterfeit", "bg-danger-500"],
  [AlertTriangle, "Already sold: a copy", "bg-warn-500"], [Ban, "Recalled", "bg-danger-700"],
];

export default function Home() {
  const { roles, connect, account } = useWallet();
  const dash = roles?.regulator ? "/regulator" : roles?.manufacturer ? "/manufacturer" : roles?.distributor ? "/distributor" : roles?.pharmacy ? "/pharmacy" : null;
  return (
    <div className="space-y-8 py-4">
      <section className="grid items-center gap-8 lg:grid-cols-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-600"><ShieldCheck className="h-3.5 w-3.5" /> Blockchain-verified medicines</span>
          <h1 className="mt-4 text-5xl font-normal leading-[1.05] tracking-tightest text-ink md:text-6xl">Is your medicine genuine?</h1>
          <p className="mt-4 max-w-lg text-[15px] text-muted">Scan the QR code on the box. PharmaChain checks it against a shared, tamper-proof record kept by the regulator, the manufacturer, the distributor and your pharmacy.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/scan" className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-5 py-3 text-sm font-medium text-white hover:bg-brand-700"><ScanLine className="h-4 w-4" /> Verify a box</Link>
            {dash ? <Link to={dash} className="inline-flex items-center rounded-full border border-line px-5 py-3 text-sm font-medium hover:bg-surf">Open my dashboard</Link>
              : !account && <button onClick={connect} className="inline-flex items-center rounded-full border border-line px-5 py-3 text-sm font-medium hover:bg-surf">I'm an approved actor</button>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {results.map(([I, t, bg]) => (
            <div key={t} className={`rounded-3xl p-5 text-white ${bg}`}><I className="h-7 w-7" strokeWidth={1.75} /><p className="mt-6 text-lg font-normal tracking-tight">{t}</p></div>
          ))}
        </div>
      </section>
      <section>
        <p className="text-[15px] font-medium">How a box gets to you</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([I, t, d], i) => (
            <div key={t} className="rounded-3xl bg-surf p-5">
              <div className="flex items-center justify-between"><span className="rounded-[10px] bg-white p-2"><I className="h-4 w-4" /></span><Eyebrow>Step {i + 1}</Eyebrow></div>
              <p className="mt-3 text-[15px] font-medium">{t}</p><p className="mt-1 text-[13px] text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
