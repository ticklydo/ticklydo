"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useTheme } from "../../context/ThemeContext";
import { useUserProfile } from "../../utils/useUserProfile";
import CompanyGate from "../CompanyGate";
import {
  CERTS, CertId, RATINGS, SCORE_PARTS, Supplier,
  emptySupplier, fmtMoney, fmtNum, n, scoreSupplier, suppliersToCsv,
} from "../../utils/suppliers";

type Rating = keyof typeof RATINGS;
type SortKey = "name" | "group" | "turnover" | "total" | "complaints" | "onTimePct" | "orders" | "ppm";

// farby hodnotenia — vždy spolu s písmenom a názvom, nikdy len farba
const RATING_COLOR: Record<Rating, string> = { A: "#16a34a", B: "#2563eb", C: "#d97706", D: "#dc2626" };

export default function SuppliersPage() {
  return (
    <CompanyGate>
      <SupplierEvaluation />
    </CompanyGate>
  );
}

function SupplierEvaluation() {
  const { theme, grad, appliedA } = useTheme();
  const router = useRouter();
  const profile = useUserProfile();
  const suppliers: Supplier[] = useMemo(
    () => (Array.isArray(profile.data?.suppliers) ? (profile.data!.suppliers as Supplier[]) : []),
    [profile.data],
  );

  const [editing, setEditing] = useState<Supplier | null>(null);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState<"" | Rating>("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "total", dir: -1 });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const scored = useMemo(() => suppliers.map(s => ({ s, sc: scoreSupplier(s) })), [suppliers]);
  const groups = useMemo(() => {
    const m = new Map<string, string>();
    suppliers.forEach(s => { if (s.group.trim()) m.set(s.group.trim(), s.groupShort.trim()); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "sk"));
  }, [suppliers]);

  const rows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("sk");
    const val = (x: { s: Supplier; sc: ReturnType<typeof scoreSupplier> }): string | number => {
      switch (sort.key) {
        case "name": return x.s.name.toLocaleLowerCase("sk");
        case "group": return (x.s.groupShort || x.s.group).toLocaleLowerCase("sk");
        case "total": return x.sc.total;
        default: return n(x.s[sort.key]) ?? -1;
      }
    };
    return scored
      .filter(x => !q || [x.s.name, x.s.group, x.s.groupShort].some(t => t.toLocaleLowerCase("sk").includes(q)))
      .filter(x => !groupFilter || x.s.group.trim() === groupFilter)
      .filter(x => !ratingFilter || x.sc.rating === ratingFilter)
      .sort((a, b) => {
        const va = val(a), vb = val(b);
        return (typeof va === "string" ? va.localeCompare(String(vb), "sk") : va - (vb as number)) * sort.dir;
      });
  }, [scored, search, groupFilter, ratingFilter, sort]);

  const counts = useMemo(() => {
    const c: Record<Rating, number> = { A: 0, B: 0, C: 0, D: 0 };
    scored.forEach(x => { c[x.sc.rating]++; });
    return c;
  }, [scored]);
  const avg = scored.length ? Math.round(scored.reduce((a, x) => a + x.sc.total, 0) / scored.length) : 0;

  async function persist(list: Supplier[]) {
    if (!profile.uid) return false;
    setSaving(true);
    setError("");
    try {
      await setDoc(doc(db, "users", profile.uid), { suppliers: list }, { merge: true });
      setSaving(false);
      return true;
    } catch (e) {
      setError("Uloženie zlyhalo: " + (e instanceof Error ? e.message : String(e)));
      setSaving(false);
      return false;
    }
  }

  async function saveSupplier(s: Supplier) {
    const item = { ...s, id: s.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), updatedAt: Date.now() };
    const list = s.id ? suppliers.map(x => (x.id === s.id ? item : x)) : [...suppliers, item];
    if (await persist(list)) setEditing(null);
  }

  async function deleteSupplier(s: Supplier) {
    if (!window.confirm(`Naozaj zmazať dodávateľa ${s.name || "bez mena"}?`)) return;
    if (await persist(suppliers.filter(x => x.id !== s.id))) setEditing(null);
  }

  function exportCsv() {
    const blob = new Blob([suppliersToCsv(rows.map(r => r.s))], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hodnotenie-dodavatelov-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const toggleSort = (key: SortKey) =>
    setSort(s => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" || key === "group" ? 1 : -1 }));

  // ── štýly ──
  const card: React.CSSProperties = { background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 18 };
  const input: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", background: theme.card2, border: `1px solid ${theme.border}`, borderRadius: 10,
    padding: "9px 12px", color: theme.text, fontSize: 13.5, outline: "none", fontFamily: "var(--font-geist-sans)",
  };
  const th = (key: SortKey | null, text: string, align: "left" | "right" | "center" = "left") => (
    <th onClick={key ? () => toggleSort(key) : undefined}
      style={{
        textAlign: align, padding: "11px 12px", fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5,
        color: sort.key === key ? appliedA : theme.muted, cursor: key ? "pointer" : "default", whiteSpace: "nowrap",
        borderBottom: `1px solid ${theme.border}`, userSelect: "none",
      }}>
      {text}{key && sort.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
    </th>
  );
  const td: React.CSSProperties = { padding: "11px 12px", fontSize: 13.5, borderBottom: `1px solid ${theme.border}`, whiteSpace: "nowrap" };
  const tdNum: React.CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };

  return (
    <div style={{ padding: "28px 24px 60px", maxWidth: 1300, width: "100%", margin: "0 auto", color: theme.text, fontFamily: "var(--font-geist-sans)", boxSizing: "border-box" }}>
      <button onClick={() => router.push("/tools")} style={{ background: "none", border: "none", color: theme.muted, fontSize: 13, cursor: "pointer", padding: 0, marginBottom: 10, fontFamily: "var(--font-geist-sans)" }}>
        ← Firemné nástroje
      </button>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>
            <span style={{ backgroundImage: grad, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Hodnotenie dodávateľov</span>
          </div>
          <div style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.6, maxWidth: 640 }}>
            Body a hodnotenie sa počítajú samy z PPM, reklamácií, prepravy načas a certifikácií.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {suppliers.length > 0 && (
            <button onClick={exportCsv} style={{ background: "transparent", border: `1px solid ${theme.border}`, borderRadius: 12, padding: "10px 16px", color: theme.text, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
              Export do Excelu
            </button>
          )}
          <button onClick={() => setEditing(emptySupplier())} style={{ background: grad, border: "none", borderRadius: 12, padding: "10px 18px", color: "#fff", fontWeight: 800, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)", boxShadow: `0 4px 14px ${appliedA}44` }}>
            + Pridať dodávateľa
          </button>
        </div>
      </div>

      {error && !editing && <div style={{ color: "#ef4444", fontSize: 13, marginBottom: 12 }}>{error}</div>}

      {/* Súhrn */}
      {suppliers.length > 0 && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
          <div style={{ ...card, flex: "1 1 130px", padding: "12px 16px" }}>
            <div style={{ fontSize: 24, fontWeight: 900 }}>{suppliers.length}</div>
            <div style={{ fontSize: 12, color: theme.muted }}>Dodávateľov</div>
          </div>
          <div style={{ ...card, flex: "1 1 130px", padding: "12px 16px" }}>
            <div style={{ fontSize: 24, fontWeight: 900 }}>{avg}<span style={{ fontSize: 13, color: theme.muted, fontWeight: 700 }}> / 100</span></div>
            <div style={{ fontSize: 12, color: theme.muted }}>Priemer bodov</div>
          </div>
          {(Object.keys(RATINGS) as Rating[]).map(r => (
            <button key={r} onClick={() => setRatingFilter(f => (f === r ? "" : r))} title={`Zobraziť len hodnotenie ${r}`}
              style={{ ...card, flex: "1 1 130px", padding: "12px 16px", textAlign: "left", cursor: "pointer", color: theme.text, fontFamily: "var(--font-geist-sans)",
                borderColor: ratingFilter === r ? RATING_COLOR[r] : theme.border }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <RatingBadge r={r} />
                <span style={{ fontSize: 24, fontWeight: 900 }}>{counts[r]}</span>
              </div>
              <div style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>{RATINGS[r].label}</div>
            </button>
          ))}
        </div>
      )}

      {/* Filtre */}
      {suppliers.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Hľadať dodávateľa alebo skupinu…" style={{ ...input, flex: "1 1 220px", width: "auto", background: theme.card }} />
          <select value={groupFilter} onChange={e => setGroupFilter(e.target.value)} style={{ ...input, flex: "0 1 220px", width: "auto", background: theme.card }} aria-label="Skupina">
            <option value="">Všetky skupiny</option>
            {groups.map(([g, short]) => <option key={g} value={g}>{short ? `${short} · ${g}` : g}</option>)}
          </select>
          <select value={ratingFilter} onChange={e => setRatingFilter(e.target.value as "" | Rating)} style={{ ...input, flex: "0 1 180px", width: "auto", background: theme.card }} aria-label="Hodnotenie">
            <option value="">Všetky hodnotenia</option>
            {(Object.keys(RATINGS) as Rating[]).map(r => <option key={r} value={r}>{r} · {RATINGS[r].label}</option>)}
          </select>
        </div>
      )}

      {/* Tabuľka */}
      {suppliers.length === 0 ? (
        <div style={{ ...card, padding: "40px 24px", textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>Zatiaľ žiadni dodávatelia</div>
          <div style={{ fontSize: 13.5, color: theme.muted, marginBottom: 18 }}>Pridaj prvého dodávateľa a hodnotenie sa vypočíta automaticky.</div>
          <button onClick={() => setEditing(emptySupplier())} style={{ background: grad, border: "none", borderRadius: 12, padding: "10px 18px", color: "#fff", fontWeight: 800, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
            + Pridať dodávateľa
          </button>
        </div>
      ) : (
        <div style={{ ...card, overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1050 }}>
            <thead>
              <tr>
                {th("name", "Dodávateľ")}
                {th("group", "Skupina")}
                {th("turnover", "Obrat", "right")}
                {th("total", "Hodnotenie")}
                {th("total", "Body", "right")}
                {th(null, "Certifikácia")}
                {th("complaints", "Reklamácie", "right")}
                {th("onTimePct", "Preprava", "right")}
                {th("orders", "Objednávky", "right")}
                {th("ppm", "PPM", "right")}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={10} style={{ ...td, textAlign: "center", color: theme.muted, padding: 24 }}>Filtru nevyhovuje žiadny dodávateľ.</td></tr>
              )}
              {rows.map(({ s, sc }) => (
                <tr key={s.id} onClick={() => setEditing(s)} style={{ cursor: "pointer" }}
                  onMouseEnter={e => (e.currentTarget.style.background = theme.card2)}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                  <td style={{ ...td, fontWeight: 700, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }} title={s.name}>{s.name || "—"}</td>
                  <td style={td} title={s.group}>
                    {s.groupShort && <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 6, background: theme.card2, border: `1px solid ${theme.border}`, fontSize: 12, fontWeight: 800, marginRight: 6 }}>{s.groupShort}</span>}
                    <span style={{ color: theme.muted, fontSize: 12.5 }}>{s.group}</span>
                    {!s.group && !s.groupShort && "—"}
                  </td>
                  <td style={tdNum}>{fmtMoney(s.turnover)}</td>
                  <td style={td}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <RatingBadge r={sc.rating} />
                      <span style={{ fontSize: 12.5, color: theme.muted }}>{RATINGS[sc.rating].label}</span>
                      {!sc.complete && <span title="Chýba PPM alebo preprava — body môžu byť nižšie" style={{ color: "#d97706", fontWeight: 800 }}>!</span>}
                    </span>
                  </td>
                  <td style={{ ...tdNum, fontWeight: 800 }}>{sc.total}</td>
                  <td style={td}>
                    <span style={{ display: "inline-flex", gap: 4 }}>
                      {CERTS.map(c => {
                        const on = s.certs.includes(c.id);
                        return (
                          <span key={c.id} title={`${c.label}: ${on ? "áno" : "nie"}`}
                            style={{ padding: "2px 6px", borderRadius: 6, fontSize: 11, fontWeight: 700,
                              background: on ? "#16a34a1f" : "transparent", color: on ? "#16a34a" : theme.muted,
                              border: `1px solid ${on ? "#16a34a55" : theme.border}`, textDecoration: on ? "none" : "line-through", opacity: on ? 1 : 0.6 }}>
                            {c.label.replace("ISO ", "").replace("IATF ", "IATF")}
                          </span>
                        );
                      })}
                    </span>
                  </td>
                  <td style={tdNum}>{fmtNum(s.complaints)}</td>
                  <td style={tdNum}>{n(s.onTimePct) === null ? "—" : fmtNum(s.onTimePct, 1) + " %"}</td>
                  <td style={tdNum}>{fmtNum(s.orders)}</td>
                  <td style={tdNum}>{fmtNum(s.ppm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ fontSize: 11.5, color: theme.muted, lineHeight: 1.7, marginTop: 14 }}>
        Ako sa počítajú body (spolu 100): kvalita podľa PPM do 35 b. (≤ 50 PPM plný počet), reklamácie voči počtu objednávok do 20 b.,
        preprava načas do 25 b. (≥ 98 % plný počet), certifikácie do 20 b. (ISO 9001 = 8, ostatné po 4).
        Hodnotenie: A ≥ 85 · B ≥ 70 · C ≥ 50 · D pod 50.
      </div>

      {editing && (
        <SupplierForm
          initial={editing}
          groups={groups}
          saving={saving}
          error={error}
          onCancel={() => { setEditing(null); setError(""); }}
          onSave={saveSupplier}
          onDelete={editing.id ? () => deleteSupplier(editing) : undefined}
        />
      )}
    </div>
  );
}

function RatingBadge({ r, size = 24 }: { r: Rating; size?: number }) {
  return (
    <span aria-label={`Hodnotenie ${r}`} style={{
      width: size, height: size, borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: RATING_COLOR[r], color: "#fff", fontSize: size * 0.55, fontWeight: 900, flexShrink: 0,
    }}>{r}</span>
  );
}

function SupplierForm({ initial, groups, saving, error, onCancel, onSave, onDelete }: {
  initial: Supplier;
  groups: [string, string][];
  saving: boolean;
  error: string;
  onCancel: () => void;
  onSave: (s: Supplier) => void;
  onDelete?: () => void;
}) {
  const { theme, grad, appliedA } = useTheme();
  const [s, setS] = useState<Supplier>(initial);
  const [nameError, setNameError] = useState(false);
  const sc = scoreSupplier(s);
  const set = (patch: Partial<Supplier>) => setS(x => ({ ...x, ...patch }));

  // keď sa napíše existujúca skupina, doplní sa jej skratka
  const typeGroup = (text: string) => {
    const known = groups.find(([g]) => g.toLocaleLowerCase("sk") === text.trim().toLocaleLowerCase("sk"));
    set(known && !s.groupShort ? { group: text, groupShort: known[1] } : { group: text });
  };
  const toggleCert = (id: CertId) => set({ certs: s.certs.includes(id) ? s.certs.filter(c => c !== id) : [...s.certs, id] });

  const submit = () => {
    if (!s.name.trim()) { setNameError(true); return; }
    onSave({ ...s, name: s.name.trim(), group: s.group.trim(), groupShort: s.groupShort.trim() });
  };

  const label: React.CSSProperties = { display: "block", fontSize: 12.5, fontWeight: 700, color: theme.muted, marginBottom: 6 };
  const input: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", background: theme.card2, border: `1px solid ${theme.border}`, borderRadius: 10,
    padding: "10px 12px", color: theme.text, fontSize: 14, outline: "none", fontFamily: "var(--font-geist-sans)",
  };
  const field = (text: string, el: React.ReactNode, span = 1) => (
    <div style={{ gridColumn: span === 2 ? "1 / -1" : undefined }}><label style={label}>{text}</label>{el}</div>
  );
  const numField = (key: keyof Supplier, unit: string, placeholder = "") => (
    <div style={{ position: "relative" }}>
      <input inputMode="decimal" value={s[key] as string} placeholder={placeholder} onChange={e => set({ [key]: e.target.value } as Partial<Supplier>)}
        style={{ ...input, paddingRight: unit ? 14 + unit.length * 7 : 12 }} />
      {unit && <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: theme.muted, pointerEvents: "none" }}>{unit}</span>}
    </div>
  );
  const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 };
  const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, margin: "20px 0 10px" };

  return (
    <div onClick={onCancel} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "24px 12px", overflowY: "auto" }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Dodávateľ"
        style={{ background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 20, padding: 22, width: "100%", maxWidth: 640, boxShadow: "0 24px 60px rgba(0,0,0,0.35)", color: theme.text, fontFamily: "var(--font-geist-sans)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 4 }}>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{initial.id ? "Upraviť dodávateľa" : "Nový dodávateľ"}</div>
          <button onClick={onCancel} aria-label="Zavrieť" style={{ width: 34, height: 34, borderRadius: 10, border: `1px solid ${theme.border}`, background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 17 }}>×</button>
        </div>

        <div style={sectionTitle}>Základné údaje</div>
        <div style={grid2}>
          {field("Meno dodávateľa", (
            <>
              <input value={s.name} onChange={e => { set({ name: e.target.value }); setNameError(false); }} placeholder="napr. Kovovýroba s.r.o." autoFocus
                style={{ ...input, borderColor: nameError ? "#ef4444" : theme.border }} />
              {nameError && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>Zadaj meno dodávateľa.</div>}
            </>
          ), 2)}
          {field("Obrat", numField("turnover", "€", "napr. 1 250 000"))}
          <div />
          {field("Skupina", (
            <>
              <input value={s.group} onChange={e => typeGroup(e.target.value)} list="supplier-groups" placeholder="napr. Kovové diely" style={input} />
              <datalist id="supplier-groups">{groups.map(([g]) => <option key={g} value={g} />)}</datalist>
            </>
          ))}
          {field("Skratka skupiny", <input value={s.groupShort} onChange={e => set({ groupShort: e.target.value })} placeholder="napr. KD" maxLength={12} style={input} />)}
        </div>

        <div style={sectionTitle}>Certifikácia</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
          {CERTS.map(c => {
            const on = s.certs.includes(c.id);
            return (
              <button key={c.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggleCert(c.id)}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 11, cursor: "pointer", fontFamily: "var(--font-geist-sans)",
                  background: on ? appliedA + "18" : theme.card2, border: `1.5px solid ${on ? appliedA : "transparent"}`, color: theme.text, fontSize: 13.5, fontWeight: 700 }}>
                <span style={{ width: 18, height: 18, borderRadius: 5, border: `1.5px solid ${on ? appliedA : theme.muted}`, background: on ? appliedA : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>}
                </span>
                {c.label}
              </button>
            );
          })}
        </div>

        <div style={sectionTitle}>Výkonnosť</div>
        <div style={grid2}>
          {field("PPM hodnota", numField("ppm", "PPM", "chybné kusy na milión"))}
          {field("Preprava – dodávky načas", numField("onTimePct", "%", "napr. 96"))}
          {field("Počet objednávok", numField("orders", "ks"))}
          {field("Reklamácie", numField("complaints", "ks"))}
        </div>

        <div style={{ marginTop: 14 }}>
          {field("Poznámka", <textarea value={s.note} onChange={e => set({ note: e.target.value })} rows={2} placeholder="napr. audit plánovaný na marec" style={{ ...input, resize: "vertical" }} />, 2)}
        </div>

        {/* Živý výpočet */}
        <div style={{ marginTop: 18, padding: 14, borderRadius: 14, background: theme.card2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <RatingBadge r={sc.rating} size={36} />
            <div>
              <div style={{ fontSize: 20, fontWeight: 900 }}>{sc.total} <span style={{ fontSize: 13, color: theme.muted, fontWeight: 700 }}>/ 100 bodov</span></div>
              <div style={{ fontSize: 12.5, color: theme.muted }}>{RATINGS[sc.rating].label}{!sc.complete ? " · doplň PPM a prepravu pre presné hodnotenie" : ""}</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {SCORE_PARTS.map(p => {
              const v = sc[p.key];
              return (
                <div key={p.key} style={{ display: "grid", gridTemplateColumns: "120px 1fr 52px", alignItems: "center", gap: 10, fontSize: 12.5 }}>
                  <span style={{ color: theme.muted }}>{p.label}</span>
                  <span style={{ height: 6, borderRadius: 4, background: theme.border, overflow: "hidden" }}>
                    <span style={{ display: "block", height: "100%", width: `${(v / p.max) * 100}%`, background: appliedA, borderRadius: 4 }} />
                  </span>
                  <span style={{ textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{v} / {p.max}</span>
                </div>
              );
            })}
          </div>
        </div>

        {error && <div style={{ color: "#ef4444", fontSize: 13, marginTop: 12 }}>{error}</div>}

        <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
          {onDelete && (
            <button onClick={onDelete} disabled={saving} style={{ background: "transparent", border: "1px solid #ef444466", borderRadius: 12, padding: "11px 16px", color: "#ef4444", fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
              Zmazať
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button onClick={onCancel} style={{ background: "transparent", border: `1px solid ${theme.border}`, borderRadius: 12, padding: "11px 16px", color: theme.text, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
            Zrušiť
          </button>
          <button onClick={submit} disabled={saving} style={{ background: grad, border: "none", borderRadius: 12, padding: "11px 20px", color: "#fff", fontWeight: 800, fontSize: 13.5, cursor: saving ? "default" : "pointer", opacity: saving ? 0.6 : 1, fontFamily: "var(--font-geist-sans)" }}>
            {saving ? "Ukladám..." : "Uložiť"}
          </button>
        </div>
      </div>
    </div>
  );
}
