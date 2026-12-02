import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import Scanner, { parseCode } from "../components/Scanner";
import { Button, Eyebrow, inputCls } from "../components/ui";

export default function Scan() {
  const nav = useNavigate();
  const [text, setText] = useState("");
  const go = useCallback(({ batchId, serial }) => nav(`/verify/${batchId}/${encodeURIComponent(serial)}`), [nav]);
  const parsed = parseCode(text);
  return (
    <div className="mx-auto flex max-w-[420px] flex-col gap-4 py-4">
      <div>
        <Eyebrow>Public · no account needed</Eyebrow>
        <h1 className="mt-1.5 text-[40px] font-normal leading-tight tracking-tightest">Verify a box</h1>
        <p className="mt-1 text-[13px] text-muted">Point your camera at the QR code printed on the medicine box.</p>
      </div>
      <Scanner onResult={go} height={300} />
      <section className="space-y-3 rounded-3xl bg-surf p-5">
        <p className="text-[15px] font-medium">No camera?</p>
        <input className={`${inputCls} font-mono`} value={text} onChange={e => setText(e.target.value)} placeholder="Paste the link under the QR" aria-label="Code" />
        <Button className="w-full" disabled={!parsed} onClick={() => go(parsed)}>Check this box</Button>
      </section>
    </div>
  );
}
