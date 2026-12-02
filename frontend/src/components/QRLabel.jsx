import { QRCodeSVG } from "qrcode.react";
import { verifyUrl } from "../lib/chain";

// Printable label for one box (Figma component "QR label").
export default function QRLabel({ batchId, serial, expiry }) {
  return (
    <div className="flex w-[108px] flex-col items-center gap-1.5 rounded-[14px] bg-white p-2.5 text-center break-inside-avoid print:border print:border-line">
      <div className="w-full rounded-[12px] bg-surf p-[9px]">
        <QRCodeSVG value={verifyUrl(batchId, serial)} size={256} level="M" bgColor="transparent" fgColor="#0B0F0E" className="h-auto w-full" />
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <p className="font-mono text-[10.5px] font-semibold tracking-[0.02em] text-ink">{serial}</p>
        {expiry && <p className="text-[9.5px] text-faint">EXP {expiry}</p>}
      </div>
    </div>
  );
}
