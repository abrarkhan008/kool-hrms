import { useStore } from "../lib/store.jsx";
import { api, apiOn } from "../lib/api.js";
import { prettyDate } from "../lib/date.js";
import { leaveDates } from "../lib/leaveReq.js";
import { Card, Pill } from "./ui.jsx";

const CLS = {
  Pending: "bg-amber-100 text-amber-700",
  Approved: "bg-emerald-100 text-emerald-700",
  Rejected: "bg-red-100 text-red-700",
};

export default function LeaveRequests() {
  const { state, update, pushGranularItem, recordAudit } = useStore();
  const list = [...(state.leaveReq || [])].sort(
    (a, b) =>
      (a.status === "Pending" ? 0 : 1) - (b.status === "Pending" ? 0 : 1),
  );
  const pending = list.filter((l) => l.status === "Pending").length;

  const decide = async (l, status) => {
    const updatedLeave = { ...l, status, updatedAt: new Date().toISOString() };
    update((s) => {
      s.leaveReq = (s.leaveReq || []).map((x) =>
        x.id === l.id ? updatedLeave : x,
      );
      if (status === "Approved")
        for (const d of leaveDates(l, s.settings)) {
          const rec = ((s.attendance[d] ||= {})[l.empId] ||= {});
          rec.status = l.type;
          rec.updatedAt = new Date().toISOString();
          rec.updatedBy = "admin";
        }
      return s;
    });
    pushGranularItem(`leave_item:${l.id}`, updatedLeave);
    recordAudit(`leave_${status.toLowerCase()}`, l.id, {
      empId: l.empId,
      empName: l.empName,
      from: l.from,
      to: l.to,
    });

    if (apiOn && localStorage.getItem("admin_key")) {
      api(`/api/leave/${l.id}`, {
        method: "POST",
        admin: true,
        body: { status },
      }).catch(() => {});
    }
  };

  return (
    <Card
      title={`Leave requests${pending ? ` · ${pending} waiting` : ""}`}
      pad={false}
    >
      {!list.length ? (
        <div className="p-5 text-sm text-slate-400">No leave requests</div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((l) => (
            <li
              key={l.id}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
            >
              <span>
                <b>{l.empName}</b> · {l.type === "CL" ? "Casual" : "Emergency"}{" "}
                · {prettyDate(l.from)} to {prettyDate(l.to)}
                <span className="block text-xs text-slate-500">{l.reason}</span>
              </span>
              {l.status === "Pending" ? (
                <span className="flex gap-2">
                  <button
                    className="btn-primary"
                    onClick={() => decide(l, "Approved")}
                  >
                    Approve
                  </button>
                  <button
                    className="btn-danger"
                    onClick={() => decide(l, "Rejected")}
                  >
                    Reject
                  </button>
                </span>
              ) : (
                <Pill cls={CLS[l.status]}>{l.status}</Pill>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
