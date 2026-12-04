import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  CalendarOff,
  Wallet,
  Package,
  ClipboardList,
  Pencil,
  Trash2,
  DatabaseBackup,
  Smartphone,
} from "lucide-react";
import { useStore } from "../../lib/store.jsx";
import { dayInfo } from "../../lib/attendance.js";
import {
  todayKey,
  monthKey,
  timeLabel,
  prettyDate,
  inr,
  monthLabel,
  toKey,
} from "../../lib/date.js";
import { calcAll, totals } from "../../lib/payroll.js";
import {
  Card,
  Stat,
  PageHeader,
  StatusBadge,
  Pill,
} from "../../components/ui.jsx";
import { DayEditor } from "./Attendance.jsx";

export default function Dashboard() {
  const { state, syncMeta, saveAttendanceCell } = useStore();
  const [editTarget, setEditTarget] = useState(null);
  const staff = state.employees.filter((e) => e.active !== false);
  const today = todayKey();
  const rows = useMemo(
    () =>
      staff.map((e) => ({
        e,
        raw: state.attendance?.[today]?.[e.id] || {},
        d: dayInfo(e, today, state.settings, state.attendance),
      })),
    [state, today, staff],
  );
  const present = rows.filter((r) => r.d.inTime).length;
  const late = rows.filter((r) => r.d.late).length;
  const onLeave = rows.filter((r) => ["EL", "CL"].includes(r.d.code)).length;
  const notIn = rows.filter(
    (r) => !r.d.inTime && !["EL", "CL", "WO", "HOL"].includes(r.d.code),
  ).length;
  const mk = monthKey();
  const crm = state.crm || {};
  const needLog = [
    ...(crm.projects || []).filter((r) => r.status === "In Progress"),
    ...(crm.services || []).filter((r) =>
      ["Assigned", "In Progress"].includes(r.status),
    ),
  ].filter((r) => !(r.updates || []).some((x) => x.date === today)).length;
  const stk = state.stock || { items: [], txns: [] };
  const lowStock = (stk.items || []).filter((it) => {
    const bal =
      (Number(it.opening) || 0) +
      (stk.txns || [])
        .filter((t) => t.itemId === it.id)
        .reduce(
          (a, t) =>
            a +
            (t.type === "IN" || t.type === "RETURN" ? 1 : -1) *
              (Number(t.qty) || 0),
          0,
        );
    return bal <= (Number(it.min) || 0);
  }).length;
  const pay = totals(calcAll(mk, state));

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return toKey(d);
  });
  const bars = last7.map((date) => ({
    date,
    n: staff.filter(
      (e) => dayInfo(e, date, state.settings, state.attendance).inTime,
    ).length,
  }));
  const max = Math.max(1, staff.length);

  const deleteToday = (e) => {
    if (!confirm(`Delete today's attendance entry for ${e.name}?`)) return;
    saveAttendanceCell(today, e.id, null, {
      actor: "admin",
      source: "dashboard-delete",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        sub={`${prettyDate(today)} · ${state.settings.company.name}`}
      >
        <Link to="/backup" className="btn-ghost">
          <DatabaseBackup size={16} />{" "}
          {syncMeta.serverSaved || syncMeta.folderName
            ? "Auto-File Active"
            : "Backups & SQL"}
        </Link>
        <Link to="/attendance" className="btn-primary">
          Attendance &amp; Upload
        </Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat icon={Users} label="Total staff" value={staff.length} />
        <Stat
          icon={UserCheck}
          tone="green"
          label="Punched in today"
          value={present}
        />
        <Stat icon={Clock} tone="amber" label="Late today" value={late} />
        <Stat icon={UserX} tone="red" label="Not punched" value={notIn} />
        <Stat
          icon={CalendarOff}
          tone="purple"
          label="On leave"
          value={onLeave}
        />
        <Stat
          icon={Wallet}
          label="Net pay (this month)"
          value={inr(Math.round(pay.net))}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link to="/crm/projects">
          <Stat
            icon={ClipboardList}
            tone="amber"
            label="Projects / services with no update today"
            value={needLog}
          />
        </Link>
        <Link to="/stock">
          <Stat
            icon={Package}
            tone="red"
            label="Low / out-of-stock items"
            value={lowStock}
          />
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Today's attendance"
          sub="Live from Phone A / B / C & Office System · click Edit or Delete anytime"
          className="xl:col-span-2"
          pad={false}
          action={
            <Link to="/attendance" className="text-sm font-semibold text-brand hover:underline">
              Open attendance →
            </Link>
          }
        >
          {/* Mobile Cards */}
          <div className="grid max-h-[520px] gap-2.5 overflow-auto p-4 md:hidden">
            {rows.map(({ e, d, raw }) => (
              <div
                key={e.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-slate-900">{e.name}</div>
                  <div className="text-xs text-slate-400">
                    {e.id} · In {timeLabel(d.inTime)} · Out {timeLabel(d.outTime)}
                  </div>
                  {raw.source && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand">
                      <Smartphone size={10} /> {raw.device || raw.source}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <StatusBadge code={d.code} />
                  <button
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    onClick={() => setEditTarget({ emp: e, date: today })}
                  >
                    <Pencil size={14} />
                  </button>
                  {(raw.in || raw.out || raw.status) && (
                    <button
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                      onClick={() => deleteToday(e)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden max-h-[480px] overflow-auto md:block">
            <table className="w-full">
              <thead className="sticky top-0 z-10">
                <tr>
                  {["Employee", "Punch in", "Punch out", "Status", ""].map((h) => (
                    <th key={h} className="th">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ e, d, raw }) => (
                  <tr key={e.id} className="hover:bg-slate-50/80">
                    <td className="td">
                      <div className="font-semibold text-slate-900">{e.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <span>
                          {e.id} · {e.designation}
                        </span>
                        {raw.source && (
                          <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                            {raw.device || raw.source}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="td">
                      {timeLabel(d.inTime)}{" "}
                      {d.late && <Pill cls="bg-red-100 text-red-600">Late</Pill>}
                    </td>
                    <td className="td">{timeLabel(d.outTime)}</td>
                    <td className="td">
                      <StatusBadge code={d.code} />
                      {!d.code && (
                        <span className="text-xs text-slate-400"> waiting</span>
                      )}
                    </td>
                    <td className="td text-right">
                      <button
                        title="Edit"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        onClick={() => setEditTarget({ emp: e, date: today })}
                      >
                        <Pencil size={15} />
                      </button>
                      {(raw.in || raw.out || raw.status) && (
                        <button
                          title="Delete"
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                          onClick={() => deleteToday(e)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="Last 7 days — staff present">
            <div className="flex items-end gap-2">
              {bars.map((b) => (
                <div
                  key={b.date}
                  className="flex flex-1 flex-col items-center gap-1"
                >
                  <span className="text-xs font-semibold text-slate-600">
                    {b.n}
                  </span>
                  <div className="flex h-32 w-full items-end">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-brand to-brand/70 transition-all"
                      style={{ height: `${(b.n / max) * 100}%`, minHeight: 4 }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-400">
                    {new Date(b.date).toLocaleDateString("en-IN", {
                      weekday: "short",
                    })}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card title={`Payroll · ${monthLabel(mk)}`}>
            <dl className="space-y-2 text-sm">
              {[
                ["Total CTC", pay.ctc],
                ["Earned salary", pay.earned],
                ["Overtime", pay.otAmount],
                ["Gross", pay.gross],
                ["PF + ESI", pay.pf + pay.esi],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-semibold text-slate-800">{inr(v)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-100 pt-2.5 text-base">
                <dt className="font-bold text-slate-900">Net payable</dt>
                <dd className="font-extrabold text-brand">{inr(pay.net)}</dd>
              </div>
            </dl>
            <Link to="/salary" className="btn-primary mt-4 w-full">
              Open salary &amp; payslips
            </Link>
          </Card>
        </div>
      </div>

      <DayEditor target={editTarget} onClose={() => setEditTarget(null)} />
    </div>
  );
}
