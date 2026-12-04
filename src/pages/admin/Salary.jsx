import { useMemo, useState, useRef } from "react";
import {
  FileSpreadsheet,
  FileText,
  Files,
  SlidersHorizontal,
  Eye,
  Info,
  Upload,
  CloudUpload,
  CheckCircle2,
  Download,
  Wallet,
  TrendingUp,
  Landmark,
  Hourglass,
} from "lucide-react";
import { useStore } from "../../lib/store.jsx";
import { calcAll, totals } from "../../lib/payroll.js";
import { monthKey, monthLabel, inr } from "../../lib/date.js";
import {
  Card,
  PageHeader,
  MonthPicker,
  Modal,
  Field,
  Num,
  Pill,
  Stat,
} from "../../components/ui.jsx";
import { GRADE_CLS } from "../../lib/performance.js";
import { slipData, dmy } from "../../lib/slip.js";
import { api, apiOn } from "../../lib/api.js";
import { bikeMonthAmount } from "../../lib/bike.js";
import { parsePayslipUpload } from "../../lib/importers.js";

const EDITABLE = ["Other add.", "PF", "ESI", "Other ded."];
export default function Salary() {
  const {
    state,
    update,
    savePayslipsBatch,
    savePayslipRecord,
    triggerDailyFileBackup,
    recordAudit,
  } = useStore();
  const [mk, setMk] = useState(monthKey());
  const [editId, setEditId] = useState(null);
  const [viewId, setViewId] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [uploadErr, setUploadErr] = useState("");
  const [banner, setBanner] = useState("");
  const fileRef = useRef();
  const rows = useMemo(() => calcAll(mk, state), [mk, state]);
  const t = totals(rows);
  const partial = mk >= monthKey();

  const exp = async (kind) => {
    const x = await import("../../lib/exporters.js");
    if (kind === "xlsx") x.payrollXlsx(rows, state, mk);
    if (kind === "pdf") x.payrollPdf(rows, t, state.settings, mk);
    if (kind === "slips") {
      x.slipPdf(rows, state.settings, `Salary_Slips_${mk}.pdf`);
      await savePayslipsBatch(mk, rows, `Generated all salary slips (${mk})`);
      setBanner(`All ${rows.length} payslips for ${monthLabel(mk)} saved to Cloud & today's daily file!`);
    }
    if (kind === "full")
      (await import("../../lib/exportsBike.js")).fullReportPdf(state, mk);
  };
  const dlSlip = async (r) => {
    const { slipPdf } = await import("../../lib/exporters.js");
    slipPdf(
      [r],
      state.settings,
      `Salary_Slip_${r.emp.name.replace(/\s+/g, "_")}_${r.mk}.pdf`,
    );
    savePayslipRecord(r.mk, r.emp.id, {
      empId: r.emp.id,
      empName: r.emp.name,
      month: r.mk,
      ctc: Math.round(r.ctc || 0),
      paidDays: r.paidDays || 0,
      earned: Math.round(r.earned || 0),
      gross: Math.round(r.gross || 0),
      deductions: Math.round(r.deductions || 0),
      net: Math.round(r.net || 0),
    });
    triggerDailyFileBackup(`Downloaded payslip for ${r.emp.name} (${r.mk})`);
  };
  const syncAllPayslips = async () => {
    await savePayslipsBatch(mk, rows, `Saved payslips for ${mk}`);
    setBanner(`Saved ${rows.length} payslip records for ${monthLabel(mk)} to Supabase & today's daily file!`);
  };
  const onSelectPayslipFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr("");
    try {
      const res = await parsePayslipUpload(file, state.employees, mk);
      setUploadPreview({ fileName: file.name, ...res });
      setUploadOpen(true);
    } catch (err) {
      setUploadErr(err?.message || "Could not read payslip file");
      setUploadOpen(true);
    }
    e.target.value = "";
  };
  const applyPayslipUpload = async () => {
    if (!uploadPreview?.parsed?.length) return;
    const now = new Date().toISOString();
    update((s) => {
      s.payroll ||= {};
      s.payslips ||= {};
      for (const item of uploadPreview.parsed) {
        if (Object.keys(item.inputPatch).length) {
          (s.payroll[item.month] ||= {})[item.emp.id] = {
            ...(s.payroll[item.month]?.[item.emp.id] || {}),
            ...item.inputPatch,
          };
        }
        (s.payslips[item.month] ||= {})[item.emp.id] = {
          ...(s.payslips[item.month]?.[item.emp.id] || {}),
          empId: item.emp.id,
          empName: item.emp.name,
          month: item.month,
          ...item.slipPatch,
          updatedAt: now,
          generatedBy: "upload",
        };
      }
      return s;
    });
    recordAudit("payslip_upload", uploadPreview.fileName, {
      count: uploadPreview.parsed.length,
      month: mk,
    });
    await triggerDailyFileBackup(`Uploaded payslip file: ${uploadPreview.fileName}`);
    setBanner(
      `Imported ${uploadPreview.parsed.length} payslip rows & updated today's backup file!`,
    );
    setUploadOpen(false);
    setUploadPreview(null);
  };
  const saveCell = (id, key, v) =>
    update((s) => {
      const p = ((s.payroll[mk] ||= {})[id] ||= {});
      if (v === "" || v == null) delete p[key];
      else p[key] = Number(v);
      return s;
    });
  const edit = rows.find((r) => r.emp.id === editId);
  const view = rows.find((r) => r.emp.id === viewId);

  const cols = [
    ["CTC", (r) => inr(r.ctc)],
    [
      "Paid days",
      (r) => (
        <EditCell
          value={r.paidDays}
          suffix={`/${r.basis}`}
          onSave={(v) => saveCell(r.emp.id, "paidDays", v)}
        />
      ),
    ],
    ["Earned", (r) => inr(r.earned)],
    [
      "Overtime",
      (r) => (
        <EditCell
          value={r.otAmount || ""}
          onSave={(v) => saveCell(r.emp.id, "otAmt", v)}
        />
      ),
    ],
    [
      "Night stay",
      (r) => (
        <EditCell
          value={r.nightStayAmt || ""}
          onSave={(v) => saveCell(r.emp.id, "nightAmt", v)}
        />
      ),
    ],
    [
      "KPI",
      (r) => (
        <EditCell
          value={r.kpi || ""}
          onSave={(v) => saveCell(r.emp.id, "kpiAmt", v)}
        />
      ),
    ],
    [
      "Other add.",
      (r) =>
        r.bike + r.bonus + r.other + r.extraAdd
          ? inr(r.bike + r.bonus + r.other + r.extraAdd)
          : "—",
    ],
    ["Gross", (r) => <b>{inr(r.gross)}</b>],
    [
      "PF",
      (r) => (r.pfOn ? inr(r.pf) : <span className="text-slate-400">No</span>),
    ],
    [
      "ESI",
      (r) =>
        r.esiOn ? inr(r.esi) : <span className="text-slate-400">No</span>,
    ],
    [
      "Other ded.",
      (r) =>
        r.advance + r.otherDed + r.extraDed
          ? inr(r.advance + r.otherDed + r.extraDed)
          : "—",
    ],
    ["Net pay", (r) => <b className="text-brand">{inr(r.net)}</b>],
  ];

  return (
    <div>
      <PageHeader
        title="Salary"
        sub="Calculated automatically from attendance, overtime, KPI and your salary rules in Settings."
      >
        <MonthPicker value={mk} onChange={setMk} />
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv,.json"
          hidden
          onChange={onSelectPayslipFile}
        />
        <button
          className="btn-ghost"
          onClick={() => {
            setUploadErr("");
            setUploadPreview(null);
            setUploadOpen(true);
          }}
        >
          <Upload size={16} /> Upload Payslips
        </button>
        <button className="btn-ghost" onClick={syncAllPayslips}>
          <CloudUpload size={16} /> Save &amp; Backup Slips
        </button>
        <button className="btn-ghost" onClick={() => exp("xlsx")}>
          <FileSpreadsheet size={16} /> Excel
        </button>
        <button className="btn-ghost" onClick={() => exp("pdf")}>
          <FileText size={16} /> PDF
        </button>
        <button className="btn-ghost" onClick={() => exp("full")}>
          <Files size={16} /> Full PDF
        </button>
        <button className="btn-primary" onClick={() => exp("slips")}>
          <Files size={16} /> All salary slips
        </button>
      </PageHeader>
      {banner && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={16} /> {banner}
          </span>
          <button className="text-xs underline" onClick={() => setBanner("")}>
            Dismiss
          </button>
        </div>
      )}
      {partial && (
        <div className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Info size={18} className="mt-0.5 shrink-0" /> {monthLabel(mk)} is not
          finished yet. Days that have not happened are not counted, so these
          figures are a preview until the month ends.
        </div>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Wallet} label="Total CTC" value={inr(t.ctc)} />
        <Stat
          icon={TrendingUp}
          tone="green"
          label="Gross salary"
          value={inr(t.gross)}
        />
        <Stat
          icon={Landmark}
          tone="amber"
          label="PF + ESI"
          value={inr(t.pf + t.esi)}
        />
        <Stat
          icon={Hourglass}
          tone="purple"
          label="Net payable"
          value={inr(t.net)}
        />
      </div>
      <Card pad={false}>
        {/* Mobile & Tablet Salary Cards */}
        <div className="grid gap-3 p-4 md:hidden">
          {rows.map((r) => (
            <div
              key={r.emp.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{r.emp.name}</div>
                  <div className="text-xs text-slate-400">
                    {r.emp.id} · Paid {r.paidDays}/{r.basis} days
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Net Pay</div>
                  <div className="text-base font-bold text-brand">{inr(r.net)}</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                <div>
                  <div className="text-slate-400">Earned</div>
                  <div className="font-semibold">{inr(r.earned)}</div>
                </div>
                <div>
                  <div className="text-slate-400">Gross</div>
                  <div className="font-semibold">{inr(r.gross)}</div>
                </div>
                <div>
                  <div className="text-slate-400">PF+ESI</div>
                  <div className="font-semibold">{inr(r.pf + r.esi)}</div>
                </div>
              </div>
              <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2.5">
                <button
                  className="btn-ghost px-2.5 py-1 text-xs"
                  onClick={() => setViewId(r.emp.id)}
                >
                  <Eye size={14} /> View Slip
                </button>
                <button
                  className="btn-ghost px-2.5 py-1 text-xs"
                  onClick={() => setEditId(r.emp.id)}
                >
                  <SlidersHorizontal size={14} /> Edit
                </button>
                <button
                  className="btn-primary px-2.5 py-1 text-xs"
                  onClick={() => dlSlip(r)}
                >
                  <Download size={14} /> PDF
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Salary Table */}
        <div className="hidden max-h-[70vh] overflow-auto md:block">
          <table className="w-full">
            <thead>
              <tr>
                <th className="th sticky left-0 top-0 z-30 min-w-[220px] bg-slate-100">
                  Employee
                </th>
                {cols.map(([h]) => (
                  <th key={h} className="th sticky top-0 z-20 bg-slate-100">
                    {h}
                  </th>
                ))}
                <th className="th sticky top-0 z-20 bg-slate-100" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.emp.id} className="hover:bg-slate-50">
                  <td className="td sticky left-0 z-10 min-w-[220px] bg-white">
                    <div className="flex items-center gap-2 font-medium">
                      {r.emp.name}
                      <button
                        title="Download salary slip PDF"
                        className="rounded p-1 text-brand hover:bg-brand-soft"
                        onClick={() => dlSlip(r)}
                      >
                        <Download size={15} />
                      </button>
                    </div>
                    <div className="text-xs text-slate-400">
                      {r.emp.id}
                      {r.grade && (
                        <Pill cls={`ml-2 ${GRADE_CLS[r.grade]}`}>
                          {r.grade}
                        </Pill>
                      )}
                    </div>
                  </td>
                  {cols.map(([h, f]) => (
                    <td
                      key={h}
                      className={`td ${EDITABLE.includes(h) ? "cursor-pointer hover:bg-brand-soft" : ""}`}
                      title={EDITABLE.includes(h) ? "Click to edit" : ""}
                      onClick={() =>
                        EDITABLE.includes(h) && setEditId(r.emp.id)
                      }
                    >
                      {f(r)}
                    </td>
                  ))}
                  <td className="td text-right">
                    <button
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                      title="Salary slip"
                      onClick={() => setViewId(r.emp.id)}
                    >
                      <Eye size={16} />
                    </button>
                    <button
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                      title="Edit salary"
                      onClick={() => setEditId(r.emp.id)}
                    >
                      <SlidersHorizontal size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-semibold">
                <td className="td sticky left-0 z-10 bg-slate-50">Totals</td>
                <td className="td">{inr(t.ctc)}</td>
                <td className="td" />
                <td className="td">{inr(t.earned)}</td>
                <td className="td">{inr(t.otAmount)}</td>
                <td className="td">{inr(t.nightStayAmt)}</td>
                <td className="td">{inr(t.kpi)}</td>
                <td className="td">
                  {inr(t.bike + t.bonus + t.other + t.extraAdd)}
                </td>
                <td className="td">{inr(t.gross)}</td>
                <td className="td">{inr(t.pf)}</td>
                <td className="td">{inr(t.esi)}</td>
                <td className="td">
                  {inr(t.advance + t.otherDed + t.extraDed)}
                </td>
                <td className="td text-brand">{inr(t.net)}</td>
                <td className="td" />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <ExtrasModal
        r={edit}
        bikeAmt={edit ? bikeMonthAmount(state, edit.emp, mk) : 0}
        mk={mk}
        onClose={() => setEditId(null)}
        update={update}
      />

      <SlipModal
        r={view}
        onEdit={() => {
          setEditId(view.emp.id);
          setViewId(null);
        }}
        onClose={() => setViewId(null)}
        settings={state.settings}
      />

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Payslips / Payroll Sheet (.xlsx / .csv / .json)"
        wide
        footer={
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => fileRef.current.click()}
            >
              <Upload size={15} /> Choose File
            </button>
            {uploadPreview?.parsed?.length > 0 && (
              <button
                type="button"
                className="btn-primary"
                onClick={applyPayslipUpload}
              >
                Import {uploadPreview.parsed.length} Payslips &amp; Save Backup
              </button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Upload your payroll or payslip Excel/CSV/JSON file (columns like{" "}
            <b>Emp ID, Name, Month, Paid Days, Bonus, Petrol, Loan, Net Pay</b>).
            Data will sync to Supabase and save automatically into today&apos;s daily folder.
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
                  Matched: {uploadPreview.parsed.length} employees
                </span>
                {uploadPreview.skipped.length > 0 && (
                  <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-semibold text-amber-700">
                    Skipped: {uploadPreview.skipped.length}
                  </span>
                )}
              </div>
              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr>
                      <th className="th">Month</th>
                      <th className="th">Employee</th>
                      <th className="th">Paid Days</th>
                      <th className="th">Net Pay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {uploadPreview.parsed.slice(0, 50).map((r, i) => (
                      <tr key={i}>
                        <td className="td">{r.month}</td>
                        <td className="td font-medium">
                          {r.emp.name} ({r.emp.id})
                        </td>
                        <td className="td">{r.slipPatch.paidDays ?? "Auto"}</td>
                        <td className="td font-semibold">
                          {r.slipPatch.net !== undefined
                            ? inr(r.slipPatch.net)
                            : "Auto"}
                        </td>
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

function ExtrasModal({ r, mk, onClose, update, bikeAmt }) {
  const [f, setF] = useState({});
  const [k, setK] = useState("");
  if (!r) {
    if (k) setK("");
    return null;
  }
  if (k !== r.emp.id + mk) {
    setK(r.emp.id + mk);
    setF({ ...r.inputs });
  }
  const set = (key, v) => setF((x) => ({ ...x, [key]: v }));
  const addRow = (key) =>
    setF((x) => ({ ...x, [key]: [...(x[key] || []), { label: "", amt: "" }] }));
  const setRow = (key, i, field, v) =>
    setF((x) => {
      const a = [...(x[key] || [])];
      a[i] = { ...a[i], [field]: v };
      return { ...x, [key]: a };
    });
  const delRow = (key, i) =>
    setF((x) => ({ ...x, [key]: (x[key] || []).filter((_, j) => j !== i) }));
  const save = () => {
    update((s) => {
      (s.payroll[mk] ||= {})[r.emp.id] = f;
      return s;
    });
    const fine =
      (f.lateFine !== undefined && f.lateFine !== "" ? Number(f.lateFine) : 0) +
      (Number(f.otherDed) || 0);
    if (apiOn && fine > 0 && localStorage.getItem("admin_key"))
      api("/api/notice", {
        method: "POST",
        admin: true,
        body: {
          empId: r.emp.id,
          text: `Fine of ₹${fine} added for ${monthLabel(mk)}.${f.fineNote ? " Reason: " + f.fineNote : ""}`,
        },
      }).catch(() => {});
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Extra pay & deductions · ${r.emp.name}`}
      wide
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
      <p className="mb-4 text-sm text-slate-500">
        Optional items for {monthLabel(mk)}. Leave empty if not applicable.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Night stay (number of nights)"
          hint="Each night = 1 day salary (change in Settings)"
        >
          <Num value={f.nightStays} onChange={(v) => set("nightStays", v)} />
        </Field>
        <Field
          label="Petrol allowance (₹)"
          hint={`Bike sheet total this month: ₹${bikeAmt}`}
        >
          <Num value={f.bike} onChange={(v) => set("bike", v)} />
        </Field>
        <Field label="Bonus (₹)">
          <Num value={f.bonus} onChange={(v) => set("bonus", v)} />
        </Field>
        <Field label="Other allowance (₹)">
          <Num value={f.other} onChange={(v) => set("other", v)} />
        </Field>
        <Field label="Loan (₹)">
          <Num value={f.advance} onChange={(v) => set("advance", v)} />
        </Field>
        <Field label="System fine (₹)">
          <Num value={f.otherDed} onChange={(v) => set("otherDed", v)} />
        </Field>
        <Field
          label="Late fine (₹)"
          hint={`Empty = automatic (now ₹${r.lateFineAuto}). Type 0 to waive.`}
        >
          <Num value={f.lateFine} onChange={(v) => set("lateFine", v)} />
        </Field>
        <Field label="Reason shown to employee">
          <input
            className="input"
            value={f.fineNote || ""}
            onChange={(e) => set("fineNote", e.target.value)}
          />
        </Field>

        <Field label="Paid days (edit)" hint="Empty = automatic">
          <Num
            step="0.5"
            value={f.paidDays}
            onChange={(v) => set("paidDays", v)}
          />
        </Field>
        <Field
          label="Overtime hours (edit)"
          hint="Empty = automatic from attendance"
        >
          <Num
            step="0.25"
            value={f.otHours}
            onChange={(v) => set("otHours", v)}
          />
        </Field>
        <Field label="KPI incentive amount (₹)" hint="Empty = automatic">
          <Num value={f.kpiAmt} onChange={(v) => set("kpiAmt", v)} />
        </Field>
        <Field label="PF amount (₹)" hint="Empty = automatic">
          <Num value={f.pfAmt} onChange={(v) => set("pfAmt", v)} />
        </Field>
        <Field label="ESI amount (₹)" hint="Empty = automatic">
          <Num value={f.esiAmt} onChange={(v) => set("esiAmt", v)} />
        </Field>
        <Field label="PF deducted?" hint="Auto = follows Employees page">
          <select
            className="input"
            value={f.pfOn || ""}
            onChange={(e) => set("pfOn", e.target.value)}
          >
            <option value="">Auto</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Field>
        <Field label="ESI deducted?" hint="Auto = follows Employees page">
          <select
            className="input"
            value={f.esiOn || ""}
            onChange={(e) => set("esiOn", e.target.value)}
          >
            <option value="">Auto</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Field>
        <Field label="Earned salary (₹)" hint="Empty = automatic">
          <Num value={f.earnedAmt} onChange={(v) => set("earnedAmt", v)} />
        </Field>
        <Field label="Basic (₹)" hint="Empty = automatic">
          <Num value={f.basicAmt} onChange={(v) => set("basicAmt", v)} />
        </Field>
        <Field label="HRA (₹)" hint="Empty = automatic">
          <Num value={f.hraAmt} onChange={(v) => set("hraAmt", v)} />
        </Field>
        <Field label="Conveyance (₹)" hint="Empty = automatic">
          <Num value={f.convAmt} onChange={(v) => set("convAmt", v)} />
        </Field>
        <Field label="Special allowance (₹)" hint="Empty = automatic">
          <Num value={f.specialAmt} onChange={(v) => set("specialAmt", v)} />
        </Field>
        <Field label="Overtime amount (₹)" hint="Empty = automatic">
          <Num value={f.otAmt} onChange={(v) => set("otAmt", v)} />
        </Field>
        <Field label="Night stay amount (₹)" hint="Empty = nights × day salary">
          <Num value={f.nightAmt} onChange={(v) => set("nightAmt", v)} />
        </Field>
      </div>

      {[
        ["addList", "Other additions (+)", "text-emerald-700"],
        ["dedList", "Other deductions (−)", "text-red-600"],
      ].map(([key, title, cls]) => (
        <div key={key} className="mt-5 rounded-xl border border-slate-200 p-3">
          <div className="mb-2 flex items-center justify-between">
            <b className={cls}>{title}</b>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => addRow(key)}
            >
              + Add row
            </button>
          </div>
          {(f[key] || []).map((row, i) => (
            <div key={i} className="mb-2 flex gap-2">
              <input
                className="input flex-1"
                placeholder="Name e.g. Festival gift / Damage"
                value={row.label || ""}
                onChange={(e) => setRow(key, i, "label", e.target.value)}
              />
              <input
                type="number"
                className="input w-32"
                placeholder="₹ amount"
                value={row.amt ?? ""}
                onChange={(e) => setRow(key, i, "amt", e.target.value)}
              />
              <button
                type="button"
                className="rounded px-2 text-red-500 hover:bg-red-50"
                onClick={() => delRow(key, i)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ))}
    </Modal>
  );
}

export function SlipBody({ r, settings }) {
  const c = settings.company,
    d = slipData(r, settings),
    e = r.emp;
  const wm = c.logoRight || c.logoLeft || c.logo;
  const b = "border border-slate-700 px-2 py-1";
  const info = [
    ["Employee Name", e.name],
    ["Designation", e.designation],
    ["Date of Joining", dmy(e.doj)],
    ["Pay Period", monthLabel(r.mk)],
    ["Pay Date", d.payDate],
    ["A/C Number", e.acNo || "N/A"],
    ["Bank Name", e.bankName || "N/A"],
    ["UAN Number", e.uan || "N/A"],
  ];
  return (
    <div className="relative overflow-x-auto border border-slate-700 text-sm">
      {wm && (
        <img
          src={wm}
          alt=""
          className="pointer-events-none absolute inset-0 m-auto w-1/2 opacity-[0.07]"
        />
      )}
      <div className="relative grid grid-cols-[1fr_2fr_1fr] items-center gap-2 border-b border-slate-700 p-2 text-center">
        <div>
          {c.logoLeft && (
            <img
              src={c.logoLeft}
              alt=""
              className="mx-auto max-h-16 object-contain"
            />
          )}
          <div className="text-xs font-bold text-brand">Authorized Dealer</div>
        </div>
        <div>
          <div className="text-base font-bold text-brand">{c.name}</div>
          <div className="text-[11px] text-slate-600">{c.address}</div>
        </div>
        <div>
          {c.logoRight && (
            <img
              src={c.logoRight}
              alt=""
              className="mx-auto max-h-16 object-contain"
            />
          )}
        </div>
      </div>
      <div className="relative border-b border-slate-700 py-1 text-center font-semibold">
        Payslip for the Month of {d.title}
      </div>
      <div className="relative grid sm:grid-cols-[2fr_1fr]">
        <table className="w-full">
          <tbody>
            {info.map(([k, v]) => (
              <tr key={k}>
                <td className={`${b} w-36 font-medium`}>{k}</td>
                <td className={b}>: {v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid place-items-center border-l border-slate-700 p-3 text-center">
          <div>
            <div className="text-slate-600">Employee Net Pay</div>
            <div className="text-2xl font-bold">{inr(r.net)}</div>
            <div className="mt-2 text-xs">
              Paid Days: {r.paidDays} | LOP Days: {d.lop}
            </div>
          </div>
        </div>
      </div>
      <table className="relative w-full">
        <thead>
          <tr>
            {["EARNINGS", "Actual", "Earned", "DEDUCTIONS", "AMOUNT"].map(
              (h) => (
                <th key={h} className={`${b} text-center`}>
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {d.lines.map((l, i) => (
            <tr key={i}>
              <td className={b}>{l.e?.[0]}</td>
              <td className={`${b} text-right`}>
                {l.e && l.e[1] != null ? inr(l.e[1]) : ""}
              </td>
              <td className={`${b} text-right`}>{l.e ? inr(l.e[2]) : ""}</td>
              <td className={`${b} ${l.d?.[2] ? "font-bold" : ""}`}>
                {l.d?.[0]}
              </td>
              <td className={`${b} text-right ${l.d?.[2] ? "font-bold" : ""}`}>
                {l.d ? inr(l.d[1]) : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="relative w-full">
        <tbody>
          {[
            ["Total Gross Earnings :", r.gross],
            ["Total Deductions", r.deductions],
            ["Net Payable", r.net],
          ].map(([k, v]) => (
            <tr key={k}>
              <td className={`${b} text-right`}>{k}</td>
              <td className={`${b} w-32 text-right font-bold`}>{inr(v)}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2} className={`${b} text-center font-bold`}>
              {d.words}
            </td>
          </tr>
          <tr>
            <td colSpan={2} className={`${b} text-center text-xs`}>
              Employer contribution (not deducted): PF {inr(r.pfEmployer)} · ESI{" "}
              {inr(r.esiEmployer)}
            </td>
          </tr>
          <tr>
            <td colSpan={2} className={`${b} text-center text-xs`}>
              This is computer generated slip, signature not required
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function SlipModal({ r, onClose, settings, onEdit }) {
  if (!r) return null;
  const dl = async () => {
    const { slipPdf } = await import("../../lib/exporters.js");
    slipPdf(
      [r],
      settings,
      `Salary_Slip_${r.emp.name.replace(/\s+/g, "_")}_${r.mk}.pdf`,
    );
  };
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={`Salary slip · ${r.emp.name} · ${monthLabel(r.mk)}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onEdit}>
            Edit slip
          </button>
          <button className="btn-primary" onClick={dl}>
            <FileText size={16} /> Download PDF
          </button>
        </>
      }
    >
      <SlipBody r={r} settings={settings} />
    </Modal>
  );
}
function EditCell({ value, onSave, suffix }) {
  return (
    <span className="inline-flex items-center gap-1">
      <input
        key={value}
        type="number"
        step="any"
        defaultValue={value ?? ""}
        className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-right focus:border-brand focus:outline-none"
        onBlur={(e) => {
          if (e.target.value !== String(value ?? "")) onSave(e.target.value);
        }}
      />
      {suffix}
    </span>
  );
}
