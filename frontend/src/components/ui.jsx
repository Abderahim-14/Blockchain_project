import { useEffect } from "react";
import { Loader2, CheckCircle2, XCircle, X, Lock, Check } from "lucide-react";
import { shortAddr } from "../lib/chain";

// ---------- primitives (match "00 · Style & components" in Figma) ----------

export const Eyebrow = ({ children, className = "" }) => (
  <p className={`text-[10.5px] font-medium uppercase tracking-eyebrow text-faint ${className}`}>{children}</p>
);

export function Button({ children, variant = "primary", busy, className = "", ...props }) {
  const styles = {
    primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300",
    dark: "bg-ink text-white hover:bg-black disabled:bg-slate-300",
    outline: "bg-white text-ink border border-line hover:bg-surf disabled:text-faint",
    danger: "bg-white text-danger-500 border border-line hover:bg-danger-50",
    ghost: "text-muted hover:bg-surf",
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-[18px] py-2.5 text-sm font-medium transition disabled:cursor-not-allowed ${styles[variant]} ${className}`}
      disabled={busy || props.disabled}
      {...props}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function IconButton({ children, className = "", ...props }) {
  return (
    <button className={`inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink hover:bg-surf ${className}`} {...props}>
      {children}
    </button>
  );
}

const TONES = {
  green: "bg-brand-100 text-brand-900", red: "bg-danger-50 text-danger-500", rose: "bg-danger-50 text-danger-700",
  amber: "bg-amberx-50 text-amberx-500", blue: "bg-info-50 text-info-500", orange: "bg-warn-50 text-warn-500",
  violet: "bg-violetx-50 text-violetx-500", slate: "bg-surf text-muted", white: "bg-white text-muted",
};
export const Badge = ({ tone = "slate", children, className = "" }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-[3px] text-[11px] font-semibold ${TONES[tone]} ${className}`}>{children}</span>
);

export function Card({ title, subtitle, action, children, className = "", tone = "surf" }) {
  const bg = { surf: "bg-surf", white: "bg-white border border-line", brand: "bg-brand-50 border border-brand-100" }[tone];
  return (
    <section className={`rounded-3xl p-5 ${bg} ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[15px] font-medium text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[11.5px] text-faint">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Green "agent" style card header (Supply chain brief, Send batch, Incoming deliveries)
export function PanelHeader({ icon: Icon, title, caption }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="rounded-full bg-ink p-[7px] text-white"><Icon className="h-4 w-4" /></span>
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        {caption && <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-brand-600">{caption}</p>}
      </div>
    </div>
  );
}

export function KpiCard({ label, value, badge, tone = "green", sub, icon: Icon, iconTone = "green" }) {
  const ic = { green: "bg-brand-50 text-brand-600", blue: "bg-info-50 text-info-500", red: "bg-danger-50 text-danger-500", amber: "bg-amberx-50 text-amberx-500", slate: "bg-white text-muted" }[iconTone];
  return (
    <div className="rounded-[18px] bg-surf px-[18px] py-4">
      <div className="flex items-center justify-between">
        <Eyebrow>{label}</Eyebrow>
        {Icon && <span className={`rounded-[10px] p-[7px] ${ic}`}><Icon className="h-[15px] w-[15px]" /></span>}
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <span className="text-4xl font-normal tracking-tightest text-ink">{value}</span>
        {badge && <Badge tone={tone}>{badge}</Badge>}
      </div>
      {sub && <p className="mt-2 text-xs text-faint">{sub}</p>}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-faint">{hint}</span>}
    </label>
  );
}
export const inputCls = "w-full rounded-xl border border-line bg-white px-3 py-[11px] text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

export function TxMessage({ tx, className = "" }) {
  if (!tx?.message) return null;
  const s = { pending: "bg-info-50 text-info-500", success: "bg-brand-50 text-brand-700", error: "bg-danger-50 text-danger-500" }[tx.kind];
  const Icon = tx.kind === "pending" ? Loader2 : tx.kind === "success" ? CheckCircle2 : XCircle;
  return (
    <div className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12px] font-medium ${s} ${className}`}>
      <Icon className={`mt-px h-3.5 w-3.5 shrink-0 ${tx.kind === "pending" ? "animate-spin" : ""}`} />
      <span>{tx.message}</span>
    </div>
  );
}

export function Actor({ address, names, className = "" }) {
  const name = names?.[address?.toLowerCase()];
  return <span title={address} className={className}>{name || <span className="font-mono">{shortAddr(address)}</span>}</span>;
}

export const Empty = ({ children }) => (
  <p className="rounded-2xl border border-dashed border-line bg-white/60 px-4 py-6 text-center text-[13px] text-faint">{children}</p>
);

export const CheckRow = ({ children }) => (
  <div className="flex items-center gap-2 text-[12px] text-ink">
    <span className="rounded-full bg-brand-100 p-[3px] text-brand-600"><Check className="h-[11px] w-[11px]" strokeWidth={3} /></span>
    {children}
  </div>
);

export function KV({ rows }) {
  return (
    <div className="divide-y divide-line">
      {rows.map(([a, b]) => (
        <div key={a} className="flex items-center justify-between py-3 text-[13px]">
          <span className="text-muted">{a}</span><span className="font-medium text-ink">{b}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- modal (matches "05 · Modals") ----------
export function Modal({ open, onClose, tag, title, description, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = e => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" className="w-full max-w-[560px] rounded-4xl bg-white p-7 shadow-2xl" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          {tag && <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 py-1 pl-1.5 pr-2.5 text-[11.5px] font-medium text-brand-600">
            <span className="rounded-full bg-ink p-[3px] text-white"><Lock className="h-2.5 w-2.5" /></span>{tag}</span>}
          <button onClick={onClose} className="text-faint hover:text-ink" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <h2 className="mt-4 text-[28px] font-normal tracking-tightest text-ink">{title}</h2>
        {description && <p className="mt-2 text-sm text-muted">{description}</p>}
        <div className="mt-5 space-y-4">{children}</div>
        {footer && <div className="mt-6 flex items-center gap-2.5">{footer}</div>}
      </div>
    </div>
  );
}

export const AuditNote = ({ children }) => (
  <div className="flex items-center gap-2.5 rounded-2xl bg-surf px-3 py-[11px] text-xs text-muted"><Lock className="h-3.5 w-3.5 shrink-0" />{children}</div>
);
