import ExcelJS from "exceljs";
import { todayKey } from "./date.js";

const normKey = (k) =>
  String(k || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function parseCsvText(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQ) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((x) => x !== "")) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0];
  return rows.slice(1).map((r) => {
    const obj = {};
    head.forEach((h, i) => {
      if (h) obj[h] = r[i] ?? "";
    });
    return obj;
  });
}

async function readSpreadsheetObjects(file) {
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".json")) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed.records)) return parsed.records;
    throw new Error("JSON must contain an array or a { records: [...] } object");
  }
  if (name.endsWith(".csv")) {
    return parseCsvText(await file.text());
  }
  // Excel .xlsx
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const rows = [];
  let headers = [];
  ws.eachRow((row, rowNumber) => {
    const vals = row.values.slice(1).map((v) => {
      if (v && typeof v === "object") {
        if (v instanceof Date) return v;
        if (v.text) return v.text;
        if (v.result !== undefined) return v.result;
      }
      return v ?? "";
    });
    if (rowNumber === 1) {
      headers = vals.map((x) => String(x || "").trim());
    } else if (vals.some((x) => x !== "" && x !== null && x !== undefined)) {
      const obj = {};
      headers.forEach((h, i) => {
        if (h) obj[h] = vals[i] ?? "";
      });
      rows.push(obj);
    }
  });
  return rows;
}

function normalizeDateVal(v, fallback = todayKey()) {
  if (!v) return fallback;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toLocaleDateString("en-CA");
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // DD-MM-YYYY or DD/MM/YYYY
  const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) return dt.toLocaleDateString("en-CA");
  return fallback;
}

function normalizeTimeToIso(dateStr, v) {
  if (!v) return "";
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d, v.getHours(), v.getMinutes()).toISOString();
  }
  const s = String(v).trim();
  if (!s || s === "—") return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
  // Match HH:MM or HH:MM AM/PM
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return "";
  let h = Number(m[1]);
  const mi = Number(m[2]);
  const ap = (m[3] || "").toUpperCase();
  if (ap === "PM" && h < 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  const [y, mo, da] = dateStr.split("-").map(Number);
  return new Date(y, mo - 1, da, h, mi).toISOString();
}

const pick = (obj, aliases) => {
  const map = {};
  for (const [k, v] of Object.entries(obj || {})) {
    map[normKey(k)] = v;
  }
  for (const a of aliases) {
    if (map[a] !== undefined && map[a] !== "") return map[a];
  }
  return "";
};

export async function parseAttendanceUpload(file, employees = [], defaultDate = todayKey()) {
  const rawRows = await readSpreadsheetObjects(file);
  const byId = new Map(employees.map((e) => [e.id.toUpperCase(), e]));
  const byName = new Map(employees.map((e) => [e.name.trim().toUpperCase(), e]));

  const parsed = [];
  const skipped = [];

  for (const row of rawRows) {
    const rawId = String(
      pick(row, ["empid", "employeeid", "id", "code", "staffid"]),
    )
      .trim()
      .toUpperCase();
    const rawName = String(
      pick(row, ["name", "empname", "employeename", "staffname"]),
    )
      .trim()
      .toUpperCase();

    const emp = byId.get(rawId) || byName.get(rawName);
    if (!emp) {
      skipped.push({ rawId, rawName, reason: "Employee not found" });
      continue;
    }
    const date = normalizeDateVal(pick(row, ["date", "attdate", "day"]), defaultDate);
    const inIso = normalizeTimeToIso(
      date,
      pick(row, ["in", "punchin", "intime", "checkin", "login"]),
    );
    const outIso = normalizeTimeToIso(
      date,
      pick(row, ["out", "punchout", "outtime", "checkout", "logout"]),
    );
    const statusRaw = String(pick(row, ["status", "attstatus", "code"]))
      .trim()
      .toUpperCase();
    const status = ["P", "HD", "EL", "CL", "A"].includes(statusRaw) ? statusRaw : "";
    const shoesRaw = String(pick(row, ["shoes", "shoe"])).trim().toUpperCase();
    const shoes = ["Y", "YES", "✔"].includes(shoesRaw)
      ? "Y"
      : ["N", "NO", "✘"].includes(shoesRaw)
        ? "N"
        : "";
    const uniformRaw = String(pick(row, ["uniform"])).trim().toUpperCase();
    const uniform = ["Y", "YES", "✔"].includes(uniformRaw)
      ? "Y"
      : ["N", "NO", "✘"].includes(uniformRaw)
        ? "N"
        : "";
    const note = String(pick(row, ["note", "remarks", "remark", "reason"])).trim();
    const otVal = pick(row, ["ot", "othours", "overtime"]);

    const rec = {
      source: "upload",
      updatedAt: new Date().toISOString(),
    };
    if (inIso) rec.in = inIso;
    if (outIso) rec.out = outIso;
    if (status) rec.status = status;
    if (shoes) rec.shoes = shoes;
    if (uniform) rec.uniform = uniform;
    if (note) rec.note = note;
    if (otVal !== "" && !Number.isNaN(Number(otVal))) rec.ot = Number(otVal);

    if (inIso || outIso || status || shoes || uniform || note || rec.ot !== undefined) {
      parsed.push({ date, emp, rec });
    }
  }
  return { parsed, skipped, totalRows: rawRows.length };
}

export async function parsePayslipUpload(file, employees = [], defaultMonth) {
  const rawRows = await readSpreadsheetObjects(file);
  const byId = new Map(employees.map((e) => [e.id.toUpperCase(), e]));
  const byName = new Map(employees.map((e) => [e.name.trim().toUpperCase(), e]));

  const parsed = [];
  const skipped = [];

  for (const row of rawRows) {
    const rawId = String(
      pick(row, ["empid", "employeeid", "id", "code"]),
    )
      .trim()
      .toUpperCase();
    const rawName = String(
      pick(row, ["name", "empname", "employeename"]),
    )
      .trim()
      .toUpperCase();
    const emp = byId.get(rawId) || byName.get(rawName);
    if (!emp) {
      skipped.push({ rawId, rawName, reason: "Employee not found" });
      continue;
    }

    const num = (aliases) => {
      const v = pick(row, aliases);
      if (v === "" || v === null || v === undefined) return undefined;
      const n = Number(String(v).replace(/[₹,\s]/g, ""));
      return Number.isFinite(n) ? n : undefined;
    };

    const month = String(pick(row, ["month", "paymonth", "period"]) || defaultMonth).slice(0, 7);
    const inputPatch = {};
    const paidDays = num(["paiddays", "days"]);
    const nightStays = num(["nightstays", "nightstay"]);
    const bike = num(["bike", "petrol", "petrolallowance"]);
    const bonus = num(["bonus"]);
    const other = num(["other", "otherallowance", "otheradd"]);
    const advance = num(["advance", "loan"]);
    const otherDed = num(["otherded", "systemfine", "fine"]);
    const otAmt = num(["otamt", "overtime", "overtimeamount"]);
    const kpiAmt = num(["kpi", "kpiamt", "kpiincentive"]);

    if (paidDays !== undefined) inputPatch.paidDays = paidDays;
    if (nightStays !== undefined) inputPatch.nightStays = nightStays;
    if (bike !== undefined) inputPatch.bike = bike;
    if (bonus !== undefined) inputPatch.bonus = bonus;
    if (other !== undefined) inputPatch.other = other;
    if (advance !== undefined) inputPatch.advance = advance;
    if (otherDed !== undefined) inputPatch.otherDed = otherDed;
    if (otAmt !== undefined) inputPatch.otAmt = otAmt;
    if (kpiAmt !== undefined) inputPatch.kpiAmt = kpiAmt;

    const net = num(["net", "netpay", "netpayable"]);
    const gross = num(["gross", "grosssalary"]);
    const pf = num(["pf"]);
    const esi = num(["esi"]);
    const earned = num(["earned", "earnedsalary"]);
    const ctc = num(["ctc"]);

    parsed.push({
      month,
      emp,
      inputPatch,
      slipPatch: {
        ctc: ctc ?? emp.ctc,
        paidDays,
        earned,
        gross,
        pf,
        esi,
        net,
      },
    });
  }
  return { parsed, skipped, totalRows: rawRows.length };
}

export function downloadAttendanceTemplate(employees = [], date = todayKey()) {
  const head = [
    "Date",
    "Emp ID",
    "Name",
    "Punch In",
    "Punch Out",
    "Status",
    "Shoes",
    "Uniform",
    "Note",
  ];
  const rows = employees
    .filter((e) => e.active !== false)
    .map((e) => [date, e.id, e.name, "09:30", "19:00", "P", "Y", "Y", ""]);
  const csv =
    "\uFEFF" +
    [head, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `attendance-template-${date}.csv`;
  a.click();
}
