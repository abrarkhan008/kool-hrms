import { supabase } from "./supabase.js";

const QUEUE_KEY = "kool_sync_queue_v1";

export const AGGREGATE_KEYS = [
  "employees",
  "settings",
  "attendance",
  "payroll",
  "payslips",
  "performance",
  "crm",
  "stock",
  "bike",
  "bikeExtra",
  "dailyRating",
  "materialJobs",
  "work",
  "locations",
  "leaveReq",
  "notices",
  "warnings",
  "auditLogs",
  "lastMonth",
  "version",
];

export const ADMIN_ONLY_AGGREGATE_KEYS = new Set([
  "employees",
  "settings",
  "attendance",
  "payroll",
  "payslips",
  "performance",
  "crm",
  "stock",
  "bike",
  "bikeExtra",
  "dailyRating",
  "materialJobs",
  "work",
  "locations",
  "leaveReq",
  "notices",
  "warnings",
  "auditLogs",
  "lastMonth",
  "version",
]);

export function getDeviceLabel() {
  if (typeof navigator === "undefined") return "System";
  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "Android Phone";
  if (/iPhone|iPad|iPod/i.test(ua)) return /iPad/i.test(ua) ? "iPad" : "iPhone";
  if (/Windows/i.test(ua)) return "Windows PC";
  if (/Mac/i.test(ua)) return "Mac";
  return "Web Browser";
}

export function readQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function writeQueue(q) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-200)));
  } catch {
    /* ignore storage quota */
  }
}

export function enqueueOp(op) {
  const q = readQueue();
  // deduplicate by id/key so repeated edits collapse to latest
  const id = op.dedupeKey || `${op.type}:${op.key}`;
  const filtered = q.filter((x) => (x.dedupeKey || `${x.type}:${x.key}`) !== id);
  filtered.push({ ...op, dedupeKey: id, queuedAt: new Date().toISOString() });
  writeQueue(filtered);
  return filtered.length;
}

const isMissingTable = (err) =>
  !err
    ? false
    : /42P01|does not exist|Could not find the table|PGRST205/i.test(
        `${err.code || ""} ${err.message || ""}`,
      );

const tsOf = (rec) => {
  if (!rec) return 0;
  const s = rec._deletedAt || rec.updatedAt || rec.updated_at || "";
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
};

/**
 * Merge a single (date, empId) attendance cell without clobbering other fields or newer data.
 */
export function mergeCell(existing, incoming) {
  if (!incoming) return existing;
  if (!existing) {
    return incoming._deleted ? null : { ...incoming };
  }
  const tIn = tsOf(incoming);
  const tEx = tsOf(existing);

  if (incoming._deleted) {
    // Only delete if deletion timestamp is >= existing record timestamp
    if (!tEx || tIn >= tEx) return null;
    return existing;
  }

  // Merge non-deleted record: newer timestamp wins per field, while preserving punches
  const newer = tIn >= tEx ? incoming : existing;
  const older = tIn >= tEx ? existing : incoming;
  const out = {
    ...older,
    ...newer,
  };
  // Never erase an existing punch-in/out with empty string unless explicitly newer & cleared by admin
  if (!out.in && older.in && tIn === 0) out.in = older.in;
  if (!out.out && older.out && tIn === 0) out.out = older.out;
  delete out._deleted;
  delete out._deletedAt;
  return out;
}

export function mergeAttendanceMaps(baseMap = {}, incomingMap = {}, granularList = []) {
  const out = {};
  const addMap = (m) => {
    for (const [date, byEmp] of Object.entries(m || {})) {
      if (!byEmp || typeof byEmp !== "object") continue;
      for (const [empId, rec] of Object.entries(byEmp)) {
        const cur = out[date]?.[empId];
        const merged = mergeCell(cur, rec);
        if (merged) {
          (out[date] ||= {})[empId] = merged;
        } else if (out[date]) {
          delete out[date][empId];
        }
      }
    }
  };
  addMap(baseMap);
  addMap(incomingMap);
  for (const item of granularList) {
    const { date, empId, rec } = item;
    if (!date || !empId) continue;
    const cur = out[date]?.[empId];
    const merged = mergeCell(cur, rec);
    if (merged) {
      (out[date] ||= {})[empId] = merged;
    } else if (out[date]) {
      delete out[date][empId];
    }
  }
  return out;
}

export function mergeById(baseArr = [], incomingArr = [], granularItems = []) {
  const map = new Map();
  for (const item of Array.isArray(baseArr) ? baseArr : []) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of Array.isArray(incomingArr) ? incomingArr : []) {
    if (!item?.id) continue;
    const cur = map.get(item.id);
    if (!cur || tsOf(item) >= tsOf(cur)) map.set(item.id, item);
  }
  for (const item of granularItems) {
    if (!item?.id) continue;
    if (item._deleted) {
      const cur = map.get(item.id);
      if (!cur || tsOf(item) >= tsOf(cur)) map.delete(item.id);
    } else {
      const cur = map.get(item.id);
      if (!cur || tsOf(item) >= tsOf(cur)) map.set(item.id, item);
    }
  }
  return [...map.values()];
}

export async function checkSupabaseHealth() {
  const tables = {
    kv_store: false,
    attendance_records: false,
    payslip_records: false,
    daily_backups: false,
    audit_logs: false,
  };
  await Promise.all(
    Object.keys(tables).map(async (t) => {
      try {
        const { error } = await supabase.from(t).select("*").limit(1);
        if (!error) tables[t] = true;
      } catch {
        tables[t] = false;
      }
    }),
  );
  return tables;
}

export async function fetchAllFromSupabase() {
  const { data: kvRows, error: kvErr } = await supabase
    .from("kv_store")
    .select("key,value,updated_at");
  if (kvErr) throw kvErr;

  let attTableRows = [];
  let payslipTableRows = [];
  try {
    const { data, error } = await supabase
      .from("attendance_records")
      .select("*")
      .limit(5000);
    if (!error && Array.isArray(data)) attTableRows = data;
  } catch {
    /* optional table not yet created */
  }
  try {
    const { data, error } = await supabase
      .from("payslip_records")
      .select("*")
      .limit(2000);
    if (!error && Array.isArray(data)) payslipTableRows = data;
  } catch {
    /* optional table not yet created */
  }

  return { kvRows: kvRows || [], attTableRows, payslipTableRows };
}

export async function upsertKv(key, value) {
  const { error } = await supabase.from("kv_store").upsert({
    key,
    value,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function pushAttendanceCellToCloud({
  date,
  empId,
  empName = "",
  rec,
  deleted = false,
  actor = "admin",
  source = "web",
}) {
  const now = new Date().toISOString();
  const payload = deleted
    ? {
        _deleted: true,
        _deletedAt: now,
        _deletedBy: actor,
      }
    : {
        ...rec,
        updatedAt: rec?.updatedAt || now,
        updatedBy: rec?.updatedBy || actor,
        source: rec?.source || source,
        device: rec?.device || getDeviceLabel(),
      };

  // 1. Atomic granular key in kv_store (works immediately, zero race conditions!)
  await upsertKv(`att:${date}:${empId}`, payload);

  // 2. Normalized attendance_records table (if SQL setup has been run)
  try {
    const { error } = await supabase.from("attendance_records").upsert({
      id: `${date}:${empId}`,
      date,
      emp_id: empId,
      emp_name: empName,
      in_time: deleted ? "" : payload.in || "",
      out_time: deleted ? "" : payload.out || "",
      status: deleted ? "" : payload.status || "",
      shoes: deleted ? "" : payload.shoes || "",
      uniform: deleted ? "" : payload.uniform || "",
      note: deleted ? "" : payload.note || "",
      ot: deleted || payload.ot === undefined || payload.ot === "" ? null : Number(payload.ot),
      source: payload.source || source,
      device_info: payload.device || getDeviceLabel(),
      updated_by: actor,
      is_deleted: !!deleted,
      updated_at: now,
    });
    if (error && !isMissingTable(error)) {
      console.warn("attendance_records upsert warning:", error.message);
    }
  } catch {
    /* ignore if optional table missing */
  }
}

export async function pushPayslipToCloud({
  month,
  empId,
  empName = "",
  slip,
  deleted = false,
  actor = "admin",
}) {
  const now = new Date().toISOString();
  const payload = deleted
    ? { _deleted: true, _deletedAt: now, _deletedBy: actor }
    : { ...slip, updatedAt: slip?.updatedAt || now, generatedBy: actor };

  await upsertKv(`payslip_item:${month}:${empId}`, payload);

  try {
    const { error } = await supabase.from("payslip_records").upsert({
      id: `${month}:${empId}`,
      month,
      emp_id: empId,
      emp_name: empName,
      ctc: Number(slip?.ctc) || 0,
      earned: Number(slip?.earned) || 0,
      gross: Number(slip?.gross) || 0,
      deductions: Number(slip?.deductions) || 0,
      net: Number(slip?.net) || 0,
      paid_days: Number(slip?.paidDays) || 0,
      data: payload,
      generated_by: actor,
      is_deleted: !!deleted,
      updated_at: now,
    });
    if (error && !isMissingTable(error)) {
      console.warn("payslip_records upsert warning:", error.message);
    }
  } catch {
    /* optional table */
  }
}

export async function pushDailyBackupToCloud(dateKey, slimState, summary) {
  const now = new Date().toISOString();
  try {
    await upsertKv(`daily_backup:${dateKey}`, {
      backup_date: dateKey,
      summary,
      updated_at: now,
    });
  } catch {
    /* ignore */
  }
  try {
    const { error } = await supabase.from("daily_backups").upsert({
      backup_date: dateKey,
      summary,
      payload: slimState,
      records_count: summary?.totalAttendanceRecords || 0,
      updated_at: now,
    });
    if (error && !isMissingTable(error)) {
      console.warn("daily_backups upsert warning:", error.message);
    }
  } catch {
    /* optional table */
  }
}

export async function pushAuditLogToCloud(entry) {
  try {
    const { error } = await supabase.from("audit_logs").insert({
      id: entry.id,
      action: entry.action,
      entity: entry.entity,
      actor: entry.actor || "",
      details: entry.details || {},
      created_at: entry.at || new Date().toISOString(),
    });
    if (error && !isMissingTable(error)) {
      console.warn("audit_logs insert warning:", error.message);
    }
  } catch {
    /* optional table */
  }
}

export async function executeQueuedOp(op) {
  if (op.type === "kv") {
    await upsertKv(op.key, op.value);
  } else if (op.type === "att") {
    await pushAttendanceCellToCloud(op.payload);
  } else if (op.type === "payslip") {
    await pushPayslipToCloud(op.payload);
  } else if (op.type === "backup") {
    await pushDailyBackupToCloud(op.dateKey, op.slimState, op.summary);
  }
}
