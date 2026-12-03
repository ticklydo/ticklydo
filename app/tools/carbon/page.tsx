"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "../../context/ThemeContext";
import { useUserProfile } from "../../utils/useUserProfile";
import { useCompanyData } from "../../utils/useCompanyData";
import { exportCarbonPdf } from "../../utils/carbonPdf";
import { exportCarbonExcel, exportCarbonListExcel } from "../../utils/carbonExcel";
import CompanyGate from "../CompanyGate";
import {
  MATERIALS, PROCESSES, GRIDS, TRANSPORTS, CAR_KG_PER_KM,
  CarbonForm, MaterialRow, ProcessRow, TransportLeg,
  computeCarbon, defaultCarbonForm, emptyMaterial, emptyProcess,
  findMaterial, findProcess, normalizeCarbonForm, fmtCO2, num,
} from "../../utils/carbon";

type SavedCalc = { id: string; name: string; savedAt: number; form: CarbonForm; perPiece: number; quantity: number };

// farby častí rozpisu (overené na odlíšiteľnosť aj pri farbosleposti, svetlý / tmavý režim)
const SERIES = {
  light: { material: "#257de0", production: "#f47230", transport: "#00b894" },
  dark: { material: "#338ced", production: "#e76624", transport: "#00a888" },
};
const PARTS: { key: "material" | "production" | "transport"; label: string; hint: string }[] = [
  { key: "material", label: "Materiál", hint: "výroba vstupných surovín" },
  { key: "production", label: "Výroba", hint: "elektrina na všetky procesy" },
  { key: "transport", label: "Doprava", hint: "preprava hotového dielu" },
];

const fmtKg = (n: number) => n.toLocaleString("sk-SK", { maximumFractionDigits: 3 });

export default function CarbonPage() {
  return (
    <CompanyGate>
      <CarbonCalculator />
    </CompanyGate>
  );
}

function CarbonCalculator() {
  const { theme, grad, appliedA, darkMode, userName } = useTheme();
  const router = useRouter();
  const profile = useUserProfile();
  const [form, setForm] = useState<CarbonForm>(defaultCarbonForm);
  const [hover, setHover] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState("");

  const result = useMemo(() => computeCarbon(form), [form]);
  const colors = darkMode ? SERIES.dark : SERIES.light;
  const company = useCompanyData(profile.uid, profile.data);
  const savedSrc = Array.isArray(company.data?.carbonCalcs) ? company.data!.carbonCalcs
    : Array.isArray(profile.data?.carbonCalcs) ? profile.data!.carbonCalcs : [];
  const saved = savedSrc as SavedCalc[];
  const hasInput = result.inputMassKg > 0;

  const set = (patch: Partial<CarbonForm>) => { setForm(f => ({ ...f, ...patch })); setSaveMsg(""); };

  // ── vstupné materiály ──
  const setMat = (i: number, patch: Partial<MaterialRow>) =>
    set({ materials: form.materials.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  // názov sa píše voľne; keď sa zhoduje s položkou z našepkávača, doplní sa jej faktor
  const typeMaterial = (i: number, text: string) => {
    const m = findMaterial(text);
    setMat(i, m ? { name: text, factor: String(m.value) } : { name: text });
  };

  // ── výrobné procesy ──
  const setProc = (i: number, patch: Partial<ProcessRow>) =>
    set({ processes: form.processes.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const typeProcess = (i: number, text: string) => {
    const p = findProcess(text);
    setProc(i, p ? { name: text, energyPerKg: String(p.value) } : { name: text });
  };

  const pickGrid = (id: string) => {
    const g = GRIDS.find(x => x.id === id)!;
    set({ grid: id, gridFactor: id === "custom" ? "" : String(g.value) });
  };
  const setLeg = (i: number, patch: Partial<TransportLeg>) =>
    set({ legs: form.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  async function save() {
    if (!profile.uid || !hasInput) return;
    setSaving(true);
    const entry: SavedCalc = {
      id: Date.now().toString(36),
      name: form.name.trim() || "Diel bez názvu",
      savedAt: Date.now(),
      form,
      perPiece: result.perPiece,
      quantity: result.quantity,
    };
    try {
      await company.save({ carbonCalcs: [entry, ...saved].slice(0, 50) });
      setSaveMsg("Výpočet je uložený.");
    } catch (e) {
      setSaveMsg("Uloženie zlyhalo: " + (e instanceof Error ? e.message : String(e)));
    }
    setSaving(false);
  }

  // export do PDF / Excelu; pri chybe načítania časti aplikácie (po novom nasadení) poradí obnoviť stránku
  async function runExport(key: string, fn: () => Promise<void>) {
    setExporting(key);
    setExportError("");
    try { await fn(); }
    catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setExportError(/chunk|dynamically imported module|Importing a module script failed/i.test(msg)
        ? "Ticklydo sa medzitým aktualizovalo. Obnov stránku (F5) a skús export znova."
        : "Export zlyhal: " + msg);
    }
    setExporting(null);
  }

  async function remove(id: string) {
    if (!profile.uid || !window.confirm("Zmazať tento uložený výpočet?")) return;
    try {
      await company.save({ carbonCalcs: saved.filter(s => s.id !== id) });
    } catch {}
  }

  // ── štýly ──
  const card: React.CSSProperties = { background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 18, padding: 20 };
  const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, marginBottom: 4 };
  const sectionHint: React.CSSProperties = { fontSize: 12.5, color: theme.muted, lineHeight: 1.5, marginBottom: 14 };
  const label: React.CSSProperties = { display: "block", fontSize: 12.5, fontWeight: 700, color: theme.muted, marginBottom: 6 };
  const colHead: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: theme.muted };
  const input: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", background: theme.card2, border: `1px solid ${theme.border}`, borderRadius: 10,
    padding: "10px 12px", color: theme.text, fontSize: 14, outline: "none", fontFamily: "var(--font-geist-sans)",
  };
  const numInput = (value: string, onChange: (v: string) => void, placeholder = "", unit = "", aria = "") => (
    <div style={{ position: "relative" }}>
      <input inputMode="decimal" value={value} placeholder={placeholder} aria-label={aria || undefined} onChange={e => onChange(e.target.value)}
        style={{ ...input, paddingRight: unit ? 12 + unit.length * 7 + 8 : 12 }} />
      {unit && <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: theme.muted, pointerEvents: "none" }}>{unit}</span>}
    </div>
  );
  const removeBtn = (onClick: () => void, title: string) => (
    <button onClick={onClick} title={title} aria-label={title}
      style={{ height: 40, width: 36, borderRadius: 10, border: `1px solid ${theme.border}`, background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
  );
  const addBtn = (text: string, onClick: () => void) => (
    <button onClick={onClick} style={{
      marginTop: 12, width: "100%", background: "transparent", border: `1.5px dashed ${appliedA}88`, borderRadius: 12, padding: "11px 14px",
      color: appliedA, fontSize: 13.5, fontWeight: 800, cursor: "pointer", fontFamily: "var(--font-geist-sans)",
    }}>{text}</button>
  );
  const warn = (text: string) => <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#f59e0b", lineHeight: 1.5 }}>{text}</div>;
  const row2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 };
  // riadok zoznamu: názov cez celú šírku, pod ním čísla a krížik
  const listRow = (cols: string): React.CSSProperties => ({ display: "grid", gridTemplateColumns: cols, gap: 8, padding: 10, borderRadius: 12, background: theme.card2, alignItems: "end" });

  return (
    <div style={{ padding: "28px 24px 60px", maxWidth: 1100, width: "100%", margin: "0 auto", color: theme.text, fontFamily: "var(--font-geist-sans)", boxSizing: "border-box" }}>
      <button onClick={() => router.push("/tools")} style={{ background: "none", border: "none", color: theme.muted, fontSize: 13, cursor: "pointer", padding: 0, marginBottom: 10, fontFamily: "var(--font-geist-sans)" }}>
        ← Firemné nástroje
      </button>
      <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>
        <span style={{ backgroundImage: grad, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Uhlíková stopa dielu</span>
      </div>
      <div style={{ fontSize: 13.5, color: theme.muted, marginBottom: 22, lineHeight: 1.6, maxWidth: 680 }}>
        Odhad emisií skleníkových plynov (kg CO₂e) jedného dielu od výroby materiálu po doručenie. Materiály aj procesy
        si napíš vlastnými slovami; pri známych názvoch sa faktory doplnia samy a každý si môžeš prepísať.
      </div>

      {/* našepkávače pre voľne písané polia — dá sa napísať čokoľvek */}
      <datalist id="carbon-materials">{MATERIALS.map(m => <option key={m.id} value={m.label} />)}</datalist>
      <datalist id="carbon-processes">{PROCESSES.map(p => <option key={p.id} value={p.label} />)}</datalist>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 16, alignItems: "start" }}>
        {/* ── Formulár ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={card}>
            <label style={label}>Názov dielu</label>
            <input value={form.name} onChange={e => set({ name: e.target.value })} placeholder="napr. Držiak motora D-12" style={input} />
          </div>

          {/* Vstupné materiály */}
          <div style={card}>
            <div style={sectionTitle}>Vstupné materiály</div>
            <div style={sectionHint}>Všetko, čo na jeden kus nakúpiš, vrátane materiálu, ktorý skončí ako odpad (triesky, vtoky, výseky).</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {form.materials.map((m, i) => (
                <div key={i} style={listRow("minmax(0,1fr) minmax(0,1fr) 36px")}>
                  <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: theme.muted, width: 18, flexShrink: 0 }}>{i + 1}.</span>
                    <input value={m.name} onChange={e => typeMaterial(i, e.target.value)} list="carbon-materials"
                      placeholder="Materiál, napr. Hliník 6061-T6" aria-label="Materiál" style={{ ...input, background: theme.card }} />
                  </div>
                  <div>
                    <div style={{ ...colHead, marginBottom: 4 }}>Hmotnosť</div>
                    {numInput(m.massKg, v => setMat(i, { massKg: v }), "0,35", "kg", "Hmotnosť materiálu")}
                  </div>
                  <div>
                    <div style={{ ...colHead, marginBottom: 4 }}>Emisný faktor</div>
                    {numInput(m.factor, v => setMat(i, { factor: v }), "", "kg CO₂e/kg", "Emisný faktor materiálu")}
                  </div>
                  {removeBtn(() => set({ materials: form.materials.filter((_, j) => j !== i) }), "Odstrániť materiál")}
                  {m.name.trim() && num(m.factor) === 0 && warn("Doplň emisný faktor. Nájdeš ho v EPD alebo ti ho dá dodávateľ. Bez neho sa materiál počíta ako 0.")}
                </div>
              ))}
              {form.materials.length === 0 && <div style={{ fontSize: 12.5, color: theme.muted }}>Zatiaľ žiadny materiál.</div>}
            </div>
            {addBtn("+ Pridať materiál", () => set({ materials: [...form.materials, emptyMaterial()] }))}

            <div style={{ marginTop: 16, ...row2 }}>
              <div>
                <label style={label}>Hmotnosť hotového dielu</label>
                {numInput(form.finishedMassKg, v => set({ finishedMassKg: v }), hasInput ? fmtKg(result.inputMassKg) : "", "kg")}
              </div>
              <div style={{ fontSize: 12, color: theme.muted, lineHeight: 1.5, alignSelf: "end", paddingBottom: 4 }}>
                {num(form.finishedMassKg) > 0
                  ? (result.inputMassKg > result.finishedMassKg ? `Odpad: ${fmtKg(result.inputMassKg - result.finishedMassKg)} kg (${Math.round((1 - result.finishedMassKg / result.inputMassKg) * 100)} %).` : "")
                  : "Ak nevyplníš, berie sa súčet vstupných materiálov."}
              </div>
            </div>
          </div>

          {/* Výroba */}
          <div style={card}>
            <div style={sectionTitle}>Výroba</div>
            <div style={sectionHint}>Všetky procesy, ktorými diel prejde. Spotreba je v kWh na kg hotového dielu.</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {form.processes.map((p, i) => (
                <div key={i} style={listRow("minmax(0,1fr) 36px")}>
                  <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: theme.muted, width: 18, flexShrink: 0 }}>{i + 1}.</span>
                    <input value={p.name} onChange={e => typeProcess(i, e.target.value)} list="carbon-processes"
                      placeholder="Proces, napr. CNC frézovanie, Eloxovanie" aria-label="Výrobný proces" style={{ ...input, background: theme.card }} />
                  </div>
                  <div>
                    <div style={{ ...colHead, marginBottom: 4 }}>Spotreba elektriny</div>
                    {numInput(p.energyPerKg, v => setProc(i, { energyPerKg: v }), "", "kWh/kg", "Spotreba elektriny")}
                  </div>
                  {removeBtn(() => set({ processes: form.processes.filter((_, j) => j !== i) }), "Odstrániť proces")}
                  {p.name.trim() && num(p.energyPerKg) === 0 && warn("Doplň spotrebu elektriny na kg. Bez nej tento proces nepridá žiadne emisie.")}
                </div>
              ))}
              {form.processes.length === 0 && <div style={{ fontSize: 12.5, color: theme.muted }}>Zatiaľ žiadny proces.</div>}
            </div>
            {addBtn("+ Pridať proces", () => set({ processes: [...form.processes, emptyProcess()] }))}

            <div style={{ marginTop: 16, ...row2 }}>
              <div>
                <label style={label}>Elektrina z</label>
                <select value={form.grid} onChange={e => pickGrid(e.target.value)} style={input}>
                  {GRIDS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </div>
              <div>
                <label style={label}>Faktor elektriny</label>
                {numInput(form.gridFactor, v => set({ gridFactor: v }), "", "kg/kWh")}
              </div>
            </div>
          </div>

          {/* Doprava */}
          <div style={card}>
            <div style={sectionTitle}>Doprava</div>
            <div style={sectionHint}>Preprava hotového dielu, môže mať viac úsekov.</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {form.legs.map((leg, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr) 36px", gap: 8, alignItems: "center" }}>
                  <select value={leg.mode} onChange={e => setLeg(i, { mode: e.target.value })} style={input} aria-label="Spôsob dopravy">
                    {TRANSPORTS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                  {numInput(leg.km, v => setLeg(i, { km: v }), "vzdialenosť", "km", "Vzdialenosť")}
                  {removeBtn(() => set({ legs: form.legs.filter((_, j) => j !== i) }), "Odstrániť úsek")}
                </div>
              ))}
            </div>
            {addBtn("+ Pridať úsek", () => set({ legs: [...form.legs, { mode: "truck", km: "" }] }))}
          </div>

          <div style={card}>
            <div style={{ ...sectionTitle, marginBottom: 12 }}>Séria</div>
            <label style={label}>Počet kusov</label>
            {numInput(form.quantity, v => set({ quantity: v }), "1", "ks")}
          </div>
        </div>

        {/* ── Výsledok ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, position: "sticky", top: 16 }}>
          <div style={card}>
            <div style={{ ...sectionTitle, marginBottom: 12 }}>Výsledok</div>
            {!hasInput ? (
              <div style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.6 }}>Zadaj aspoň jeden materiál s hmotnosťou a výsledok sa hneď prepočíta.</div>
            ) : (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginBottom: 18 }}>
                  <div>
                    <div style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1 }}>{fmtCO2(result.perPiece)}</div>
                    <div style={{ fontSize: 12.5, color: theme.muted, marginTop: 4 }}>CO₂e na 1 kus</div>
                  </div>
                  {result.quantity > 1 && (
                    <div>
                      <div style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1 }}>{fmtCO2(result.batch)}</div>
                      <div style={{ fontSize: 12.5, color: theme.muted, marginTop: 4 }}>CO₂e za {result.quantity.toLocaleString("sk-SK")} ks</div>
                    </div>
                  )}
                </div>

                {/* rozpis — jeden pruh rozdelený na časti */}
                <div style={{ position: "relative", marginBottom: 14 }}>
                  <div style={{ display: "flex", gap: 2, height: 14 }} role="img" aria-label="Rozpis emisií podľa časti">
                    {PARTS.filter(p => result[p.key] > 0).map((p, i, arr) => (
                      <div key={p.key}
                        onMouseEnter={() => setHover(p.key)} onMouseLeave={() => setHover(null)}
                        style={{
                          flexGrow: result[p.key] / result.perPiece, flexBasis: 0, minWidth: 4, background: colors[p.key],
                          borderTopLeftRadius: i === 0 ? 4 : 0, borderBottomLeftRadius: i === 0 ? 4 : 0,
                          borderTopRightRadius: i === arr.length - 1 ? 4 : 0, borderBottomRightRadius: i === arr.length - 1 ? 4 : 0,
                          opacity: hover && hover !== p.key ? 0.45 : 1, transition: "opacity .15s",
                        }} />
                    ))}
                  </div>
                  {hover && (() => {
                    const p = PARTS.find(x => x.key === hover)!;
                    return (
                      <div style={{ position: "absolute", top: 22, left: 0, zIndex: 5, background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 10, padding: "8px 12px", boxShadow: "0 8px 24px rgba(0,0,0,0.25)", fontSize: 12.5, pointerEvents: "none" }}>
                        <div style={{ fontWeight: 800 }}>{p.label}: {fmtCO2(result[p.key])}</div>
                        <div style={{ color: theme.muted }}>{Math.round((result[p.key] / result.perPiece) * 100)} % · {p.hint}</div>
                      </div>
                    );
                  })()}
                </div>

                {/* legenda zároveň slúži ako tabuľka hodnôt */}
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {PARTS.map(p => (
                    <div key={p.key} onMouseEnter={() => setHover(p.key)} onMouseLeave={() => setHover(null)}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 8px", borderRadius: 8, background: hover === p.key ? theme.card2 : "transparent" }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: colors[p.key], flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: 13.5 }}>
                        <span style={{ fontWeight: 700 }}>{p.label}</span>
                        <span style={{ color: theme.muted }}> · {p.hint}</span>
                      </span>
                      <span style={{ fontSize: 13.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmtCO2(result[p.key])}</span>
                      <span style={{ width: 40, textAlign: "right", fontSize: 12.5, color: theme.muted, fontVariantNumeric: "tabular-nums" }}>
                        {result.perPiece > 0 ? Math.round((result[p.key] / result.perPiece) * 100) : 0} %
                      </span>
                    </div>
                  ))}
                </div>

                {/* rozpis po položkách */}
                {(form.materials.length + form.processes.length) > 1 && (
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: theme.muted, marginBottom: 6 }}>Podľa položiek</div>
                    {[
                      ...form.materials.map((m, i) => ({ kind: "material" as const, name: m.name.trim() || `Materiál ${i + 1}`, value: result.materialRows[i] })),
                      ...form.processes.map((p, i) => ({ kind: "production" as const, name: p.name.trim() || `Proces ${i + 1}`, value: result.processRows[i] })),
                    ].map((it, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", fontSize: 13.5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: colors[it.kind], flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.name}</span>
                        <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmtCO2(it.value)}</span>
                        <span style={{ width: 40, textAlign: "right", fontSize: 12.5, color: theme.muted, fontVariantNumeric: "tabular-nums" }}>
                          {result.perPiece > 0 ? Math.round((it.value / result.perPiece) * 100) : 0} %
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 10, background: theme.card2, fontSize: 12.5, color: theme.muted, lineHeight: 1.6 }}>
                  Vstupné materiály: <b style={{ color: theme.text }}>{fmtKg(result.inputMassKg)} kg</b>, hotový diel: <b style={{ color: theme.text }}>{fmtKg(result.finishedMassKg)} kg</b>.
                  {" "}Celá séria zodpovedá približne <b style={{ color: theme.text }}>{Math.round(result.batch / CAR_KG_PER_KM).toLocaleString("sk-SK")} km</b> jazdy bežným autom.
                </div>

                <button onClick={save} disabled={saving} style={{
                  marginTop: 16, width: "100%", background: grad, border: "none", borderRadius: 12, padding: 13, color: "#fff",
                  fontWeight: 800, fontSize: 14, cursor: saving ? "default" : "pointer", opacity: saving ? 0.6 : 1,
                  fontFamily: "var(--font-geist-sans)", boxShadow: `0 6px 20px ${appliedA}44`,
                }}>{saving ? "Ukladám..." : "Uložiť výpočet"}</button>
                {saveMsg && <div style={{ fontSize: 12.5, marginTop: 8, color: saveMsg.startsWith("Uloženie") ? "#ef4444" : "#22c55e" }}>{saveMsg}</div>}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
                  {([["pdf", "Stiahnuť PDF", () => exportCarbonPdf(form, userName)], ["xlsx", "Stiahnuť Excel", () => exportCarbonExcel(form, userName)]] as const).map(([k, label, fn]) => (
                    <button key={k} onClick={() => runExport(k, fn)} disabled={exporting !== null}
                      style={{ background: "transparent", border: `1px solid ${theme.border}`, borderRadius: 12, padding: 11, color: theme.text,
                        fontWeight: 700, fontSize: 13.5, cursor: exporting ? "default" : "pointer", opacity: exporting && exporting !== k ? 0.5 : 1, fontFamily: "var(--font-geist-sans)" }}>
                      {exporting === k ? "Vytváram…" : label}
                    </button>
                  ))}
                </div>
                {exportError && <div style={{ fontSize: 12.5, marginTop: 8, color: "#ef4444" }}>{exportError}</div>}
              </>
            )}
          </div>

          {saved.length > 0 && (
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
                <div style={{ ...sectionTitle, marginBottom: 0 }}>Uložené výpočty</div>
                <button onClick={() => runExport("all", () => exportCarbonListExcel(saved.map(x => ({ name: x.name, savedAt: x.savedAt, form: normalizeCarbonForm(x.form) })), userName))}
                  disabled={exporting !== null} title="Excel: prehľad všetkých uložených výpočtov + hárok pre každý"
                  style={{ background: "transparent", border: `1px solid ${theme.border}`, borderRadius: 9, padding: "6px 10px", color: theme.text, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-geist-sans)", opacity: exporting && exporting !== "all" ? 0.5 : 1 }}>
                  {exporting === "all" ? "Vytváram…" : "Excel všetkých"}
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {saved.map(s => (
                  <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 10, background: theme.card2 }}>
                    <button onClick={() => { setForm(normalizeCarbonForm(s.form)); setSaveMsg(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                      title="Otvoriť výpočet"
                      style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", color: theme.text, cursor: "pointer", padding: 0, fontFamily: "var(--font-geist-sans)" }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
                      <div style={{ fontSize: 12, color: theme.muted }}>
                        {fmtCO2(s.perPiece)} / ks{s.quantity > 1 ? ` · ${s.quantity.toLocaleString("sk-SK")} ks` : ""} · {new Date(s.savedAt).toLocaleDateString("sk-SK")}
                      </div>
                    </button>
                    <button onClick={() => runExport("pdf-" + s.id, () => exportCarbonPdf(normalizeCarbonForm(s.form), userName, s.savedAt))}
                      disabled={exporting !== null} title="Stiahnuť PDF tohto výpočtu"
                      style={{ height: 28, padding: "0 9px", borderRadius: 8, border: `1px solid ${appliedA}66`, background: "transparent", color: appliedA, fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
                      {exporting === "pdf-" + s.id ? "…" : "PDF"}
                    </button>
                    <button onClick={() => remove(s.id)} title="Zmazať" aria-label="Zmazať výpočet"
                      style={{ width: 30, height: 30, borderRadius: 8, border: "none", background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ fontSize: 11.5, color: theme.muted, lineHeight: 1.6, padding: "0 4px" }}>
            Orientačný výpočet „od ťažby po bránu továrne“ plus doprava hotového dielu. Predvolené faktory sú zaokrúhlené priemery
            (ICE databáza, PlasticsEurope, EEA/Ember, DEFRA/GLEC). Nejde o certifikovaný výpočet podľa ISO 14067 ani EPD.
          </div>
        </div>
      </div>
    </div>
  );
}
