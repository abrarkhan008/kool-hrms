import { useState } from "react";
import { Printer, Pencil, Trash2 } from "lucide-react";
import { useStore } from "../lib/store.jsx";
import { Modal, Field } from "./ui.jsx";
import { prettyDate, todayKey } from "../lib/date.js";

const esc = (t) =>
  String(t ?? "")
    .replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])
    .replace(/\n/g, "<br/>");

const blank = () => ({
  id: "",
  date: todayKey(),
  incidentDate: todayKey(),
  level: "First",
  subject: "Warning for violent / aggressive behaviour",
  details: "",
  action:
    "Any repeat of such behaviour will lead to strict disciplinary action, including suspension or termination of service.",
});

export function printWarning(emp, w, c) {
  const html = `<html><head><title>Warning Letter - ${esc(emp.name)}</title>
  <style>
    body{font-family:Arial,sans-serif;margin:40px;color:#111;font-size:14px;line-height:1.6}
    .head{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #333;padding-bottom:10px;margin-bottom:20px}
    .head img{max-height:70px;max-width:130px;object-fit:contain}
    .mid{text-align:center;flex:1}.mid h2{margin:0;font-size:22px}.mid p{margin:2px 0;font-size:12px}
    h3{text-align:center;text-decoration:underline;margin:20px 0}
    .sign{margin-top:70px;display:flex;justify-content:space-between}
    .sign div{border-top:1px solid #333;padding-top:4px;width:200px;text-align:center}
  </style></head><body>
  <div class="head">
    <div style="width:130px">${c.logoLeft ? `<img src="${c.logoLeft}"/>` : ""}</div>
    <div class="mid"><h2>${esc(c.name)}</h2><p>${esc(c.address)}</p></div>
    <div style="width:130px;text-align:right">${c.logoRight ? `<img src="${c.logoRight}"/>` : ""}</div>
  </div>
  <p><b>Date:</b> ${esc(prettyDate(w.date))}</p>
  <p><b>To:</b> ${esc(emp.name)} (ID: ${esc(emp.id)})<br/>${esc(emp.designation || "")}</p>
  <h3>${esc(w.level.toUpperCase())} WARNING LETTER</h3>
  <p><b>Subject:</b> ${esc(w.subject)}</p>
  <p>Dear ${esc(emp.name)},</p>
  <p>It has been reported that on <b>${esc(prettyDate(w.incidentDate))}</b> you were involved in the following incident:</p>
  <p style="margin-left:20px">${esc(w.details)}</p>
  <p>Violence, aggressive behaviour or misconduct towards colleagues, customers or company property is a serious violation of company policy and will not be tolerated. This letter is issued to you as a <b>${esc(w.level.toLowerCase())} warning</b>.</p>
  <p>${esc(w.action)}</p>
  <div class="sign"><div>Employee signature</div><div>Authorized signatory</div></div>
  </body></html>`;
  const win = window.open("", "_blank");
  if (!win) return alert("Please allow pop-ups to print the letter.");
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 400);
}

export default function WarningLetter({ emp, onClose }) {
  const { state, update } = useStore();
  const [f, setF] = useState(blank());
  const list = state.warnings?.[emp.id] || [];
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const save = (andPrint) => {
    if (!f.details.trim()) return alert("Please write what happened.");
    const w = { ...f, id: f.id || String(Date.now()) };
    update((s) => {
      const arr = ((s.warnings ||= {})[emp.id] ||= []);
      const i = arr.findIndex((x) => x.id === w.id);
      if (i >= 0) arr[i] = w;
      else arr.push(w);
      return s;
    });
    if (andPrint) printWarning(emp, w, state.settings.company);
    setF(blank());
  };
  const del = (id) => {
    if (!confirm("Delete this warning letter?")) return;
    update((s) => {
      s.warnings[emp.id] = (s.warnings[emp.id] || []).filter(
        (x) => x.id !== id,
      );
      return s;
    });
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Warning letter · ${emp.name}`}
      footer={
        <>
          <button className="btn-ghost" onClick={() => save(false)}>
            {f.id ? "Update" : "Save"}
          </button>
          <button className="btn-primary" onClick={() => save(true)}>
            <Printer size={16} /> Save &amp; Print
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Letter date">
          <input
            type="date"
            className="input"
            value={f.date}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
        <Field label="Incident date">
          <input
            type="date"
            className="input"
            value={f.incidentDate}
            onChange={(e) => set("incidentDate", e.target.value)}
          />
        </Field>
        <Field label="Warning level">
          <select
            className="input"
            value={f.level}
            onChange={(e) => set("level", e.target.value)}
          >
            <option>First</option>
            <option>Second</option>
            <option>Final</option>
          </select>
        </Field>
        <Field label="Subject">
          <input
            className="input"
            value={f.subject}
            onChange={(e) => set("subject", e.target.value)}
          />
        </Field>
        <Field
          label="What happened (incident details)"
          className="sm:col-span-2"
        >
          <textarea
            className="input min-h-[90px]"
            value={f.details}
            onChange={(e) => set("details", e.target.value)}
          />
        </Field>
        <Field label="Action / consequence line" className="sm:col-span-2">
          <textarea
            className="input min-h-[60px]"
            value={f.action}
            onChange={(e) => set("action", e.target.value)}
          />
        </Field>
      </div>

      {list.length > 0 && (
        <div className="mt-5">
          <b className="text-sm">Previous warnings</b>
          {list.map((w) => (
            <div
              key={w.id}
              className="mt-2 flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <span>
                {prettyDate(w.date)} · <b>{w.level}</b> ·{" "}
                {w.details.slice(0, 40)}…
              </span>
              <span className="flex gap-1">
                <button
                  title="Print"
                  className="rounded p-1.5 hover:bg-slate-100"
                  onClick={() => printWarning(emp, w, state.settings.company)}
                >
                  <Printer size={15} />
                </button>
                <button
                  title="Edit"
                  className="rounded p-1.5 hover:bg-slate-100"
                  onClick={() => setF({ ...w })}
                >
                  <Pencil size={15} />
                </button>
                <button
                  title="Delete"
                  className="rounded p-1.5 text-red-500 hover:bg-red-50"
                  onClick={() => del(w.id)}
                >
                  <Trash2 size={15} />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
