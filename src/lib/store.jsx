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

/**
 * ALL data lives in this browser (localStorage) - there is no backend.
 * Later you can replace load() / save() with calls to Supabase / Firebase and nothing else changes.
 */
const KEY = "kool_hrms_v1";

const load = () => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_STATE(true);
    const s = JSON.parse(raw);
    // merge so newly added settings never break old saved data
    return {
      ...EMPTY_STATE(false),
      ...s,
      settings: {
        ...s.settings,
        company: { ...DEFAULT_SETTINGS.company, ...s.settings?.company },
        timing: { ...DEFAULT_SETTINGS.timing, ...s.settings?.timing },
        leave: { ...DEFAULT_SETTINGS.leave, ...s.settings?.leave },
        salary: {
          ...DEFAULT_SETTINGS.salary,
          ...s.settings?.salary,
          kpiSlabs: {
            ...DEFAULT_SETTINGS.salary.kpiSlabs,
            ...s.settings?.salary?.kpiSlabs,
          },
        },
        holidays: s.settings?.holidays || [],
        admin: { ...DEFAULT_SETTINGS.admin, ...s.settings?.admin },
      },
    };
  } catch {
    return EMPTY_STATE(true);
  }
};
const withLogos = (st) => ({
  ...st,
  settings: { ...st.settings, company: { ...st.settings.company, ...LOGOS } },
});
// logos are big, so they are not sent to the cloud (they come from logos.js)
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
  const synced = useRef({}); // last version of each key that is known to be in the cloud
  const [ready, setReady] = useState(false);

  const applyRemote = useCallback((rows) => {
    const merged = {};
    rows.forEach(({ key, value }) => {
      merged[key] =
        key === "settings"
          ? { ...value, company: { ...value.company, ...LOGOS } }
          : value;
      synced.current[key] = JSON.stringify(strip(key, merged[key]));
    });
    setState((s) => ({ ...s, ...merged }));
  }, []);

  // 1) download everything once, 2) listen for live changes
  useEffect(() => {
    let ch;
    (async () => {
      const { data, error } = await supabase
        .from("kv_store")
        .select("key,value");
      if (!error && data) applyRemote(data);
      setReady(true);
    })();
    ch = supabase
      .channel("kv-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "kv_store" },
        (p) => {
          if (p.new && p.new.key) applyRemote([p.new]);
        },
      )
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [applyRemote]);

  // upload anything that changed on this device
  useEffect(() => {
    if (!ready) return;
    Object.keys(state).forEach((key) => {
      const json = JSON.stringify(strip(key, state[key]));
      if (synced.current[key] === json) return;
      synced.current[key] = json;
      supabase
        .from("kv_store")
        .upsert({
          key,
          value: JSON.parse(json),
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) {
            console.warn("sync failed", error);
            delete synced.current[key]; // retry on the next change
          }
        });
    });
  }, [state, ready]);
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("kool_session"));
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Could not save", e);
    }
    // automatic daily backup, keeps the last 7 days
    try {
      const bk = "kool_backup_" + new Date().toLocaleDateString("en-CA");
      if (!localStorage.getItem(bk)) {
        const c = state.settings.company;
        const slim = {
          ...state,
          settings: {
            ...state.settings,
            company: { ...c, logo: "", logoLeft: "", logoRight: "" },
          },
        };
        localStorage.setItem(bk, JSON.stringify(slim));
        Object.keys(localStorage)
          .filter((k) => k.startsWith("kool_backup_"))
          .sort()
          .slice(0, -7)
          .forEach((k) => localStorage.removeItem(k));
      }
    } catch {
      /* storage full, ignore */
    }
  }, [state]);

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
      login,
      logout,
      update: (fn) => setState((s) => fn(structuredClone(s))),
      setSettings: (patch) =>
        setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
      resetAll: (withDemo) => setState(EMPTY_STATE(withDemo)),
      replaceAll: (data) => setState({ ...EMPTY_STATE(false), ...data }),
    }),
    [state, session, login, logout],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
