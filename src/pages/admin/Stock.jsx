import { useMemo, useState } from "react";
import {
  Plus,
  BookOpen,
  Trash2,
  ListPlus,
  RefreshCw,
  Boxes,
  AlertTriangle,
} from "lucide-react";
import { useStore } from "../../lib/store.jsx";
import { todayKey, prettyDate } from "../../lib/date.js";
import {
  Card,
  PageHeader,
  Modal,
  Field,
  Num,
  Pill,
  Stat,
} from "../../components/ui.jsx";

const STD = {
  Spares: [
    ["Compressor - Split AC", "Nos"],
    ["Compressor - Cassette/Ductable", "Nos"],
    ["Compressor - Scroll (VRF/Chiller)", "Nos"],
    ["Running capacitor", "Nos"],
    ["Starting capacitor", "Nos"],
    ["Indoor fan motor", "Nos"],
    ["Outdoor fan motor", "Nos"],
    ["Indoor PCB", "Nos"],
    ["Outdoor PCB", "Nos"],
    ["Remote controller", "Nos"],
    ["Display board", "Nos"],
    ["Room sensor", "Nos"],
    ["Coil sensor", "Nos"],
    ["Contactor", "Nos"],
    ["Overload relay", "Nos"],
    ["Thermostat", "Nos"],
    ["Expansion valve / EEV", "Nos"],
    ["Reversing (4-way) valve", "Nos"],
    ["Filter drier", "Nos"],
    ["HP/LP pressure switch", "Nos"],
    ["Blower wheel", "Nos"],
    ["Drain pump", "Nos"],
    ["Louver motor", "Nos"],
    ["Air filter", "Nos"],
  ],
  "Gas & Refrigerant": [
    ["Refrigerant R22", "kg"],
    ["Refrigerant R32", "kg"],
    ["Refrigerant R410A", "kg"],
    ["Refrigerant R407C", "kg"],
    ["Refrigerant R134a", "kg"],
    ["Nitrogen cylinder", "Nos"],
    ["Oxygen cylinder", "Nos"],
    ["Acetylene / LPG cylinder", "Nos"],
  ],
  "Copper & Piping": [
    ["Copper pipe 1/4 inch", "m"],
    ["Copper pipe 3/8 inch", "m"],
    ["Copper pipe 1/2 inch", "m"],
    ["Copper pipe 5/8 inch", "m"],
    ["Copper pipe 3/4 inch", "m"],
    ["Armaflex insulation tube", "m"],
    ["Armaflex sheet", "sqm"],
    ["Drain pipe / hose", "m"],
    ["PVC pipe", "m"],
    ["GI duct sheet", "kg"],
    ["Flexible duct", "m"],
    ["Duct insulation", "sqm"],
    ["Brazing rod", "Nos"],
    ["Brazing flux", "Nos"],
  ],
  Electrical: [
    ["Power cable 2.5 sqmm", "m"],
    ["Power cable 4 sqmm", "m"],
    ["Control cable 4 core", "m"],
    ["MCB", "Nos"],
    ["Isolator / switch", "Nos"],
    ["Starter", "Nos"],
    ["Cable lugs", "Nos"],
    ["Terminal block", "Nos"],
    ["Wire sleeve / conduit", "m"],
  ],
  Consumables: [
    ["Flare nuts", "Nos"],
    ["Wall mounting bracket", "Nos"],
    ["Outdoor stand", "Nos"],
    ["Anti-vibration pad", "Nos"],
    ["Teflon tape", "Nos"],
    ["Insulation tape", "Nos"],
    ["Cable ties", "Pkt"],
    ["Pipe clamps", "Nos"],
    ["Silicone sealant", "Nos"],
    ["Screws / rawl plugs", "Pkt"],
    ["Wiring tape", "Nos"],
  ],
  "Maintenance / Chemicals": [
    ["Coil cleaner chemical", "L"],
    ["Coil cleaning spray", "Nos"],
    ["Drain cleaning tablets", "Nos"],
    ["Compressor oil", "L"],
    ["Grease", "Nos"],
    ["Contact cleaner", "Nos"],
    ["Filter cleaning liquid", "L"],
  ],
  Tools: [
    ["Vacuum pump", "Nos"],
    ["Manifold gauge set", "Nos"],
    ["Flaring tool", "Nos"],
    ["Pipe cutter", "Nos"],
    ["Swaging tool", "Nos"],
    ["Pipe bender", "Nos"],
    ["Brazing torch", "Nos"],
    ["Clamp meter", "Nos"],
    ["Multimeter", "Nos"],
    ["Digital thermometer", "Nos"],
    ["Gas leak detector", "Nos"],
    ["Drill machine", "Nos"],
    ["Hammer drill", "Nos"],
    ["Core cutting machine", "Nos"],
    ["Spanner set", "Set"],
    ["Allen key set", "Set"],
    ["Screwdriver set", "Set"],
    ["Torque wrench", "Nos"],
    ["Ladder", "Nos"],
    ["Gas weighing scale", "Nos"],
    ["Jet pump / pressure washer", "Nos"],
    ["Fin comb", "Nos"],
    ["Coil cleaning brush", "Nos"],
  ],
  "Equipment / Instruments": [
    ["Split AC unit (stock)", "Nos"],
    ["Cassette AC unit (stock)", "Nos"],
    ["Ductable AC unit (stock)", "Nos"],
    ["VRF outdoor unit", "Nos"],
    ["VRF indoor unit", "Nos"],
    ["AHU", "Nos"],
    ["Chiller", "Nos"],
  ],
  Safety: [
    ["Safety gloves", "Pair"],
    ["Safety goggles", "Nos"],
    ["Safety helmet", "Nos"],
    ["Safety shoes", "Pair"],
    ["Safety belt", "Nos"],
    ["First-aid kit", "Nos"],
  ],
};
const CATS = Object.keys(STD);
const TYPES = {
  IN: "Stock in (purchase / received)",
  OUT: "Issued / used",
  RETURN: "Returned to stock",
  DAMAGE: "Damaged / lost",
};
const plus = (t) => t === "IN" || t === "RETURN";
const blankItem = {
  id: "",
  code: "",
  name: "",
  cat: CATS[0],
  spec: "",
  unit: "Nos",
  opening: 0,
  min: 0,
  rate: 0,
  place: "",
  remarks: "",
};
const blankEnt = (itemId, type) => ({
  itemId,
  type,
  date: todayKey(),
  qty: "",
  ref: "",
  person: "",
  note: "",
});

export default function Stock() {
  const { state, update } = useStore();
  const items = state.stock?.items || [];
  const txns = state.stock?.txns || [];
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [item, setItem] = useState(null);
  const [ent, setEnt] = useState(null);
  const [ledgerId, setLedgerId] = useState(null);

  const mut = (fn) =>
    update((s) => {
      s.stock ||= {};
      s.stock.items ||= [];
      s.stock.txns ||= [];
      fn(s.stock);
      return s;
    });

  const rows = useMemo(
    () =>
      items.map((it) => {
        let inn = 0,
          out = 0;
        txns
          .filter((t) => t.itemId === it.id)
          .forEach((t) => {
            const n = Number(t.qty) || 0;
            if (plus(t.type)) inn += n;
            else out += n;
          });
        const bal = (Number(it.opening) || 0) + inn - out;
        return {
          ...it,
          inn,
          out,
          bal,
          value: bal * (Number(it.rate) || 0),
        };
      }),
    [items, txns],
  );
  const shown = rows.filter(
    (r) =>
      (!cat || r.cat === cat) &&
      `${r.code || ""} ${r.name} ${r.cat} ${r.spec || ""} ${r.place || ""}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const low = rows.filter((r) => r.bal <= (Number(r.min) || 0)).length;
  const editItem = (id, k, v) =>
    mut((st) => {
      st.items = st.items.map((x) => (x.id === id ? { ...x, [k]: v } : x));
    });
  const addRow = () =>
    mut((st) => {
      const n =
        Math.max(
          0,
          ...st.items.map(
            (x) => parseInt(String(x.code || "").split("-")[1]) || 0,
          ),
        ) + 1;
      st.items.unshift({
        ...blankItem,
        id: "it" + Date.now().toString(36),
        code: "MAT-" + String(n).padStart(3, "0"),
        cat: cat || CATS[0],
      });
    });
  const cellInput = (r, k, w = "w-28", type = "text") => (
    <input
      type={type}
      min={type === "number" ? 0 : undefined}
      className={`input px-2 py-1 ${w}`}
      value={r[k] ?? ""}
      onChange={(e) => editItem(r.id, k, e.target.value)}
    />
  );
  const saveItem = () => {
    if (!item.name.trim()) return alert("Enter the item name");
    mut((st) => {
      if (item.id)
        st.items = st.items.map((x) => (x.id === item.id ? item : x));
      else st.items.push({ ...item, id: "it" + Date.now().toString(36) });
    });
    setItem(null);
  };
  const delItem = (r) => {
    if (!confirm(`Delete ${r.name} and all its ledger entries?`)) return;
    mut((st) => {
      st.items = st.items.filter((x) => x.id !== r.id);
      st.txns = st.txns.filter((t) => t.itemId !== r.id);
    });
  };
  const saveEnt = () => {
    const n = Number(ent.qty);
    if (!(n > 0)) return alert("Enter a quantity");
    const cur = rows.find((r) => r.id === ent.itemId);
    if (
      !plus(ent.type) &&
      cur &&
      n > cur.bal &&
      !confirm(`Only ${cur.bal} ${cur.unit} in stock. Continue?`)
    )
      return;
    mut((st) => {
      st.txns.push({ ...ent, qty: n, id: "tx" + Date.now().toString(36) });
    });
    setEnt(null);
  };
  const delTxn = (id) => {
    if (!confirm("Delete this ledger entry?")) return;
    mut((st) => {
      st.txns = st.txns.filter((t) => t.id !== id);
    });
  };
  const loadStd = () => {
    if (
      !confirm(
        "Add the standard HVAC material / tools list? (Existing items are kept, nothing is duplicated)",
      )
    )
      return;
    mut((st) => {
      const have = new Set(st.items.map((x) => x.name.toLowerCase()));
      let n = 0;
      Object.entries(STD).forEach(([c, list]) =>
        list.forEach(([name, unit]) => {
          if (!have.has(name.toLowerCase()))
            st.items.push({
              id: "it" + Date.now().toString(36) + n++,
              name,
              cat: c,
              unit,
              opening: 0,
              min: 0,
              place: "",
            });
        }),
      );
    });
  };
  const syncParts = () => {
    update((s) => {
      const use = [
        "Spares",
        "Consumables",
        "Copper & Piping",
        "Electrical",
        "Gas & Refrigerant",
      ];
      const old = (s.settings.partsText || "")
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
      const add = (s.stock?.items || [])
        .filter((i) => use.includes(i.cat))
        .map((i) => i.name);
      s.settings.partsText = [...new Set([...old, ...add])].join("\n");
      return s;
    });
    alert("Parts list updated. Go to Settings and press Publish to phones.");
  };

  const L = ledgerId && rows.find((r) => r.id === ledgerId);
  const ledger = L
    ? (() => {
        let b = Number(L.opening) || 0;
        return txns
          .filter((t) => t.itemId === L.id)
          .sort((x, y) => x.date.localeCompare(y.date))
          .map((t) => {
            b += (plus(t.type) ? 1 : -1) * (Number(t.qty) || 0);
            return { ...t, bal: b };
          });
      })()
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock & Ledger"
        sub="Every material, spare, tool and equipment. Add entries when stock comes in or goes out; balance is automatic."
      >
        <button className="btn-ghost" onClick={loadStd}>
          <ListPlus size={16} /> Load standard HVAC list
        </button>
        <button className="btn-ghost" onClick={syncParts}>
          <RefreshCw size={16} /> Send to work parts list
        </button>
        <button className="btn-primary" onClick={addRow}>
          <Plus size={16} /> Add material
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Boxes} label="Total items" value={rows.length} />
        <Stat
          icon={Boxes}
          tone="green"
          label="Stock value (₹)"
          value={Math.round(
            rows.reduce((a, r) => a + r.value, 0),
          ).toLocaleString("en-IN")}
        />
        <Stat
          icon={AlertTriangle}
          tone="red"
          label="Low / out of stock"
          value={low}
        />
        <Stat
          icon={BookOpen}
          tone="purple"
          label="Ledger entries"
          value={txns.length}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          className="input max-w-xs"
          placeholder="Search item, category, rack…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="input max-w-[220px]"
          value={cat}
          onChange={(e) => setCat(e.target.value)}
        >
          <option value="">All categories</option>
          {CATS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <Card pad={false}>
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full">
            <thead>
              <tr>
                {[
                  "Code",
                  "Material description",
                  "Category",
                  "Specification / size",
                  "Unit",
                  "Opening",
                  "Min",
                  "Rate ₹",
                  "In",
                  "Out",
                  "Balance",
                  "Value ₹",
                  "Status",
                  "Store / location",
                  "Remarks",
                  "",
                ].map((h) => (
                  <th
                    key={h}
                    className="th sticky top-0 whitespace-nowrap bg-slate-100"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((r) => {
                const st =
                  r.bal <= 0
                    ? ["Out of stock", "bg-red-100 text-red-700"]
                    : r.bal <= (Number(r.min) || 0)
                      ? ["Low", "bg-amber-100 text-amber-700"]
                      : ["OK", "bg-emerald-100 text-emerald-700"];
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-2 py-1.5">
                      {cellInput(r, "code", "w-24")}
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "name", "min-w-[200px]")}
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        className="input w-44 px-2 py-1"
                        value={r.cat}
                        onChange={(e) => editItem(r.id, "cat", e.target.value)}
                      >
                        {CATS.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "spec", "w-36")}
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "unit", "w-20")}
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "opening", "w-24", "number")}
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "min", "w-20", "number")}
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "rate", "w-24", "number")}
                    </td>
                    <td className="td text-emerald-600">{r.inn}</td>
                    <td className="td text-red-600">{r.out}</td>
                    <td className="td font-bold">{r.bal}</td>
                    <td className="td">
                      {Math.round(r.value).toLocaleString("en-IN")}
                    </td>
                    <td className="td">
                      <Pill cls={st[1]}>{st[0]}</Pill>
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "place", "w-36")}
                    </td>
                    <td className="px-2 py-1.5">
                      {cellInput(r, "remarks", "w-40")}
                    </td>
                    <td className="td whitespace-nowrap text-right">
                      <button
                        className="mr-1 rounded border px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-50"
                        onClick={() => setEnt(blankEnt(r.id, "IN"))}
                      >
                        + In
                      </button>
                      <button
                        className="mr-1 rounded border px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                        onClick={() => setEnt(blankEnt(r.id, "OUT"))}
                      >
                        − Out
                      </button>
                      <button
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                        title="Ledger"
                        onClick={() => setLedgerId(r.id)}
                      >
                        <BookOpen size={15} />
                      </button>
                      <button
                        className="rounded p-1.5 text-red-500 hover:bg-red-50"
                        onClick={() => delItem(r)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td className="td text-slate-400" colSpan={16}>
                    No items. Press "Load standard HVAC list" or "Add material".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <datalist id="stock-people">
        {state.employees.map((e) => (
          <option key={e.id} value={e.name} />
        ))}
      </datalist>

      {/* add / edit item */}
      <Modal
        open={!!item}
        onClose={() => setItem(null)}
        title={item?.id ? "Edit item" : "Add item"}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setItem(null)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={saveItem}>
              Save
            </button>
          </>
        }
      >
        {item && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Item name" className="sm:col-span-2">
              <input
                className="input"
                value={item.name}
                onChange={(e) => setItem({ ...item, name: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <select
                className="input"
                value={item.cat}
                onChange={(e) => setItem({ ...item, cat: e.target.value })}
              >
                {CATS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Unit (Nos, kg, m…)">
              <input
                className="input"
                value={item.unit}
                onChange={(e) => setItem({ ...item, unit: e.target.value })}
              />
            </Field>
            <Field label="Opening stock">
              <Num
                value={item.opening}
                onChange={(v) => setItem({ ...item, opening: v })}
              />
            </Field>
            <Field
              label="Minimum level (alert)"
              hint="Low-stock alert when balance reaches this"
            >
              <Num
                value={item.min}
                onChange={(v) => setItem({ ...item, min: v })}
              />
            </Field>
            <Field label="Rack / location" className="sm:col-span-2">
              <input
                className="input"
                value={item.place || ""}
                onChange={(e) => setItem({ ...item, place: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>

      {/* stock entry */}
      <Modal
        open={!!ent}
        onClose={() => setEnt(null)}
        title={
          ent
            ? `Stock entry · ${rows.find((r) => r.id === ent.itemId)?.name || ""}`
            : ""
        }
        footer={
          <>
            <button className="btn-ghost" onClick={() => setEnt(null)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={saveEnt}>
              Save entry
            </button>
          </>
        }
      >
        {ent && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type">
              <select
                className="input"
                value={ent.type}
                onChange={(e) => setEnt({ ...ent, type: e.target.value })}
              >
                {Object.entries(TYPES).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input
                type="date"
                className="input"
                value={ent.date}
                onChange={(e) => setEnt({ ...ent, date: e.target.value })}
              />
            </Field>
            <Field label="Quantity">
              <Num
                value={ent.qty}
                onChange={(v) => setEnt({ ...ent, qty: v })}
              />
            </Field>
            <Field label="Person (taken by / supplier)">
              <input
                className="input"
                list="stock-people"
                value={ent.person}
                onChange={(e) => setEnt({ ...ent, person: e.target.value })}
              />
            </Field>
            <Field
              label="Reference (Project / Service ID, invoice no.)"
              className="sm:col-span-2"
            >
              <input
                className="input"
                placeholder="e.g. PRJ-003 or SRV-010"
                value={ent.ref}
                onChange={(e) => setEnt({ ...ent, ref: e.target.value })}
              />
            </Field>
            <Field label="Note" className="sm:col-span-2">
              <input
                className="input"
                value={ent.note}
                onChange={(e) => setEnt({ ...ent, note: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>

      {/* ledger */}
      <Modal
        open={!!L}
        wide
        onClose={() => setLedgerId(null)}
        title={L ? `Ledger · ${L.name} (${L.unit})` : ""}
      >
        {L && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {[
                    "Date",
                    "Type",
                    "Qty",
                    "Person",
                    "Reference",
                    "Note",
                    "Balance",
                    "",
                  ].map((h) => (
                    <th key={h} className="th">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="td">Opening</td>
                  <td className="td" colSpan={5} />
                  <td className="td font-bold">{Number(L.opening) || 0}</td>
                  <td className="td" />
                </tr>
                {ledger.map((t) => (
                  <tr key={t.id}>
                    <td className="td whitespace-nowrap">
                      {prettyDate(t.date)}
                    </td>
                    <td className="td text-xs">{TYPES[t.type]}</td>
                    <td
                      className={`td font-medium ${plus(t.type) ? "text-emerald-600" : "text-red-600"}`}
                    >
                      {plus(t.type) ? "+" : "−"}
                      {t.qty}
                    </td>
                    <td className="td">{t.person}</td>
                    <td className="td">{t.ref}</td>
                    <td className="td text-xs">{t.note}</td>
                    <td className="td font-bold">{t.bal}</td>
                    <td className="td">
                      <button
                        className="text-red-500"
                        onClick={() => delTxn(t.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
