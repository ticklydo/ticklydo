// Spoločný základ pre Excel exporty (ExcelJS): farby, štýly, nastavenie tlače, stiahnutie súboru.
// Knižnica sa načíta spolu so stránkou (nie až po kliknutí), aby export fungoval aj po novom nasadení appky.
import ExcelJS from "exceljs";
import { Lang, dateShort, tr } from "./toolsI18n";

export { ExcelJS };

// ── farby (ARGB) ──
export const C = {
  purple: "FF7C3AED", head: "FF4C1D95", group: "FF6D28D9", white: "FFFFFFFF",
  ink: "FF111827", muted: "FF6B7280", line: "FFE5E7EB", zebra: "FFF9FAFB", soft: "FFF3F4F6",
  green: "FF16A34A", greenBg: "FFDCFCE7", gray: "FFD1D5DB",
};

export const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
export const thin = (argb = C.line): Partial<ExcelJS.Border> => ({ style: "thin", color: { argb } });
export const box = (argb = C.line): Partial<ExcelJS.Borders> => ({ top: thin(argb), bottom: thin(argb), left: thin(argb), right: thin(argb) });
export const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: "Calibri", size: 11, color: { argb: C.ink }, ...o });

export const MONEY = '#,##0 "€"';
export const INT = "#,##0";
export const PCT = "0.0%";

export const todaySk = (lang: Lang = "sk") => dateShort(lang);

export function printSetup(ws: ExcelJS.Worksheet, landscape: boolean, titleRows?: string, footerTitle = "Ticklydo", lang: Lang = "sk") {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: landscape ? "landscape" : "portrait",
    fitToPage: true, fitToWidth: 1, fitToHeight: landscape ? 0 : 1,
    horizontalCentered: true,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.3 },
    ...(titleRows ? { printTitlesRow: titleRows } : {}),
  };
  ws.headerFooter = {
    oddFooter: `&L&8${footerTitle} · Ticklydo&C&8${tr(lang).common.excelPage}&R&8&D`,
  };
}

// názov hárku: max. 31 znakov, bez zakázaných znakov, jedinečný
export function sheetName(name: string, used: Set<string>, fallback = "Dodávateľ"): string {
  const base = (name.replace(/[\[\]:*?/\\']/g, " ").replace(/\s+/g, " ").trim() || fallback).slice(0, 28);
  let out = base, i = 2;
  while (used.has(out.toLowerCase())) out = `${base.slice(0, 26)} ${i++}`;
  used.add(out.toLowerCase());
  return out;
}

export function title(ws: ExcelJS.Worksheet, text: string, sub: string, lastCol: number) {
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

export function headCell(cell: ExcelJS.Cell, text: string, bg = C.head) {
  cell.value = text;
  cell.font = font({ bold: true, size: 10, color: { argb: C.white } });
  cell.fill = fill(bg);
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  cell.border = box(C.white);
}


export async function downloadWorkbook(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
