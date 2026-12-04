import { useState, useMemo, useRef } from "react";
import {
  Pencil,
  Trash2,
  FileSpreadsheet,
  AlertTriangle,
  Upload,
  Download,
  Smartphone,
  LayoutGrid,
  Table as TableIcon,
  MapPin,
  CheckCircle2,
} from "lucide-react";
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
import {
  parseAttendanceUpload,
  downloadAttendanceTemplate,
} from "../../lib/importers.js";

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
  const { state, saveAttendanceCell } = useStore();
  const [f, setF] = useState(null);
  const rec = target
    ? state.attendance[target.date]?.[target.emp.id] || {}
    : {};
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
      siteName: rec.siteName || "",
      shoes: rec.shoes || "",
      uniform: rec.uniform || "",
    });
  }
  if (!target || !f) return null;

  const save = () => {
    const r = {
      ...rec,
      in: toIso(target.date, f.in),
      out: toIso(target.date, f.out),
      status: f.status,
      note: f.note,
      siteName: f.siteName,
      shoes: f.shoes,
      uniform: f.uniform,
      source: rec.source || "admin",
    };
    Object.keys(r).forEach((k) => !r[k] && delete r[k]);
    saveAttendanceCell(
      target.date,
      target.emp.id,
      Object.keys(r).length ? r : null,
      { actor: "admin", source: "admin-edit" },
    );
    onClose();
  };

  const del = () => {
    if (
      !confirm(
        `Delete attendance record for ${target.emp.name} on ${prettyDate(target.date)}?`,
      )
    )
      return;
    saveAttendanceCell(target.date, target.emp.id, null, {
      actor: "admin",
      source: "admin-delete",
    });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`${target.emp.name} · ${prettyDate(target.date)}`}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <button type="button" className="btn-danger" onClick={del}>
            <Trash2 size={15} /> Delete Record
          </button>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button className="btn-primary" onClick={save}>
              Save
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {rec.source && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <Smartphone size={14} className="text-brand" />
            Source: <b className="uppercase">{rec.source}</b>
            {rec.device && <span>· {rec.device}</span>}
            {rec.updatedAt && (
              <span>· Updated {new Date(rec.updatedAt).toLocaleString("en-IN")}</span>
            )}
          </div>
        )}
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
                className={`rounded-xl border px-3 py-1.5 text-sm font-medium transition ${f.status === k ? "border-brand bg-brand text-white shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"}`}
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
        <Field label="Site / Location">
          <input
            className="input"
            value={f.siteName}
            onChange={(e) => setF({ ...f, siteName: e.target.value })}
            placeholder="e.g. Office / Site visit"
          />
        </Field>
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
  const {
    state,
    update,
    saveAttendanceCell,
    triggerDailyFileBackup,
    recordAudit,
  } = useStore();
  const [tab, setTab] = usePersist("att_tab", "daily");
  const [viewMode, setViewMode] = usePersist("att_view_mode", "auto"); // auto | cards | table
  const [date, setDate] = useState(todayKey());
  const [mk, setMk] = useState(monthKey());
  const [target, setTarget] = useState(null);
  const [warnEmp, setWarnEmp] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [uploadErr, setUploadErr] = useState("");
  const [banner, setBanner] = useState("");
  const fileRef = useRef();

  const staff = state.employees.filter((e) => e.active !== false);

  const daily = useMemo(
    () =>
      staff.map((e) => ({
        e,
        raw: state.attendance?.[date]?.[e.id] || {},
        d: dayInfo(e, date, state.settings, state.attendance),
      })),
    [state, date, staff],
  );
  const grid = useMemo(
    () =>
      staff.map((e) => ({
        e,
        s: monthSummary(e, mk, state.settings, state.attendance),
      })),
    [state, mk, staff],
  );
  const days = monthDays(mk);

  const setPunch = (empId, dt, field, val) => {
    const cur = { ...(state.attendance?.[dt]?.[empId] || {}) };
    if (val) cur[field] = toIso(dt, val);
    else delete cur[field];
    saveAttendanceCell(dt, empId, Object.keys(cur).length ? cur : null, {
      actor: "admin",
      source: "admin-inline",
    });
  };

  const punchNow = (empId, kind) => {
    const p = punch(state.attendance, empId, kind);
    if (p) {
      saveAttendanceCell(p.date, empId, p.rec, {
        actor: "admin",
        source: "admin-punch",
      });
    }
  };

  const deleteDayRecord = (emp, dt) => {
    if (!confirm(`Delete attendance for ${emp.name} on ${prettyDate(dt)}?`))
      return;
    saveAttendanceCell(dt, emp.id, null, {
      actor: "admin",
      source: "admin-delete",
    });
    setBanner(`Deleted ${emp.name}'s attendance for ${prettyDate(dt)}.`);
  };

  const setFlag = (empId, field, val) => {
    const cur = { ...(state.attendance?.[date]?.[empId] || {}) };
    if (val) cur[field] = val;
    else delete cur[field];
    saveAttendanceCell(date, empId, Object.keys(cur).length ? cur : null, {
      actor: "admin",
      source: "admin-flag",
    });
  };

  const flagAll = (field, val) => {
    update((s) => {
      const day = (s.attendance[date] ||= {});
      const now = new Date().toISOString();
      for (const e of s.employees.filter((x) => x.active !== false)) {
        const r = { ...(day[e.id] || {}) };
        if (val) r[field] = val;
        else delete r[field];
        if (Object.keys(r).length) {
          r.updatedAt = now;
          r.updatedBy = "admin";
          day[e.id] = r;
        } else delete day[e.id];
      }
      return s;
    });
  };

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
      const now = new Date().toISOString();
      for (const e of s.employees.filter((x) => x.active !== false)) {
        if (day[e.id]?.in || day[e.id]?.status) continue;
        day[e.id] = {
          ...(day[e.id] || {}),
          in: toIso(date, t.loginTime),
          out: toIso(date, t.logoutTime),
          source: "admin-bulk",
          updatedAt: now,
          updatedBy: "admin",
        };
      }
      return s;
    });
    triggerDailyFileBackup(`Marked all present for ${date}`);
  };

  const onSelectUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr("");
    try {
      const res = await parseAttendanceUpload(file, state.employees, date);
      setUploadPreview({ fileName: file.name, ...res });
      setUploadOpen(true);
    } catch (err) {
      setUploadErr(err?.message || "Could not read file");
      setUploadOpen(true);
    }
    e.target.value = "";
  };

  const applyUpload = async () => {
    if (!uploadPreview?.parsed?.length) return;
    const now = new Date().toISOString();
    update((s) => {
      for (const item of uploadPreview.parsed) {
        const day = (s.attendance[item.date] ||= {});
        day[item.emp.id] = {
          ...(day[item.emp.id] || {}),
          ...item.rec,
          updatedAt: now,
          updatedBy: "admin",
          source: "excel-upload",
        };
      }
      return s;
    });
    recordAudit("attendance_upload", uploadPreview.fileName, {
      count: uploadPreview.parsed.length,
      date,
    });
    await triggerDailyFileBackup(`Uploaded attendance file: ${uploadPreview.fileName}`);
    setBanner(
      `Imported ${uploadPreview.parsed.length} attendance records & saved today's backup file!`,
    );
    setUploadOpen(false);
    setUploadPreview(null);
  };

  const exportXlsx = async () => {
    const { attendanceXlsx } = await import("../../lib/exporters.js");
    attendanceXlsx(state, mk);
  };

  const mobileSubmitted = daily.filter(
    (x) => x.raw.source && x.raw.source.startsWith("mobile"),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance"
        sub="Phone A/B/C punches & Admin uploads sync live to Supabase and auto-save today's daily file."
      >
        <div className="flex flex-wrap rounded-xl bg-slate-200/70 p-1 text-sm">
          {[
            ["daily", "Daily"],
            ["employee", "Individual"],
            ["monthly", "Monthly grid"],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${tab === k ? "bg-white text-brand shadow-sm" : "text-slate-600"}`}
            >
              {l}
            </button>
          ))}
        </div>
        {tab === "daily" ? (
          <input
            type="date"
            className="input w-40"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        ) : (
          <MonthPicker value={mk} onChange={setMk} />
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv,.json"
          hidden
          onChange={onSelectUploadFile}
        />
        <button
          className="btn-primary"
          onClick={() => {
            setUploadErr("");
            setUploadPreview(null);
            setUploadOpen(true);
          }}
        >
          <Upload size={16} /> Upload Attendance
        </button>
        <button className="btn-ghost" onClick={exportXlsx}>
          <FileSpreadsheet size={16} /> Excel
        </button>
      </PageHeader>

      {banner && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={16} /> {banner}
          </span>
          <button
            className="text-xs underline"
            onClick={() => setBanner("")}
          >
            Dismiss
          </button>
        </div>
      )}

      {tab !== "employee" && <AdminPunch />}

      {/* Mobile phone submissions summary strip */}
      {tab === "daily" && mobileSubmitted.length > 0 && (
        <Card
          title={`Live Phone Updates · ${mobileSubmitted.length} received for ${prettyDate(date)}`}
          sub="Punched or submitted from employee phones (Admin can edit or delete any card)"
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mobileSubmitted.map(({ e, d, raw }) => (
              <div
                key={e.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/90 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{e.name}</div>
                      <div className="text-xs text-slate-500">
                        {e.id} · {e.designation}
                      </div>
                    </div>
                    <StatusBadge code={d.code} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-100/70 p-2.5 text-xs">
                    <div>
                      <span className="text-slate-400">In:</span>{" "}
                      <b className="text-slate-800">{timeLabel(d.inTime)}</b>
                    </div>
                    <div>
                      <span className="text-slate-400">Out:</span>{" "}
                      <b className="text-slate-800">{timeLabel(d.outTime)}</b>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 font-semibold text-brand">
                      <Smartphone size={11} /> {raw.device || "Mobile"}
                    </span>
                    {raw.siteName && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} /> {raw.siteName}
                      </span>
                    )}
                  </div>
                  {raw.note && (
                    <p className="mt-2 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-800">
                      {raw.note}
                    </p>
                  )}
                </div>
                <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    className="btn-ghost px-2.5 py-1 text-xs"
                    onClick={() => setTarget({ emp: e, date })}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    className="btn-danger px-2.5 py-1 text-xs"
                    onClick={() => deleteDayRecord(e, date)}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "employee" && <EmployeeSheet mk={mk} />}

      {tab === "daily" && (
        <Card
          pad={false}
          title={`${prettyDate(date)} (${dayName(date)})`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">
                {daily.filter((r) => r.d.inTime).length} of {staff.length} punched in
              </span>
              <div className="hidden rounded-lg bg-slate-100 p-0.5 md:flex">
                <button
                  type="button"
                  title="Table view"
                  onClick={() => setViewMode("table")}
                  className={`rounded-md p-1.5 ${viewMode !== "cards" ? "bg-white text-brand shadow-sm" : "text-slate-500"}`}
                >
                  <TableIcon size={14} />
                </button>
                <button
                  type="button"
                  title="Card view"
                  onClick={() => setViewMode("cards")}
                  className={`rounded-md p-1.5 ${viewMode === "cards" ? "bg-white text-brand shadow-sm" : "text-slate-500"}`}
                >
                  <LayoutGrid size={14} />
                </button>
              </div>
              <button className="btn-ghost" onClick={fillDefault}>
                Mark all present
              </button>
            </div>
          }
        >
          {/* Mobile & Card View */}
          <div className={viewMode === "cards" ? "grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-3 p-4 md:hidden"}>
            {daily.map(({ e, d, raw }) => (
              <div
                key={e.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{e.name}</div>
                    <div className="text-xs text-slate-400">
                      {e.id} · {e.designation}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ResultBadge d={d} />
                    {d.late && <Pill cls="bg-red-100 text-red-600">Late</Pill>}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-slate-500">Punch in</div>
                    <input
                      type="time"
                      className="input px-2 py-1.5 text-xs"
                      key={e.id + date + "mi" + hhmm(d.inTime)}
                      defaultValue={hhmm(d.inTime)}
                      onBlur={(ev) =>
                        ev.target.value !== hhmm(d.inTime) &&
                        setPunch(e.id, date, "in", ev.target.value)
                      }
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-slate-500">Punch out</div>
                    <input
                      type="time"
                      className="input px-2 py-1.5 text-xs"
                      key={e.id + date + "mo" + hhmm(d.outTime)}
                      defaultValue={hhmm(d.outTime)}
                      onBlur={(ev) =>
                        ev.target.value !== hhmm(d.outTime) &&
                        setPunch(e.id, date, "out", ev.target.value)
                      }
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      Shoes <Tick value={raw.shoes || ""} onChange={(v) => setFlag(e.id, "shoes", v)} />
                    </span>
                    <span className="flex items-center gap-1">
                      Uniform <Tick value={raw.uniform || ""} onChange={(v) => setFlag(e.id, "uniform", v)} />
                    </span>
                  </div>
                  <span>{d.outTime ? fmtHours(d.hours) : "—"}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex gap-1.5">
                    {!d.inTime && date === todayKey() && (
                      <button
                        className="rounded-lg border border-brand/30 bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand"
                        onClick={() => punchNow(e.id, "in")}
                      >
                        Check in
                      </button>
                    )}
                    {d.inTime && !d.outTime && date === todayKey() && (
                      <button
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700"
                        onClick={() => punchNow(e.id, "out")}
                      >
                        Check out
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      onClick={() => setTarget({ emp: e, date })}
                    >
                      <Pencil size={13} className="inline mr-1" /> Edit
                    </button>
                    {(raw.in || raw.out || raw.status || raw.note) && (
                      <button
                        className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                        onClick={() => deleteDayRecord(e, date)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className={viewMode === "cards" ? "hidden" : "hidden overflow-x-auto md:block"}>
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
                {daily.map(({ e, d, raw }) => (
                  <tr key={e.id} className="hover:bg-slate-50/80">
                    <td className="td">
                      <div className="font-medium text-slate-900">{e.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <span>{e.id}</span>
                        {raw.source && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            {raw.source}
                          </span>
                        )}
                      </div>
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
                          className="ml-1 rounded-lg border px-2 py-1 text-xs hover:bg-slate-50"
                          onClick={() => punchNow(e.id, "in")}
                        >
                          Check in
                        </button>
                      )}{" "}
                      {d.late && <Pill cls="bg-red-100 text-red-600">Late</Pill>}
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
                          className="ml-1 rounded-lg border px-2 py-1 text-xs hover:bg-slate-50"
                          onClick={() => punchNow(e.id, "out")}
                        >
                          Check out
                        </button>
                      )}{" "}
                      {d.missedOut && (
                        <Pill cls="bg-amber-100 text-amber-700">No punch-out</Pill>
                      )}
                    </td>
                    <td className="td">{d.outTime ? fmtHours(d.hours) : "—"}</td>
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
                        value={raw.shoes || ""}
                        onChange={(v) => setFlag(e.id, "shoes", v)}
                      />
                    </td>
                    <td className="td">
                      <Tick
                        value={raw.uniform || ""}
                        onChange={(v) => setFlag(e.id, "uniform", v)}
                      />
                    </td>
                    <td className="td">
                      <ResultBadge d={d} />{" "}
                      {d.manual && (
                        <span className="text-[10px] text-slate-400">manual</span>
                      )}
                    </td>
                    <td className="td max-w-[180px] truncate text-xs text-slate-500">
                      {d.holiday || (d.weekOff ? "Week off" : "")}{" "}
                      {raw.siteName ? `[${raw.siteName}] ` : ""}
                      {d.note}
                    </td>
                    <td className="td whitespace-nowrap text-right">
                      <button
                        title="Edit record"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        onClick={() => setTarget({ emp: e, date })}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        title="Delete record"
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        onClick={() => deleteDayRecord(e, date)}
                      >
                        <Trash2 size={15} />
                      </button>
                      <button
                        title="Warning letter"
                        className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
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

      {/* Upload Attendance Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Attendance Sheet (.xlsx / .csv / .json)"
        wide
        footer={
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => downloadAttendanceTemplate(state.employees, date)}
            >
              <Download size={15} /> Sample CSV Template
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => fileRef.current.click()}
            >
              <Upload size={15} /> Choose File
            </button>
            {uploadPreview?.parsed?.length > 0 && (
              <button type="button" className="btn-primary" onClick={applyUpload}>
                Import {uploadPreview.parsed.length} Records &amp; Save Backup
              </button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Upload an Excel (<code>.xlsx</code>), CSV (<code>.csv</code>), or JSON file with columns:{" "}
            <b>Date, Emp ID, Name, Punch In, Punch Out, Status, Shoes, Uniform, Note</b>.
            Imported records update Supabase immediately and create today&apos;s daily backup file automatically.
          </p>
          {uploadErr && (
            <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {uploadErr}
            </div>
          )}
          {uploadPreview && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3 text-sm">
                <span className="rounded-lg bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">
                  Matched: {uploadPreview.parsed.length} rows
                </span>
                {uploadPreview.skipped.length > 0 && (
                  <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-semibold text-amber-700">
                    Skipped: {uploadPreview.skipped.length} rows
                  </span>
                )}
              </div>
              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr>
                      <th className="th">Date</th>
                      <th className="th">Employee</th>
                      <th className="th">In</th>
                      <th className="th">Out</th>
                      <th className="th">Status</th>
                      <th className="th">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {uploadPreview.parsed.slice(0, 50).map((r, i) => (
                      <tr key={i}>
                        <td className="td">{r.date}</td>
                        <td className="td font-medium">
                          {r.emp.name} ({r.emp.id})
                        </td>
                        <td className="td">{r.rec.in ? timeLabel(r.rec.in) : "—"}</td>
                        <td className="td">{r.rec.out ? timeLabel(r.rec.out) : "—"}</td>
                        <td className="td">{r.rec.status || "Auto"}</td>
                        <td className="td">{r.rec.note || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
