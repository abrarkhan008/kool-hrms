import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import { EMPTY_STATE, DEFAULT_SETTINGS } from "./defaults.js";
import { LOGOS } from "./logos.js";
import { supabase } from "./supabase.js";
import { todayKey, monthKey } from "./date.js";
import { vaultGet, saveDailyVaultSnapshot } from "./vault.js";
import {
  runAutoDailyBackup,
  getLocalServerStatus,
  getLinkedFolderInfo,
  pickOfficeFolder,
  requestLinkedFolderPermission,
  stripLogos,
} from "./localBackup.js";
import {
  AGGREGATE_KEYS,
  ADMIN_ONLY_AGGREGATE_KEYS,
  fetchAllFromSupabase,
  mergeAttendanceMaps,
  mergeById,
  upsertKv,
  pushAttendanceCellToCloud,
  pushPayslipToCloud,
  pushDailyBackupToCloud,
  pushAuditLogToCloud,
  enqueueOp,
  readQueue,
  writeQueue,
  executeQueuedOp,
  getDeviceLabel,
} from "./syncEngine.js";

const KEY = "kool_hrms_v1";

const normalizeLoadedState = (s) => ({
  ...EMPTY_STATE(false),
  ...s,
  payslips: s?.payslips || {},
  auditLogs: Array.isArray(s?.auditLogs) ? s.auditLogs : [],
  settings: {
    ...DEFAULT_SETTINGS,
    ...s?.settings,
    company: { ...DEFAULT_SETTINGS.company, ...s?.settings?.company },
    timing: { ...DEFAULT_SETTINGS.timing, ...s?.settings?.timing },
    leave: { ...DEFAULT_SETTINGS.leave, ...s?.settings?.leave },
    salary: {
      ...DEFAULT_SETTINGS.salary,
      ...s?.settings?.salary,
      kpiSlabs: {
        ...DEFAULT_SETTINGS.salary.kpiSlabs,
        ...s?.settings?.salary?.kpiSlabs,
      },
    },
    holidays: s?.settings?.holidays || [],
    admin: { ...DEFAULT_SETTINGS.admin, ...s?.settings?.admin },
  },
});

const load = () => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_STATE(true);
    return normalizeLoadedState(JSON.parse(raw));
  } catch {
    return EMPTY_STATE(true);
  }
};

const withLogos = (st) => ({
  ...st,
  settings: { ...st.settings, company: { ...st.settings.company, ...LOGOS } },
});

const strip = (key, val) =>
  key === "settings"
    ? {
        ...val,
        company: { ...val.company, logo: "", logoLeft: "", logoRight: "" },
      }
    : val;

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }) {
  const [state, setState] = useState(() => withLogos(load()));
  const stateRef = useRef(state);
  stateRef.current = state;

  const synced = useRef({});
  const remoteLoaded = useRef(false);
  const prevAttRef = useRef(state.attendance || {});
  const backupTimerRef = useRef(null);
  const cloudBackupStampRef = useRef("");

  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("kool_session"));
    } catch {
      return null;
    }
  });
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const [syncMeta, setSyncMeta] = useState(() => ({
    ready: false,
    status: "connecting", // connecting | synced | syncing | offline
    queueCount: readQueue().length,
    lastSyncAt: "",
    lastBackupAt: "",
    todayDir: "",
    todayFiles: [],
    serverSaved: false,
    folderName: "",
    folderNeedsPermission: false,
    errorMsg: "",
  }));

  // If localStorage was empty/wiped, try recovering from IndexedDB vault on startup
  useEffect(() => {
    (async () => {
      if (!localStorage.getItem(KEY)) {
        const recovered = await vaultGet("state_latest");
        if (recovered && recovered.employees) {
          setState(withLogos(normalizeLoadedState(recovered)));
        }
      }
      const fInfo = await getLinkedFolderInfo();
      const srv = await getLocalServerStatus(todayKey());
      setSyncMeta((m) => ({
        ...m,
        folderName: fInfo.name || m.folderName,
        folderNeedsPermission: !!fInfo.name && !fInfo.granted,
        serverSaved: !!srv?.available,
        todayDir: srv?.todayDir || m.todayDir,
        todayFiles: srv?.files || m.todayFiles,
      }));
    })();
  }, []);

  const applySupabaseData = useCallback(({ kvRows = [], attTableRows = [], payslipTableRows = [] }) => {
    const baseObj = {};
    const attGranular = [];
    const workGranular = [];
    const leaveGranular = [];
    const locGranular = {};
    const empPins = {};
    const payslipGranular = {};

    for (const row of kvRows) {
      const k = row.key;
      const v = row.value;
      if (!k) continue;

      if (k.startsWith("att:")) {
        const [, date, empId] = k.split(":");
        if (date && empId) {
          attGranular.push({
            date,
            empId,
            rec: { ...v, updatedAt: v?.updatedAt || row.updated_at },
          });
        }
      } else if (k.startsWith("work_item:")) {
        if (v && (v.id || k.slice(10))) {
          workGranular.push({
            ...v,
            id: v.id || k.slice(10),
            updatedAt: v.updatedAt || row.updated_at,
          });
        }
      } else if (k.startsWith("leave_item:")) {
        if (v && (v.id || k.slice(11))) {
          leaveGranular.push({
            ...v,
            id: v.id || k.slice(11),
            updatedAt: v.updatedAt || row.updated_at,
          });
        }
      } else if (k.startsWith("loc:")) {
        const empId = k.slice(4);
        if (empId && v) locGranular[empId] = v;
      } else if (k.startsWith("emp_pin:")) {
        const empId = k.slice(8);
        if (empId && v?.pinHash) empPins[empId] = v.pinHash;
      } else if (k.startsWith("payslip_item:")) {
        const [, mk, empId] = k.split(":");
        if (mk && empId && v && !v._deleted) {
          (payslipGranular[mk] ||= {})[empId] = v;
        }
      } else if (AGGREGATE_KEYS.includes(k)) {
        baseObj[k] =
          k === "settings"
            ? {
                ...DEFAULT_SETTINGS,
                ...v,
                company: { ...DEFAULT_SETTINGS.company, ...v?.company, ...LOGOS },
              }
            : v;
      }
    }

    // Also merge normalized attendance_records rows if available
    for (const r of attTableRows) {
      attGranular.push({
        date: r.date,
        empId: r.emp_id,
        rec: r.is_deleted
          ? { _deleted: true, _deletedAt: r.updated_at, _deletedBy: r.updated_by }
          : {
              in: r.in_time || undefined,
              out: r.out_time || undefined,
              status: r.status || undefined,
              shoes: r.shoes || undefined,
              uniform: r.uniform || undefined,
              note: r.note || undefined,
              ot: r.ot ?? undefined,
              source: r.source || undefined,
              device: r.device_info || undefined,
              updatedBy: r.updated_by || undefined,
              updatedAt: r.updated_at,
            },
      });
    }

    // Also merge normalized payslip_records rows if available
    for (const r of payslipTableRows) {
      if (!r.is_deleted && r.month && r.emp_id) {
        (payslipGranular[r.month] ||= {})[r.emp_id] = {
          ...(r.data || {}),
          ctc: r.ctc,
          earned: r.earned,
          gross: r.gross,
          deductions: r.deductions,
          net: r.net,
          paidDays: r.paid_days,
          updatedAt: r.updated_at,
        };
      }
    }

    setState((prev) => {
      const next = { ...prev };
      for (const k of AGGREGATE_KEYS) {
        if (k === "attendance" || k === "work" || k === "leaveReq" || k === "locations" || k === "payslips") {
          continue;
        }
        if (baseObj[k] !== undefined) next[k] = baseObj[k];
      }

      if (Object.keys(empPins).length && Array.isArray(next.employees)) {
        next.employees = next.employees.map((e) =>
          empPins[e.id] ? { ...e, pinHash: empPins[e.id], pin: undefined } : e,
        );
      }

      // Safe conflict-free merge for attendance, work, leaveReq, locations, payslips
      next.attendance = mergeAttendanceMaps(
        prev.attendance || {},
        baseObj.attendance || {},
        attGranular,
      );
      next.work = mergeById(prev.work || [], baseObj.work || [], workGranular);
      next.leaveReq = mergeById(prev.leaveReq || [], baseObj.leaveReq || [], leaveGranular);
      next.locations = {
        ...(prev.locations || {}),
        ...(baseObj.locations || {}),
        ...locGranular,
      };
      const mergedPayslips = { ...(prev.payslips || {}), ...(baseObj.payslips || {}) };
      for (const [mk, byEmp] of Object.entries(payslipGranular)) {
        mergedPayslips[mk] = { ...(mergedPayslips[mk] || {}), ...byEmp };
      }
      next.payslips = mergedPayslips;

      // Mark aggregate keys as synced to prevent immediate echo-upload
      AGGREGATE_KEYS.forEach((k) => {
        if (next[k] !== undefined) {
          synced.current[k] = JSON.stringify(strip(k, next[k]));
        }
      });
      prevAttRef.current = next.attendance;
      return next;
    });
  }, []);

  const flushQueue = useCallback(async () => {
    const q = readQueue();
    if (!q.length) return 0;
    const remaining = [];
    for (const op of q) {
      try {
        await executeQueuedOp(op);
      } catch {
        remaining.push(op);
      }
    }
    writeQueue(remaining);
    setSyncMeta((m) => ({ ...m, queueCount: remaining.length }));
    return remaining.length;
  }, []);

  const syncFromCloud = useCallback(async () => {
    setSyncMeta((m) => ({ ...m, status: "syncing", errorMsg: "" }));
    try {
      await flushQueue();
      const res = await fetchAllFromSupabase();
      applySupabaseData(res);
      remoteLoaded.current = true;
      setSyncMeta((m) => ({
        ...m,
        ready: true,
        status: readQueue().length ? "offline" : "synced",
        queueCount: readQueue().length,
        lastSyncAt: new Date().toISOString(),
        errorMsg: "",
      }));
      return true;
    } catch (e) {
      setSyncMeta((m) => ({
        ...m,
        ready: true,
        status: "offline",
        queueCount: readQueue().length,
        errorMsg: e?.message || "Supabase unreachable — working safely in local offline mode",
      }));
      return false;
    }
  }, [applySupabaseData, flushQueue]);

  // Initial load + realtime listeners + periodic retry
  useEffect(() => {
    syncFromCloud();

    const ch = supabase
      .channel("kool-hrms-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "kv_store" },
        (p) => {
          if (p.new && p.new.key) {
            applySupabaseData({ kvRows: [p.new] });
            setSyncMeta((m) => ({ ...m, lastSyncAt: new Date().toISOString() }));
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance_records" },
        (p) => {
          if (p.new && p.new.date && p.new.emp_id) {
            applySupabaseData({ attTableRows: [p.new] });
            setSyncMeta((m) => ({ ...m, lastSyncAt: new Date().toISOString() }));
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payslip_records" },
        (p) => {
          if (p.new && p.new.month && p.new.emp_id) {
            applySupabaseData({ payslipTableRows: [p.new] });
          }
        },
      )
      .subscribe();

    const onOnline = () => syncFromCloud();
    window.addEventListener("online", onOnline);

    // Retry pending queue & pull updates every 20 seconds
    const timer = setInterval(() => {
      if (readQueue().length > 0 || !remoteLoaded.current) {
        syncFromCloud();
      }
    }, 20000);

    return () => {
      supabase.removeChannel(ch);
      window.removeEventListener("online", onOnline);
      clearInterval(timer);
    };
  }, [applySupabaseData, syncFromCloud]);

  // Local file auto-backup helper
  const triggerDailyFileBackup = useCallback(async (note = "Auto-save", explicitState = null) => {
    const st = explicitState || stateRef.current;
    const today = todayKey();
    const mk = monthKey();
    const res = await runAutoDailyBackup({
      state: st,
      dateKey: today,
      mk,
      logEntry: {
        actor: sessionRef.current?.name || sessionRef.current?.empId || "System",
        role: sessionRef.current?.role || "system",
        note,
      },
    });
    setSyncMeta((m) => ({
      ...m,
      lastBackupAt: res.savedAt,
      serverSaved: res.serverSaved || m.serverSaved,
      todayDir: res.todayDir || m.todayDir,
      todayFiles: res.files?.length ? res.files : m.todayFiles,
      folderName: res.folderName || m.folderName,
      folderNeedsPermission: !!res.folderNeedsPermission,
    }));

    // Also save daily snapshot to Supabase daily_backups (throttled per minute or explicit)
    const staffCount = (st.employees || []).filter((e) => e.active !== false).length;
    const todayAttCount = Object.keys(st.attendance?.[today] || {}).length;
    const summary = {
      date: today,
      staffCount,
      todayAttendanceCount: todayAttCount,
      totalAttendanceRecords: Object.values(st.attendance || {}).reduce(
        (a, d) => a + Object.keys(d || {}).length,
        0,
      ),
      payslipMonths: Object.keys(st.payslips || {}),
      note,
    };
    const stampKey = `${today}:${summary.totalAttendanceRecords}:${todayAttCount}`;
    if (cloudBackupStampRef.current !== stampKey || note !== "Auto-save") {
      cloudBackupStampRef.current = stampKey;
      pushDailyBackupToCloud(today, stripLogos(st), summary).catch(() => {
        enqueueOp({
          type: "backup",
          key: today,
          dateKey: today,
          slimState: stripLogos(st),
          summary,
        });
      });
    }
    return res;
  }, []);

  // Save to localStorage + IndexedDB + schedule daily office file backup on state change
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("localStorage quota warning:", e);
    }

    const today = todayKey();
    try {
      const bk = "kool_backup_" + today;
      localStorage.setItem(bk, JSON.stringify(stripLogos(state)));
      Object.keys(localStorage)
        .filter((k) => k.startsWith("kool_backup_"))
        .sort()
        .slice(0, -7)
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore localStorage limit; IndexedDB handles 90 days */
    }

    saveDailyVaultSnapshot(today, stripLogos(state));

    if (sessionRef.current?.role === "admin") {
      clearTimeout(backupTimerRef.current);
      backupTimerRef.current = setTimeout(() => {
        triggerDailyFileBackup("Auto-save");
      }, 1500);
    }
  }, [state, triggerDailyFileBackup]);

  // Safe cloud upload on state changes
  useEffect(() => {
    if (!syncMeta.ready) return;
    const role = sessionRef.current?.role;
    const empId = sessionRef.current?.empId;
    const actor = empId || sessionRef.current?.name || "system";

    // 1) Detect per-cell attendance changes and push granularly (safe for Phone A, B, C AND Admin!)
    const prevAtt = prevAttRef.current || {};
    const curAtt = state.attendance || {};
    const changedDates = new Set([...Object.keys(prevAtt), ...Object.keys(curAtt)]);
    for (const d of changedDates) {
      const pDay = prevAtt[d] || {};
      const cDay = curAtt[d] || {};
      const emps = new Set([...Object.keys(pDay), ...Object.keys(cDay)]);
      for (const id of emps) {
        const pRec = pDay[id];
        const cRec = cDay[id];
        if (JSON.stringify(pRec || null) === JSON.stringify(cRec || null)) continue;
        // Employees only upload their own attendance cell
        if (role === "employee" && id !== empId) continue;
        const empName = state.employees.find((e) => e.id === id)?.name || "";
        const deleted = !cRec;
        const payload = {
          date: d,
          empId: id,
          empName,
          rec: cRec ? { ...cRec, updatedAt: cRec.updatedAt || new Date().toISOString(), updatedBy: cRec.updatedBy || actor } : null,
          deleted,
          actor,
          source: role === "employee" ? "mobile-phone" : "admin",
        };
        pushAttendanceCellToCloud(payload)
          .then(() => setSyncMeta((m) => ({ ...m, status: "synced", lastSyncAt: new Date().toISOString() })))
          .catch(() => {
            const count = enqueueOp({
              type: "att",
              key: `${d}:${id}`,
              payload,
            });
            setSyncMeta((m) => ({ ...m, status: "offline", queueCount: count }));
          });
      }
    }
    prevAttRef.current = curAtt;

    // 2) If employee changed their own location, work item, leave request, or PIN -> push ONLY granular keys!
    if (role === "employee" && empId) {
      const loc = state.locations?.[empId];
      const locJson = JSON.stringify(loc || null);
      if (loc && synced.current[`loc:${empId}`] !== locJson) {
        synced.current[`loc:${empId}`] = locJson;
        upsertKv(`loc:${empId}`, { ...loc, updatedAt: new Date().toISOString() }).catch(() => {
          enqueueOp({ type: "kv", key: `loc:${empId}`, value: loc });
        });
      }
      return; // NEVER overwrite admin aggregate blobs from an employee phone!
    }

    // 3) Admin aggregate sync: ONLY push if cloud loaded cleanly (prevents wiping cloud on network drop!)
    if (role === "admin") {
      Object.keys(state).forEach((key) => {
        if (!ADMIN_ONLY_AGGREGATE_KEYS.has(key)) return;
        const json = JSON.stringify(strip(key, state[key]));
        if (synced.current[key] === json) return;
        synced.current[key] = json;
        const val = JSON.parse(json);

        if (!remoteLoaded.current) {
          const count = enqueueOp({ type: "kv", key, value: val });
          setSyncMeta((m) => ({ ...m, status: "offline", queueCount: count }));
          return;
        }

        upsertKv(key, val)
          .then(() => {
            setSyncMeta((m) => ({
              ...m,
              status: readQueue().length ? "offline" : "synced",
              lastSyncAt: new Date().toISOString(),
            }));
          })
          .catch(() => {
            delete synced.current[key];
            const count = enqueueOp({ type: "kv", key, value: val });
            setSyncMeta((m) => ({ ...m, status: "offline", queueCount: count }));
          });
      });
    }
  }, [state, syncMeta.ready]);

  const recordAudit = useCallback((action, entity, details = {}) => {
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      action,
      entity,
      actor: sessionRef.current?.name || sessionRef.current?.empId || "admin",
      details,
      at: new Date().toISOString(),
    };
    setState((s) => ({
      ...s,
      auditLogs: [entry, ...(s.auditLogs || [])].slice(0, 150),
    }));
    pushAuditLogToCloud(entry);
  }, []);

  const saveAttendanceCell = useCallback(
    (date, empId, recOrNull, meta = {}) => {
      const actor = meta.actor || sessionRef.current?.empId || sessionRef.current?.name || "admin";
      const now = new Date().toISOString();
      const empName = stateRef.current.employees.find((e) => e.id === empId)?.name || empId;

      setState((s) => {
        const next = structuredClone(s);
        const day = (next.attendance[date] ||= {});
        if (!recOrNull) {
          delete day[empId];
          if (!Object.keys(day).length) delete next.attendance[date];
        } else {
          day[empId] = {
            ...recOrNull,
            updatedAt: now,
            updatedBy: actor,
            source: recOrNull.source || meta.source || (sessionRef.current?.role === "employee" ? "mobile-phone" : "admin"),
            device: recOrNull.device || getDeviceLabel(),
          };
        }
        return next;
      });

      recordAudit(recOrNull ? "attendance_save" : "attendance_delete", `${date}:${empId}`, {
        empId,
        empName,
        date,
        source: meta.source || sessionRef.current?.role || "web",
      });
    },
    [recordAudit],
  );

  const savePayslipRecord = useCallback(
    (mk, empId, slipObj, deleted = false) => {
      const actor = sessionRef.current?.name || "admin";
      const now = new Date().toISOString();
      const empName = stateRef.current.employees.find((e) => e.id === empId)?.name || empId;

      setState((s) => {
        const next = structuredClone(s);
        next.payslips ||= {};
        if (deleted) {
          if (next.payslips[mk]) delete next.payslips[mk][empId];
        } else {
          (next.payslips[mk] ||= {})[empId] = {
            ...slipObj,
            updatedAt: now,
            generatedBy: actor,
          };
        }
        return next;
      });

      pushPayslipToCloud({
        month: mk,
        empId,
        empName,
        slip: slipObj,
        deleted,
        actor,
      }).catch(() => {
        enqueueOp({
          type: "payslip",
          key: `${mk}:${empId}`,
          payload: { month: mk, empId, empName, slip: slipObj, deleted, actor },
        });
      });

      recordAudit(deleted ? "payslip_delete" : "payslip_save", `${mk}:${empId}`, {
        empId,
        empName,
        month: mk,
        net: slipObj?.net,
      });
    },
    [recordAudit],
  );

  const savePayslipsBatch = useCallback(
    async (mk, rows, note = "Payslips generated & saved") => {
      const actor = sessionRef.current?.name || "admin";
      const now = new Date().toISOString();
      let nextSnapshot = null;

      setState((s) => {
        const next = structuredClone(s);
        next.payslips ||= {};
        const bag = (next.payslips[mk] ||= {});
        for (const r of rows) {
          bag[r.emp.id] = {
            empId: r.emp.id,
            empName: r.emp.name,
            month: mk,
            ctc: Math.round(r.ctc || 0),
            paidDays: r.paidDays || 0,
            earned: Math.round(r.earned || 0),
            otAmount: Math.round(r.otAmount || 0),
            bike: Math.round(r.bike || 0),
            kpi: Math.round(r.kpi || 0),
            gross: Math.round(r.gross || 0),
            pf: Math.round(r.pf || 0),
            esi: Math.round(r.esi || 0),
            deductions: Math.round(r.deductions || 0),
            net: Math.round(r.net || 0),
            updatedAt: now,
            generatedBy: actor,
          };
        }
        nextSnapshot = next;
        return next;
      });

      for (const r of rows) {
        const slip = {
          empId: r.emp.id,
          empName: r.emp.name,
          month: mk,
          ctc: Math.round(r.ctc || 0),
          paidDays: r.paidDays || 0,
          earned: Math.round(r.earned || 0),
          otAmount: Math.round(r.otAmount || 0),
          bike: Math.round(r.bike || 0),
          kpi: Math.round(r.kpi || 0),
          gross: Math.round(r.gross || 0),
          pf: Math.round(r.pf || 0),
          esi: Math.round(r.esi || 0),
          deductions: Math.round(r.deductions || 0),
          net: Math.round(r.net || 0),
          updatedAt: now,
          generatedBy: actor,
        };
        pushPayslipToCloud({
          month: mk,
          empId: r.emp.id,
          empName: r.emp.name,
          slip,
          actor,
        }).catch(() => {
          enqueueOp({
            type: "payslip",
            key: `${mk}:${r.emp.id}`,
            payload: { month: mk, empId: r.emp.id, empName: r.emp.name, slip, actor },
          });
        });
      }

      recordAudit("payslip_batch_save", mk, { count: rows.length, note });
      if (nextSnapshot) {
        await triggerDailyFileBackup(note, nextSnapshot);
      }
    },
    [recordAudit, triggerDailyFileBackup],
  );

  const pushGranularItem = useCallback((kvKey, payload) => {
    upsertKv(kvKey, payload).catch(() => {
      enqueueOp({ type: "kv", key: kvKey, value: payload });
    });
  }, []);

  const login = useCallback((s) => {
    setSession(s);
    sessionStorage.setItem("kool_session", JSON.stringify(s));
  }, []);

  const logout = useCallback(() => {
    setSession(null);
    sessionStorage.removeItem("kool_session");
  }, []);

  const api = useMemo(
    () => ({
      state,
      session,
      syncMeta,
      login,
      logout,
      syncNow: async () => {
        const ok = await syncFromCloud();
        await triggerDailyFileBackup("Manual sync");
        return ok;
      },
      connectOfficeFolder: async () => {
        const name = await pickOfficeFolder();
        setSyncMeta((m) => ({ ...m, folderName: name, folderNeedsPermission: false }));
        await triggerDailyFileBackup(`Connected office folder: ${name}`);
        return name;
      },
      resumeOfficeFolder: async () => {
        const ok = await requestLinkedFolderPermission();
        setSyncMeta((m) => ({ ...m, folderNeedsPermission: !ok }));
        if (ok) await triggerDailyFileBackup("Resumed office folder auto-save");
        return ok;
      },
      refreshFromCloud: syncFromCloud,
      triggerDailyFileBackup,
      saveAttendanceCell,
      savePayslipRecord,
      savePayslipsBatch,
      recordAudit,
      pushGranularItem,
      update: (fn) => setState((s) => fn(structuredClone(s))),
      setSettings: (patch) =>
        setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
      resetAll: (withDemo) => setState(EMPTY_STATE(withDemo)),
      replaceAll: (data) => setState(withLogos(normalizeLoadedState(data))),
    }),
    [
      state,
      session,
      syncMeta,
      login,
      logout,
      syncFromCloud,
      triggerDailyFileBackup,
      saveAttendanceCell,
      savePayslipRecord,
      savePayslipsBatch,
      recordAudit,
      pushGranularItem,
    ],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
