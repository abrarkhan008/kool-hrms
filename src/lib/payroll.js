import { daysInMonth, round2 } from "./date.js";
import { monthSummary } from "./attendance.js";
import { score } from "./performance.js";
import { bikeCalc } from "./bike.js";
/**
 * Salary calculation for ONE employee for ONE month.
 * Every % and rule comes from Settings -> Salary, so the admin can change them anytime.
 */
export function calcSalary(emp, mk, state) {
  const { settings, attendance, payroll, performance } = state;
  const s = settings.salary;
  const sum = monthSummary(emp, mk, settings, attendance);
  const inp = payroll?.[mk]?.[emp.id] || {};
  const num = (v) => Number(v) || 0;

  const basis = s.daysBasis === "calendar" ? daysInMonth(mk) : 30;
  const ctc = num(emp.ctc);
  const perDay = ctc / basis;
  const perHour = perDay / (settings.timing.dutyHours || 9);
  const paidDays =
    inp.paidDays !== undefined && inp.paidDays !== ""
      ? num(inp.paidDays)
      : Math.min(sum.paidDays, basis === 30 ? 30 : daysInMonth(mk));
  const ov = (key, auto) =>
    inp[key] !== undefined && inp[key] !== "" ? num(inp[key]) : auto;
  const earnedBase = ov("earnedAmt", perDay * paidDays);
  const pctSpecial = Math.max(0, 100 - s.basicPct - s.hraPct - s.conveyancePct);
  const basic = ov("basicAmt", (earnedBase * s.basicPct) / 100);
  const hra = ov("hraAmt", (earnedBase * s.hraPct) / 100);
  const conveyance = ov("convAmt", (earnedBase * s.conveyancePct) / 100);
  const special = ov("specialAmt", (earnedBase * pctSpecial) / 100);
  const earned = basic + hra + conveyance + special;

  // additions
  const otHours =
    inp.otHours !== undefined && inp.otHours !== ""
      ? num(inp.otHours)
      : sum.otHours;
  const otAmount = ov(
    "otAmt",
    settings.timing.otEnabled ? perHour * otHours * s.otMultiplier : 0,
  );
  const nightStays = num(inp.nightStays);
  const nightStayAmt = ov("nightAmt", perDay * s.nightStayDays * nightStays);
  const bike1 = bikeCalc(state, emp, mk, "1").total || 0;
  const bike2 = bikeCalc(state, emp, mk, "2").total || 0;
  const bike =
    inp.bike !== undefined && inp.bike !== "" ? num(inp.bike) : bike1 + bike2;
  const bonus = num(inp.bonus),
    other = num(inp.other);
  const cleanList = (a) =>
    (Array.isArray(a) ? a : [])
      .filter((x) => x && (Number(x.amt) || 0) !== 0)
      .map((x) => ({ label: x.label || "Other", amt: Number(x.amt) || 0 }));
  const addList = cleanList(inp.addList);
  const dedList = cleanList(inp.dedList);
  const extraAdd = addList.reduce((a, x) => a + x.amt, 0);
  const extraDed = dedList.reduce((a, x) => a + x.amt, 0);
  const perf = score(emp, performance?.[mk]?.[emp.id]);
  const manual = performance?.[mk]?.[emp.id]?.pct;
  const kpiPct = !s.kpiEnabled
    ? 0
    : manual !== undefined && manual !== ""
      ? num(manual)
      : perf.grade
        ? s.kpiSlabs[perf.grade] || 0
        : 0;
  const kpi =
    inp.kpiAmt !== undefined && inp.kpiAmt !== ""
      ? num(inp.kpiAmt)
      : (earned * kpiPct) / 100;
  const gross =
    earned + otAmount + nightStayAmt + bike + bonus + other + kpi + extraAdd;

  // deductions
  const pfBase = s.pfCeilingOn ? Math.min(basic, s.pfCeiling) : basic;
  const pfOn = inp.pfOn ? inp.pfOn === "yes" : !!emp.pf;
  const esiOn = inp.esiOn ? inp.esiOn === "yes" : !!emp.esi;
  const pfAuto = pfOn ? (pfBase * s.pfPct) / 100 : 0;
  const pf =
    inp.pfAmt !== undefined && inp.pfAmt !== "" ? num(inp.pfAmt) : pfAuto;
  const esiApplies = esiOn && ctc <= s.esiCeiling;
  const esiAuto = esiApplies ? ((earned + otAmount) * s.esiPct) / 100 : 0;
  const esi =
    inp.esiAmt !== undefined && inp.esiAmt !== "" ? num(inp.esiAmt) : esiAuto;

  const pfEmployer = pfOn ? (pfBase * (s.pfEmployerPct ?? 12)) / 100 : 0;
  const esiEmployer = esiApplies
    ? ((earned + otAmount) * (s.esiEmployerPct ?? 3.25)) / 100
    : 0;
  const loan = num(inp.advance),
    fine = num(inp.otherDed);
  const lateFineAuto =
    Math.max(0, sum.late - (s.lateFree ?? 3)) * (s.lateFine ?? 0);
  const lateFine =
    inp.lateFine !== undefined && inp.lateFine !== ""
      ? num(inp.lateFine)
      : lateFineAuto;
  const advance = num(inp.advance),
    otherDed = num(inp.otherDed) + lateFine;
  const deductions = pf + esi + advance + otherDed + extraDed;
  const net = gross - deductions;

  return {
    emp,
    mk,
    basis,
    perDay,
    perHour,
    lateFine,
    lateFineAuto,
    ctc,
    counts: sum.counts,
    paidDays,
    workingDays: sum.workingDays,
    late: sum.late,
    punctuality: sum.punctuality,
    earned,
    basic,
    hra,
    conveyance,
    pfEmployer,
    esiEmployer,
    loan,
    fine,
    special,
    otHours,
    otAmount,
    nightStays,
    nightStayAmt,
    bike,
    bike1,
    bike2,
    bonus,
    other,
    kpi,
    kpiPct,
    grade: perf.grade,
    perfScore: perf.total,
    gross,
    pf,
    esi,
    advance,
    otherDed,
    deductions,
    net,
    pfOn,
    esiOn,
    inputs: inp,
    addList,
    dedList,
    extraAdd,
    extraDed,
  };
}

export const calcAll = (mk, state) =>
  state.employees
    .filter((e) => e.active !== false)
    .map((e) => calcSalary(e, mk, state));

export const totals = (rows) => {
  const keys = [
    "ctc",
    "earned",
    "basic",
    "hra",
    "conveyance",
    "special",
    "otAmount",
    "nightStayAmt",
    "bike",
    "bonus",
    "other",
    "kpi",
    "gross",
    "pf",
    "esi",
    "advance",
    "otherDed",
    "deductions",
    "extraAdd",
    "extraDed",
    "net",
  ];
  const t = {};
  for (const k of keys)
    t[k] = round2(rows.reduce((a, r) => a + (r[k] || 0), 0));
  return t;
};
