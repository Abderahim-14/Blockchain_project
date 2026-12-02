import { Link } from "react-router-dom";
import { AlertTriangle, Package } from "lucide-react";
import { fmtDate } from "../lib/chain";
import { batchStatus, journey, soldCount } from "../lib/data";
import { Badge, Button, Eyebrow } from "./ui";
import Journey, { Facts } from "./Journey";

// "Batch that needs your attention" card (overview) and the top of the batch page.
export default function BatchSummary({ batch, events, names, now, eyebrow, sentence, alert, link = true }) {
  const st = batchStatus(batch, now);
  const sold = soldCount(events, batch.id);
  const Icon = alert ? AlertTriangle : Package;
  return (
    <section className="space-y-5 rounded-3xl bg-surf p-6">
      <div className="flex flex-wrap items-start gap-4">
        <span className={`rounded-[14px] p-2.5 ${alert ? "bg-danger-50 text-danger-500" : "bg-brand-50 text-brand-600"}`}><Icon className="h-[22px] w-[22px]" /></span>
        <div className="min-w-0 flex-1 basis-[220px]">
          {eyebrow && <Eyebrow className={alert ? "!text-danger-500" : ""}>{eyebrow}</Eyebrow>}
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-normal tracking-tight text-ink">{batch.productName}</h2>
            <Badge tone="slate">Lot {batch.lotNumber}</Badge>
            <Badge tone={st.tone}>{st.label}</Badge>
          </div>
          {sentence && <p className="mt-1.5 text-[13.5px] text-muted">{sentence}</p>}
        </div>
        {link && <Link to={`/batch/${batch.id}`}><Button variant="outline">Open batch</Button></Link>}
      </div>
      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-medium text-ink">Where this batch has been</p>
          <p className="text-[11.5px] text-faint">Each step is a signed transaction</p>
        </div>
        <Journey steps={journey(batch, events, names)} />
      </div>
      <Facts items={[
        ["Boxes in batch", batch.quantity],
        ["Sold to patients", sold, "text-brand-600"],
        ["Still in stock", batch.serialCount - sold, batch.recalled ? "text-danger-500" : "text-ink"],
        ["Expiry date", fmtDate(batch.expiryDate)],
      ]} />
    </section>
  );
}
