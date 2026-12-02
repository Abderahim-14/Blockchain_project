import { useEffect, useMemo, useState } from "react";
import { Store } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { useData, isPending } from "../lib/data";
import { ROLES } from "../lib/chain";
import { PageHeader } from "../components/Layout";
import { BatchQueue, SendPanel } from "../components/Queue";
import Incoming from "../components/Incoming";
import { Card } from "../components/ui";
import { ActivityList } from "../components/Activity";

export default function Distributor() {
  const { account, roles } = useWallet();
  const { batches, actors, events, names } = useData();
  const held = useMemo(() => batches.filter(b => b.currentHolder === account), [batches, account]);
  const [selected, setSelected] = useState(null);
  useEffect(() => { if (!selected && held.length) setSelected((held.find(b => !isPending(b) && !b.recalled) || held[0]).id); }, [held, selected]);
  const pharmacies = actors.filter(a => a.role === ROLES.PHARMACY);
  const mineEvents = events.filter(e => [e.args?.from, e.args?.to].includes(account));

  return (
    <div>
      <PageHeader eyebrow={`${roles?.name || "Distributor"} / Warehouse`} title="Warehouse" />
      <div className="grid gap-5 xl:grid-cols-[340px_1fr_340px]">
        <BatchQueue batches={held} selected={selected} onSelect={setSelected} title="In my warehouse"
          subtitle={`${held.length} batches you hold`}
          filters={[["All", () => true], ["Ready", b => !isPending(b) && !b.recalled], ["Sent", b => isPending(b)], ["Recalled", b => b.recalled]]} />
        <div className="flex min-w-0 flex-col gap-4">
          <Incoming title="Incoming from manufacturers" />
          <Card title="My recent transfers" subtitle="Batches you received or sent · newest first">
            <ActivityList events={mineEvents} names={names} batches={batches} limit={6} />
          </Card>
        </div>
        <SendPanel batch={held.find(b => b.id === selected)} recipients={pharmacies} recipientLabel="pharmacy" recipientIcon={Store} />
      </div>
    </div>
  );
}
