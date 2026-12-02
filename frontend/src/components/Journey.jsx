import { ArrowRight, Check, Factory, Truck, Store, Users, Clock } from "lucide-react";
import { Badge, Eyebrow } from "./ui";

const ICONS = { manufacturer: Factory, distributor: Truck, pharmacy: Store, patients: Users };

// "Where this batch has been": four numbered steps, current holder highlighted.
export default function Journey({ steps }) {
  return (
    <div className="grid grid-cols-2 gap-2 md:flex md:items-stretch">
      {steps.map((s, i) => {
        const Icon = ICONS[s.key];
        const now = s.state === "now";
        const todo = s.state === "todo";
        return (
          <div key={s.key} className="flex min-w-0 flex-1 items-center gap-2">
            <div className={`flex-1 rounded-[18px] bg-white p-4 ${now ? "border-[1.5px] border-brand-500" : "border border-line"} ${todo ? "opacity-60" : ""}`}>
              <div className="flex items-center justify-between">
                <span className={`rounded-[10px] p-[7px] ${now ? "bg-brand-600 text-white" : "bg-surf text-ink"}`}><Icon className="h-4 w-4" /></span>
                {now && <Badge tone="green">Holds it now</Badge>}
                {s.state === "done" && <span className="rounded-full bg-brand-100 p-[3px] text-brand-600"><Check className="h-[11px] w-[11px]" strokeWidth={3} /></span>}
                {s.state === "waiting" && <Badge tone="blue"><Clock className="mr-1 h-3 w-3" />Waiting</Badge>}
              </div>
              <Eyebrow className="mt-2.5 truncate">{i + 1} · {s.role}</Eyebrow>
              <p className="mt-1 truncate text-[14.5px] font-medium text-ink">{s.name}</p>
              <p className="mt-0.5 truncate text-xs text-muted">{s.sub}</p>
            </div>
            {i < steps.length - 1 && <ArrowRight className="hidden h-4 w-4 shrink-0 text-faint md:block" />}
          </div>
        );
      })}
    </div>
  );
}

export function Facts({ items }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
      {items.map(([label, value, color]) => (
        <div key={label} className="rounded-[14px] bg-white px-3.5 py-3">
          <Eyebrow>{label}</Eyebrow>
          <p className={`mt-1 text-xl font-normal tracking-tight ${color || "text-ink"}`}>{value}</p>
        </div>
      ))}
    </div>
  );
}
