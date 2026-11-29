import { useState, useMemo } from "react";
import { LogIn, LogOut, FileSpreadsheet, FileText } from "lucide-react";
import { useStore } from "../lib/store.jsx";
import {
  punch,
  dayInfo,
  monthSummary,
  MANUAL_OPTIONS,
  STATUS,
} from "../lib/attendance.js";
import { todayKey, timeLabel, fmtHours, dayName } from "../lib/date.js";
import { Card, StatusBadge, Pill, Tick } from "./ui.jsx";
import TimeType from "./TimeType.jsx";
import usePersist from "../lib/usePersist.js";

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

export default function EmployeeSheet({ mk }) {
  const { state, update } = useStore();
  const staff = state.employees.filter((e) => e.active !== false);
  const [empId, setEmpId] = usePersist("att_emp", staff[0]?.id || "");
  const [msg, setMsg] = useState("");
  const emp = staff.find((e) => e.id === empId) || staff[0];
  const sum = useMemo(
    () =>
      emp ? monthSummary(emp, mk, state.settings, state.attendance) : null,
    [emp, mk, state],
  );
  if (!emp) return <Card>Add an employee first.</Card>;
  const today = dayInfo(emp, todayKey(), state.settings, state.attendance);

  const doPunch = (kind) => {
    const r = punch(state.attendance, emp.id, kind);
    if (!r)
      return setMsg(
        kind === "in" ? "Already punched in today." : "Punch in first.",
      );
    update((s) => {
      (s.attendance[r.date] ||= {})[emp.id] = r.rec;
      return s;
    });
    setMsg(`${emp.name} punched ${kind} successfully.`);
  };

  const setField = (date, field, value) =>
    update((s) => {
      const day = (s.attendance[date] ||= {});
      const r = { ...(day[emp.id] || {}) };
      if (value !== "" && value != null)
        r[field] =
          field === "status" || field === "shoes" || field === "uniform"
            ? value
            : field === "ot"
              ? Number(value)
              : toIso(date, value);
      else delete r[field];
      if (Object.keys(r).length) day[emp.id] = r;
      else delete day[emp.id];
      return s;
    });
  // tick / cross / clear for every day of the month for this employee
  const flagMonth = (field, val) =>
    update((s) => {
      for (const d of sum.days) {
        if (d.date > todayKey()) continue; // skip future days
        const day = (s.attendance[d.date] ||= {});
        const r = { ...(day[emp.id] || {}) };
        if (val) r[field] = val;
        else delete r[field];
        if (Object.keys(r).length) day[emp.id] = r;
        else delete day[emp.id];
      }
      return s;
    });
  const exp = async (kind) => {
    const x = await import("../lib/exporters.js");
    if (kind === "xlsx") x.employeeXlsx(state, emp.id, mk);
    else x.employeePdf(state, emp.id, mk);
  };

  const box = (label, v) => (
    <div className="rounded-lg bg-slate-50 p-3 text-center">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-bold">{v}</div>
    </div>
  );

  return (
    <div className="space-y-6">
      <Card title="Select employee">
        <div className="flex flex-wrap items-center gap-3">
          <select
            className="input w-72"
            value={emp.id}
            onChange={(e) => {
              setEmpId(e.target.value);
              setMsg("");
            }}
          >
            {staff.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.id})
              </option>
            ))}
          </select>
          <button
            className="btn-primary"
            disabled={!!today.inTime}
            onClick={() => doPunch("in")}
          >
            <LogIn size={16} /> Punch In now
          </button>
          <button
            className="btn-ghost"
            disabled={!today.inTime}
            onClick={() => doPunch("out")}
          >
            <LogOut size={16} /> Punch Out now
          </button>
          <span className="text-sm text-slate-500">
            Today: In {timeLabel(today.inTime)} · Out {timeLabel(today.outTime)}
          </span>
          <div className="ml-auto flex gap-2">
            <button className="btn-ghost" onClick={() => exp("xlsx")}>
              <FileSpreadsheet size={16} /> Excel
            </button>
            <button className="btn-ghost" onClick={() => exp("pdf")}>
              <FileText size={16} /> PDF
            </button>
          </div>
        </div>
        {msg && <p className="mt-2 text-sm text-emerald-600">{msg}</p>}
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-10">
        {box("Present", sum.counts.P)}
        {box("Half day", sum.counts.HD)}
        {box("Absent", sum.counts.A)}
        {box("Leaves", sum.counts.EL + sum.counts.CL)}
        {box("Late", sum.late)}
        {box("Overtime", fmtHours(sum.otHours))}
        {box("Total hours", fmtHours(sum.hours))}
        {box("Paid days", sum.paidDays)}
        {box(
          "Shoes ✘ days",
          sum.days.filter(
            (d) => state.attendance[d.date]?.[emp.id]?.shoes === "N",
          ).length,
        )}
        {box(
          "Uniform ✘ days",
          sum.days.filter(
            (d) => state.attendance[d.date]?.[emp.id]?.uniform === "N",
          ).length,
        )}
      </div>

      <Card
        pad={false}
        title={`${emp.name} · type punch in / out times, they save when you click outside the box`}
      >
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full">
            <thead>
              <tr>
                {[
                  "Date",
                  "Day",
                  "Punch in",
                  "Punch out",
                  "Hours",
                  "Overtime",
                  "Shoes",
                  "Uniform",
                  "Result",
                  "Override",
                ].map((h, i) => (
                  <th
                    key={h}
                    className={`th sticky top-0 bg-slate-100 ${i === 0 ? "left-0 z-30" : "z-20"}`}
                  >
                    {h}
                    {(h === "Shoes" || h === "Uniform") && (
                      <span className="ml-1 whitespace-nowrap normal-case">
                        <button
                          className="rounded bg-emerald-100 px-1 text-emerald-700"
                          title="Tick all days"
                          onClick={() => flagMonth(h.toLowerCase(), "Y")}
                        >
                          ✔all
                        </button>{" "}
                        <button
                          className="rounded bg-red-100 px-1 text-red-700"
                          title="Cross all days"
                          onClick={() => flagMonth(h.toLowerCase(), "N")}
                        >
                          ✘all
                        </button>{" "}
                        <button
                          className="rounded bg-slate-100 px-1 text-slate-500"
                          title="Clear all"
                          onClick={() => flagMonth(h.toLowerCase(), "")}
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
              {sum.days.map((d) => {
                const manual = state.attendance[d.date]?.[emp.id]?.status || "";
                const blank = d.code === "A" && !d.inTime && !manual;
                return (
                  <tr
                    key={d.date}
                    className={d.weekOff || d.holiday ? "bg-slate-50" : ""}
                  >
                    <td
                      className={`td sticky left-0 z-10 whitespace-nowrap ${d.weekOff || d.holiday ? "bg-slate-50" : "bg-white"}`}
                    >
                      {d.date.split("-").reverse().join("-")}
                    </td>
                    <td className="td">{dayName(d.date).slice(0, 3)}</td>
                    <td className="td">
                      <TimeType
                        ap="AM"
                        key={d.date + "in" + d.inTime}
                        value={hhmm(d.inTime)}
                        onChange={(v) => setField(d.date, "in", v)}
                      />
                    </td>
                    <td className="td">
                      <TimeType
                        ap="PM"
                        key={d.date + "out" + d.outTime}
                        value={hhmm(d.outTime)}
                        onChange={(v) => setField(d.date, "out", v)}
                      />
                    </td>
                    <td className="td">
                      {d.outTime ? fmtHours(d.hours) : "—"}
                    </td>
                    <td className="td">
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        placeholder="auto"
                        className="input w-24"
                        key={d.date + "ot" + d.otHours}
                        defaultValue={d.otHours || ""}
                        onBlur={(ev) =>
                          ev.target.value !== String(d.otHours || "") &&
                          setField(d.date, "ot", ev.target.value)
                        }
                      />
                    </td>
                    <td className="td">
                      <Tick
                        value={state.attendance[d.date]?.[emp.id]?.shoes || ""}
                        onChange={(v) => setField(d.date, "shoes", v)}
                      />
                    </td>
                    <td className="td">
                      <Tick
                        value={
                          state.attendance[d.date]?.[emp.id]?.uniform || ""
                        }
                        onChange={(v) => setField(d.date, "uniform", v)}
                      />
                    </td>
                    <td className="td">
                      {!blank && <StatusBadge code={d.code} />}{" "}
                      {d.late && (
                        <Pill cls="bg-red-100 text-red-600">Late</Pill>
                      )}
                    </td>
                    <td className="td">
                      <select
                        className="input w-36"
                        value={manual}
                        onChange={(ev) =>
                          setField(d.date, "status", ev.target.value)
                        }
                      >
                        <option value="">Auto</option>
                        {MANUAL_OPTIONS.map((k) => (
                          <option key={k} value={k}>
                            {STATUS[k].label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
