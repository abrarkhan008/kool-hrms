import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  CalendarDays,
  Wallet,
  Trophy,
  ClipboardList,
  Bike,
  MapPin,
  Package,
  Settings as Cog,
  LogOut,
  Menu,
  X,
  Briefcase,
  Target,
  Building2,
  Wrench,
  ShieldCheck,
  IndianRupee,
  FileText,
  ClipboardCheck,
  Gauge,
  DatabaseBackup,
  Cloud,
  CloudOff,
  FolderCheck,
  FolderOpen,
} from "lucide-react";
import { useStore } from "../lib/store.jsx";
import Logo from "./Logo.jsx";
import SyncAgent from "./SyncAgent.jsx";

const NAV = [
  ["/", "Dashboard", LayoutDashboard],
  ["/crm", "CRM Dashboard", Briefcase],
  ["/employees", "Employees", Users],
  ["/attendance", "Attendance", CalendarCheck],
  ["/leaves", "Leaves & Holidays", CalendarDays],
  ["/salary", "Salary", Wallet],
  ["/performance", "Performance / KPI", Trophy],
  ["/bike", "Bike reading", Bike],
  ["/work", "Work process", ClipboardList],
  ["/locations", "Live location", MapPin],
  ["/materials", "Materials", Package],
  ["/stock", "Stock & Ledger", Gauge],
  ["/crm/enquiries", "Enquiries / Leads", Target],
  ["/crm/customers", "Customers", Users],
  ["/crm/quotations", "Quotations", FileText],
  ["/crm/projects", "Projects", Building2],
  ["/crm/services", "Services", Wrench],
  ["/crm/amc", "AMC", ShieldCheck],
  ["/crm/payments", "Payments & Invoices", IndianRupee],
  ["/crm/dailyWork", "Daily work update", ClipboardCheck],
  ["/backup", "Cloud & Daily Backups", DatabaseBackup],
  ["/settings", "Settings", Cog],
];

function SyncStatusPill({ compact = false }) {
  const { syncMeta, connectOfficeFolder, resumeOfficeFolder } = useStore();
  const offline = syncMeta.status === "offline";
  const canPickFolder =
    typeof window !== "undefined" && !!window.showDirectoryPicker;
  const folderReady = syncMeta.serverSaved || (syncMeta.folderName && !syncMeta.folderNeedsPermission);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && !syncMeta.serverSaved && canPickFolder && (
        syncMeta.folderNeedsPermission ? (
          <button
            type="button"
            onClick={() => resumeOfficeFolder().catch(() => {})}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-sm transition hover:bg-amber-100"
          >
            <FolderOpen size={13} /> Resume Auto-Save ({syncMeta.folderName})
          </button>
        ) : !syncMeta.folderName ? (
          <button
            type="button"
            onClick={() => connectOfficeFolder().catch(() => {})}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand/30 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand shadow-sm transition hover:brightness-95"
          >
            <FolderOpen size={13} /> Connect Office Backup Folder
          </button>
        ) : null
      )}
      <Link
        to="/backup"
        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
          offline
            ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
            : "border-emerald-200/80 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100/80"
        }`}
      >
        {offline ? (
          <CloudOff size={14} className="shrink-0 text-amber-600" />
        ) : (
          <Cloud size={14} className="shrink-0 text-emerald-600" />
        )}
        <span>
          {offline
            ? `Offline (${syncMeta.queueCount})`
            : syncMeta.status === "syncing"
              ? "Syncing…"
              : compact
                ? "Synced"
                : "Supabase Synced"}
        </span>
        {!compact && folderReady && (
          <span className="inline-flex items-center gap-1 border-l border-emerald-200 pl-2 text-[11px] text-emerald-700">
            <FolderCheck size={12} /> Auto-File On{syncMeta.folderName ? ` (${syncMeta.folderName})` : ""}
          </span>
        )}
      </Link>
    </div>
  );
}

export default function Layout({ children }) {
  const { session, logout } = useStore();
  const [open, setOpen] = useState(false);
  const admin = session.role === "admin";

  const SideContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-200">
      <div className="border-b border-white/10 px-4 py-5">
        <Logo light />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {NAV.map(([to, label, Icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/" || to === "/crm"}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-brand text-white shadow-lg shadow-brand/30"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`
            }
          >
            <Icon size={18} /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="mb-2 px-3 text-xs text-slate-400">
          Signed in as <b className="text-slate-100">{session.name}</b>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut size={18} /> Logout
        </button>
      </div>
    </div>
  );

  if (!admin) {
    return (
      <div className="min-h-screen">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-xl sm:px-8">
          <Logo />
          <button onClick={logout} className="btn-ghost">
            <LogOut size={16} /> Logout
          </button>
        </header>
        <main className="mx-auto max-w-5xl p-4 sm:p-8">
          <SyncAgent />
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 shadow-2xl lg:block">
        {SideContent}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            {SideContent}
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Logo size={32} />
        <div className="flex items-center gap-2">
          <SyncStatusPill compact />
          <button onClick={() => setOpen(!open)} className="btn-ghost px-2.5">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>
      <div className="hidden items-center justify-end border-b border-slate-200/70 bg-white/70 px-8 py-2.5 backdrop-blur-md lg:flex">
        <SyncStatusPill />
      </div>
      <main className="p-4 sm:p-6 lg:p-8">
        <SyncAgent />
        {children}
      </main>
    </div>
  );
}
