// Export uhlíkovej stopy do Excelu (.xlsx).
// – aktuálny výpočet: jeden hárok „Výpočet“
// – všetky uložené výpočty: hárok „Prehľad“ + jeden hárok pre každý výpočet
import { CarbonForm, CAR_KG_PER_KM, GRIDS, TRANSPORTS, computeCarbon, num } from "./carbon";
import { C, ExcelJS, INT, box, downloadWorkbook, fill, font, headCell, printSetup, sheetName, thin, title, todaySk } from "./excelBase";
import { fileSafe } from "./pdfBase";

// farby častí (rovnaké ako v kalkulačke)
const PART = {
  material: { label: "Materiál", hint: "výroba vstupných surovín", argb: "FF257DE0", bg: "FFE3EFFC" },
  production: { label: "Výroba", hint: "elektrina na všetky procesy", argb: "FFF47230", bg: "FFFDEBDF" },
  transport: { label: "Doprava", hint: "preprava hotového dielu", argb: "FF00B894", bg: "FFDDF6F0" },
} as const;

const KG = '#,##0.000 "kg"';
const KG_CO2 = '#,##0.000 "kg CO2e"';
const SHARE = "0%";
const FOOTER = "Uhlíková stopa dielu";

export type SavedCarbon = { name: string; savedAt: number; form: CarbonForm };

function buildCalcSheet(wb: ExcelJS.Workbook, name: string, f: CarbonForm, author: string, savedAt?: number, backLink = false) {
  const r = computeCarbon(f);
  const ws = wb.addWorksheet(name, { properties: { tabColor: { argb: C.purple } } });
  ws.columns = [{ width: 6 }, { width: 38 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 10 }];
  const LAST = 6;

  title(ws, f.name || "Diel bez názvu",
    ["Uhlíková stopa dielu", savedAt ? `Uložené: ${new Date(savedAt).toLocaleDateString("sk-SK")}` : `Vytvorené: ${todaySk()}`, author && `Vypracoval: ${author}`].filter(Boolean).join("   ·   "),
    LAST);
  if (backLink) {
    const b = ws.getCell(3, 1);
    b.value = { text: "← Späť na prehľad", hyperlink: "#'Prehľad'!A1" };
    b.font = font({ size: 9, color: { argb: C.purple }, underline: true });
  }

  let row = 4;
  const section = (text: string) => {
    row += 1;
    ws.mergeCells(row, 1, row, LAST);
    const c = ws.getCell(row, 1);
    c.value = text;
    c.font = font({ size: 13, bold: true, color: { argb: C.head } });
    c.border = { bottom: thin(C.purple) };
    ws.getRow(row).height = 22;
    row += 1;
  };
  const kv = (k: string, v: string | number, fmt?: string, strong = false) => {
    ws.mergeCells(row, 1, row, 2);
    const kc = ws.getCell(row, 1);
    kc.value = k;
    kc.font = font({ color: { argb: C.muted } });
    ws.mergeCells(row, 3, row, 4);
    const vc = ws.getCell(row, 3);
    vc.value = v;
    if (fmt) vc.numFmt = fmt;
    vc.font = font({ bold: true, size: strong ? 14 : 11, color: { argb: strong ? C.purple : C.ink } });
    vc.alignment = { horizontal: "left" };
    row += 1;
  };

  // výsledok
  section("Výsledok");
  kv("Uhlíková stopa na 1 kus", r.perPiece, KG_CO2, true);
  if (r.quantity > 1) kv(`Uhlíková stopa za ${r.quantity.toLocaleString("sk-SK")} ks`, r.batch, KG_CO2, true);
  kv("Hmotnosť hotového dielu", r.finishedMassKg, KG);
  kv("Vstupné materiály", r.inputMassKg, KG);
  if (r.inputMassKg > r.finishedMassKg) kv("Odpad materiálu", r.inputMassKg - r.finishedMassKg, KG);
  kv("Počet kusov", r.quantity, INT);
  const grid = GRIDS.find(g => g.id === f.grid);
  kv("Elektrina", `${grid?.label ?? "vlastný faktor"} · ${num(f.gridFactor).toLocaleString("sk-SK")} kg CO2e/kWh`);
  kv("Prirovnanie", `≈ ${Math.round(r.batch / CAR_KG_PER_KM).toLocaleString("sk-SK")} km jazdy osobným autom`);

  // tabuľka so záhlavím, riadkami a súčtom
  const table = (heads: string[], rows: (string | number | null)[][], fmts: (string | undefined)[], totals?: (string | number | null)[], colorKey?: keyof typeof PART) => {
    heads.forEach((h, i) => headCell(ws.getCell(row, i + 1), h));
    ws.getRow(row).height = 20;
    row += 1;
    rows.forEach((vals, ri) => {
      vals.forEach((v, ci) => {
        const c = ws.getCell(row, ci + 1);
        if (v !== null && v !== "") c.value = v;
        if (fmts[ci] && typeof v === "number") c.numFmt = fmts[ci]!;
        c.font = font({ bold: ci === 1 });
        c.border = box();
        c.fill = fill(ri % 2 ? C.zebra : C.white);
        c.alignment = { vertical: "middle", horizontal: ci <= 1 ? "left" : "right", wrapText: ci === 1 };
      });
      if (colorKey) ws.getCell(row, 1).border = { ...box(), left: { style: "thick", color: { argb: PART[colorKey].argb } } };
      row += 1;
    });
    if (totals) {
      totals.forEach((v, ci) => {
        const c = ws.getCell(row, ci + 1);
        if (v !== null && v !== "") c.value = v;
        if (fmts[ci] && typeof v === "number") c.numFmt = fmts[ci]!;
        c.font = font({ bold: true });
        c.fill = fill(C.soft);
        c.border = box();
        c.alignment = { horizontal: ci <= 1 ? "left" : "right" };
      });
      row += 1;
    }
  };

  // rozpis
  section("Rozpis emisií na 1 kus");
  table(["", "Časť", "Emisie", "", "", "Podiel"],
    (Object.keys(PART) as (keyof typeof PART)[]).map(k => [null, `${PART[k].label} – ${PART[k].hint}`, r[k], null, null, r.perPiece ? r[k] / r.perPiece : 0]),
    [undefined, undefined, KG_CO2, undefined, undefined, SHARE],
    [null, "Spolu", r.perPiece, null, null, 1]);
  // farebné označenie častí
  (Object.keys(PART) as (keyof typeof PART)[]).forEach((k, i) => {
    const c = ws.getCell(row - 4 + i, 1);
    c.fill = fill(PART[k].argb);
  });

  // materiály
  section("Vstupné materiály");
  table(["#", "Materiál", "Hmotnosť", "Faktor (kg CO2e/kg)", "Emisie", "Podiel"],
    f.materials.map((m, i) => [`${i + 1}.`, m.name.trim() || `Materiál ${i + 1}`, num(m.massKg), num(m.factor), r.materialRows[i] ?? 0, r.perPiece ? (r.materialRows[i] ?? 0) / r.perPiece : 0]),
    [undefined, undefined, KG, "0.00", KG_CO2, SHARE],
    [null, "Spolu", r.inputMassKg, null, r.material, r.perPiece ? r.material / r.perPiece : 0], "material");

  // výroba
  if (f.processes.length) {
    section("Výroba");
    table(["#", "Proces", "kWh / kg", "kWh na kus", "Emisie", "Podiel"],
      f.processes.map((p, i) => [`${i + 1}.`, p.name.trim() || `Proces ${i + 1}`, num(p.energyPerKg), num(p.energyPerKg) * r.finishedMassKg, r.processRows[i] ?? 0, r.perPiece ? (r.processRows[i] ?? 0) / r.perPiece : 0]),
      [undefined, undefined, "0.00", '#,##0.000 "kWh"', KG_CO2, SHARE],
      [null, "Spolu", null, f.processes.reduce((a, p) => a + num(p.energyPerKg), 0) * r.finishedMassKg, r.production, r.perPiece ? r.production / r.perPiece : 0], "production");
  }

  // doprava
  const legs = f.legs.filter(l => num(l.km) > 0);
  if (legs.length) {
    section("Doprava hotového dielu");
    table(["#", "Spôsob", "Vzdialenosť", "Faktor (kg CO2e/tkm)", "Emisie", "Podiel"],
      legs.map((l, i) => {
        const t = TRANSPORTS.find(x => x.id === l.mode);
        const e = (r.finishedMassKg / 1000) * num(l.km) * (t?.value ?? 0);
        return [`${i + 1}.`, t?.label ?? l.mode, num(l.km), t?.value ?? 0, e, r.perPiece ? e / r.perPiece : 0];
      }),
      [undefined, undefined, '#,##0 "km"', "0.000", KG_CO2, SHARE],
      [null, "Spolu", legs.reduce((a, l) => a + num(l.km), 0), null, r.transport, r.perPiece ? r.transport / r.perPiece : 0], "transport");
  }

  // metodika
  row += 1;
  ws.mergeCells(row, 1, row + 2, LAST);
  const m = ws.getCell(row, 1);
  m.value = "Orientačný výpočet „od ťažby po bránu továrne“ plus doprava hotového dielu. Materiál = nakúpená hmotnosť × emisný faktor; " +
    "výroba = hmotnosť hotového dielu × spotreba elektriny procesov × faktor elektriny; doprava = hmotnosť hotového dielu (t) × km × faktor dopravy. " +
    "Predvolené faktory sú zaokrúhlené priemery (ICE databáza, PlasticsEurope, EEA/Ember, DEFRA/GLEC). Nejde o certifikovaný výpočet podľa ISO 14067 ani EPD.";
  m.font = font({ size: 9, color: { argb: C.muted } });
  m.alignment = { wrapText: true, vertical: "top" };
  row += 4;

  // podpisy
  [["Vypracoval", author, 2], ["Dátum", todaySk(), 3], ["Podpis", "", 5]].forEach(([k, v, col]) => {
    const vc = ws.getCell(row, col as number);
    vc.value = v as string;
    vc.font = font();
    vc.border = { bottom: thin(C.muted) };
    const kc = ws.getCell(row + 1, col as number);
    kc.value = k as string;
    kc.font = font({ size: 9, color: { argb: C.muted } });
  });

  printSetup(ws, false, undefined, FOOTER);
  ws.pageSetup.fitToHeight = 0;
}

// aktuálny výpočet
export async function exportCarbonExcel(form: CarbonForm, author = "", savedAt?: number) {
  const wb = new ExcelJS.Workbook();
  wb.creator = author || "Ticklydo";
  buildCalcSheet(wb, "Výpočet", form, author, savedAt);
  await downloadWorkbook(wb, `uhlikova-stopa-${fileSafe(form.name, "diel")}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// všetky uložené výpočty: prehľad + hárok pre každý
export async function exportCarbonListExcel(list: SavedCarbon[], author = "") {
  const wb = new ExcelJS.Workbook();
  wb.creator = author || "Ticklydo";
  const ws = wb.addWorksheet("Prehľad", { properties: { tabColor: { argb: C.purple } } });
  const heads = ["Diel", "Uložené", "Na 1 kus", "Kusov", "Za sériu", "Materiál", "Výroba", "Doprava", "Hotový diel", "Vstupné materiály"];
  ws.columns = [{ width: 34 }, { width: 12 }, { width: 16 }, { width: 9 }, { width: 18 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 16 }];
  title(ws, "Uhlíková stopa dielov", [`Vytvorené: ${todaySk()}`, author && `Vypracoval: ${author}`, `Počet výpočtov: ${list.length}`].filter(Boolean).join("   ·   "), heads.length);
  const H = 4;
  heads.forEach((h, i) => headCell(ws.getCell(H, i + 1), h));
  ws.getRow(H).height = 22;

  const used = new Set(["prehľad"]);
  list.forEach((s, i) => {
    const r = computeCarbon(s.form);
    const sheet = sheetName(s.name || s.form.name || `Výpočet ${i + 1}`, used);
    const row = H + 1 + i;
    const vals: (string | number | Date | ExcelJS.CellHyperlinkValue)[] = [
      { text: s.name || s.form.name || `Výpočet ${i + 1}`, hyperlink: `#'${sheet}'!A1` },
      new Date(s.savedAt), r.perPiece, r.quantity, r.batch, r.material, r.production, r.transport, r.finishedMassKg, r.inputMassKg,
    ];
    const fmts = [undefined, "d. m. yyyy", KG_CO2, INT, KG_CO2, KG_CO2, KG_CO2, KG_CO2, KG, KG];
    vals.forEach((v, ci) => {
      const c = ws.getCell(row, ci + 1);
      c.value = v;
      if (fmts[ci]) c.numFmt = fmts[ci]!;
      c.font = font({ bold: ci === 0 || ci === 2 });
      c.fill = fill(i % 2 ? C.zebra : C.white);
      c.border = box();
      c.alignment = { vertical: "middle", horizontal: ci === 0 ? "left" : "right" };
    });
    // farebné pruhy pre časti
    ws.getCell(row, 6).border = { ...box(), left: { style: "thick", color: { argb: PART.material.argb } } };
    ws.getCell(row, 7).border = { ...box(), left: { style: "thick", color: { argb: PART.production.argb } } };
    ws.getCell(row, 8).border = { ...box(), left: { style: "thick", color: { argb: PART.transport.argb } } };
    ws.getRow(row).height = 20;
    buildCalcSheet(wb, sheet, s.form, author, s.savedAt, true);
  });
  if (list.length) {
    ws.autoFilter = { from: { row: H, column: 1 }, to: { row: H + list.length, column: heads.length } };
    const tr = H + list.length + 1;
    ws.getCell(tr, 1).value = "Spolu (série)";
    [5, 6, 7, 8].forEach(col => {
      const letter = ws.getColumn(col).letter;
      const c = ws.getCell(tr, col);
      // séria = na kus × kusov; časti sú na kus, preto sa sčítava len stĺpec „Za sériu“
      if (col === 5) { c.value = { formula: `SUM(${letter}${H + 1}:${letter}${H + list.length})` }; c.numFmt = KG_CO2; }
    });
    for (let col = 1; col <= heads.length; col++) {
      const c = ws.getCell(tr, col);
      c.font = font({ bold: true });
      c.fill = fill(C.soft);
      c.border = box();
    }
  }
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: H, topLeftCell: `B${H + 1}`, activeCell: `B${H + 1}` }];
  printSetup(ws, true, `${H}:${H}`, FOOTER);

  await downloadWorkbook(wb, `uhlikova-stopa-prehlad-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
