import { useEffect, useState } from "react";
import {
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  Send,
  Cloud,
  CloudOff,
  RefreshCw,
  CalendarCheck,
  Timer,
  Hourglass,
  Target,
  MapPin,
  Smartphone,
} from "lucide-react";
import { useStore } from "../../lib/store.jsx";
import { punch, dayInfo, monthSummary, leaveUsed } from "../../lib/attendance.js";
import {
  todayKey,
  monthKey,
  timeLabel,
  monthLabel,
  fmtHours,
} from "../../lib/date.js";
import { sha256, checkPin } from "../../lib/auth.js";
import MonthCalendar, { Legend } from "../../components/MonthCalendar.jsx";
import { Card, Stat, Modal, Field, MonthPicker, Tick } from "../../components/ui.jsx";
import BrandBar from "../../components/BrandBar.jsx";
import LocationTracker from "../../components/LocationTracker.jsx";
import WorkSheet from "../../components/WorkSheet.jsx";
import LeaveRequest from "../../components/LeaveRequest.jsx";
import { getDeviceLabel } from "../../lib/syncEngine.js";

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

export default function Punch() {
  const {
    state,
    session,
    syncMeta,
    syncNow,
    update,
    saveAttendanceCell,
    pushGranularItem,
  } = useStore();
  const emp = state.employees.find((e) => e.id === session.empId);
  const [now, setNow] = useState(new Date());
  const [mk, setMk] = useState(monthKey());
  const [msg, setMsg] = useState(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!emp) {
    return (
      <Card>
        <div className="py-6 text-center">
          <p className="font-semibold text-slate-700">Employee profile syncing…</p>
          <button className="btn-primary mt-3" onClick={syncNow}>
            <RefreshCw size={15} /> Refresh from Cloud
          </button>
        </div>
      </Card>
    );
  }

  const t = state.settings.timing;
  const todayDate = todayKey();
  const today = dayInfo(emp, todayDate, state.settings, state.attendance);
  const rawToday = state.attendance?.[todayDate]?.[emp.id] || {};
  const sum = monthSummary(emp, mk, state.settings, state.attendance);
  const year = Number(mk.slice(0, 4));
  leaveUsed(emp, year, state.attendance);
  const SL = state.settings.salary;
  const lateFine = Math.max(0, sum.late - (SL.lateFree ?? 3)) * (SL.lateFine ?? 0);
  const notes = state.notices || [];

  const doPunch = (kind) => {
    const r = punch(state.attendance, emp.id, kind);
    if (!r) {
      setMsg({
        ok: false,
        text: kind === "in" ? "You have already punched in today." : "Punch in first.",
      });
      return;
    }
    saveAttendanceCell(
      r.date,
      emp.id,
      {
        ...r.rec,
        source: "mobile-punch",
        device: getDeviceLabel(),
      },
      { actor: emp.id, source: "mobile-punch" },
    );
    setMsg({
      ok: true,
      text:
        kind === "in"
          ? "Punched in & synced to Office!"
          : "Punched out & synced to Office! Have a good evening!",
    });
  };

  const clock = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const dateStr = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const canIn = !today.inTime;
  const canOut = !!today.inTime;

  return (
    <div className="space-y-6 pb-20 sm:pb-6">
      <BrandBar />

      {/* Live Sync Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-2.5 text-xs shadow-sm backdrop-blur">
        <div className="flex items-center gap-2">
          {syncMeta.status === "offline" ? (
            <CloudOff size={15} className="text-amber-500" />
          ) : (
            <Cloud size={15} className="text-emerald-600" />
          )}
          <span className="font-semibold text-slate-700">
            {syncMeta.status === "offline"
              ? `Offline Mode (${syncMeta.queueCount} pending sync)`
              : syncMeta.status === "syncing"
                ? "Syncing with Office…"
                : "Connected · Auto-syncing with Office"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <span className="hidden items-center gap-1 sm:inline-flex">
            <Smartphone size={13} /> {getDeviceLabel()}
          </span>
          <button
            type="button"
            onClick={syncNow}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200"
          >
            <RefreshCw size={12} className={syncMeta.status === "syncing" ? "animate-spin" : ""} />{" "}
            Sync
          </button>
        </div>
      </div>

      {/* Hero Punch Card */}
      <div className="card-lux overflow-hidden">
        <div className="relative overflow-hidden bg-gradient-to-br from-brand via-brand to-brand-dark p-6 text-center text-white sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-black/15 blur-2xl" />
          <div className="relative">
            <div className="text-xs font-medium uppercase tracking-widest text-white/80 sm:text-sm">
              {dateStr}
            </div>
            <div className="my-2 font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-6xl">
              {clock}
            </div>
            <div className="text-sm text-white/90">
              {emp.photos?.length > 0 && (
                <div className="mb-3 flex justify-center gap-3">
                  {emp.photos.map((p, i) => (
                    <img
                      key={i}
                      src={p}
                      alt=""
                      className="h-20 w-20 rounded-full object-cover ring-4 ring-white/60 shadow-lg"
                    />
                  ))}
                </div>
              )}
              Hello <b className="text-white">{emp.name}</b> · {emp.designation} ·{" "}
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold">
                {emp.id}
              </span>
            </div>

            <LocationTracker emp={emp} />

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => doPunch("in")}
                disabled={!canIn}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-base font-bold text-emerald-700 shadow-xl transition hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 sm:flex-initial sm:px-8"
              >
                <LogIn size={20} /> Punch In
              </button>
              <button
                onClick={() => doPunch("out")}
                disabled={!canOut}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-base font-bold text-red-600 shadow-xl transition hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 sm:flex-initial sm:px-8"
              >
                <LogOut size={20} /> Punch Out
              </button>
              <button
                type="button"
                onClick={() => setSubmitOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/15 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25 sm:w-auto"
              >
                <Send size={16} /> Add / Update Attendance Data
              </button>
            </div>

            {msg && (
              <div
                className={`mx-auto mt-4 flex max-w-md items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-md ${msg.ok ? "bg-emerald-500/30 ring-1 ring-white/30" : "bg-red-500/80"}`}
              >
                {msg.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                {msg.text}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-slate-100 bg-white text-center">
          <div className="p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Punch In
            </div>
            <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {timeLabel(today.inTime)}
            </div>
            {today.late && (
              <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">
                Late
              </span>
            )}
          </div>
          <div className="p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Punch Out
            </div>
            <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {timeLabel(today.outTime)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Worked
            </div>
            <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {today.outTime
                ? fmtHours(today.hours)
                : today.inTime
                  ? "In progress"
                  : "—"}
            </div>
          </div>
        </div>

        {(rawToday.siteName || rawToday.note || rawToday.shoes || rawToday.uniform) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              {rawToday.siteName && (
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <MapPin size={13} className="text-brand" /> {rawToday.siteName}
                </span>
              )}
              {rawToday.shoes && <span>Shoes: <b>{rawToday.shoes}</b></span>}
              {rawToday.uniform && <span>Uniform: <b>{rawToday.uniform}</b></span>}
              {rawToday.note && <span className="text-slate-500">Note: {rawToday.note}</span>}
            </div>
            <button
              type="button"
              onClick={() => setSubmitOpen(true)}
              className="font-semibold text-brand hover:underline"
            >
              Edit today&apos;s entry
            </button>
          </div>
        )}
      </div>

      <p className="-mt-3 text-center text-xs text-slate-400">
        Office time {t.loginTime} – {t.logoutTime} · Late after {t.graceTime} · Overtime after {t.otStart}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">
          My attendance · {monthLabel(mk)}
        </h2>
        <div className="flex gap-2">
          <MonthPicker value={mk} onChange={setMk} />
          <button className="btn-ghost" onClick={() => setPinOpen(true)}>
            <KeyRound size={16} /> PIN
          </button>
        </div>
      </div>

      {(lateFine > 0 || notes.length > 0) && (
        <div className="space-y-2">
          {lateFine > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              You have {sum.late} late marks in {monthLabel(mk)}. Late fine: ₹{lateFine} (
              {SL.lateFree ?? 3} late marks are free, then ₹{SL.lateFine} each).
            </div>
          )}
          {notes.map((n) => (
            <div
              key={n.id}
              className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              {n.text}
              <div className="text-[10px] text-amber-600">
                {new Date(n.created_at).toLocaleDateString("en-IN")}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat
          icon={CalendarCheck}
          tone="green"
          label="Present days"
          value={sum.counts.P}
          sub={`${sum.counts.HD} half day`}
        />
        <Stat
          icon={Timer}
          tone="amber"
          label="Late marks"
          value={sum.late}
          sub={`Punctuality ${sum.punctuality}%`}
        />
        <Stat icon={Hourglass} label="Overtime" value={fmtHours(sum.otHours)} />
        <Stat
          icon={Target}
          tone="purple"
          label="Leaves taken"
          value={sum.counts.EL + sum.counts.CL}
          sub={`CL ${sum.counts.CL} · EL ${sum.counts.EL}`}
        />
        <Stat icon={Target} tone="red" label="Absent" value={sum.counts.A} />
        <Stat
          icon={Target}
          label="Leave balance (month)"
          value={`CL ${Math.max(0, 1 - sum.counts.CL)} · EL ${Math.max(0, 1 - sum.counts.EL)}`}
          sub="1 paid CL + 1 paid EL"
        />
      </div>

      <Card title="Calendar" action={<Legend />}>
        <MonthCalendar emp={emp} mk={mk} state={state} />
      </Card>
      <LeaveRequest emp={emp} />
      <WorkSheet empId={emp.id} />

      <SubmitAttendanceModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        emp={emp}
        date={todayDate}
        existing={rawToday}
        onSave={(rec) => {
          saveAttendanceCell(todayDate, emp.id, rec, {
            actor: emp.id,
            source: "mobile-submit",
          });
          setMsg({
            ok: true,
            text: "Attendance & daily details updated and sent to Admin!",
          });
        }}
      />

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        emp={emp}
        update={update}
        pushGranularItem={pushGranularItem}
      />
    </div>
  );
}

function SubmitAttendanceModal({ open, onClose, emp, date, existing, onSave }) {
  const [f, setF] = useState({
    in: "",
    out: "",
    siteName: "",
    shoes: "",
    uniform: "",
    note: "",
  });
  const [initKey, setInitKey] = useState("");

  if (!open) {
    if (initKey) setInitKey("");
    return null;
  }
  const curKey = `${date}:${emp.id}:${existing?.updatedAt || ""}`;
  if (initKey !== curKey) {
    setInitKey(curKey);
    setF({
      in: hhmm(existing?.in),
      out: hhmm(existing?.out),
      siteName: existing?.siteName || "",
      shoes: existing?.shoes || "Y",
      uniform: existing?.uniform || "Y",
      note: existing?.note || "",
    });
  }

  const submit = () => {
    const rec = {
      ...(existing || {}),
      in: f.in ? toIso(date, f.in) : existing?.in || "",
      out: f.out ? toIso(date, f.out) : existing?.out || "",
      siteName: f.siteName.trim(),
      shoes: f.shoes,
      uniform: f.uniform,
      note: f.note.trim(),
      source: "mobile-submit",
      device: getDeviceLabel(),
      submittedAt: new Date().toISOString(),
    };
    Object.keys(rec).forEach((k) => rec[k] === "" && delete rec[k]);
    onSave(rec);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Update Today's Attendance · ${emp.name}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={submit}>
            <Send size={15} /> Submit to Admin
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800">
          Updates here sync immediately to the Office Admin dashboard. Admin can review, edit, or approve your entry.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Punch In Time">
            <input
              type="time"
              className="input"
              value={f.in}
              onChange={(e) => setF((x) => ({ ...x, in: e.target.value }))}
            />
          </Field>
          <Field label="Punch Out Time">
            <input
              type="time"
              className="input"
              value={f.out}
              onChange={(e) => setF((x) => ({ ...x, out: e.target.value }))}
            />
          </Field>
        </div>
        <Field label="Site / Location Visited">
          <input
            className="input"
            placeholder="e.g. Mysore Mall / Client Office"
            value={f.siteName}
            onChange={(e) => setF((x) => ({ ...x, siteName: e.target.value }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Safety Shoes">
            <Tick value={f.shoes} onChange={(v) => setF((x) => ({ ...x, shoes: v }))} />
          </Field>
          <Field label="Company Uniform">
            <Tick value={f.uniform} onChange={(v) => setF((x) => ({ ...x, uniform: v }))} />
          </Field>
        </div>
        <Field label="Work Remarks / Note">
          <textarea
            rows={2}
            className="input"
            placeholder="Any note for Admin (e.g. client site arrival, overtime reason)…"
            value={f.note}
            onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))}
          />
        </Field>
      </div>
    </Modal>
  );
}

function PinModal({ open, onClose, emp, update, pushGranularItem }) {
  const [oldP, setOld] = useState("");
  const [n1, setN1] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  const save = async () => {
    setErr("");
    if (!(await checkPin(emp, oldP))) return setErr("Current PIN is wrong");
    if (!/^\d{4}$/.test(n1)) return setErr("New PIN must be 4 digits");
    const h = await sha256(n1);
    update((s) => {
      const e = s.employees.find((x) => x.id === emp.id);
      if (e) {
        e.pinHash = h;
        delete e.pin;
      }
      return s;
    });
    pushGranularItem(`emp_pin:${emp.id}`, {
      pinHash: h,
      updatedAt: new Date().toISOString(),
    });
    setOk(true);
    setOld("");
    setN1("");
  };
  return (
    <Modal
      open={open}
      onClose={() => {
        setOk(false);
        onClose();
      }}
      title="Change my PIN"
      footer={
        <button className="btn-primary" onClick={save}>
          Save PIN
        </button>
      }
    >
      <div className="space-y-3">
        <Field label="Current PIN">
          <input
            className="input"
            type="password"
            value={oldP}
            onChange={(e) => setOld(e.target.value)}
          />
        </Field>
        <Field label="New 4-digit PIN">
          <input
            className="input"
            type="password"
            maxLength={4}
            value={n1}
            onChange={(e) => setN1(e.target.value)}
          />
        </Field>
        {err && <div className="text-sm text-red-600">{err}</div>}
        {ok && <div className="text-sm text-emerald-600">PIN changed & synced.</div>}
      </div>
    </Modal>
  );
}
