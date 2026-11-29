import { useState, useMemo } from "react";
import { Pencil, FileSpreadsheet, AlertTriangle } from "lucide-react";
import WarningLetter from "../../components/WarningLetter.jsx";
import { useStore } from "../../lib/store.jsx";
import {
  dayInfo,
  monthSummary,
  MANUAL_OPTIONS,
  STATUS,
  punch,
} from "../../lib/attendance.js";
import {
  todayKey,
  monthKey,
  monthDays,
  timeLabel,
  fmtHours,
  monthLabel,
  dayName,
  prettyDate,
} from "../../lib/date.js";
import {
  Card,
  PageHeader,
  Modal,
  Field,
  StatusBadge,
  Pill,
  MonthPicker,
  Tick,
} from "../../components/ui.jsx";
import { Legend } from "../../components/MonthCalendar.jsx";
import AdminPunch from "../../components/AdminPunch.jsx";
import EmployeeSheet from "../../components/EmployeeSheet.jsx";
import TimeType from "../../components/TimeType.jsx";
import usePersist from "../../lib/usePersist.js";

const hhmm = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const toIso = (date, t) => {
  if (!t) return "";
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  return new Date(y, m - 1, d, h, mi).toISOString();
};
const ResultBadge = ({ d }) =>
  d.code === "A" && !d.inTime && !d.manual ? (
    <span className="inline-block h-5 w-6" />
  ) : (
    <StatusBadge code={d.code} />
  );
export function DayEditor({ target, onClose }) {
  const { state, update } = useStore();
  const [f, setF] = useState(null);
  const rec = target
    ? state.attendance[target.date]?.[target.emp.id] || {}
    : {};
  // initialise form when a new target opens
  const key = target ? target.date + target.emp.id : "";
  const [lastKey, setLastKey] = useState("");
  if (!target && lastKey) setLastKey("");
  if (target && key !== lastKey) {
    setLastKey(key);
    setF({
      status: rec.status || "",
      in: hhmm(rec.in),
      out: hhmm(rec.out),
      note: rec.note || "",
      shoes: rec.shoes || "",
      uniform: rec.uniform || "",
    });
  }
  if (!target || !f) return null;

  const save = () => {
    update((s) => {
      const day = (s.attendance[target.date] ||= {});
      const r = {
        in: toIso(target.date, f.in),
        out: toIso(target.date, f.out),
        status: f.status,
        note: f.note,
        shoes: f.shoes,
        uniform: f.uniform,
      };
      Object.keys(r).forEach((k) => !r[k] && delete r[k]);
      if (Object.keys(r).length) day[target.emp.id] = r;
      else delete day[target.emp.id];
      return s;
    });
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`${target.emp.name} · ${prettyDate(target.date)}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field
          label="Status"
          hint="Leave on 'Auto' to decide from punch in / out. Choose EL / CL / Half Day / Absent to override."
        >
          <div className="flex flex-wrap gap-2">
            {[
              ["", "Auto"],
              ...MANUAL_OPTIONS.map((k) => [k, STATUS[k].label]),
            ].map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setF({ ...f, status: k })}
                className={`rounded-lg border px-3 py-1.5 text-sm ${f.status === k ? "border-brand bg-brand text-white" : "border-slate-200 bg-white hover:bg-slate-50"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Punch in">
            <TimeType
              ap="AM"
              key={key + "i"}
              value={f.in}
              onChange={(v) => setF((x) => ({ ...x, in: v }))}
            />
          </Field>
          <Field label="Punch out">
            <TimeType
              ap="PM"
              key={key + "o"}
              value={f.out}
              onChange={(v) => setF((x) => ({ ...x, out: v }))}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Shoes">
            <Tick
              value={f.shoes}
              onChange={(v) => setF((x) => ({ ...x, shoes: v }))}
            />
          </Field>
          <Field label="Uniform">
            <Tick
              value={f.uniform}
              onChange={(v) => setF((x) => ({ ...x, uniform: v }))}
            />
          </Field>
        </div>
        <Field label="Note (optional)">
          <input
            className="input"
            value={f.note}
            onChange={(e) => setF({ ...f, note: e.target.value })}
            placeholder="e.g. forgot to punch out"
          />
        </Field>
      </div>
    </Modal>
  );
}

export default function Attendance() {
  const { state, update } = useStore();
  const [tab, setTab] = usePersist("att_tab", "employee");
  const [date, setDate] = useState(todayKey());
  const [mk, setMk] = useState(monthKey());
  const [target, setTarget] = useState(null);
  const staff = state.employees.filter((e) => e.active !== false);

  const daily = useMemo(
    () =>
      staff.map((e) => ({
        e,
        d: dayInfo(e, date, state.settings, state.attendance),
      })),
    [state, date],
  );
  const grid = useMemo(
    () =>
      staff.map((e) => ({
        e,
        s: monthSummary(e, mk, state.settings, state.attendance),
      })),
    [state, mk],
  );
  const days = monthDays(mk);
  const setPunch = (empId, dt, field, val) =>
    update((s) => {
      const day = (s.attendance[dt] ||= {});
      const r = { ...(day[empId] || {}) };
      if (val) r[field] = toIso(dt, val);
      else delete r[field];
      if (Object.keys(r).length) day[empId] = r;
      else delete day[empId];
      return s;
    });
  const punchNow = (empId, kind) =>
    update((s) => {
      const p = punch(s.attendance, empId, kind);
      if (p) (s.attendance[p.date] ||= {})[empId] = p.rec;
      return s;
    });
  const [warnEmp, setWarnEmp] = useState(null);
  const setFlag = (empId, field, val) =>
    update((s) => {
      const day = (s.attendance[date] ||= {});
      const r = { ...(day[empId] || {}) };
      if (val) r[field] = val;
      else delete r[field];
      if (Object.keys(r).length) day[empId] = r;
      else delete day[empId];
      return s;
    });
  const flagAll = (field, val) =>
    update((s) => {
      const day = (s.attendance[date] ||= {});
      for (const e of s.employees.filter((x) => x.active !== false)) {
        const r = { ...(day[e.id] || {}) };
        if (val) r[field] = val;
        else delete r[field];
        if (Object.keys(r).length) day[e.id] = r;
        else delete day[e.id];
      }
      return s;
    });
  const fillDefault = () => {
    if (
      !confirm(
        "Mark everyone who has no record on this day as present (office login to logout time)?",
      )
    )
      return;
    update((s) => {
      const t = s.settings.timing;
      const dow = new Date(date).getDay();
      if (
        t.weekOffs.includes(dow) ||
        s.settings.holidays.some((h) => h.date === date)
      )
        return s;
      const day = (s.attendance[date] ||= {});
      for (const e of s.employees.filter((x) => x.active !== false)) {
        if (day[e.id]?.in || day[e.id]?.status) continue;
        day[e.id] = {
          ...(day[e.id] || {}),
          in: toIso(date, t.loginTime),
          out: toIso(date, t.logoutTime),
        };
      }
      return s;
    });
  };
  const exportXlsx = async () => {
    const { attendanceXlsx } = await import("../../lib/exporters.js");
    attendanceXlsx(state, mk);
  };

  return (
    <div>
      <PageHeader
        title="Attendance"
        sub="Punch in / out times update here automatically. Click any row or day to edit."
      >
        <div className="flex rounded-lg bg-slate-200/70 p-1 text-sm">
          {[
            ["employee", "individual employee"],
            ["daily", "Daily"],
            ["monthly", "Monthly grid"],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 font-medium ${tab === k ? "bg-white text-brand shadow-sm" : "text-slate-500"}`}
            >
              {l}
            </button>
          ))}
        </div>
        {tab === "daily" ? (
          <input
            type="date"
            className="input w-44"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        ) : (
          <MonthPicker value={mk} onChange={setMk} />
        )}
        <button className="btn-ghost" onClick={exportXlsx}>
          <FileSpreadsheet size={16} /> Excel
        </button>
      </PageHeader>
      {tab !== "employee" && (
        <div className="mb-6">
          <AdminPunch />
        </div>
      )}
      {tab === "employee" && <EmployeeSheet mk={mk} />}
      {tab === "daily" && (
        <Card
          pad={false}
          title={`${prettyDate(date)} (${dayName(date)})`}
          action={
            <>
              <span className="text-xs text-slate-400">
                {daily.filter((r) => r.d.inTime).length} of {staff.length}{" "}
                punched in
              </span>
              <button className="btn-ghost" onClick={fillDefault}>
                Mark all present
              </button>
            </>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {[
                    "Employee",
                    "Punch in",
                    "Punch out",
                    "Hours",
                    "Overtime",
                    "Shoes",
                    "Uniform",
                    "Status",
                    "Remarks",
                    "",
                  ].map((h) => (
                    <th key={h} className="th">
                      {h}
                      {(h === "Shoes" || h === "Uniform") && (
                        <span className="ml-1 whitespace-nowrap normal-case">
                          <button
                            className="rounded bg-emerald-100 px-1 text-emerald-700"
                            title="Tick all"
                            onClick={() => flagAll(h.toLowerCase(), "Y")}
                          >
                            ✔all
                          </button>{" "}
                          <button
                            className="rounded bg-red-100 px-1 text-red-700"
                            title="Mark all wrong"
                            onClick={() => flagAll(h.toLowerCase(), "N")}
                          >
                            ✘all
                          </button>{" "}
                          <button
                            className="rounded bg-slate-100 px-1 text-slate-500"
                            title="Clear all"
                            onClick={() => flagAll(h.toLowerCase(), "")}
                          >
                            clear
                          </button>
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {daily.map(({ e, d }) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="td">
                      <div className="font-medium">{e.name}</div>
                      <div className="text-xs text-slate-400">{e.id}</div>
                    </td>
                    <td className="td whitespace-nowrap">
                      <input
                        type="time"
                        className="input w-32 px-2 py-1"
                        key={e.id + date + "i" + hhmm(d.inTime)}
                        defaultValue={hhmm(d.inTime)}
                        onBlur={(ev) =>
                          ev.target.value !== hhmm(d.inTime) &&
                          setPunch(e.id, date, "in", ev.target.value)
                        }
                      />
                      {!d.inTime && date === todayKey() && (
                        <button
                          className="ml-1 rounded border px-2 py-1 text-xs hover:bg-slate-50"
                          onClick={() => punchNow(e.id, "in")}
                        >
                          Check in
                        </button>
                      )}{" "}
                      {d.late && (
                        <Pill cls="bg-red-100 text-red-600">Late</Pill>
                      )}
                    </td>
                    <td className="td whitespace-nowrap">
                      <input
                        type="time"
                        className="input w-32 px-2 py-1"
                        key={e.id + date + "o" + hhmm(d.outTime)}
                        defaultValue={hhmm(d.outTime)}
                        onBlur={(ev) =>
                          ev.target.value !== hhmm(d.outTime) &&
                          setPunch(e.id, date, "out", ev.target.value)
                        }
                      />
                      {d.inTime && !d.outTime && date === todayKey() && (
                        <button
                          className="ml-1 rounded border px-2 py-1 text-xs hover:bg-slate-50"
                          onClick={() => punchNow(e.id, "out")}
                        >
                          Check out
                        </button>
                      )}{" "}
                      {d.missedOut && (
                        <Pill cls="bg-amber-100 text-amber-700">
                          No punch-out
                        </Pill>
                      )}
                    </td>
                    <td className="td">
                      {d.outTime ? fmtHours(d.hours) : "—"}
                    </td>
                    <td className="td">
                      {d.otHours ? (
                        <span className="font-semibold text-brand">
                          {fmtHours(d.otHours)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="td">
                      <Tick
                        value={state.attendance[date]?.[e.id]?.shoes || ""}
                        onChange={(v) => setFlag(e.id, "shoes", v)}
                      />
                    </td>
                    <td className="td">
                      <Tick
                        value={state.attendance[date]?.[e.id]?.uniform || ""}
                        onChange={(v) => setFlag(e.id, "uniform", v)}
                      />
                    </td>
                    <td className="td">
                      <ResultBadge d={d} />{" "}
                      {d.manual && (
                        <span className="text-[10px] text-slate-400">
                          manual
                        </span>
                      )}
                    </td>
                    <td className="td text-xs text-slate-500">
                      {d.holiday || (d.weekOff ? "Week off" : "")} {d.note}
                    </td>
                    <td className="td text-right">
                      <button
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                        onClick={() => setTarget({ emp: e, date })}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        title="Warning letter"
                        className="rounded p-1.5 text-red-500 hover:bg-red-50"
                        onClick={() => setWarnEmp(e)}
                      >
                        <AlertTriangle size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "monthly" && (
        <Card pad={false} title={monthLabel(mk)} action={<Legend />}>
          <div className="overflow-x-auto">
            <table className="border-collapse text-center">
              <thead>
                <tr>
                  <th className="th sticky left-0 z-10 min-w-[180px] text-left">
                    Employee
                  </th>
                  {days.map((d) => (
                    <th
                      key={d}
                      className={`th px-1 text-center ${new Date(d).getDay() === 0 ? "text-red-400" : ""}`}
                    >
                      <div>{d.slice(8)}</div>
                      <div className="text-[9px] font-normal normal-case">
                        {dayName(d).slice(0, 2)}
                      </div>
                    </th>
                  ))}
                  {[
                    "P",
                    "HD",
                    "EL",
                    "CL",
                    "A",
                    "WO",
                    "H",
                    "Late",
                    "OT hrs",
                    "Paid days",
                    "Punctual %",
                  ].map((h) => (
                    <th key={h} className="th text-center">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {grid.map(({ e, s }) => (
                  <tr key={e.id}>
                    <td className="td sticky left-0 bg-white text-left font-medium">
                      {e.name}
                    </td>
                    {s.days.map((d) => (
                      <td key={d.date} className="px-0.5 py-1">
                        <button
                          onClick={() => setTarget({ emp: e, date: d.date })}
                          title={
                            d.holiday ||
                            (d.inTime
                              ? `${timeLabel(d.inTime)} – ${timeLabel(d.outTime)}`
                              : "")
                          }
                        >
                          <ResultBadge d={d} />
                        </button>
                      </td>
                    ))}
                    {[
                      s.counts.P,
                      s.counts.HD,
                      s.counts.EL,
                      s.counts.CL,
                      s.counts.A,
                      s.counts.WO,
                      s.counts.HOL,
                      s.late,
                      s.otHours.toFixed(1),
                      s.paidDays,
                      s.punctuality + "%",
                    ].map((v, i) => (
                      <td key={i} className="td text-center font-medium">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <DayEditor target={target} onClose={() => setTarget(null)} />
      {warnEmp && (
        <WarningLetter
          key={warnEmp.id}
          emp={warnEmp}
          onClose={() => setWarnEmp(null)}
        />
      )}
    </div>
  );
}
