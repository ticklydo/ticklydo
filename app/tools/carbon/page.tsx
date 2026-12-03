"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useTheme } from "../../context/ThemeContext";
import { useUserProfile } from "../../utils/useUserProfile";
import CompanyGate from "../CompanyGate";
import {
  MATERIALS, PROCESSES, GRIDS, TRANSPORTS, CAR_KG_PER_KM,
  CarbonForm, Component, ProcessStep, computeCarbon, defaultCarbonForm, defaultComponent, defaultStep,
  normalizeCarbonForm, fmtCO2,
} from "../../utils/carbon";

type SavedCalc = { id: string; name: string; savedAt: number; form: CarbonForm; perPiece: number; quantity: number };

// farby častí rozpisu (overené na odlíšiteľnosť aj pri farbosleposti, svetlý / tmavý režim)
const SERIES = {
  light: { material: "#257de0", production: "#f47230", transport: "#00b894" },
  dark: { material: "#338ced", production: "#e76624", transport: "#00a888" },
};
const PARTS: { key: "material" | "production" | "transport"; label: string; hint: string }[] = [
  { key: "material", label: "Materiál", hint: "výroba surovín vrátane odpadu" },
  { key: "production", label: "Výroba", hint: "elektrina na všetky výrobné kroky" },
  { key: "transport", label: "Doprava", hint: "preprava hotového dielu" },
];

export default function CarbonPage() {
  return (
    <CompanyGate>
      <CarbonCalculator />
    </CompanyGate>
  );
}

function CarbonCalculator() {
  const { theme, grad, appliedA, darkMode } = useTheme();
  const router = useRouter();
  const profile = useUserProfile();
  const [form, setForm] = useState<CarbonForm>(defaultCarbonForm);
  const [hover, setHover] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const result = useMemo(() => computeCarbon(form), [form]);
  const colors = darkMode ? SERIES.dark : SERIES.light;
  const saved: SavedCalc[] = Array.isArray(profile.data?.carbonCalcs) ? (profile.data!.carbonCalcs as SavedCalc[]) : [];
  const hasMass = result.massKg > 0;

  const set = (patch: Partial<CarbonForm>) => { setForm(f => ({ ...f, ...patch })); setSaveMsg(""); };

  // ── komponenty a ich postupy ──
  const setComp = (ci: number, patch: Partial<Component>) =>
    set({ components: form.components.map((c, j) => (j === ci ? { ...c, ...patch } : c)) });
  const pickMaterial = (ci: number, id: string) => {
    const m = MATERIALS.find(x => x.id === id)!;
    setComp(ci, { material: id, materialFactor: id === "custom" ? "" : String(m.value) });
  };
  const setStep = (ci: number, si: number, patch: Partial<ProcessStep>) =>
    setComp(ci, { steps: form.components[ci].steps.map((st, j) => (j === si ? { ...st, ...patch } : st)) });
  const pickProcess = (ci: number, si: number, id: string) => setStep(ci, si, defaultStep(id));
  const addStep = (ci: number) => setComp(ci, { steps: [...form.components[ci].steps, defaultStep("welding")] });
  const removeStep = (ci: number, si: number) => setComp(ci, { steps: form.components[ci].steps.filter((_, j) => j !== si) });
  const addComponent = () => set({ components: [...form.components, defaultComponent()] });
  const removeComponent = (ci: number) => {
    const c = form.components[ci];
    if ((c.name || c.massKg) && !window.confirm(`Odstrániť komponent ${c.name || ci + 1}?`)) return;
    set({ components: form.components.filter((_, j) => j !== ci) });
  };
  const compName = (ci: number) => form.components[ci]?.name.trim() || `Komponent ${ci + 1}`;
  const pickGrid = (id: string) => {
    const g = GRIDS.find(x => x.id === id)!;
    set({ grid: id, gridFactor: id === "custom" ? "" : String(g.value) });
  };
  const setLeg = (i: number, patch: Partial<CarbonForm["legs"][number]>) =>
    set({ legs: form.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  async function save() {
    if (!profile.uid || !hasMass) return;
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
      await setDoc(doc(db, "users", profile.uid), { carbonCalcs: [entry, ...saved].slice(0, 50) }, { merge: true });
      setSaveMsg("Výpočet je uložený.");
    } catch (e) {
      setSaveMsg("Uloženie zlyhalo: " + (e instanceof Error ? e.message : String(e)));
    }
    setSaving(false);
  }

  async function remove(id: string) {
    if (!profile.uid || !window.confirm("Zmazať tento uložený výpočet?")) return;
    try {
      await setDoc(doc(db, "users", profile.uid), { carbonCalcs: saved.filter(s => s.id !== id) }, { merge: true });
    } catch {}
  }

  // ── štýly ──
  const card: React.CSSProperties = { background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 18, padding: 20 };
  const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, marginBottom: 12 };
  const label: React.CSSProperties = { display: "block", fontSize: 12.5, fontWeight: 700, color: theme.muted, marginBottom: 6 };
  const input: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", background: theme.card2, border: `1px solid ${theme.border}`, borderRadius: 10,
    padding: "10px 12px", color: theme.text, fontSize: 14, outline: "none", fontFamily: "var(--font-geist-sans)",
  };
  const unitWrap = (el: React.ReactNode, unit: string) => (
    <div style={{ position: "relative" }}>
      {el}
      <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: theme.muted, pointerEvents: "none" }}>{unit}</span>
    </div>
  );
  const numInput = (value: string, onChange: (v: string) => void, placeholder = "", unit = "") =>
    unitWrap(
      <input inputMode="decimal" value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)}
        style={{ ...input, paddingRight: unit ? 12 + unit.length * 7 + 8 : 12 }} />,
      unit,
    );
  const row2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 };

  return (
    <div style={{ padding: "28px 24px 60px", maxWidth: 1100, width: "100%", margin: "0 auto", color: theme.text, fontFamily: "var(--font-geist-sans)", boxSizing: "border-box" }}>
      <button onClick={() => router.push("/tools")} style={{ background: "none", border: "none", color: theme.muted, fontSize: 13, cursor: "pointer", padding: 0, marginBottom: 10, fontFamily: "var(--font-geist-sans)" }}>
        ← Firemné nástroje
      </button>
      <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>
        <span style={{ backgroundImage: grad, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Uhlíková stopa dielu</span>
      </div>
      <div style={{ fontSize: 13.5, color: theme.muted, marginBottom: 22, lineHeight: 1.6, maxWidth: 680 }}>
        Odhad emisií skleníkových plynov (kg CO₂e) jedného dielu od výroby materiálu po doručenie. Predvolené hodnoty sú
        priemery z verejných databáz, každú si môžeš prepísať podľa údajov od dodávateľa.
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 16, alignItems: "start" }}>
        {/* ── Formulár ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={card}>
            <label style={label}>Názov dielu</label>
            <input value={form.name} onChange={e => set({ name: e.target.value })} placeholder="napr. Držiak motora D-12" style={input} />
          </div>

          {form.components.map((c, ci) => {
            const cr = result.components[ci];
            return (
              <div key={ci} style={card}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, background: theme.card2, color: appliedA, fontSize: 12.5, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{ci + 1}</span>
                  <input value={c.name} onChange={e => setComp(ci, { name: e.target.value })} placeholder={`Komponent ${ci + 1} (napr. teleso, skrutky, tesnenie)`}
                    aria-label="Názov komponentu"
                    style={{ ...input, background: "transparent", border: "none", padding: "4px 0", fontWeight: 800, fontSize: 15 }} />
                  {form.components.length > 1 && (
                    <button onClick={() => removeComponent(ci)} title="Odstrániť komponent" aria-label="Odstrániť komponent"
                      style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 9, border: `1px solid ${theme.border}`, background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
                  )}
                </div>

                <div style={{ marginBottom: 12 }}>
                  <label style={label}>Materiál</label>
                  <select value={c.material} onChange={e => pickMaterial(ci, e.target.value)} style={input}>
                    {MATERIALS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <div style={{ ...row2, marginBottom: 16 }}>
                  <div>
                    <label style={label}>Hmotnosť hotového komponentu</label>
                    {numInput(c.massKg, v => setComp(ci, { massKg: v }), "napr. 0,35", "kg")}
                  </div>
                  <div>
                    <label style={label}>Emisný faktor materiálu</label>
                    {numInput(c.materialFactor, v => setComp(ci, { materialFactor: v }), "", "kg CO₂e/kg")}
                  </div>
                </div>

                <label style={label}>Postup výroby</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {c.steps.map((st, si) => (
                    <div key={si} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) 36px", gap: 8, padding: 10, borderRadius: 12, background: theme.card2 }}>
                      <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: theme.muted, width: 16, flexShrink: 0 }}>{si + 1}.</span>
                        <select value={st.process} onChange={e => pickProcess(ci, si, e.target.value)} style={{ ...input, background: theme.card }} aria-label="Výrobný proces">
                          {PROCESSES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: theme.muted, marginBottom: 4 }}>Elektrina</div>
                        {numInput(st.energyPerKg, v => setStep(ci, si, { energyPerKg: v }), "", "kWh/kg")}
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: theme.muted, marginBottom: 4 }} title="Koľko percent materiálu, ktorý do kroku vojde, skončí ako odpad (triesky, vtoky, výseky)">Odpad</div>
                        {numInput(st.wastePct, v => setStep(ci, si, { wastePct: v }), "", "%")}
                      </div>
                      <button onClick={() => removeStep(ci, si)} title="Odstrániť krok" aria-label="Odstrániť krok"
                        style={{ alignSelf: "end", height: 40, borderRadius: 10, border: `1px solid ${theme.border}`, background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
                    </div>
                  ))}
                  {c.steps.length === 0 && <div style={{ fontSize: 12.5, color: theme.muted }}>Bez spracovania (napr. nakúpený normalizovaný diel).</div>}
                </div>
                <button onClick={() => addStep(ci)}
                  style={{ marginTop: 10, background: "transparent", border: `1px dashed ${theme.border}`, borderRadius: 10, padding: "8px 14px", color: theme.text, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
                  + Pridať proces
                </button>

                {cr && cr.massKg > 0 && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${theme.border}`, display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, color: theme.muted, flexWrap: "wrap" }}>
                    <span>Nakúpený materiál: <b style={{ color: theme.text }}>{cr.inputMassKg.toLocaleString("sk-SK", { maximumFractionDigits: 3 })} kg</b></span>
                    <span>Spolu: <b style={{ color: theme.text }}>{fmtCO2(cr.total)}</b></span>
                  </div>
                )}
              </div>
            );
          })}

          <button onClick={addComponent} style={{
            background: "transparent", border: `1.5px dashed ${appliedA}88`, borderRadius: 18, padding: 16, color: appliedA,
            fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: "var(--font-geist-sans)",
          }}>+ Pridať komponent</button>

          <div style={card}>
            <div style={sectionTitle}>Elektrina vo výrobe</div>
            <div style={row2}>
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

          <div style={card}>
            <div style={sectionTitle}>Doprava</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {form.legs.map((leg, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr) 36px", gap: 8, alignItems: "center" }}>
                  <select value={leg.mode} onChange={e => setLeg(i, { mode: e.target.value })} style={input} aria-label="Spôsob dopravy">
                    {TRANSPORTS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                  {numInput(leg.km, v => setLeg(i, { km: v }), "vzdialenosť", "km")}
                  <button onClick={() => set({ legs: form.legs.filter((_, j) => j !== i) })} title="Odstrániť úsek" aria-label="Odstrániť úsek"
                    style={{ height: 38, borderRadius: 10, border: `1px solid ${theme.border}`, background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
                </div>
              ))}
            </div>
            <button onClick={() => set({ legs: [...form.legs, { mode: "truck", km: "" }] })}
              style={{ marginTop: 12, background: "transparent", border: `1px dashed ${theme.border}`, borderRadius: 10, padding: "9px 14px", color: theme.text, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
              + Pridať úsek
            </button>
          </div>

          <div style={card}>
            <div style={sectionTitle}>Séria</div>
            <label style={label}>Počet kusov</label>
            {numInput(form.quantity, v => set({ quantity: v }), "1", "ks")}
          </div>
        </div>

        {/* ── Výsledok ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, position: "sticky", top: 16 }}>
          <div style={card}>
            <div style={sectionTitle}>Výsledok</div>
            {!hasMass ? (
              <div style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.6 }}>Zadaj hmotnosť komponentu a výsledok sa hneď prepočíta.</div>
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
                      <div style={{ fontSize: 12.5, color: theme.muted, marginTop: 4 }}>
                        CO₂e za {result.quantity.toLocaleString("sk-SK")} ks
                      </div>
                    </div>
                  )}
                </div>

                {/* rozpis — jeden pruh rozdelený na časti */}
                <div style={{ position: "relative", marginBottom: 14 }}>
                  <div style={{ display: "flex", gap: 2, height: 14 }} role="img" aria-label="Rozpis emisií podľa časti">
                    {PARTS.filter(p => result[p.key] > 0).map((p, i, arr) => {
                      const share = result[p.key] / result.perPiece;
                      return (
                        <div key={p.key}
                          onMouseEnter={() => setHover(p.key)} onMouseLeave={() => setHover(null)}
                          style={{
                            flexGrow: share, flexBasis: 0, minWidth: 4, background: colors[p.key], cursor: "default",
                            borderTopLeftRadius: i === 0 ? 4 : 0, borderBottomLeftRadius: i === 0 ? 4 : 0,
                            borderTopRightRadius: i === arr.length - 1 ? 4 : 0, borderBottomRightRadius: i === arr.length - 1 ? 4 : 0,
                            opacity: hover && hover !== p.key ? 0.45 : 1, transition: "opacity .15s",
                          }} />
                      );
                    })}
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

                {form.components.length > 1 && (
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: theme.muted, marginBottom: 6 }}>Podľa komponentov</div>
                    {result.components.map((cr, ci) => (
                      <div key={ci} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", fontSize: 13.5 }}>
                        <span style={{ width: 20, height: 20, borderRadius: 6, background: theme.card2, color: appliedA, fontSize: 11, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{ci + 1}</span>
                        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{compName(ci)}</span>
                        <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmtCO2(cr.total)}</span>
                        <span style={{ width: 40, textAlign: "right", fontSize: 12.5, color: theme.muted, fontVariantNumeric: "tabular-nums" }}>
                          {result.perPiece > 0 ? Math.round((cr.total / result.perPiece) * 100) : 0} %
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 10, background: theme.card2, fontSize: 12.5, color: theme.muted, lineHeight: 1.6 }}>
                  Hmotnosť dielu: <b style={{ color: theme.text }}>{result.massKg.toLocaleString("sk-SK", { maximumFractionDigits: 3 })} kg</b>.
                  {" "}Nakúpený materiál na 1 kus: <b style={{ color: theme.text }}>{result.inputMassKg.toLocaleString("sk-SK", { maximumFractionDigits: 3 })} kg</b>.
                  {" "}Celá séria zodpovedá približne <b style={{ color: theme.text }}>{Math.round(result.batch / CAR_KG_PER_KM).toLocaleString("sk-SK")} km</b> jazdy bežným autom.
                </div>

                <button onClick={save} disabled={saving} style={{
                  marginTop: 16, width: "100%", background: grad, border: "none", borderRadius: 12, padding: 13, color: "#fff",
                  fontWeight: 800, fontSize: 14, cursor: saving ? "default" : "pointer", opacity: saving ? 0.6 : 1,
                  fontFamily: "var(--font-geist-sans)", boxShadow: `0 6px 20px ${appliedA}44`,
                }}>{saving ? "Ukladám..." : "Uložiť výpočet"}</button>
                {saveMsg && <div style={{ fontSize: 12.5, marginTop: 8, color: saveMsg.startsWith("Uloženie") ? "#ef4444" : "#22c55e" }}>{saveMsg}</div>}
              </>
            )}
          </div>

          {saved.length > 0 && (
            <div style={card}>
              <div style={sectionTitle}>Uložené výpočty</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {saved.map(s => (
                  <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 10, background: theme.card2 }}>
                    <button onClick={() => { setForm(normalizeCarbonForm(s.form)); setSaveMsg(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                      title="Otvoriť výpočet"
                      style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", color: theme.text, cursor: "pointer", padding: 0, fontFamily: "var(--font-geist-sans)" }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
                      <div style={{ fontSize: 12, color: theme.muted }}>
                        {fmtCO2(s.perPiece)} / ks{Array.isArray(s.form?.components) && s.form.components.length > 1 ? ` · ${s.form.components.length} ${s.form.components.length < 5 ? "komponenty" : "komponentov"}` : ""}{s.quantity > 1 ? ` · ${s.quantity.toLocaleString("sk-SK")} ks` : ""} · {new Date(s.savedAt).toLocaleDateString("sk-SK")}
                      </div>
                    </button>
                    <button onClick={() => remove(s.id)} title="Zmazať" aria-label="Zmazať výpočet"
                      style={{ width: 30, height: 30, borderRadius: 8, border: "none", background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ fontSize: 11.5, color: theme.muted, lineHeight: 1.6, padding: "0 4px" }}>
            Orientačný výpočet „od ťažby po bránu továrne“ plus doprava hotového dielu. Faktory sú zaokrúhlené priemery
            (ICE databáza, PlasticsEurope, EEA/Ember, DEFRA/GLEC). Nejde o certifikovaný výpočet podľa ISO 14067 ani EPD.
          </div>
        </div>
      </div>
    </div>
  );
}
