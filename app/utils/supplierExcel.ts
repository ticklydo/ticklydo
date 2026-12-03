// Export hodnotenia dodávateľov do Excelu (.xlsx) s formátovaním.
// Knižnica sa načíta spolu so stránkou (nie až po kliknutí), aby export fungoval aj po novom nasadení appky.
import * as XLS from "xlsx-js-style";
import { CERTS, DOCS, RATINGS, SEVERITIES, Supplier, n, scoreSupplier } from "./suppliers";

type Col = {
  head: string;          // nadpis stĺpca
  group?: string;        // nadpis skupiny nad stĺpcom (Certifikácia, Reklamácie, Dokumentácia)
  width: number;
  kind: "text" | "money" | "int" | "pct" | "check" | "rating" | "points";
  get: (s: Supplier) => string | number | boolean | null;
};

const COLS: Col[] = [
  { head: "Meno dodávateľa", width: 32, kind: "text", get: s => s.name },
  { head: "Obrat", width: 15, kind: "money", get: s => n(s.turnover) },
  { head: "Skupina", width: 20, kind: "text", get: s => s.group },
  { head: "Skratka skupiny", width: 10, kind: "text", get: s => s.groupShort },
  { head: "Hodnotenie", width: 18, kind: "rating", get: s => scoreSupplier(s).rating },
  { head: "Body", width: 8, kind: "points", get: s => scoreSupplier(s).total },
  ...CERTS.map<Col>(c => ({ head: c.label, group: "Certifikácia", width: 11, kind: "check", get: s => s.certs.includes(c.id) })),
  ...SEVERITIES.map<Col>(x => ({ head: x.label, group: "Reklamácie", width: 10, kind: "int", get: s => n(s[x.key]) })),
  { head: "Preprava načas", width: 12, kind: "pct", get: s => { const v = n(s.onTimePct); return v === null ? null : v / 100; } },
  { head: "Počet objednávok", width: 12, kind: "int", get: s => n(s.orders) },
  { head: "PPM hodnota", width: 11, kind: "int", get: s => n(s.ppm) },
  { head: "Poznámka", width: 34, kind: "text", get: s => s.note },
  ...DOCS.map<Col>(d => ({ head: d.label, group: "Dokumentácia", width: 12, kind: "check", get: s => s.docs.includes(d.id) })),
];

// farby
const PURPLE = "7C3AED";
const HEAD_BG = "4C1D95";
const GROUP_BG = "6D28D9";
const INK = "111827";
const MUTED = "6B7280";
const LINE = "E5E7EB";
const ZEBRA = "F9FAFB";
const RATING_STYLE: Record<string, { bg: string; fg: string }> = {
  A: { bg: "DCFCE7", fg: "15803D" },
  B: { bg: "FEF3C7", fg: "B45309" },
  C: { bg: "FEE2E2", fg: "B91C1C" },
};

const thin = (rgb = LINE) => ({ style: "thin", color: { rgb } });
const box = (rgb = LINE) => ({ top: thin(rgb), bottom: thin(rgb), left: thin(rgb), right: thin(rgb) });
const font = (o: Record<string, unknown> = {}) => ({ name: "Calibri", sz: 11, color: { rgb: INK }, ...o });

type Cell = { v: string | number; t: "s" | "n"; s: Record<string, unknown>; z?: string };

export function exportSuppliersExcel(list: Supplier[], author = "") {
  const lastCol = COLS.length - 1;
  const rows: Cell[][] = [];
  const merges: XLS.Range[] = [];
  const empty = (s: Record<string, unknown> = {}): Cell => ({ v: "", t: "s", s });

  // 1–2: nadpis a info
  const today = new Date().toLocaleDateString("sk-SK");
  rows.push([{ v: "Hodnotenie dodávateľov", t: "s", s: { font: font({ sz: 18, bold: true, color: { rgb: PURPLE } }), alignment: { vertical: "center" } } },
    ...COLS.slice(1).map(() => empty())]);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } });
  const info = [`Vytvorené: ${today}`, author ? `Vypracoval: ${author}` : "", `Počet dodávateľov: ${list.length}`].filter(Boolean).join("   ·   ");
  rows.push([{ v: info, t: "s", s: { font: font({ sz: 10, color: { rgb: MUTED } }) } }, ...COLS.slice(1).map(() => empty())]);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } });
  rows.push(COLS.map(() => empty()));

  // 4: skupiny hlavičiek, 5: nadpisy stĺpcov
  const HEAD_ROW = 4, GROUP_ROW = 3;
  const headStyle = (bg: string) => ({
    font: font({ bold: true, sz: 10, color: { rgb: "FFFFFF" } }),
    fill: { patternType: "solid", fgColor: { rgb: bg } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: box("FFFFFF"),
  });
  rows.push(COLS.map(c => (c.group ? { v: c.group, t: "s", s: headStyle(GROUP_BG) } : empty(headStyle(HEAD_BG)))));
  rows.push(COLS.map(c => ({ v: c.head, t: "s", s: headStyle(HEAD_BG) })));
  // zlúč nadpisy skupín
  for (let i = 0; i < COLS.length; ) {
    const g = COLS[i].group;
    let j = i;
    while (j + 1 < COLS.length && g && COLS[j + 1].group === g) j++;
    if (g && j > i) merges.push({ s: { r: GROUP_ROW, c: i }, e: { r: GROUP_ROW, c: j } });
    i = j + 1;
  }

  // údaje
  list.forEach((s, ri) => {
    const bg = ri % 2 === 1 ? ZEBRA : "FFFFFF";
    const base = (o: Record<string, unknown> = {}) => ({
      font: font(), fill: { patternType: "solid", fgColor: { rgb: bg } }, border: box(), alignment: { vertical: "center" }, ...o,
    });
    rows.push(COLS.map(c => {
      const v = c.get(s);
      switch (c.kind) {
        case "text":
          return { v: String(v ?? ""), t: "s", s: base({ alignment: { vertical: "center", wrapText: c.head === "Poznámka" }, font: font({ bold: c.head === "Meno dodávateľa" }) }) };
        case "money":
          return v === null ? empty(base()) : { v: v as number, t: "n", z: '#,##0 "€"', s: base({ alignment: { horizontal: "right", vertical: "center" } }) };
        case "int":
          return v === null ? empty(base()) : { v: v as number, t: "n", z: "#,##0", s: base({ alignment: { horizontal: "right", vertical: "center" } }) };
        case "pct":
          return v === null ? empty(base()) : { v: v as number, t: "n", z: "0.0%", s: base({ alignment: { horizontal: "right", vertical: "center" } }) };
        case "points":
          return { v: v as number, t: "n", s: base({ font: font({ bold: true }), alignment: { horizontal: "center", vertical: "center" } }) };
        case "rating": {
          const r = String(v);
          const st = RATING_STYLE[r];
          return {
            v: `${r} – ${RATINGS[r as keyof typeof RATINGS].label}`, t: "s",
            s: base({ font: font({ bold: true, color: { rgb: st.fg } }), fill: { patternType: "solid", fgColor: { rgb: st.bg } }, alignment: { horizontal: "center", vertical: "center" } }),
          };
        }
        case "check":
          return {
            v: v ? "✓" : "✗", t: "s",
            s: base({ font: font({ bold: true, sz: 12, color: { rgb: v ? "16A34A" : "D1D5DB" } }), alignment: { horizontal: "center", vertical: "center" } }),
          };
      }
    }) as Cell[]);
  });
  const lastDataRow = rows.length - 1;

  // legenda
  rows.push(COLS.map(() => empty()));
  const note = (text: string, bold = false) => {
    rows.push([{ v: text, t: "s", s: { font: font({ sz: 10, bold, color: { rgb: bold ? INK : MUTED } }) } }, ...COLS.slice(1).map(() => empty())]);
    merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: lastCol } });
  };
  note("Ako sa počítajú body (spolu 100)", true);
  note("Kvalita podľa PPM do 35 b. (≤ 50 PPM plný počet) · Reklamácie do 20 b. (vážené podľa severity S0 = 0,5 · S1 = 1 · S2 = 2 · S3 = 4, voči počtu objednávok) · Preprava načas do 25 b. (≥ 98 % plný počet) · Certifikácie do 20 b. (ISO 9001 = 8, ostatné po 4)");
  note("Hodnotenie: A – Preferovaný (85 – 100 b.) · B – Schválený (70 – 84 b.) · C – Podmienečný (0 – 69 b.) · Dokumentácia sa eviduje, do bodov sa nezapočítava.");

  // zostav hárok
  const ws: XLS.WorkSheet = {};
  rows.forEach((row, r) => row.forEach((cell, c) => {
    ws[XLS.utils.encode_cell({ r, c })] = cell;
  }));
  ws["!ref"] = XLS.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: lastCol } });
  ws["!merges"] = merges;
  ws["!cols"] = COLS.map(c => ({ wch: c.width }));
  ws["!rows"] = rows.map((_, r) => ({ hpt: r === 0 ? 30 : r === GROUP_ROW ? 20 : r === HEAD_ROW ? 32 : r > HEAD_ROW && r <= lastDataRow ? 22 : 16 }));
  if (list.length) {
    ws["!autofilter"] = { ref: XLS.utils.encode_range({ s: { r: HEAD_ROW, c: 0 }, e: { r: lastDataRow, c: lastCol } }) };
  }

  const wb = XLS.utils.book_new();
  XLS.utils.book_append_sheet(wb, ws, "Dodávatelia");
  XLS.writeFile(wb, `hodnotenie-dodavatelov-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
