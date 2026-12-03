// Spoločný základ pre PDF exporty (hodnotenie dodávateľov, uhlíková stopa).
// Písmo Geist (public/fonts, licencia SIL OFL) sa vkladá do PDF kvôli slovenskej diakritike.
// jsPDF sa načíta spolu so stránkou (nie až po kliknutí) — inak po novom nasadení aplikácie
// mohla otvorená stránka hľadať súbor knižnice, ktorý už na serveri nie je.
import { jsPDF } from "jspdf";
import { Lang, dateLong, dateShort, tr } from "./toolsI18n";

export type JsPDF = jsPDF;
export type RGB = [number, number, number];

export const INK: RGB = [17, 24, 39];
export const MUTED: RGB = [107, 114, 128];
export const LINE: RGB = [229, 231, 235];
export const SOFT: RGB = [246, 247, 249];
export const ACCENT: RGB = [147, 51, 234];

let fontCache: { regular: string; bold: string } | null = null;

async function toBase64(url: string): Promise<string> {
  const buf = await (await fetch(url)).arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function newPdf(): Promise<JsPDF> {
  if (!fontCache) {
    const [regular, bold] = await Promise.all([toBase64("/fonts/Geist-Regular.ttf"), toBase64("/fonts/Geist-Bold.ttf")]);
    fontCache = { regular, bold };
  }
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.addFileToVFS("Geist-Regular.ttf", fontCache.regular);
  pdf.addFont("Geist-Regular.ttf", "Geist", "normal");
  pdf.addFileToVFS("Geist-Bold.ttf", fontCache.bold);
  pdf.addFont("Geist-Bold.ttf", "Geist", "bold");
  pdf.setFont("Geist", "normal");
  return pdf;
}

export const dateSk = (d = new Date(), lang: Lang = "sk") => dateLong(lang, d);

// názov súboru bez diakritiky a zvláštnych znakov
export const fileSafe = (t: string, fallback = "export") =>
  (t || fallback).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || fallback;

// riadky na podpis dole na strane
export function signatureRow(pdf: JsPDF, author: string, M = 18, lang: Lang = "sk") {
  const t = tr(lang).common;
  const W = 210, CW = W - 2 * M;
  const fy = 297 - M - 16;
  pdf.setDrawColor(...LINE); pdf.setLineWidth(0.3);
  const sw = (CW - 12) / 3;
  [t.preparedBy, t.date, t.signature].forEach((label, i) => {
    const x = M + i * (sw + 6);
    pdf.line(x, fy, x + sw, fy);
    pdf.setFont("Geist", "normal"); pdf.setFontSize(8); pdf.setTextColor(...MUTED);
    pdf.text(label, x, fy + 4);
    pdf.setTextColor(...INK); pdf.setFontSize(9.5);
    if (i === 0 && author) pdf.text(author, x, fy - 2);
    if (i === 1) pdf.text(dateShort(lang), x, fy - 2);
  });
}

// päta „Vytvorené v Ticklydo“ + číslo strany na všetkých stranách
export function footers(pdf: JsPDF, M = 18, lang: Lang = "sk") {
  const t = tr(lang).common;
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont("Geist", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...MUTED);
    pdf.text(t.createdIn, 210 - M, 297 - 8, { align: "right" });
    if (pages > 1) pdf.text(t.page(i, pages), M, 297 - 8);
  }
}
