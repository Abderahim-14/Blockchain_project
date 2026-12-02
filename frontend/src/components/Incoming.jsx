import { Link } from "react-router-dom";
import { Truck } from "lucide-react";
import { useWallet, useTx } from "../lib/wallet";
import { useData, isPending, ago } from "../lib/data";
import { fmtDate, shortAddr } from "../lib/chain";
import { Button, PanelHeader, TxMessage } from "./ui";

// Batches sent to the connected account, waiting for its signature (green "agent" card).
export default function Incoming({ title = "Incoming deliveries" }) {
  const { account, contract } = useWallet();
  const { batches, events, names, now } = useData();
  const tx = useTx();
  const list = batches.filter(b => isPending(b) && b.pendingHolder === account);
  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-brand-100 bg-brand-50 p-[18px]">
      <PanelHeader icon={Truck} title={title} caption={list.length ? `${list.length} batch${list.length > 1 ? "es" : ""} waiting for you` : "Nothing waiting"} />
      {list.length === 0 && <p className="rounded-2xl bg-white px-4 py-5 text-center text-[13px] text-faint">No delivery is waiting for your signature.</p>}
      {list.map((b, i) => {
        const sent = [...events].reverse().find(e => e.name === "BatchSent" && e.args.batchId === b.id);
        return (
          <div key={b.id} className="space-y-2.5 rounded-2xl bg-white p-3.5" data-incoming={b.lotNumber}>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-brand-600 px-[7px] py-0.5 text-[10.5px] font-semibold text-white">0{i + 1}</span>
              <span className="text-[13px] font-semibold">{b.productName} · {b.lotNumber}</span>
            </div>
            <p className="text-xs text-muted">Sent by {names[b.currentHolder.toLowerCase()] || shortAddr(b.currentHolder)} {sent ? ago(sent.time, now) : ""} · {b.quantity} boxes · expires {fmtDate(b.expiryDate)}</p>
            <div className="flex items-center gap-2">
              <Button variant="dark" busy={tx.busy} onClick={() => tx.run("Accept batch", () => contract.acceptBatch(b.id))}>Accept</Button>
              <Link to={`/batch/${b.id}`}><Button variant="outline">Review</Button></Link>
            </div>
          </div>
        );
      })}
      <TxMessage tx={tx} className="!mt-0" />
    </section>
  );
}
