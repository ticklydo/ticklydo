// Export hodnotenia dodávateľov do Excelu (.xlsx) cez ExcelJS.
// Zošit: „Dodávatelia“ (celá tabuľka), „Súhrn“ (prehľad) a jeden hárok pre každého dodávateľa (karta hodnotenia).
// Všetky hárky sú pripravené na tlač (A4, prispôsobené na šírku strany, opakovaná hlavička, číslo strany).
// Knižnica sa načíta spolu so stránkou (nie až po kliknutí), aby export fungoval aj po novom nasadení appky.
import { C, ExcelJS, INT, MONEY, PCT, box, downloadWorkbook, fill, font, headCell, printSetup, sheetName, thin, title, todaySk } from "./excelBase";
import {
  CERTS, DOCS, L, RATINGS, SCORE_PARTS, SEVERITIES, Supplier,
  complaintCount, n, scoreSupplier, weightedComplaints,
} from "./suppliers";
import { Dict, Lang, tr } from "./toolsI18n";

type Rating = keyof typeof RATINGS;

const RATING_C: Record<Rating, { bg: string; fg: string; solid: string }> = {
  A: { bg: "FFDCFCE7", fg: "FF15803D", solid: "FF16A34A" },
  B: { bg: "FFFEF3C7", fg: "FFB45309", solid: "FFD97706" },
  C: { bg: "FFFEE2E2", fg: "FFB91C1C", solid: "FFDC2626" },
};

function checkCell(cell: ExcelJS.Cell, on: boolean) {
  cell.value = on ? "✓" : "✗";
  cell.font = font({ bold: true, size: 12, color: { argb: on ? C.green : C.gray } });
  cell.alignment = { horizontal: "center", vertical: "middle" };
}

function ratingCell(cell: ExcelJS.Cell, r: Rating, lang: Lang) {
  cell.value = `${r} – ${L(RATINGS[r], lang)}`;
  cell.font = font({ bold: true, color: { argb: RATING_C[r].fg } });
  cell.fill = fill(RATING_C[r].bg);
  cell.alignment = { horizontal: "center", vertical: "middle" };
}

// ═════════════ Hárok „Dodávatelia“ ═════════════
type Col = {
  head: string; group?: string; width: number;
  kind: "name" | "text" | "money" | "int" | "pct" | "check" | "rating" | "points" | "note";
  get: (s: Supplier) => string | number | boolean | null;
};
const columns = (lang: Lang, t: Dict["sup"]): Col[] => [
  { head: t.name, width: 32, kind: "name", get: s => s.name },
  { head: t.turnover, width: 15, kind: "money", get: s => n(s.turnover) },
  { head: t.group, width: 20, kind: "text", get: s => s.group },
  { head: t.groupShort, width: 10, kind: "text", get: s => s.groupShort },
  { head: t.rating, width: 18, kind: "rating", get: s => scoreSupplier(s).rating },
  { head: t.points, width: 8, kind: "points", get: s => scoreSupplier(s).total },
  ...CERTS.map<Col>(c => ({ head: c.label, group: t.certification, width: 11, kind: "check", get: s => s.certs.includes(c.id) })),
  ...SEVERITIES.map<Col>(x => ({ head: L(x, lang), group: t.complaints, width: 10, kind: "int", get: s => n(s[x.key]) })),
  { head: t.onTime, width: 12, kind: "pct", get: s => { const v = n(s.onTimePct); return v === null ? null : v / 100; } },
  { head: t.orders, width: 12, kind: "int", get: s => n(s.orders) },
  { head: t.ppm, width: 11, kind: "int", get: s => n(s.ppm) },
  { head: t.note, width: 34, kind: "note", get: s => s.note },
  ...DOCS.map<Col>(d => ({ head: d.label, group: t.documentation, width: 12, kind: "check", get: s => s.docs.includes(d.id) })),
];

function buildTableSheet(wb: ExcelJS.Workbook, list: Supplier[], sheets: Map<string, string>, author: string, lang: Lang) {
  const T = tr(lang), t = T.sup;
  const COLS = columns(lang, t);
  const ws = wb.addWorksheet(t.sheetList, { properties: { tabColor: { argb: C.purple } } });
  const last = COLS.length;
  ws.columns = COLS.map(c => ({ width: c.width }));
  title(ws, t.title, [T.common.createdOn(todaySk(lang)), author && T.common.preparedByX(author), t.supplierCount(list.length)].filter(Boolean).join("   ·   "), last);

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
          cell.value = target ? { text: s.name, hyperlink: `#'${target}'!A1`, tooltip: t.openCard } : s.name;
          cell.font = font({ bold: true, color: { argb: C.ink }, underline: false });
          break;
        }
        case "text": cell.value = String(v ?? ""); break;
        case "note": cell.value = String(v ?? ""); cell.alignment = { vertical: "middle", wrapText: true }; break;
        case "money": if (v !== null) { cell.value = v as number; cell.numFmt = MONEY; } break;
        case "int": if (v !== null) { cell.value = v as number; cell.numFmt = INT; } break;
        case "pct": if (v !== null) { cell.value = v as number; cell.numFmt = PCT; } break;
        case "points": cell.value = v as number; cell.font = font({ bold: true }); cell.alignment = { horizontal: "center", vertical: "middle" }; break;
        case "rating": ratingCell(cell, v as Rating, lang); break;
        case "check": checkCell(cell, !!v); break;
      }
    });
    ws.getRow(r).height = 22;
  });
  const lastRow = H + list.length;

  // legenda
  let lr = lastRow + 2;
  ws.mergeCells(lr, 1, lr, last);
  ws.getCell(lr, 1).value = t.legendTitle;
  ws.getCell(lr, 1).font = font({ size: 10, bold: true });
  t.legend.forEach(line => {
    lr++;
    ws.mergeCells(lr, 1, lr, last);
    ws.getCell(lr, 1).value = line;
    ws.getCell(lr, 1).font = font({ size: 10, color: { argb: C.muted } });
  });

  ws.views = [{ state: "frozen", xSplit: 1, ySplit: H, topLeftCell: `B${H + 1}`, activeCell: `B${H + 1}` }];
  if (list.length) ws.autoFilter = { from: { row: H, column: 1 }, to: { row: lastRow, column: last } };
  printSetup(ws, true, `${G}:${H}`, t.title, lang);
  ws.pageSetup.printArea = `A1:${ws.getColumn(last).letter}${lr}`;
}

// ═════════════ Hárok „Súhrn“ ═════════════
function buildSummarySheet(wb: ExcelJS.Workbook, list: Supplier[], author: string, lang: Lang) {
  const T = tr(lang), t = T.sup;
  const ws = wb.addWorksheet(t.sheetSummary, { properties: { tabColor: { argb: C.group } } });
  ws.columns = [{ width: 30 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 46 }];
  title(ws, t.summaryTitle, [T.common.createdOn(todaySk(lang)), author && T.common.preparedByX(author)].filter(Boolean).join("   ·   "), 6);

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
    cols.forEach((h, i) => headCell(ws.getCell(r, i + 1), h));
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
  section(t.keyFigures);
  const avg = N ? scored.reduce((a, x) => a + x.sc.total, 0) / N : 0;
  const kpis: [string, number, string][] = [
    [t.kpiCount, N, INT],
    [t.kpiAvg, Math.round(avg * 10) / 10, "0.0"],
    [t.kpiComplaints, list.reduce((a, s) => a + complaintCount(s), 0), INT],
    [t.kpiOrders, list.reduce((a, s) => a + (n(s.orders) ?? 0), 0), INT],
  ];
  kpis.forEach(([k, v, f], i) => {
    const kc = ws.getCell(r, 1), vc = ws.getCell(r, 2);
    kc.value = k; kc.font = font({ color: { argb: C.muted } }); kc.fill = fill(i % 2 ? C.zebra : C.white); kc.border = box();
    vc.value = v; vc.numFmt = f; vc.font = font({ bold: true, size: 12 }); vc.fill = fill(i % 2 ? C.zebra : C.white); vc.border = box();
    vc.alignment = { horizontal: "center" };
    r++;
  });

  // rozdelenie podľa hodnotenia
  section(t.byRating);
  header(t.byRatingHeads);
  (Object.keys(RATINGS) as Rating[]).forEach(rt => {
    const items = scored.filter(x => x.sc.rating === rt);
    row([null, items.length, N ? items.length / N : 0, RATINGS[rt].min, rt === "A" ? 100 : rt === "B" ? 84 : 69, items.map(x => x.s.name).join(", ")], [undefined, INT, PCT, INT, INT]);
    ratingCell(ws.getCell(r - 1, 1), rt, lang);
  });

  // reklamácie podľa severity
  section(t.bySeverity);
  header(t.bySeverityHeads);
  SEVERITIES.forEach((x, i) => {
    const per = list.map(s => ({ s, v: n(s[x.key]) ?? 0 })).filter(p => p.v > 0).sort((a, b) => b.v - a.v);
    const total = per.reduce((a, p) => a + p.v, 0);
    row([L(x, lang), total, x.weight, total * x.weight, per.length, per.slice(0, 5).map(p => `${p.s.name} (${p.v})`).join(", ")], [undefined, INT, "0.0", "0.0", INT], i % 2 === 1);
  });
  const allW = list.reduce((a, s) => a + weightedComplaints(s), 0);
  row([T.common.total, list.reduce((a, s) => a + complaintCount(s), 0), null, allW, null, ""], [undefined, INT, undefined, "0.0"]);
  for (let c = 1; c <= 6; c++) { ws.getCell(r - 1, c).font = font({ bold: true }); ws.getCell(r - 1, c).fill = fill(C.soft); }

  // certifikácia
  section(t.certification);
  header(t.certHeads);
  CERTS.forEach((c, i) => {
    const has = list.filter(s => s.certs.includes(c.id));
    const not = list.filter(s => !s.certs.includes(c.id));
    row([c.label, has.length, N ? has.length / N : 0, not.length, null, not.map(s => s.name).join(", ")], [undefined, INT, PCT, INT], i % 2 === 1);
  });

  // dokumentácia
  section(t.documentation);
  header(t.docHeads);
  DOCS.forEach((d, i) => {
    const has = list.filter(s => s.docs.includes(d.id));
    const not = list.filter(s => !s.docs.includes(d.id));
    row([d.label, has.length, N ? has.length / N : 0, not.length, null, not.map(s => s.name).join(", ")], [undefined, INT, PCT, INT], i % 2 === 1);
    if (not.length) ws.getCell(r - 1, 4).font = font({ bold: true, color: { argb: RATING_C.C.fg } });
  });

  // podľa skupín
  const groups = new Map<string, typeof scored>();
  scored.forEach(x => {
    const key = [x.s.groupShort, x.s.group].filter(Boolean).join(" · ") || t.noGroup;
    groups.set(key, [...(groups.get(key) ?? []), x]);
  });
  section(t.byGroup);
  header(t.byGroupHeads);
  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], lang)).forEach(([g, items], i) => {
    const cnt = (rt: Rating) => items.filter(x => x.sc.rating === rt).length;
    row([g, items.length, items.reduce((a, x) => a + x.sc.total, 0) / items.length, `${cnt("A")} / ${cnt("B")} / ${cnt("C")}`,
      items.reduce((a, x) => a + (n(x.s.turnover) ?? 0), 0), items.map(x => x.s.name).join(", ")], [undefined, INT, "0.0", undefined, MONEY], i % 2 === 1);
  });

  // legenda
  r += 1;
  t.legend.forEach(line => {
    ws.mergeCells(r, 1, r, 6);
    const c = ws.getCell(r, 1);
    c.value = line;
    c.font = font({ size: 9, color: { argb: C.muted } });
    c.alignment = { wrapText: true, vertical: "top" };
    ws.getRow(r).height = 28;
    r++;
  });

  printSetup(ws, false, undefined, t.title, lang);
  ws.pageSetup.fitToHeight = 0;
}

// ═════════════ Karta dodávateľa ═════════════
function buildSupplierSheet(wb: ExcelJS.Workbook, s: Supplier, name: string, author: string, lang: Lang) {
  const T = tr(lang), t = T.sup;
  const ws = wb.addWorksheet(name);
  const sc = scoreSupplier(s);
  const rc = RATING_C[sc.rating];
  ws.columns = [{ width: 24 }, { width: 34 }, { width: 12 }, { width: 10 }, { width: 14 }];
  ws.properties.tabColor = { argb: rc.solid };

  // hlavička
  const back = ws.getCell(1, 1);
  back.value = { text: t.backToList, hyperlink: `#'${t.sheetList}'!A1` };
  back.font = font({ size: 9, color: { argb: C.purple }, underline: true });
  ws.mergeCells(2, 1, 2, 3);
  const nm = ws.getCell(2, 1);
  nm.value = s.name || t.unnamed;
  nm.font = font({ size: 20, bold: true });
  nm.alignment = { vertical: "middle", wrapText: true };
  ws.getRow(2).height = 34;
  ws.getCell(3, 1).value = t.cardSub(todaySk(lang));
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
  lbl.value = t.cardBadge(L(RATINGS[sc.rating], lang), sc.total);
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

  section(t.basics);
  kv(t.group, [s.groupShort, s.group].filter(Boolean).join(" · "));
  kv(t.turnover, n(s.turnover), MONEY);
  kv(t.orders, n(s.orders), INT);
  kv(t.ppm, n(s.ppm), INT);
  kv(t.onTime, n(s.onTimePct) === null ? null : n(s.onTimePct)! / 100, PCT);
  r++;

  // kritériá
  section(t.criteria);
  t.critHeads.forEach((h, i) => headCell(ws.getCell(r, i + 1), h));
  r++;
  const detail: Record<string, string> = {
    quality: n(s.ppm) === null ? t.notEntered : `${n(s.ppm)!.toLocaleString(T.locale)} PPM`,
    complaints: complaintCount(s) === 0 ? t.noComplaints : `${SEVERITIES.map(x => `${x.short}: ${n(s[x.key]) ?? 0}`).join(" · ")}${n(s.orders) ? ` ${t.ofOrdersShort(n(s.orders)!.toLocaleString(T.locale))}` : ""}`,
    delivery: n(s.onTimePct) === null ? t.notEntered : t.onTimeShort(n(s.onTimePct)!.toLocaleString(T.locale)),
    certs: CERTS.filter(c => s.certs.includes(c.id)).map(c => c.label).join(", ") || t.noneCert,
  };
  SCORE_PARTS.forEach((p, i) => {
    const v = sc[p.key];
    const vals: (string | number)[] = [L(p, lang), detail[p.key], v, p.max, v / p.max];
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
  [T.common.total, "", sc.total, 100, sc.total / 100].forEach((val, ci) => {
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
  section(t.certification);
  CERTS.forEach(c => {
    const on = s.certs.includes(c.id);
    ws.getCell(r, 1).value = c.label;
    ws.getCell(r, 1).font = font({ bold: on, color: { argb: on ? C.ink : C.muted } });
    checkCell(ws.getCell(r, 2), on);
    ws.getCell(r, 2).alignment = { horizontal: "left" };
    ws.getCell(r, 2).value = on ? t.certifiedX : t.notCertifiedX;
    ws.getCell(r, 2).font = font({ size: 10, bold: on, color: { argb: on ? C.green : C.muted } });
    r++;
  });
  r++;
  section(t.documentation);
  DOCS.forEach(d => {
    const on = s.docs.includes(d.id);
    ws.getCell(r, 1).value = d.label;
    ws.getCell(r, 1).font = font({ bold: on, color: { argb: on ? C.ink : C.muted } });
    ws.getCell(r, 2).value = on ? t.providedX : t.missingX;
    ws.getCell(r, 2).font = font({ size: 10, bold: true, color: { argb: on ? C.green : RATING_C.C.fg } });
    r++;
  });
  r++;

  if (s.note.trim()) {
    section(t.note);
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
  const sig = [[T.common.preparedBy, author], [T.common.date, todaySk(lang)], [T.common.signature, ""]];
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

  printSetup(ws, false, undefined, t.title, lang);
}

// ═════════════ export ═════════════
export async function exportSuppliersExcel(list: Supplier[], author = "", lang: Lang = "sk") {
  const t = tr(lang).sup;
  const wb = new ExcelJS.Workbook();
  wb.creator = author || "Ticklydo";
  wb.created = new Date();

  const used = new Set([t.sheetList.toLowerCase(), t.sheetSummary.toLowerCase()]);
  const names = new Map(list.map(s => [s.id, sheetName(s.name, used, t.sheetFallback)]));

  buildTableSheet(wb, list, names, author, lang);
  buildSummarySheet(wb, list, author, lang);
  list.forEach(s => buildSupplierSheet(wb, s, names.get(s.id)!, author, lang));

  await downloadWorkbook(wb, `${t.fileAll}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
