import { useEffect, useState } from "react";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  FolderCheck,
  FolderOpen,
  Copy,
  Check,
  Database,
  Download,
  HardDrive,
  ShieldCheck,
  History,
  FileText,
} from "lucide-react";
import { useStore } from "../../lib/store.jsx";
import { Card, PageHeader, Stat } from "../../components/ui.jsx";
import { todayKey, monthKey } from "../../lib/date.js";
import { checkSupabaseHealth } from "../../lib/syncEngine.js";
import {
  pickOfficeFolder,
  getLocalServerStatus,
  stripLogos,
} from "../../lib/localBackup.js";
import { vaultKeys, vaultGet } from "../../lib/vault.js";

const SQL_SETUP = `-- KOOL HRMS: Run once in Supabase -> SQL Editor -> Run
create table if not exists public.kv_store (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance_records (
  id text primary key,
  date text not null,
  emp_id text not null,
  emp_name text default '',
  in_time text default '',
  out_time text default '',
  status text default '',
  shoes text default '',
  uniform text default '',
  note text default '',
  ot numeric,
  source text default 'web',
  device_info text default '',
  updated_by text default '',
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.payslip_records (
  id text primary key,
  month text not null,
  emp_id text not null,
  emp_name text default '',
  ctc numeric default 0,
  earned numeric default 0,
  gross numeric default 0,
  deductions numeric default 0,
  net numeric default 0,
  paid_days numeric default 0,
  data jsonb not null default '{}'::jsonb,
  generated_by text default 'admin',
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_backups (
  backup_date text primary key,
  summary jsonb not null default '{}'::jsonb,
  payload jsonb not null default '{}'::jsonb,
  records_count int default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key,
  action text not null,
  entity text not null,
  actor text default '',
  details jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated;
grant all on table
  public.kv_store,
  public.attendance_records,
  public.payslip_records,
  public.daily_backups,
  public.audit_logs
to anon, authenticated;

alter table public.kv_store enable row level security;
alter table public.attendance_records enable row level security;
alter table public.payslip_records enable row level security;
alter table public.daily_backups enable row level security;
alter table public.audit_logs enable row level security;

do $$
declare tbl text;
begin
  foreach tbl in array array['kv_store','attendance_records','payslip_records','daily_backups','audit_logs']
  loop
    execute format('drop policy if exists "allow_all_%s" on public.%I', tbl, tbl);
    execute format('create policy "allow_all_%s" on public.%I for all to anon, authenticated using (true) with check (true)', tbl, tbl);
  end loop;
end $$;

do $$ begin alter publication supabase_realtime add table public.kv_store; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.attendance_records; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.payslip_records; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.daily_backups; exception when duplicate_object then null; end $$;
notify pgrst, 'reload schema';`;

const fmtSize = (n) =>
  n > 1024 * 1024
    ? `${(n / (1024 * 1024)).toFixed(2)} MB`
    : n > 1024
      ? `${(n / 1024).toFixed(1)} KB`
      : `${n} B`;

export default function BackupCenter() {
  const {
    state,
    syncMeta,
    syncNow,
    triggerDailyFileBackup,
    replaceAll,
  } = useStore();
  const [health, setHealth] = useState(null);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [srvInfo, setSrvInfo] = useState(null);
  const [vaultDates, setVaultDates] = useState([]);
  const [msg, setMsg] = useState("");

  const refreshLocal = async () => {
    const s = await getLocalServerStatus(todayKey());
    setSrvInfo(s);
    const keys = (await vaultKeys("daily:")).sort().reverse();
    setVaultDates(keys.map((k) => k.slice(6)));
  };

  const runHealth = async () => {
    setChecking(true);
    setHealth(await checkSupabaseHealth());
    setChecking(false);
  };

  useEffect(() => {
    runHealth();
    refreshLocal();
  }, []);

  const copySql = async () => {
    await navigator.clipboard.writeText(SQL_SETUP);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const connectFolder = async () => {
    try {
      const name = await pickOfficeFolder();
      await triggerDailyFileBackup(`Connected office folder: ${name}`);
      setMsg(`Connected folder "${name}". Today's files saved automatically!`);
      refreshLocal();
    } catch (e) {
      setMsg(e?.message || "Could not connect folder");
    }
  };

  const saveNow = async () => {
    const res = await triggerDailyFileBackup("Manual backup from Backup Center");
    await refreshLocal();
    setMsg(
      res.serverSaved
        ? `Saved today's files into ${res.todayDir}`
        : res.folderSaved
          ? `Saved today's files into folder "${res.folderName}"`
          : "Saved today's snapshot into browser 90-day vault (download JSON anytime).",
    );
  };

  const downloadJson = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(stripLogos(state), null, 2)], {
        type: "application/json",
      }),
    );
    a.download = `kool-hrms-backup-${todayKey()}.json`;
    a.click();
  };

  const restoreVaultDate = async (d) => {
    if (!d) return;
    if (!confirm(`Restore ALL data from saved daily snapshot ${d}?`)) return;
    const snap = await vaultGet(`daily:${d}`);
    if (snap?.state) {
      replaceAll(snap.state);
      setMsg(`Restored data from ${d}!`);
    }
  };

  const today = todayKey();
  const mk = monthKey();
  const todayAttCount = Object.keys(state.attendance?.[today] || {}).length;
  const monthPayslipCount = Object.keys(state.payslips?.[mk] || {}).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cloud Sync & Daily File Backup Center"
        sub="Automatic daily files in kool-hrms + safe Supabase cloud backup + multi-phone sync."
      >
        <button className="btn-ghost" onClick={saveNow}>
          <HardDrive size={16} /> Save Today&apos;s Files Now
        </button>
        <button className="btn-primary" onClick={syncNow}>
          <RefreshCw size={16} className={syncMeta.status === "syncing" ? "animate-spin" : ""} />{" "}
          Sync Cloud Now
        </button>
      </PageHeader>

      {msg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          icon={syncMeta.status === "offline" ? CloudOff : Cloud}
          tone={syncMeta.status === "offline" ? "amber" : "green"}
          label="Supabase Cloud"
          value={
            syncMeta.status === "offline"
              ? `Offline (${syncMeta.queueCount})`
              : syncMeta.status === "syncing"
                ? "Syncing…"
                : "Connected"
          }
          sub={
            syncMeta.lastSyncAt
              ? `Last sync ${new Date(syncMeta.lastSyncAt).toLocaleTimeString("en-IN")}`
              : "Waiting…"
          }
        />
        <Stat
          icon={srvInfo?.available ? FolderCheck : FolderOpen}
          tone={srvInfo?.available || syncMeta.folderName ? "green" : "brand"}
          label="Office System Files"
          value={
            srvInfo?.available
              ? "Auto-Saving"
              : syncMeta.folderName
                ? syncMeta.folderName
                : "Browser Vault"
          }
          sub={srvInfo?.available ? `daily-data/${today}` : "90-day local vault"}
        />
        <Stat
          icon={ShieldCheck}
          tone="brand"
          label="Today's Attendance"
          value={todayAttCount}
          sub={`${monthPayslipCount} payslips saved (${mk})`}
        />
        <Stat
          icon={History}
          tone="purple"
          label="Saved Daily Snapshots"
          value={Math.max(vaultDates.length, srvInfo?.folders?.length || 0)}
          sub="Auto-kept daily"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Office System Auto-Save Card */}
        <Card
          title="1. Office System Daily Auto-File Backup"
          sub="Every edit, upload, or payslip automatically creates today's folder & files."
          action={
            <button className="btn-ghost" onClick={downloadJson}>
              <Download size={15} /> Download JSON
            </button>
          }
        >
          <div className="space-y-4 text-sm">
            {srvInfo?.available ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-900">
                <div className="font-bold">
                  Office Auto-Backup Server Active!
                </div>
                <p className="mt-1 text-xs">
                  Files are automatically saved inside your project folder:
                  <br />
                  <code className="mt-1 inline-block rounded bg-white/80 px-2 py-0.5 font-mono text-[11px] font-semibold">
                    {srvInfo.todayDir}
                  </code>
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-amber-900">
                <div className="font-bold">
                  Running without local Office Server
                </div>
                <p className="mt-1 text-xs leading-relaxed">
                  To auto-save directly inside <code>C:\kool-hrms\daily-data\</code>, either:
                  <br />
                  1. Double-click <b>START_KOOL_HRMS_OFFICE.bat</b> inside <code>C:\kool-hrms</code> (or run <code>npm run dev</code>), OR
                  <br />
                  2. Click <b>Connect Office Folder</b> below in Chrome/Edge to pick your backup folder once.
                </p>
                <button
                  type="button"
                  onClick={connectFolder}
                  className="btn-primary mt-3"
                >
                  <FolderOpen size={15} /> Connect Office Folder (Chrome / Edge)
                </button>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Today&apos;s Saved Files ({today})
                </span>
                <button
                  type="button"
                  onClick={refreshLocal}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Refresh list
                </button>
              </div>
              {srvInfo?.files?.length ? (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {srvInfo.files.map((f) => (
                    <li
                      key={f.name}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <FileText size={14} className="text-brand" /> {f.name}
                      </span>
                      <span className="flex items-center gap-3 text-slate-400">
                        <span>{fmtSize(f.size)}</span>
                        <a
                          href={`/__local-backup/file?date=${today}&name=${encodeURIComponent(f.name)}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          Download
                        </a>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                  Click &quot;Save Today&apos;s Files Now&quot; to generate today&apos;s CSV &amp; JSON files.
                </p>
              )}
            </div>

            {vaultDates.length > 0 && (
              <div>
                <label className="label">Restore from 90-day Browser Vault</label>
                <select
                  className="input"
                  defaultValue=""
                  onChange={(e) => restoreVaultDate(e.target.value)}
                >
                  <option value="">Choose a daily snapshot to restore…</option>
                  {vaultDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </Card>

        {/* Supabase Health & Easy SQL Card */}
        <Card
          title="2. Supabase Tables & Easy SQL Query"
          sub="Run this SQL once in Supabase -> SQL Editor so multi-phone & daily backups stay 100% safe."
          action={
            <button className="btn-ghost" onClick={runHealth} disabled={checking}>
              <Database size={15} /> {checking ? "Checking…" : "Test Tables"}
            </button>
          }
        >
          <div className="space-y-4">
            {health && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(health).map(([tbl, ok]) => (
                  <div
                    key={tbl}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}
                  >
                    {ok ? "✔ " : "⚠ "}
                    {tbl}
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-slate-900 p-3 text-slate-100">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  supabase_setup.sql (Copy &amp; Paste in Supabase SQL Editor)
                </span>
                <button
                  type="button"
                  onClick={copySql}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1 text-xs font-semibold text-white hover:brightness-110"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "Copied!" : "Copy SQL Query"}
                </button>
              </div>
              <pre className="max-h-52 overflow-auto text-[11px] leading-relaxed text-emerald-300">
                {SQL_SETUP}
              </pre>
            </div>
          </div>
        </Card>
      </div>

      {/* Audit Log */}
      <Card
        title="Recent Activity & Audit Log"
        sub="Tracks every upload, attendance edit, deletion, payslip save, and phone punch."
        pad={false}
      >
        {!(state.auditLogs || []).length ? (
          <div className="p-5 text-sm text-slate-400">No activity logged yet today.</div>
        ) : (
          <div className="max-h-72 overflow-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Time</th>
                  <th className="th">Actor</th>
                  <th className="th">Action</th>
                  <th className="th">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(state.auditLogs || []).slice(0, 40).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="td text-xs text-slate-500">
                      {new Date(a.at).toLocaleString("en-IN")}
                    </td>
                    <td className="td font-medium">{a.actor}</td>
                    <td className="td">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {a.action}
                      </span>
                    </td>
                    <td className="td text-xs text-slate-600">{a.entity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
