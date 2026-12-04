import { dayInfo } from "./attendance.js";
import { calcAll } from "./payroll.js";
import { timeLabel, fmtHours, todayKey, monthKey } from "./date.js";
import { vaultGet, vaultSet, saveDailyVaultSnapshot } from "./vault.js";

const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const toCsv = (head, rows) =>
  [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");

export function stripLogos(state) {
  const c = state?.settings?.company || {};
  return {
    ...state,
    settings: {
      ...state.settings,
      company: { ...c, logo: "", logoLeft: "", logoRight: "" },
    },
  };
}

export function buildDailyAttendancePayload(state, dateKey = todayKey()) {
  const staff = (state.employees || []).filter((e) => e.active !== false);
  const head = [
    "Date",
    "Emp ID",
    "Name",
    "Department",
    "Designation",
    "Punch In",
    "Punch Out",
    "Hours",
    "OT Hours",
    "Shoes",
    "Uniform",
    "Status",
    "Remarks",
    "Source",
    "Device",
    "Updated By",
    "Updated At",
  ];
  const jsonRows = [];
  const csvRows = [];

  for (const e of staff) {
    const raw = state.attendance?.[dateKey]?.[e.id] || {};
    const d = dayInfo(e, dateKey, state.settings, state.attendance);
    const rowObj = {
      date: dateKey,
      empId: e.id,
      name: e.name,
      dept: e.dept || "",
      designation: e.designation || "",
      inTime: d.inTime ? timeLabel(d.inTime) : "",
      inIso: d.inTime || "",
      outTime: d.outTime ? timeLabel(d.outTime) : "",
      outIso: d.outTime || "",
      hours: d.outTime ? fmtHours(d.hours) : "",
      otHours: d.otHours || 0,
      shoes: raw.shoes || "",
      uniform: raw.uniform || "",
      status: d.code || "",
      note: raw.note || "",
      source: raw.source || (raw.in ? "punch" : ""),
      device: raw.device || "",
      updatedBy: raw.updatedBy || "",
      updatedAt: raw.updatedAt || "",
    };
    jsonRows.push(rowObj);
    csvRows.push([
      rowObj.date,
      rowObj.empId,
      rowObj.name,
      rowObj.dept,
      rowObj.designation,
      rowObj.inTime,
      rowObj.outTime,
      rowObj.hours,
      rowObj.otHours,
      rowObj.shoes,
      rowObj.uniform,
      rowObj.status,
      rowObj.note,
      rowObj.source,
      rowObj.device,
      rowObj.updatedBy,
      rowObj.updatedAt,
    ]);
  }

  return {
    attendanceJson: {
      date: dateKey,
      generatedAt: new Date().toISOString(),
      totalStaff: staff.length,
      punchedIn: jsonRows.filter((r) => r.inIso).length,
      records: jsonRows,
    },
    attendanceCsv: toCsv(head, csvRows),
  };
}

export function buildPayslipsPayload(state, mk = monthKey()) {
  const savedMap = state.payslips?.[mk] || {};
  const computed = calcAll(mk, state);
  const rows = computed.map((r) => {
    const saved = savedMap[r.emp.id];
    return saved ? { ...r, ...saved, emp: r.emp } : r;
  });
  const head = [
    "Month",
    "Emp ID",
    "Name",
    "Department",
    "CTC",
    "Paid Days",
    "Earned",
    "Overtime",
    "Bike",
    "KPI",
    "Gross",
    "PF",
    "ESI",
    "Other Ded",
    "Net Pay",
    "Status",
    "Updated At",
  ];
  const jsonRows = rows.map((r) => ({
    month: mk,
    empId: r.emp.id,
    name: r.emp.name,
    dept: r.emp.dept || "",
    ctc: Math.round(r.ctc || 0),
    paidDays: r.paidDays || 0,
    earned: Math.round(r.earned || 0),
    otAmount: Math.round(r.otAmount || 0),
    bike: Math.round(r.bike || 0),
    kpi: Math.round(r.kpi || 0),
    gross: Math.round(r.gross || 0),
    pf: Math.round(r.pf || 0),
    esi: Math.round(r.esi || 0),
    otherDed: Math.round((r.advance || 0) + (r.otherDed || 0) + (r.extraDed || 0)),
    net: Math.round(r.net || 0),
    saved: !!savedMap[r.emp.id],
    updatedAt: savedMap[r.emp.id]?.updatedAt || new Date().toISOString(),
  }));
  const csvRows = jsonRows.map((x) => [
    x.month,
    x.empId,
    x.name,
    x.dept,
    x.ctc,
    x.paidDays,
    x.earned,
    x.otAmount,
    x.bike,
    x.kpi,
    x.gross,
    x.pf,
    x.esi,
    x.otherDed,
    x.net,
    x.saved ? "Saved" : "Auto",
    x.updatedAt,
  ]);
  return {
    payslipsJson: {
      month: mk,
      generatedAt: new Date().toISOString(),
      count: jsonRows.length,
      records: jsonRows,
    },
    payslipsCsv: toCsv(head, csvRows),
  };
}

const isLocalOrigin = () => {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1" || h.endsWith(".local");
};

export async function getLocalServerStatus(dateKey = todayKey()) {
  if (!isLocalOrigin()) return { available: false };
  try {
    const res = await fetch(`/__local-backup/status?date=${encodeURIComponent(dateKey)}`);
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.includes("application/json")) return { available: false };
    return await res.json();
  } catch {
    return { available: false };
  }
}

export async function saveToLocalServer(payload) {
  if (!isLocalOrigin()) return { ok: false };
  try {
    const res = await fetch("/__local-backup/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.includes("application/json")) return { ok: false };
    return await res.json();
  } catch {
    return { ok: false };
  }
}

// Browser File System Access API (Chrome/Edge) for automatic office folder saving even on deployed HTTPS (Vercel)
export async function pickOfficeFolder() {
  if (typeof window === "undefined" || !window.showDirectoryPicker) {
    throw new Error("Your browser does not support direct folder linking. Use Chrome or Edge on Windows, or run the Office Server.");
  }
  const handle = await window.showDirectoryPicker({ mode: "readwrite" });
  await vaultSet("office_folder_handle", handle);
  return handle.name;
}

export async function getLinkedFolderInfo() {
  const h = await vaultGet("office_folder_handle");
  if (!h) return { name: "", granted: false };
  try {
    const perm = await h.queryPermission({ mode: "readwrite" });
    return { name: h.name || "", granted: perm === "granted" };
  } catch {
    return { name: h.name || "", granted: false };
  }
}

export async function getLinkedFolderName() {
  const info = await getLinkedFolderInfo();
  return info.name;
}

export async function requestLinkedFolderPermission() {
  const h = await vaultGet("office_folder_handle");
  if (!h) return false;
  try {
    if ((await h.queryPermission({ mode: "readwrite" })) === "granted") return true;
    return (await h.requestPermission({ mode: "readwrite" })) === "granted";
  } catch {
    return false;
  }
}

async function ensurePermission(handle, interactive = false) {
  if (!handle) return false;
  try {
    const opts = { mode: "readwrite" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    if (!interactive) return false;
    return (await handle.requestPermission(opts)) === "granted";
  } catch {
    return false;
  }
}

async function writeFileInDir(dirHandle, name, content) {
  const fh = await dirHandle.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(content);
  await w.close();
}

export async function writeToLinkedFolder(payload, interactive = false) {
  const rootHandle = await vaultGet("office_folder_handle");
  if (!rootHandle) return { ok: false, reason: "no-handle" };
  const ok = await ensurePermission(rootHandle, interactive);
  if (!ok) return { ok: false, reason: "permission-needed", folderName: rootHandle.name };

  const dateKey = payload.dateKey || todayKey();
  const mk = payload.monthKey || dateKey.slice(0, 7);
  const dayDir = await rootHandle.getDirectoryHandle(dateKey, { create: true });

  if (payload.attendanceJson) {
    await writeFileInDir(dayDir, `attendance-${dateKey}.json`, JSON.stringify(payload.attendanceJson, null, 2));
  }
  if (typeof payload.attendanceCsv === "string") {
    await writeFileInDir(dayDir, `attendance-${dateKey}.csv`, "\uFEFF" + payload.attendanceCsv);
  }
  if (payload.payslipsJson) {
    await writeFileInDir(dayDir, `payslips-${mk}.json`, JSON.stringify(payload.payslipsJson, null, 2));
  }
  if (typeof payload.payslipsCsv === "string") {
    await writeFileInDir(dayDir, `payslips-${mk}.csv`, "\uFEFF" + payload.payslipsCsv);
  }
  if (payload.fullState) {
    await writeFileInDir(dayDir, `full-backup-${dateKey}.json`, JSON.stringify(payload.fullState, null, 2));
  }
  return { ok: true, folderName: rootHandle.name };
}

export async function runAutoDailyBackup({
  state,
  dateKey = todayKey(),
  mk = monthKey(),
  logEntry = null,
}) {
  const slim = stripLogos(state);
  const { attendanceJson, attendanceCsv } = buildDailyAttendancePayload(state, dateKey);
  const { payslipsJson, payslipsCsv } = buildPayslipsPayload(state, mk);

  const payload = {
    dateKey,
    monthKey: mk,
    attendanceJson,
    attendanceCsv,
    payslipsJson,
    payslipsCsv,
    fullState: slim,
    logEntry,
  };

  // Always save to IndexedDB 90-day vault
  await saveDailyVaultSnapshot(dateKey, slim);

  const [serverRes, folderRes] = await Promise.all([
    saveToLocalServer(payload),
    writeToLinkedFolder(payload).catch(() => ({ ok: false })),
  ]);

  return {
    dateKey,
    savedAt: new Date().toISOString(),
    serverSaved: !!serverRes?.ok,
    todayDir: serverRes?.todayDir || "",
    files: serverRes?.files || [],
    folderSaved: !!folderRes?.ok,
    folderName: folderRes?.folderName || "",
    folderNeedsPermission: folderRes?.reason === "permission-needed",
  };
}
