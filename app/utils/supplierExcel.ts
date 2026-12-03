// Export hodnotenia dodávateľov do Excelu (.xlsx) cez ExcelJS.
// Zošit: „Dodávatelia“ (celá tabuľka), „Súhrn“ (prehľad) a jeden hárok pre každého dodávateľa (karta hodnotenia).
// Všetky hárky sú pripravené na tlač (A4, prispôsobené na šírku strany, opakovaná hlavička, číslo strany).
// Knižnica sa načíta spolu so stránkou (nie až po kliknutí), aby export fungoval aj po novom nasadení appky.
import ExcelJS from "exceljs";
import {
  CERTS, DOCS, RATINGS, SCORE_PARTS, SEVERITIES, Supplier,
  complaintCount, n, scoreSupplier, weightedComplaints,
} from "./suppliers";

type Rating = keyof typeof RATINGS;

// ── farby (ARGB) ──
const C = {
  purple: "FF7C3AED", head: "FF4C1D95", group: "FF6D28D9", white: "FFFFFFFF",
  ink: "FF111827", muted: "FF6B7280", line: "FFE5E7EB", zebra: "FFF9FAFB", soft: "FFF3F4F6",
  green: "FF16A34A", greenBg: "FFDCFCE7", gray: "FFD1D5DB",
};
const RATING_C: Record<Rating, { bg: string; fg: string; solid: string }> = {
  A: { bg: "FFDCFCE7", fg: "FF15803D", solid: "FF16A34A" },
  B: { bg: "FFFEF3C7", fg: "FFB45309", solid: "FFD97706" },
  C: { bg: "FFFEE2E2", fg: "FFB91C1C", solid: "FFDC2626" },
};

const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = (argb = C.line): Partial<ExcelJS.Border> => ({ style: "thin", color: { argb } });
const box = (argb = C.line): Partial<ExcelJS.Borders> => ({ top: thin(argb), bottom: thin(argb), left: thin(argb), right: thin(argb) });
const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: "Calibri", size: 11, color: { argb: C.ink }, ...o });

const MONEY = '#,##0 "€"';
const INT = "#,##0";
const PCT = "0.0%";

const todaySk = () => new Date().toLocaleDateString("sk-SK");

function printSetup(ws: ExcelJS.Worksheet, landscape: boolean, titleRows?: string) {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: landscape ? "landscape" : "portrait",
    fitToPage: true, fitToWidth: 1, fitToHeight: landscape ? 0 : 1,
    horizontalCentered: true,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.3 },
    ...(titleRows ? { printTitlesRow: titleRows } : {}),
  };
  ws.headerFooter = {
    oddFooter: "&L&8Hodnotenie dodávateľov · Ticklydo&C&8Strana &P z &N&R&8&D",
  };
}

// názov hárku: max. 31 znakov, bez zakázaných znakov, jedinečný
function sheetName(name: string, used: Set<string>): string {
  const base = (name.replace(/[\[\]:*?/\\']/g, " ").replace(/\s+/g, " ").trim() || "Dodávateľ").slice(0, 28);
  let out = base, i = 2;
  while (used.has(out.toLowerCase())) out = `${base.slice(0, 26)} ${i++}`;
  used.add(out.toLowerCase());
  return out;
}

function title(ws: ExcelJS.Worksheet, text: string, sub: string, lastCol: number) {
  ws.mergeCells(1, 1, 1, lastCol);
  const t = ws.getCell(1, 1);
  t.value = text;
  t.font = font({ size: 18, bold: true, color: { argb: C.purple } });
  t.alignment = { vertical: "middle" };
  ws.getRow(1).height = 30;
  ws.mergeCells(2, 1, 2, lastCol);
  const s = ws.getCell(2, 1);
  s.value = sub;
  s.font = font({ size: 10, color: { argb: C.muted } });
}

function headCell(cell: ExcelJS.Cell, text: string, bg = C.head) {
  cell.value = text;
  cell.font = font({ bold: true, size: 10, color: { argb: C.white } });
  cell.fill = fill(bg);
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  cell.border = box(C.white);
}

function checkCell(cell: ExcelJS.Cell, on: boolean) {
  cell.value = on ? "✓" : "✗";
  cell.font = font({ bold: true, size: 12, color: { argb: on ? C.green : C.gray } });
  cell.alignment = { horizontal: "center", vertical: "middle" };
}

function ratingCell(cell: ExcelJS.Cell, r: Rating) {
  cell.value = `${r} – ${RATINGS[r].label}`;
  cell.font = font({ bold: true, color: { argb: RATING_C[r].fg } });
  cell.fill = fill(RATING_C[r].bg);
  cell.alignment = { horizontal: "center", vertical: "middle" };
}

const LEGEND = [
  "Kvalita podľa PPM do 35 b. (≤ 50 PPM plný počet) · Reklamácie do 20 b. (vážené podľa severity S0 = 0,5 · S1 = 1 · S2 = 2 · S3 = 4, voči počtu objednávok) · Preprava načas do 25 b. (≥ 98 % plný počet) · Certifikácie do 20 b. (ISO 9001 = 8, ostatné po 4)",
  "Hodnotenie: A – Preferovaný (85 – 100 b.) · B – Schválený (70 – 84 b.) · C – Podmienečný (0 – 69 b.) · Dokumentácia sa eviduje, do bodov sa nezapočítava.",
];

// ═════════════ Hárok „Dodávatelia“ ═════════════
type Col = {
  head: string; group?: string; width: number;
  kind: "name" | "text" | "money" | "int" | "pct" | "check" | "rating" | "points" | "note";
  get: (s: Supplier) => string | number | boolean | null;
};
const COLS: Col[] = [
  { head: "Meno dodávateľa", width: 32, kind: "name", get: s => s.name },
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
  { head: "Poznámka", width: 34, kind: "note", get: s => s.note },
  ...DOCS.map<Col>(d => ({ head: d.label, group: "Dokumentácia", width: 12, kind: "check", get: s => s.docs.includes(d.id) })),
];

function buildTableSheet(wb: ExcelJS.Workbook, list: Supplier[], sheets: Map<string, string>, author: string) {
  const ws = wb.addWorksheet("Dodávatelia", { properties: { tabColor: { argb: C.purple } } });
  const last = COLS.length;
  ws.columns = COLS.map(c => ({ width: c.width }));
  title(ws, "Hodnotenie dodávateľov", [`Vytvorené: ${todaySk()}`, author && `Vypracoval: ${author}`, `Počet dodávateľov: ${list.length}`].filter(Boolean).join("   ·   "), last);

  // riadok 4: skupiny, riadok 5: nadpisy
  const G = 4, H = 5;
  COLS.forEach((c, i) => {
    headCell(ws.getCell(G, i + 1), c.group ?? "", c.group ? C.group : C.head);
    headCell(ws.getCell(H, i + 1), c.head);
  });
  for (let i = 0; i < COLS.length; ) {
    const g = COLS[i].group;
    let j = i;
    while (g && j + 1 < COLS.length && COLS[j + 1].group === g) j++;
    if (g && j > i) ws.mergeCells(G, i + 1, G, j + 1);
    i = j + 1;
  }
  ws.getRow(G).height = 20;
  ws.getRow(H).height = 32;

  list.forEach((s, ri) => {
    const r = H + 1 + ri;
    const bg = ri % 2 ? C.zebra : C.white;
    COLS.forEach((c, ci) => {
      const cell = ws.getCell(r, ci + 1);
      cell.fill = fill(bg);
      cell.border = box();
      cell.font = font();
      cell.alignment = { vertical: "middle" };
      const v = c.get(s);
      switch (c.kind) {
        case "name": {
          const target = sheets.get(s.id);
          cell.value = target ? { text: s.name, hyperlink: `#'${target}'!A1`, tooltip: "Otvoriť kartu dodávateľa" } : s.name;
          cell.font = font({ bold: true, color: { argb: C.ink }, underline: false });
          break;
        }
        case "text": cell.value = String(v ?? ""); break;
        case "note": cell.value = String(v ?? ""); cell.alignment = { vertical: "middle", wrapText: true }; break;
        case "money": if (v !== null) { cell.value = v as number; cell.numFmt = MONEY; } break;
        case "int": if (v !== null) { cell.value = v as number; cell.numFmt = INT; } break;
        case "pct": if (v !== null) { cell.value = v as number; cell.numFmt = PCT; } break;
        case "points": cell.value = v as number; cell.font = font({ bold: true }); cell.alignment = { horizontal: "center", vertical: "middle" }; break;
        case "rating": ratingCell(cell, v as Rating); break;
        case "check": checkCell(cell, !!v); break;
      }
    });
    ws.getRow(r).height = 22;
  });
  const lastRow = H + list.length;

  // legenda
  let lr = lastRow + 2;
  ws.mergeCells(lr, 1, lr, last);
  ws.getCell(lr, 1).value = "Ako sa počítajú body (spolu 100)";
  ws.getCell(lr, 1).font = font({ size: 10, bold: true });
  LEGEND.forEach(t => {
    lr++;
    ws.mergeCells(lr, 1, lr, last);
    ws.getCell(lr, 1).value = t;
    ws.getCell(lr, 1).font = font({ size: 10, color: { argb: C.muted } });
  });

  ws.views = [{ state: "frozen", xSplit: 1, ySplit: H, topLeftCell: `B${H + 1}`, activeCell: `B${H + 1}` }];
  if (list.length) ws.autoFilter = { from: { row: H, column: 1 }, to: { row: lastRow, column: last } };
  printSetup(ws, true, `${G}:${H}`);
  ws.pageSetup.printArea = `A1:${ws.getColumn(last).letter}${lr}`;
}

// ═════════════ Hárok „Súhrn“ ═════════════
function buildSummarySheet(wb: ExcelJS.Workbook, list: Supplier[], author: string) {
  const ws = wb.addWorksheet("Súhrn", { properties: { tabColor: { argb: C.group } } });
  ws.columns = [{ width: 30 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 46 }];
  title(ws, "Súhrn hodnotenia dodávateľov", [`Vytvorené: ${todaySk()}`, author && `Vypracoval: ${author}`].filter(Boolean).join("   ·   "), 6);

  const scored = list.map(s => ({ s, sc: scoreSupplier(s) }));
  const N = list.length;
  let r = 4;

  const section = (text: string) => {
    r += 1;
    ws.mergeCells(r, 1, r, 6);
    const c = ws.getCell(r, 1);
    c.value = text;
    c.font = font({ size: 13, bold: true, color: { argb: C.head } });
    c.border = { bottom: thin(C.purple) };
    ws.getRow(r).height = 22;
    r += 1;
  };
  const header = (cols: string[]) => {
    cols.forEach((t, i) => headCell(ws.getCell(r, i + 1), t));
    ws.getRow(r).height = 20;
    r += 1;
  };
  const row = (vals: (string | number | null)[], fmts: (string | undefined)[] = [], zebra = false) => {
    vals.forEach((v, i) => {
      const c = ws.getCell(r, i + 1);
      if (v !== null && v !== "") c.value = v;
      if (fmts[i]) c.numFmt = fmts[i]!;
      c.font = font();
      c.border = box();
      c.fill = fill(zebra ? C.zebra : C.white);
      c.alignment = { vertical: "middle", horizontal: i === 0 || i === 5 ? "left" : "center", wrapText: i === 5 };
    });
    r += 1;
  };

  // kľúčové čísla
  section("Kľúčové čísla");
  const avg = N ? scored.reduce((a, x) => a + x.sc.total, 0) / N : 0;
  const kpis: [string, number, string][] = [
    ["Počet dodávateľov", N, INT],
    ["Priemer bodov", Math.round(avg * 10) / 10, "0.0"],
    ["Reklamácie spolu", list.reduce((a, s) => a + complaintCount(s), 0), INT],
    ["Objednávky spolu", list.reduce((a, s) => a + (n(s.orders) ?? 0), 0), INT],
  ];
  kpis.forEach(([k, v, f], i) => {
    const kc = ws.getCell(r, 1), vc = ws.getCell(r, 2);
    kc.value = k; kc.font = font({ color: { argb: C.muted } }); kc.fill = fill(i % 2 ? C.zebra : C.white); kc.border = box();
    vc.value = v; vc.numFmt = f; vc.font = font({ bold: true, size: 12 }); vc.fill = fill(i % 2 ? C.zebra : C.white); vc.border = box();
    vc.alignment = { horizontal: "center" };
    r++;
  });

  // rozdelenie podľa hodnotenia
  section("Rozdelenie podľa hodnotenia");
  header(["Hodnotenie", "Počet", "Podiel", "Body od", "Body do", "Dodávatelia"]);
  (Object.keys(RATINGS) as Rating[]).forEach(rt => {
    const items = scored.filter(x => x.sc.rating === rt);
    row([null, items.length, N ? items.length / N : 0, RATINGS[rt].min, rt === "A" ? 100 : rt === "B" ? 84 : 69, items.map(x => x.s.name).join(", ")], [undefined, INT, PCT, INT, INT]);
    ratingCell(ws.getCell(r - 1, 1), rt);
  });

  // reklamácie podľa severity
  section("Reklamácie podľa severity");
  header(["Severita", "Počet", "Váha", "Vážene", "Dodávateľov", "Najviac reklamácií"]);
  SEVERITIES.forEach((x, i) => {
    const per = list.map(s => ({ s, v: n(s[x.key]) ?? 0 })).filter(p => p.v > 0).sort((a, b) => b.v - a.v);
    const total = per.reduce((a, p) => a + p.v, 0);
    row([x.label, total, x.weight, total * x.weight, per.length, per.slice(0, 5).map(p => `${p.s.name} (${p.v})`).join(", ")], [undefined, INT, "0.0", "0.0", INT], i % 2 === 1);
  });
  const allW = list.reduce((a, s) => a + weightedComplaints(s), 0);
  row(["Spolu", list.reduce((a, s) => a + complaintCount(s), 0), null, allW, null, ""], [undefined, INT, undefined, "0.0"]);
  for (let c = 1; c <= 6; c++) { ws.getCell(r - 1, c).font = font({ bold: true }); ws.getCell(r - 1, c).fill = fill(C.soft); }

  // certifikácia
  section("Certifikácia");
  header(["Certifikát", "Má", "Podiel", "Nemá", "", "Bez certifikátu"]);
  CERTS.forEach((c, i) => {
    const has = list.filter(s => s.certs.includes(c.id));
    const not = list.filter(s => !s.certs.includes(c.id));
    row([c.label, has.length, N ? has.length / N : 0, not.length, null, not.map(s => s.name).join(", ")], [undefined, INT, PCT, INT], i % 2 === 1);
  });

  // dokumentácia
  section("Dokumentácia");
  header(["Dokument", "Dodané", "Podiel", "Chýba", "", "Chýba u dodávateľov"]);
  DOCS.forEach((d, i) => {
    const has = list.filter(s => s.docs.includes(d.id));
    const not = list.filter(s => !s.docs.includes(d.id));
    row([d.label, has.length, N ? has.length / N : 0, not.length, null, not.map(s => s.name).join(", ")], [undefined, INT, PCT, INT], i % 2 === 1);
    if (not.length) ws.getCell(r - 1, 4).font = font({ bold: true, color: { argb: RATING_C.C.fg } });
  });

  // podľa skupín
  const groups = new Map<string, typeof scored>();
  scored.forEach(x => {
    const key = [x.s.groupShort, x.s.group].filter(Boolean).join(" · ") || "Bez skupiny";
    groups.set(key, [...(groups.get(key) ?? []), x]);
  });
  section("Podľa skupín");
  header(["Skupina", "Dodávateľov", "Priemer bodov", "A / B / C", "Obrat spolu", "Dodávatelia"]);
  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "sk")).forEach(([g, items], i) => {
    const cnt = (rt: Rating) => items.filter(x => x.sc.rating === rt).length;
    row([g, items.length, items.reduce((a, x) => a + x.sc.total, 0) / items.length, `${cnt("A")} / ${cnt("B")} / ${cnt("C")}`,
      items.reduce((a, x) => a + (n(x.s.turnover) ?? 0), 0), items.map(x => x.s.name).join(", ")], [undefined, INT, "0.0", undefined, MONEY], i % 2 === 1);
  });

  // legenda
  r += 1;
  LEGEND.forEach(t => {
    ws.mergeCells(r, 1, r, 6);
    const c = ws.getCell(r, 1);
    c.value = t;
    c.font = font({ size: 9, color: { argb: C.muted } });
    c.alignment = { wrapText: true, vertical: "top" };
    ws.getRow(r).height = 28;
    r++;
  });

  printSetup(ws, false);
  ws.pageSetup.fitToHeight = 0;
}

// ═════════════ Karta dodávateľa ═════════════
function buildSupplierSheet(wb: ExcelJS.Workbook, s: Supplier, name: string, author: string) {
  const ws = wb.addWorksheet(name);
  const sc = scoreSupplier(s);
  const rc = RATING_C[sc.rating];
  ws.columns = [{ width: 24 }, { width: 34 }, { width: 12 }, { width: 10 }, { width: 14 }];
  ws.properties.tabColor = { argb: rc.solid };

  // hlavička
  const back = ws.getCell(1, 1);
  back.value = { text: "← Späť na zoznam", hyperlink: "#'Dodávatelia'!A1" };
  back.font = font({ size: 9, color: { argb: C.purple }, underline: true });
  ws.mergeCells(2, 1, 2, 3);
  const nm = ws.getCell(2, 1);
  nm.value = s.name || "Dodávateľ bez mena";
  nm.font = font({ size: 20, bold: true });
  nm.alignment = { vertical: "middle", wrapText: true };
  ws.getRow(2).height = 34;
  ws.getCell(3, 1).value = `Hodnotenie dodávateľa · ${todaySk()}`;
  ws.getCell(3, 1).font = font({ size: 10, color: { argb: C.muted } });

  // box s hodnotením (D2:E4)
  ws.mergeCells(2, 4, 3, 5);
  const big = ws.getCell(2, 4);
  big.value = sc.rating;
  big.font = font({ size: 28, bold: true, color: { argb: C.white } });
  big.fill = fill(rc.solid);
  big.alignment = { horizontal: "center", vertical: "middle" };
  ws.mergeCells(4, 4, 4, 5);
  const lbl = ws.getCell(4, 4);
  lbl.value = `${RATINGS[sc.rating].label} · ${sc.total} / 100 b.`;
  lbl.font = font({ size: 10, bold: true, color: { argb: C.white } });
  lbl.fill = fill(rc.solid);
  lbl.alignment = { horizontal: "center", vertical: "middle" };

  let r = 6;
  const section = (text: string) => {
    ws.mergeCells(r, 1, r, 5);
    const c = ws.getCell(r, 1);
    c.value = text;
    c.font = font({ size: 12, bold: true, color: { argb: C.head } });
    c.border = { bottom: thin(C.purple) };
    ws.getRow(r).height = 20;
    r++;
  };
  const kv = (k: string, v: string | number | null, fmt?: string) => {
    ws.getCell(r, 1).value = k;
    ws.getCell(r, 1).font = font({ color: { argb: C.muted } });
    const c = ws.getCell(r, 2);
    if (v !== null && v !== "") c.value = v; else c.value = "—";
    if (fmt && typeof v === "number") c.numFmt = fmt;
    c.font = font({ bold: true });
    c.alignment = { horizontal: "left" };
    r++;
  };

  section("Základné údaje");
  kv("Skupina", [s.groupShort, s.group].filter(Boolean).join(" · "));
  kv("Obrat", n(s.turnover), MONEY);
  kv("Počet objednávok", n(s.orders), INT);
  kv("PPM hodnota", n(s.ppm), INT);
  kv("Preprava načas", n(s.onTimePct) === null ? null : n(s.onTimePct)! / 100, PCT);
  r++;

  // kritériá
  section("Hodnotené kritériá");
  ["Kritérium", "Hodnota", "Body", "Max.", "Plnenie"].forEach((t, i) => headCell(ws.getCell(r, i + 1), t));
  r++;
  const detail: Record<string, string> = {
    quality: n(s.ppm) === null ? "nezadané" : `${n(s.ppm)!.toLocaleString("sk-SK")} PPM`,
    complaints: complaintCount(s) === 0 ? "bez reklamácií" : `${SEVERITIES.map(x => `${x.short}: ${n(s[x.key]) ?? 0}`).join(" · ")}${n(s.orders) ? ` (z ${n(s.orders)} obj.)` : ""}`,
    delivery: n(s.onTimePct) === null ? "nezadané" : `${n(s.onTimePct)!.toLocaleString("sk-SK")} % načas`,
    certs: CERTS.filter(c => s.certs.includes(c.id)).map(c => c.label).join(", ") || "žiadna",
  };
  SCORE_PARTS.forEach((p, i) => {
    const v = sc[p.key];
    const vals: (string | number)[] = [p.label, detail[p.key], v, p.max, v / p.max];
    vals.forEach((val, ci) => {
      const c = ws.getCell(r, ci + 1);
      c.value = val;
      c.border = box();
      c.fill = fill(i % 2 ? C.zebra : C.white);
      c.font = font({ bold: ci === 0 || ci === 2 });
      c.alignment = { vertical: "middle", horizontal: ci <= 1 ? "left" : "center", wrapText: ci === 1 };
    });
    const pc = ws.getCell(r, 5);
    pc.numFmt = "0%";
    pc.font = font({ bold: true, color: { argb: v / p.max >= 0.8 ? RATING_C.A.fg : v / p.max >= 0.5 ? RATING_C.B.fg : RATING_C.C.fg } });
    ws.getRow(r).height = 22;
    r++;
  });
  ["Spolu", "", sc.total, 100, sc.total / 100].forEach((val, ci) => {
    const c = ws.getCell(r, ci + 1);
    if (val !== "") c.value = val;
    c.font = font({ bold: true });
    c.fill = fill(C.soft);
    c.border = box();
    c.alignment = { horizontal: ci <= 1 ? "left" : "center" };
    if (ci === 4) c.numFmt = "0%";
  });
  r += 2;

  // certifikácia a dokumentácia vedľa seba nie je vhodné pre tlač úzkych stĺpcov — pod sebou
  section("Certifikácia");
  CERTS.forEach(c => {
    const on = s.certs.includes(c.id);
    ws.getCell(r, 1).value = c.label;
    ws.getCell(r, 1).font = font({ bold: on, color: { argb: on ? C.ink : C.muted } });
    checkCell(ws.getCell(r, 2), on);
    ws.getCell(r, 2).alignment = { horizontal: "left" };
    ws.getCell(r, 2).value = on ? "✓  certifikovaný" : "✗  bez certifikátu";
    ws.getCell(r, 2).font = font({ size: 10, bold: on, color: { argb: on ? C.green : C.muted } });
    r++;
  });
  r++;
  section("Dokumentácia");
  DOCS.forEach(d => {
    const on = s.docs.includes(d.id);
    ws.getCell(r, 1).value = d.label;
    ws.getCell(r, 1).font = font({ bold: on, color: { argb: on ? C.ink : C.muted } });
    ws.getCell(r, 2).value = on ? "✓  dodané" : "✗  chýba";
    ws.getCell(r, 2).font = font({ size: 10, bold: true, color: { argb: on ? C.green : RATING_C.C.fg } });
    r++;
  });
  r++;

  if (s.note.trim()) {
    section("Poznámka");
    ws.mergeCells(r, 1, r + 1, 5);
    const c = ws.getCell(r, 1);
    c.value = s.note.trim();
    c.font = font();
    c.alignment = { wrapText: true, vertical: "top" };
    ws.getRow(r).height = 20;
    r += 3;
  }

  // podpisy
  r += 1;
  const sig = [["Vypracoval", author], ["Dátum", todaySk()], ["Podpis", ""]];
  sig.forEach(([k, v], i) => {
    const col = i === 0 ? 1 : i === 1 ? 2 : 4;
    const vc = ws.getCell(r, col);
    vc.value = v;
    vc.font = font();
    vc.border = { bottom: thin(C.muted) };
    if (i === 2) { ws.mergeCells(r, 4, r, 5); }
    const kc = ws.getCell(r + 1, col);
    kc.value = k;
    kc.font = font({ size: 9, color: { argb: C.muted } });
  });

  printSetup(ws, false);
}

// ═════════════ export ═════════════
export async function exportSuppliersExcel(list: Supplier[], author = "") {
  const wb = new ExcelJS.Workbook();
  wb.creator = author || "Ticklydo";
  wb.created = new Date();

  const used = new Set(["dodávatelia", "súhrn"]);
  const names = new Map(list.map(s => [s.id, sheetName(s.name, used)]));

  buildTableSheet(wb, list, names, author);
  buildSummarySheet(wb, list, author);
  list.forEach(s => buildSupplierSheet(wb, s, names.get(s.id)!, author));

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `hodnotenie-dodavatelov-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
