"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "../../context/ThemeContext";
import { useUserProfile } from "../../utils/useUserProfile";
import { useCompanyData } from "../../utils/useCompanyData";
import CompanyGate from "../CompanyGate";
import {
  CERTS, CertId, DOCS, DocId, RATINGS, SEVERITIES, Supplier,
  complaintCount, emptySupplier, n, normalizeSupplier, scoreSupplier,
} from "../../utils/suppliers";
import { exportSupplierPdf, exportSuppliersPdf } from "../../utils/supplierPdf";
import { exportSuppliersExcel } from "../../utils/supplierExcel";

type Rating = keyof typeof RATINGS;
type TextKey = "name" | "turnover" | "group" | "groupShort" | "c0" | "c1" | "c2" | "c3" | "onTimePct" | "orders" | "ppm" | "note";
type SortKey = "name" | "turnover" | "group" | "groupShort" | "total" | "complaints" | "onTimePct" | "orders" | "ppm";

// farby hodnotenia — vždy spolu s písmenom a názvom, nikdy len farba
const RATING_COLOR: Record<Rating, string> = { A: "#16a34a", B: "#d97706", C: "#dc2626" };

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export default function SuppliersPage() {
  return (
    <CompanyGate>
      <SupplierTable />
    </CompanyGate>
  );
}

function SupplierTable() {
  const { theme, grad, appliedA, userName } = useTheme();
  const router = useRouter();
  const profile = useUserProfile();
  const company = useCompanyData(profile.uid, profile.data);
  const remote: Supplier[] = useMemo(() => {
    // kým sa údaje nepresunú zo staršieho umiestnenia, ber ich odtiaľ
    const src = Array.isArray(company.data?.suppliers) ? company.data!.suppliers
      : Array.isArray(profile.data?.suppliers) ? profile.data!.suppliers : [];
    return (src as Partial<Supplier>[]).map(normalizeSupplier);
  }, [company.data, profile.data]);

  // lokálna kópia, do ktorej sa píše; kým sa nič neupraví, zobrazujú sa údaje z databázy
  const [local, setLocal] = useState<Supplier[] | null>(null);
  const list = local ?? remote;

  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const [error, setError] = useState("");
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState<"" | Rating>("");
  // poradie riadkov sa mení len po kliknutí na nadpis stĺpca, nie počas písania
  const [order, setOrder] = useState<string[] | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function persist(next: Supplier[]) {
    if (!profile.uid) return;
    setStatus("saving");
    try {
      await company.save({ suppliers: next });
      setStatus("saved");
      setError("");
    } catch (e) {
      setStatus("error");
      setError("Uloženie zlyhalo: " + (e instanceof Error ? e.message : String(e)));
    }
  }

  // každá zmena sa uloží automaticky chvíľu po dopísaní
  function update(next: Supplier[], immediate = false) {
    setLocal(next);
    setStatus("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (immediate) persist(next);
    else saveTimer.current = setTimeout(() => persist(next), 700);
  }

  const setField = (id: string, key: TextKey, value: string) =>
    update(list.map(s => (s.id === id ? { ...s, [key]: value, updatedAt: Date.now() } : s)));

  const toggleCert = (id: string, cert: CertId) =>
    update(list.map(s => (s.id === id ? { ...s, certs: s.certs.includes(cert) ? s.certs.filter(c => c !== cert) : [...s.certs, cert], updatedAt: Date.now() } : s)), true);

  const toggleDoc = (id: string, d: DocId) =>
    update(list.map(s => (s.id === id ? { ...s, docs: s.docs.includes(d) ? s.docs.filter(x => x !== d) : [...s.docs, d], updatedAt: Date.now() } : s)), true);

  const addRow = () => {
    const row = { ...emptySupplier(), id: newId(), updatedAt: Date.now() };
    update([...list, row], true);
    if (order) setOrder([...order, row.id]);
    setTimeout(() => document.getElementById(`sup-name-${row.id}`)?.focus(), 50);
  };

  const removeRow = (s: Supplier) => {
    if ((s.name || s.ppm || s.orders) && !window.confirm(`Naozaj zmazať dodávateľa ${s.name || "bez mena"}?`)) return;
    update(list.filter(x => x.id !== s.id), true);
  };

  // skupina: keď sa napíše existujúca, doplní sa jej skratka
  const groups = useMemo(() => {
    const m = new Map<string, string>();
    list.forEach(s => { if (s.group.trim() && s.groupShort.trim()) m.set(s.group.trim(), s.groupShort.trim()); });
    list.forEach(s => { if (s.group.trim() && !m.has(s.group.trim())) m.set(s.group.trim(), ""); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "sk"));
  }, [list]);
  const setGroup = (s: Supplier, text: string) => {
    const known = groups.find(([g]) => g.toLocaleLowerCase("sk") === text.trim().toLocaleLowerCase("sk"));
    update(list.map(x => (x.id === s.id ? { ...x, group: text, groupShort: known && known[1] && !x.groupShort ? known[1] : x.groupShort, updatedAt: Date.now() } : x)));
  };

  const scored = useMemo(() => list.map(s => ({ s, sc: scoreSupplier(s) })), [list]);

  const sortBy = (key: SortKey) => {
    const dir: 1 | -1 = sort?.key === key ? (sort.dir === 1 ? -1 : 1) : key === "name" || key === "group" || key === "groupShort" ? 1 : -1;
    const val = (x: (typeof scored)[number]): string | number =>
      key === "total" ? x.sc.total
        : key === "complaints" ? complaintCount(x.s)
        : key === "name" || key === "group" || key === "groupShort" ? x.s[key].toLocaleLowerCase("sk")
        : n(x.s[key]) ?? -1;
    const ids = [...scored].sort((a, b) => {
      const va = val(a), vb = val(b);
      return (typeof va === "string" ? va.localeCompare(String(vb), "sk") : va - (vb as number)) * dir;
    }).map(x => x.s.id);
    setSort({ key, dir });
    setOrder(ids);
  };

  const rows = useMemo(() => {
    const pos = new Map((order ?? []).map((id, i) => [id, i]));
    const q = search.trim().toLocaleLowerCase("sk");
    return scored
      .filter(x => !q || [x.s.name, x.s.group, x.s.groupShort].some(t => t.toLocaleLowerCase("sk").includes(q)))
      .filter(x => !groupFilter || x.s.group.trim() === groupFilter)
      .filter(x => !ratingFilter || x.sc.rating === ratingFilter)
      .sort((a, b) => (pos.get(a.s.id) ?? 1e9) - (pos.get(b.s.id) ?? 1e9));
  }, [scored, order, search, groupFilter, ratingFilter]);

  const counts = useMemo(() => {
    const c: Record<Rating, number> = { A: 0, B: 0, C: 0 };
    scored.forEach(x => { c[x.sc.rating]++; });
    return c;
  }, [scored]);
  const named = scored.filter(x => x.s.name.trim());
  const avg = named.length ? Math.round(named.reduce((a, x) => a + x.sc.total, 0) / named.length) : 0;

  // Ak sa medzitým nasadila nová verzia aplikácie, prehliadač nevie stiahnuť jej časti (chunk) — stačí obnoviť stránku.
  const [needsReload, setNeedsReload] = useState(false);
  function pdfError(e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/chunk|dynamically imported module|Importing a module script failed/i.test(msg)) setNeedsReload(true);
    else setError("PDF sa nepodarilo vytvoriť: " + msg);
  }
  async function pdfOne(s: Supplier) {
    setPdfBusy(s.id);
    try { await exportSupplierPdf(s, userName); } catch (e) { pdfError(e); }
    setPdfBusy(null);
  }
  async function pdfAll() {
    setPdfBusy("all");
    try { await exportSuppliersPdf(rows.map(r => r.s).filter(s => s.name.trim()), userName); } catch (e) { pdfError(e); }
    setPdfBusy(null);
  }
  // Excel (.xlsx) — dodávatelia podľa aktuálneho filtra a poradia, bez prázdnych riadkov
  async function exportExcel() {
    setPdfBusy("excel");
    try { await exportSuppliersExcel(rows.map(r => r.s).filter(s => s.name.trim()), userName); }
    catch (e) { setError("Export do Excelu zlyhal: " + (e instanceof Error ? e.message : String(e))); }
    setPdfBusy(null);
  }

  // ── štýly ──
  const border = `1px solid ${theme.border}`;
  const card: React.CSSProperties = { background: theme.card, border, borderRadius: 18 };
  const filterInput: React.CSSProperties = {
    boxSizing: "border-box", background: theme.card, border, borderRadius: 10,
    padding: "9px 12px", color: theme.text, fontSize: 13.5, outline: "none", fontFamily: "var(--font-geist-sans)",
  };
  const headCell: React.CSSProperties = {
    padding: "8px 10px", fontSize: 10.5, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.4,
    color: theme.muted, background: theme.card2, borderBottom: border, borderRight: border, whiteSpace: "nowrap",
    position: "sticky", top: 0, zIndex: 2, userSelect: "none",
  };
  const cell: React.CSSProperties = { padding: 0, borderBottom: border, borderRight: border, background: theme.card, verticalAlign: "middle" };
  const cellInput: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", border: "none", outline: "none", background: "transparent",
    padding: "10px 10px", color: theme.text, fontSize: 13.5, fontFamily: "var(--font-geist-sans)",
  };
  const stickyLeft: React.CSSProperties = { position: "sticky", left: 0, zIndex: 1 };

  const th = (text: string, key: SortKey | null, opts: { align?: "left" | "right" | "center"; width?: number; sticky?: boolean; rowSpan?: number; colSpan?: number } = {}) => (
    <th rowSpan={opts.rowSpan} colSpan={opts.colSpan} onClick={key ? () => sortBy(key) : undefined}
      style={{ ...headCell, textAlign: opts.align ?? "left", minWidth: opts.width, cursor: key ? "pointer" : "default",
        color: sort?.key === key ? appliedA : theme.muted, ...(opts.sticky ? { ...stickyLeft, zIndex: 3 } : {}) }}>
      {text}{key && sort?.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
    </th>
  );
  const textCell = (s: Supplier, key: TextKey, opts: { placeholder?: string; numeric?: boolean; width?: number; list?: string; onChange?: (v: string) => void; sticky?: boolean; id?: string; bold?: boolean } = {}) => (
    <td style={{ ...cell, minWidth: opts.width, ...(opts.sticky ? stickyLeft : {}) }}>
      <input id={opts.id} value={s[key]} placeholder={opts.placeholder} list={opts.list}
        inputMode={opts.numeric ? "decimal" : undefined}
        onChange={e => (opts.onChange ? opts.onChange(e.target.value) : setField(s.id, key, e.target.value))}
        onFocus={e => (e.currentTarget.parentElement!.style.boxShadow = `inset 0 0 0 2px ${appliedA}`)}
        onBlur={e => (e.currentTarget.parentElement!.style.boxShadow = "none")}
        style={{ ...cellInput, textAlign: opts.numeric ? "right" : "left", fontVariantNumeric: opts.numeric ? "tabular-nums" : undefined, fontWeight: opts.bold ? 700 : 400 }} />
    </td>
  );

  const btnGhost: React.CSSProperties = { background: "transparent", border, borderRadius: 12, padding: "10px 16px", color: theme.text, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" };

  if (company.loading) {
    return <div style={{ padding: 32, color: theme.muted, fontFamily: "var(--font-geist-sans)" }}>Načítavam...</div>;
  }
  if (company.error) {
    return <div style={{ padding: 32, color: "#ef4444", fontFamily: "var(--font-geist-sans)" }}>{company.error}</div>;
  }

  return (
    <div style={{ padding: "28px 24px 60px", width: "100%", maxWidth: 1600, margin: "0 auto", color: theme.text, fontFamily: "var(--font-geist-sans)", boxSizing: "border-box" }}>
      <button onClick={() => router.push("/tools")} style={{ background: "none", border: "none", color: theme.muted, fontSize: 13, cursor: "pointer", padding: 0, marginBottom: 10, fontFamily: "var(--font-geist-sans)" }}>
        ← Firemné nástroje
      </button>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>
            <span style={{ backgroundImage: grad, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Hodnotenie dodávateľov</span>
          </div>
          <div style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.6, maxWidth: 680 }}>
            Píš priamo do tabuľky, ukladá sa to samo. Hodnotenie a body sa dopočítajú z PPM, reklamácií, prepravy a certifikácie.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12.5, color: status === "error" ? "#ef4444" : theme.muted, minWidth: 80, textAlign: "right" }}>
            {status === "saving" ? "Ukladám…" : status === "saved" ? "Uložené ✓" : status === "error" ? "Neuložené" : ""}
          </span>
          {named.length > 0 && (
            <>
              <button onClick={exportExcel} disabled={pdfBusy !== null} style={{ ...btnGhost, opacity: pdfBusy === "excel" ? 0.6 : 1 }}
                title="Excel: tabuľka, súhrn a karta pre každého dodávateľa">
                {pdfBusy === "excel" ? "Vytváram Excel…" : "Export do Excelu"}
              </button>
              <button onClick={pdfAll} disabled={pdfBusy !== null} style={{ ...btnGhost, opacity: pdfBusy === "all" ? 0.6 : 1 }}
                title="Jeden PDF súbor, každý dodávateľ na vlastnej strane (podľa aktuálneho filtra)">
                {pdfBusy === "all" ? "Vytváram PDF…" : "PDF všetkých"}
              </button>
            </>
          )}
        </div>
      </div>

      {error && <div style={{ color: "#ef4444", fontSize: 13, marginBottom: 12 }}>{error}</div>}
      {needsReload && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 14px", borderRadius: 12, marginBottom: 12, background: appliedA + "14", border: `1px solid ${appliedA}55`, fontSize: 13.5 }}>
          <span style={{ flex: 1, minWidth: 200 }}>Ticklydo sa medzitým aktualizovalo. Obnov stránku a PDF skús znova. Tvoje údaje sú uložené.</span>
          <button onClick={() => window.location.reload()} disabled={status === "saving"}
            style={{ background: grad, border: "none", borderRadius: 10, padding: "8px 14px", color: "#fff", fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
            {status === "saving" ? "Ukladám…" : "Obnoviť stránku"}
          </button>
        </div>
      )}

      {/* Súhrn */}
      {named.length > 0 && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          <div style={{ ...card, flex: "1 1 120px", padding: "10px 14px" }}>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{named.length}</div>
            <div style={{ fontSize: 12, color: theme.muted }}>Dodávateľov</div>
          </div>
          <div style={{ ...card, flex: "1 1 120px", padding: "10px 14px" }}>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{avg}<span style={{ fontSize: 12.5, color: theme.muted, fontWeight: 700 }}> / 100</span></div>
            <div style={{ fontSize: 12, color: theme.muted }}>Priemer bodov</div>
          </div>
          {(Object.keys(RATINGS) as Rating[]).map(r => (
            <button key={r} onClick={() => setRatingFilter(f => (f === r ? "" : r))} title={`Zobraziť len hodnotenie ${r}`}
              style={{ ...card, flex: "1 1 120px", padding: "10px 14px", textAlign: "left", cursor: "pointer", color: theme.text, fontFamily: "var(--font-geist-sans)",
                borderColor: ratingFilter === r ? RATING_COLOR[r] : theme.border }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <RatingBadge r={r} />
                <span style={{ fontSize: 22, fontWeight: 900 }}>{counts[r]}</span>
              </div>
              <div style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>{RATINGS[r].label}</div>
            </button>
          ))}
        </div>
      )}

      {/* Filtre */}
      {list.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Hľadať dodávateľa alebo skupinu…" style={{ ...filterInput, flex: "1 1 220px" }} />
          <select value={groupFilter} onChange={e => setGroupFilter(e.target.value)} style={{ ...filterInput, flex: "0 1 220px" }} aria-label="Skupina">
            <option value="">Všetky skupiny</option>
            {groups.map(([g, short]) => <option key={g} value={g}>{short ? `${short} · ${g}` : g}</option>)}
          </select>
          <select value={ratingFilter} onChange={e => setRatingFilter(e.target.value as "" | Rating)} style={{ ...filterInput, flex: "0 1 180px" }} aria-label="Hodnotenie">
            <option value="">Všetky hodnotenia</option>
            {(Object.keys(RATINGS) as Rating[]).map(r => <option key={r} value={r}>{r} · {RATINGS[r].label}</option>)}
          </select>
        </div>
      )}

      <datalist id="supplier-groups">{groups.map(([g]) => <option key={g} value={g} />)}</datalist>

      {/* Tabuľka */}
      <div style={{ ...card, overflow: "auto", maxHeight: "calc(100vh - 160px)", WebkitOverflowScrolling: "touch" }}>
        <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", minWidth: 2100 }}>
          <thead>
            <tr>
              {th("Meno dodávateľa", "name", { rowSpan: 2, width: 220, sticky: true })}
              {th("Obrat (€)", "turnover", { rowSpan: 2, width: 120, align: "right" })}
              {th("Skupina", "group", { rowSpan: 2, width: 160 })}
              {th("Skratka skupiny", "groupShort", { rowSpan: 2, width: 90 })}
              {th("Hodnotenie", "total", { rowSpan: 2, width: 150 })}
              {th("Body", "total", { rowSpan: 2, width: 64, align: "right" })}
              {th("Certifikácia", null, { colSpan: CERTS.length, align: "center" })}
              {th("Reklamácie", "complaints", { colSpan: SEVERITIES.length, align: "center" })}
              {th("Preprava načas (%)", "onTimePct", { rowSpan: 2, width: 110, align: "right" })}
              {th("Počet objednávok", "orders", { rowSpan: 2, width: 110, align: "right" })}
              {th("PPM hodnota", "ppm", { rowSpan: 2, width: 96, align: "right" })}
              {th("Poznámka", null, { rowSpan: 2, width: 180 })}
              {th("Dokumentácia", null, { colSpan: DOCS.length, align: "center" })}
              {th("", null, { rowSpan: 2, width: 96 })}
            </tr>
            <tr>
              {CERTS.map(c => (
                <th key={c.id} style={{ ...headCell, top: 31, textAlign: "center", minWidth: 78, fontSize: 10 }}>{c.label}</th>
              ))}
              {SEVERITIES.map(x => (
                <th key={x.key} title={`${x.label} — váha ${String(x.weight).replace(".", ",")}`} style={{ ...headCell, top: 31, textAlign: "center", minWidth: 58, fontSize: 10 }}>{x.short}</th>
              ))}
              {DOCS.map(d => (
                <th key={d.id} style={{ ...headCell, top: 31, textAlign: "center", minWidth: 84, fontSize: 10, whiteSpace: "normal", lineHeight: 1.2 }}>{d.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ s, sc }) => (
              <tr key={s.id}>
                {textCell(s, "name", { placeholder: "Nový dodávateľ", width: 220, sticky: true, id: `sup-name-${s.id}`, bold: true })}
                {textCell(s, "turnover", { numeric: true, width: 120 })}
                {textCell(s, "group", { width: 160, list: "supplier-groups", onChange: v => setGroup(s, v) })}
                {textCell(s, "groupShort", { width: 90 })}
                <td style={{ ...cell, padding: "0 10px", whiteSpace: "nowrap" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <RatingBadge r={sc.rating} size={22} />
                    <span style={{ fontSize: 12.5, color: theme.muted }}>{RATINGS[sc.rating].label}</span>
                    {!sc.complete && s.name.trim() && <span title="Chýba PPM alebo preprava — body môžu byť nižšie" style={{ color: "#d97706", fontWeight: 900 }}>!</span>}
                  </span>
                </td>
                <td style={{ ...cell, padding: "0 10px", textAlign: "right", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{sc.total}</td>
                {CERTS.map(c => {
                  const on = s.certs.includes(c.id);
                  return (
                    <td key={c.id} style={{ ...cell, textAlign: "center" }}>
                      <button role="checkbox" aria-checked={on} aria-label={`${c.label} – ${s.name || "dodávateľ"}`} onClick={() => toggleCert(s.id, c.id)}
                        style={{ width: 22, height: 22, borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center",
                          border: `1.5px solid ${on ? "#16a34a" : theme.muted}`, background: on ? "#16a34a" : "transparent", padding: 0 }}>
                        {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>}
                      </button>
                    </td>
                  );
                })}
                {SEVERITIES.map(x => (
                  <React.Fragment key={x.key}>{textCell(s, x.key, { numeric: true, width: 58 })}</React.Fragment>
                ))}
                {textCell(s, "onTimePct", { numeric: true, width: 110 })}
                {textCell(s, "orders", { numeric: true, width: 110 })}
                {textCell(s, "ppm", { numeric: true, width: 96 })}
                {textCell(s, "note", { width: 180 })}
                {DOCS.map(d => {
                  const on = s.docs.includes(d.id);
                  return (
                    <td key={d.id} style={{ ...cell, textAlign: "center" }}>
                      <button role="checkbox" aria-checked={on} aria-label={`${d.label} – ${s.name || "dodávateľ"}`} onClick={() => toggleDoc(s.id, d.id)}
                        style={{ width: 22, height: 22, borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center",
                          border: `1.5px solid ${on ? "#16a34a" : theme.muted}`, background: on ? "#16a34a" : "transparent", padding: 0 }}>
                        {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>}
                      </button>
                    </td>
                  );
                })}
                <td style={{ ...cell, padding: "0 6px", whiteSpace: "nowrap" }}>
                  <button onClick={() => pdfOne(s)} disabled={!s.name.trim() || pdfBusy !== null} title="Stiahnuť hodnotenie dodávateľa do PDF"
                    style={{ height: 28, padding: "0 10px", borderRadius: 8, border: `1px solid ${appliedA}66`, background: "transparent", color: appliedA,
                      fontSize: 12, fontWeight: 800, cursor: s.name.trim() ? "pointer" : "default", opacity: s.name.trim() ? 1 : 0.35, fontFamily: "var(--font-geist-sans)" }}>
                    {pdfBusy === s.id ? "…" : "PDF"}
                  </button>
                  <button onClick={() => removeRow(s)} title="Zmazať riadok" aria-label="Zmazať riadok"
                    style={{ width: 28, height: 28, marginLeft: 4, borderRadius: 8, border: "none", background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 16 }}>×</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && list.length > 0 && (
              <tr><td colSpan={11 + CERTS.length + SEVERITIES.length + DOCS.length} style={{ ...cell, padding: 20, textAlign: "center", color: theme.muted, fontSize: 13.5 }}>Filtru nevyhovuje žiadny dodávateľ.</td></tr>
            )}
          </tbody>
        </table>
        <button onClick={addRow} style={{
          display: "block", width: "100%", padding: "12px 14px", background: "transparent", border: "none", borderTop: list.length ? "none" : undefined,
          color: appliedA, fontSize: 13.5, fontWeight: 800, cursor: "pointer", textAlign: "left", fontFamily: "var(--font-geist-sans)",
          position: "sticky", left: 0,
        }}>+ Pridať dodávateľa</button>
      </div>

      <div style={{ fontSize: 11.5, color: theme.muted, lineHeight: 1.7, marginTop: 14 }}>
        Ako sa počítajú body (spolu 100): kvalita podľa PPM do 35 b. (≤ 50 PPM plný počet); reklamácie do 20 b. — vážia sa podľa severity
        (S0 = 0,5 · S1 = 1 · S2 = 2 · S3 = 4) a porovnajú s počtom objednávok; preprava načas do 25 b. (≥ 98 % plný počet);
        certifikácie do 20 b. (ISO 9001 = 8, ostatné po 4). Dokumentácia sa eviduje, do bodov sa nezapočítava.
        Hodnotenie: A ≥ 85 · B ≥ 70 · C pod 70.
      </div>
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
