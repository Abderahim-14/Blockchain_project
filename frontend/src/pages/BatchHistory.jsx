import { useParams, Link } from "react-router-dom";
import { Printer, ArrowLeft } from "lucide-react";
import { useData, eventsOf } from "../lib/data";
import { PageHeader } from "../components/Layout";
import BatchSummary from "../components/BatchSummary";
import { Timeline } from "../components/Activity";
import { Button, Card } from "../components/ui";

export default function BatchHistory() {
  const { id } = useParams();
  const { batches, events, names, now, loading } = useData();
  const batch = batches.find(b => b.id === id);
  if (!batch) return <p className="py-20 text-center text-muted">{loading ? "Loading…" : "This batch doesn't exist."}</p>;
  const sentence = batch.recalled ? `Recalled — ${batch.recallReason}.` : "Every step below was signed by the actor who did it and can't be edited.";
  return (
    <div>
      <PageHeader eyebrow={`Batches / ${batch.lotNumber}`} title={`Batch ${batch.lotNumber}`}
        action={<Link to={`/labels/${id}`}><Button variant="outline"><Printer className="h-4 w-4" /> Labels</Button></Link>} />
      <button onClick={() => history.back()} className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Back</button>
      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
        <BatchSummary batch={batch} events={events} names={names} now={now} sentence={sentence} alert={batch.recalled} eyebrow={batch.recalled ? "Recalled batch" : "Batch"} link={false} />
        <Card title="Full history" subtitle="Rebuilt from on-chain events · nobody can edit it">
          <Timeline events={eventsOf(events, id)} names={names} batches={batches} />
          <p className="mt-4 break-all font-mono text-[10.5px] text-faint">Batch ID {id}</p>
        </Card>
      </div>
    </div>
  );
}
