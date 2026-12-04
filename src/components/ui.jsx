import { X } from "lucide-react";
import { STATUS } from "../lib/attendance.js";

export const Card = ({
  title,
  sub,
  action,
  children,
  className = "",
  pad = true,
}) => (
  <div className={`card-lux ${className}`}>
    {(title || action || sub) && (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100/90 bg-gradient-to-r from-slate-50/60 to-white px-5 py-3.5">
        <div className="min-w-0">
          {title && <h3 className="text-[15px] font-bold tracking-tight text-slate-900">{title}</h3>}
          {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">{action}</div>
      </div>
    )}
    <div className={pad ? "p-5" : ""}>{children}</div>
  </div>
);

export const Stat = ({ icon: Icon, label, value, sub, tone = "brand" }) => {
  const tones = {
    brand: "from-brand/15 to-brand-soft text-brand ring-brand/15",
    green: "from-emerald-100 to-emerald-50 text-emerald-700 ring-emerald-200/60",
    red: "from-red-100 to-red-50 text-red-600 ring-red-200/60",
    amber: "from-amber-100 to-amber-50 text-amber-700 ring-amber-200/60",
    purple: "from-purple-100 to-purple-50 text-purple-700 ring-purple-200/60",
  };
  const barTones = {
    brand: "from-brand to-brand-dark",
    green: "from-emerald-500 to-teal-500",
    red: "from-rose-500 to-red-600",
    amber: "from-amber-400 to-orange-500",
    purple: "from-violet-500 to-purple-600",
  };
  return (
    <div className="stat-lux flex items-center gap-3.5">
      <div
        className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r opacity-85 ${barTones[tone] || barTones.brand}`}
      />
      <div
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ring-1 ${tones[tone] || tones.brand}`}
      >
        {Icon && <Icon size={22} />}
      </div>
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-slate-500">{label}</div>
        <div className="mt-0.5 break-words text-lg font-extrabold leading-tight tracking-tight text-slate-900 tabular-nums sm:text-xl">
          {value}
        </div>
        {sub && <div className="mt-0.5 truncate text-[11px] font-medium text-slate-400">{sub}</div>}
      </div>
    </div>
  );
};

export const Field = ({ label, hint, children, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="label">{label}</span>
    {children}
    {hint && (
      <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>
    )}
  </label>
);

export const Modal = ({ open, onClose, title, children, wide, footer }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={onClose}
    >
      <div
        className={`max-h-[92vh] w-full overflow-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xl ${wide ? "max-w-3xl" : "max-w-lg"}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-3.5 backdrop-blur">
          <h3 className="text-base font-bold tracking-tight text-slate-900">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
        {footer && (
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/90 px-5 py-3 backdrop-blur">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const StatusBadge = ({ code, title }) => {
  const s = STATUS[code] || STATUS[""];
  return (
    <span
      title={title || s.label}
      className={`inline-flex min-w-[2rem] justify-center rounded-lg px-2 py-0.5 text-xs font-bold shadow-sm ring-1 ring-black/5 ${s.cls}`}
    >
      {s.short}
    </span>
  );
};

export const Pill = ({ children, cls = "bg-slate-100 text-slate-600" }) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}
  >
    {children}
  </span>
);

export const PageHeader = ({ title, sub, children }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
        {title}
      </h1>
      {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

export const Table = ({ head, children, empty }) => (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={i} className="th">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
    {empty}
  </div>
);

export const MonthPicker = ({ value, onChange }) => (
  <input
    type="month"
    className="input w-44"
    value={value}
    onChange={(e) => e.target.value && onChange(e.target.value)}
  />
);

export const Num = ({ value, onChange, ...p }) => (
  <input
    type="number"
    className="input"
    value={value ?? ""}
    onChange={(e) =>
      onChange(e.target.value === "" ? "" : Number(e.target.value))
    }
    {...p}
  />
);

export const Toggle = ({ checked, onChange, label }) => (
  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700">
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 rounded-full transition ${checked ? "bg-brand shadow-inner" : "bg-slate-300"}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`}
      />
    </button>
    {label}
  </label>
);

export const Tick = ({ value, onChange }) => (
  <div className="inline-flex gap-1">
    <button
      type="button"
      title="Yes"
      onClick={() => onChange(value === "Y" ? "" : "Y")}
      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${value === "Y" ? "bg-emerald-500 text-white shadow-sm" : "bg-slate-100 text-slate-400 hover:bg-slate-200"}`}
    >
      ✔
    </button>
    <button
      type="button"
      title="No"
      onClick={() => onChange(value === "N" ? "" : "N")}
      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${value === "N" ? "bg-red-500 text-white shadow-sm" : "bg-slate-100 text-slate-400 hover:bg-slate-200"}`}
    >
      ✘
    </button>
  </div>
);
