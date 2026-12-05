import { Factory, Boxes, Send, CheckCircle2, ShoppingBag, Undo2, UserPlus, UserMinus } from "lucide-react";
import { hm, useData } from "../lib/data";
import { fmtDate } from "../lib/chain";
import { Actor } from "./ui";

const META = {
  BatchRegistered: [Factory, "text-brand-600"], SerialsAdded: [Boxes, "text-brand-600"], BatchSent: [Send, "text-info-500"],
  BatchAccepted: [CheckCircle2, "text-brand-600"], BoxSold: [ShoppingBag, "text-brand-600"], BatchRecalled: [Undo2, "text-danger-500"],
  ActorApproved: [UserPlus, "text-brand-600"], ActorRevoked: [UserMinus, "text-danger-500"],
};

// One sentence per on-chain event, in plain words.
export function describe(e, names, batches = []) {
  const A = a => <Actor address={a} names={names} className="font-medium" />;
  const b = batches.find(x => x.id === e.args.batchId);
  const what = b ? `${b.productName} ${b.lotNumber}` : "a batch";
  switch (e.name) {
    case "BatchRegistered": return [<>{A(e.args.manufacturer)} registered {e.args.productName} {e.args.lotNumber}</>, "New batch"];
    case "SerialsAdded": return [<>{Number(e.args.count)} box serial numbers recorded</>, what];
    case "BatchSent": return [<>{A(e.args.from)} sent {what} to {A(e.args.to)}</>, "Waiting for acceptance"];
    case "BatchAccepted": return [<>{A(e.args.to)} confirmed receipt of {what}</>, `from ${names[e.args.from.toLowerCase()] || "previous holder"}`];
    case "BoxSold": return [<>{A(e.args.pharmacy)} sold a box of {what}</>, `serial hash ${e.args.serialHash.slice(0, 10)}…`];
    case "BatchRecalled": return [<span className="text-danger-500">{A(e.args.by)} recalled {what}</span>, `“${e.args.reason}”`];
    case "ActorApproved": return [<>{e.args.name} approved</>, "New actor"];
    case "ActorRevoked": return [<>{A(e.args.account)} revoked</>, "Actor removed"];
    default: return [e.name, ""];
  }
}

export function ActivityList({ events, names, batches, limit, compact }) {
  const list = [...events].reverse().slice(0, limit);
  if (!list.length) return <p className="text-[13px] text-faint">No activity yet.</p>;
  return (
    <ul className={compact ? "space-y-3" : "space-y-4"}>
      {list.map(e => {
        const [Icon, color] = META[e.name] || [CheckCircle2, "text-brand-600"];
        const [title, sub] = describe(e, names, batches);
        return (
          <li key={e.tx + e.index} className="flex items-center gap-3">
            <span className={`rounded-full bg-white p-[7px] ${color}`}><Icon className="h-3.5 w-3.5" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-ink">{title}</p>
              <p className="truncate text-[11.5px] text-faint">{sub}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-ink">{hm(e.time)}</p>
              <p className="font-mono text-[10.5px] text-faint">{e.tx.slice(0, 6)}…{e.tx.slice(-4)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Vertical timeline for one batch (batch page, verify page)
export function Timeline({ events, names, batches }) {
  const { loading } = useData();
  if (!events.length) return <p className="text-[13px] text-faint">{loading ? "Loading the history from the blockchain…" : "No events."}</p>;
  return (
    <ol className="space-y-3">
      {events.map(e => {
        const [Icon, color] = META[e.name] || [CheckCircle2, "text-brand-600"];
        const [title, sub] = describe(e, names, batches);
        const red = e.name === "BatchRecalled";
        return (
          <li key={e.tx + e.index} className="flex items-center gap-2.5">
            <span className={`rounded-full p-1.5 ${red ? "bg-danger-50" : "bg-white"} ${color}`}><Icon className="h-[13px] w-[13px]" /></span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-ink">{title}</p>
              <p className="text-[11px] text-faint">{fmtDate(e.time)} · {hm(e.time)} · {sub}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
