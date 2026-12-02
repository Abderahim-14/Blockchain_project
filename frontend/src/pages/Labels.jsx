import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { loadSerials, fmtDate } from "../lib/chain";
import { useData } from "../lib/data";
import { PageHeader } from "../components/Layout";
import { Button, Empty } from "../components/ui";
import QRLabel from "../components/QRLabel";

// Printable sheet: stick one label on each mock box for the demo.
export default function Labels() {
  const { id } = useParams();
  const { batches } = useData();
  const batch = batches.find(b => b.id === id);
  const [data, setData] = useState(undefined);
  useEffect(() => { loadSerials(id).then(setData); }, [id]);
  return (
    <div>
      <PageHeader eyebrow="Batches / QR labels" title={data ? `QR labels · ${data.name}` : "QR labels"}
        subtitle={data ? `Lot ${data.lot} · ${data.serials.length} boxes · each QR opens the public verify page` : undefined}
        action={data && <Button variant="dark" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>} />
      {data === null && <Empty>Serial numbers for this batch are only kept on the computer that registered it (or in public/serials/ for seeded batches).</Empty>}
      {data && (
        <>
          <h1 className="mb-4 hidden text-lg font-semibold print:block">{data.name} · Lot {data.lot}</h1>
          <div className="flex flex-wrap gap-2.5 rounded-3xl bg-surf p-5 print:bg-white print:p-0">
            {data.serials.map(s => <QRLabel key={s} batchId={id} serial={s} expiry={batch ? fmtDate(batch.expiryDate).slice(3) : ""} />)}
          </div>
        </>
      )}
    </div>
  );
}
