import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff } from "lucide-react";

// Reads "<origin>/verify/<batchId>/<serial>" (what our labels encode) or "<batchId>/<serial>".
export function parseCode(text) {
  const m = String(text).trim().match(/(0x[0-9a-fA-F]{64})\/([^/?#\s]+)/);
  return m ? { batchId: m[1], serial: decodeURIComponent(m[2]) } : null;
}

const Corner = ({ className }) => <span className={`absolute h-8 w-8 border-white ${className}`} />;

// Dark camera viewport with scan frame (Figma "Scan a box").
export default function Scanner({ onResult, height = 250 }) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState("");
  const id = useRef(`qr-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    if (!on) return;
    const qr = new Html5Qrcode(id.current);
    qr.start({ facingMode: "environment" }, { fps: 10, qrbox: 200 }, text => {
      const parsed = parseCode(text);
      if (parsed) { setOn(false); onResult(parsed); }
    }).catch(e => { setErr(`${e?.message || e}. The camera needs https or localhost.`); setOn(false); });
    return () => { if (qr.isScanning) qr.stop().then(() => qr.clear()).catch(() => {}); };
  }, [on, onResult]);

  return (
    <div>
      <div className="relative overflow-hidden rounded-[18px] bg-[#141917]" style={{ height }}>
        <div id={id.current} className="absolute inset-0 [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
        <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white">
          <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-brand-500" : "bg-faint"}`} />{on ? "Camera on · scanning" : "Camera off"}
        </span>
        <div className="pointer-events-none absolute inset-0 z-10 m-auto h-[150px] w-[200px]">
          <Corner className="left-0 top-0 rounded-tl-xl border-l-[3px] border-t-[3px]" />
          <Corner className="right-0 top-0 rounded-tr-xl border-r-[3px] border-t-[3px]" />
          <Corner className="bottom-0 left-0 rounded-bl-xl border-b-[3px] border-l-[3px]" />
          <Corner className="bottom-0 right-0 rounded-br-xl border-b-[3px] border-r-[3px]" />
          <span className="absolute left-2 right-2 top-1/2 h-0.5 bg-brand-500 shadow-[0_0_10px_rgba(20,163,127,0.8)]" />
        </div>
        <button onClick={() => { setErr(""); setOn(!on); }}
          className="absolute bottom-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-ink">
          {on ? <><CameraOff className="h-3.5 w-3.5" /> Stop camera</> : <><Camera className="h-3.5 w-3.5" /> Start camera</>}
        </button>
      </div>
      {err && <p className="mt-2 text-xs text-danger-500">{err}</p>}
    </div>
  );
}
