// PDF „Hodnotenie dodávateľa“ — jedna strana A4 na dodávateľa.
// Písmo Geist (public/fonts, licencia SIL OFL) sa vkladá do PDF kvôli slovenskej diakritike.

// jsPDF sa načíta spolu so stránkou (nie až po kliknutí) — inak po novom nasadení aplikácie
// mohla otvorená stránka hľadať súbor knižnice, ktorý už na serveri nie je.
import { jsPDF } from "jspdf";
import {
  CERTS, DOCS, RATINGS, SCORE_PARTS, SEVERITIES, Supplier,
  complaintCount, fmtMoney, fmtNum, n, scoreSupplier,
} from "./suppliers";

type JsPDF = jsPDF;

const RATING_RGB: Record<string, [number, number, number]> = {
  A: [22, 163, 74], B: [217, 119, 6], C: [220, 38, 38],
};
const INK: [number, number, number] = [17, 24, 39];
const MUTED: [number, number, number] = [107, 114, 128];
const LINE: [number, number, number] = [229, 231, 235];
const SOFT: [number, number, number] = [246, 247, 249];
const ACCENT: [number, number, number] = [147, 51, 234];

let fontCache: { regular: string; bold: string } | null = null;

async function toBase64(url: string): Promise<string> {
  const buf = await (await fetch(url)).arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function newDoc(): Promise<JsPDF> {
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

const dateSk = (d = new Date()) => d.toLocaleDateString("sk-SK", { day: "numeric", month: "long", year: "numeric" });

function detail(s: Supplier, key: (typeof SCORE_PARTS)[number]["key"]): string {
  switch (key) {
    case "quality": return n(s.ppm) === null ? "nezadané" : `${fmtNum(s.ppm)} PPM`;
    case "complaints": {
      const total = complaintCount(s);
      if (total === 0) return "bez reklamácií";
      const bySev = SEVERITIES.map(x => `${x.short}: ${n(s[x.key]) ?? 0}`).join(" · ");
      return n(s.orders) ? `${bySev} (${total} z ${fmtNum(s.orders)} obj.)` : bySev;
    }
    case "delivery": return n(s.onTimePct) === null ? "nezadané" : `${fmtNum(s.onTimePct, 1)} % dodávok načas`;
    case "certs": {
      const has = CERTS.filter(c => s.certs.includes(c.id)).map(c => c.label);
      return has.length ? has.join(", ") : "žiadna";
    }
  }
}

function drawSupplierPage(pdf: JsPDF, s: Supplier, author: string) {
  const W = 210, M = 18, CW = W - 2 * M;
  const sc = scoreSupplier(s);
  const rc = RATING_RGB[sc.rating];
  let y = M;

  // hlavička
  pdf.setFillColor(...ACCENT);
  pdf.rect(0, 0, W, 3, "F");
  pdf.setFont("Geist", "bold"); pdf.setFontSize(9); pdf.setTextColor(...MUTED);
  pdf.text("HODNOTENIE DODÁVATEĽA", M, y + 4);
  pdf.setFont("Geist", "normal");
  pdf.text(dateSk(), W - M, y + 4, { align: "right" });
  y += 14;

  // meno a základné údaje
  pdf.setFont("Geist", "bold"); pdf.setFontSize(22); pdf.setTextColor(...INK);
  const nameLines = pdf.splitTextToSize(s.name || "Dodávateľ bez mena", CW - 50);
  pdf.text(nameLines, M, y + 6);
  y += 6 + (nameLines.length - 1) * 8;

  // hodnotenie vpravo hore
  const boxX = W - M - 42, boxY = M + 12;
  pdf.setFillColor(...rc);
  pdf.roundedRect(boxX, boxY, 42, 34, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("Geist", "bold"); pdf.setFontSize(30);
  pdf.text(sc.rating, boxX + 21, boxY + 15, { align: "center" });
  pdf.setFontSize(9);
  pdf.text(RATINGS[sc.rating].label.toUpperCase(), boxX + 21, boxY + 22, { align: "center" });
  pdf.setFont("Geist", "normal"); pdf.setFontSize(9);
  pdf.text(`${sc.total} / 100 bodov`, boxX + 21, boxY + 28.5, { align: "center" });

  y += 9;
  const info: [string, string][] = [
    ["Skupina", [s.groupShort, s.group].filter(Boolean).join(" · ") || "—"],
    ["Obrat", fmtMoney(s.turnover)],
    ["Počet objednávok", fmtNum(s.orders)],
  ];
  pdf.setFontSize(10);
  info.forEach(([k, v]) => {
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED); pdf.text(k, M, y);
    pdf.setFont("Geist", "bold"); pdf.setTextColor(...INK); pdf.text(v, M + 36, y);
    y += 6.5;
  });
  y = Math.max(y, boxY + 34) + 10;

  // tabuľka kritérií
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
  pdf.text("Hodnotené kritériá", M, y);
  y += 5;
  const cols = { crit: M + 3, val: M + 46, bar: M + 118, pts: W - M - 3 };
  pdf.setFillColor(...SOFT);
  pdf.rect(M, y, CW, 8, "F");
  pdf.setFont("Geist", "bold"); pdf.setFontSize(8); pdf.setTextColor(...MUTED);
  pdf.text("KRITÉRIUM", cols.crit, y + 5.3);
  pdf.text("HODNOTA", cols.val, y + 5.3);
  pdf.text("PLNENIE", cols.bar, y + 5.3);
  pdf.text("BODY", cols.pts, y + 5.3, { align: "right" });
  y += 8;

  SCORE_PARTS.forEach(p => {
    const v = sc[p.key];
    const rowH = 12;
    pdf.setDrawColor(...LINE); pdf.setLineWidth(0.2);
    pdf.line(M, y + rowH, W - M, y + rowH);
    pdf.setFont("Geist", "bold"); pdf.setFontSize(10); pdf.setTextColor(...INK);
    pdf.text(p.label, cols.crit, y + 7.5);
    pdf.setFont("Geist", "normal"); pdf.setFontSize(9); pdf.setTextColor(...INK);
    const val = pdf.splitTextToSize(detail(s, p.key), cols.bar - cols.val - 4);
    pdf.text(val, cols.val, y + (val.length > 1 ? 5.5 : 7.5));
    // pruh plnenia
    const bw = 34, bx = cols.bar, by = y + 5.2;
    pdf.setFillColor(...LINE); pdf.roundedRect(bx, by, bw, 3, 1.5, 1.5, "F");
    if (v > 0) { pdf.setFillColor(...rc); pdf.roundedRect(bx, by, Math.max(3, (bw * v) / p.max), 3, 1.5, 1.5, "F"); }
    pdf.setFont("Geist", "bold"); pdf.setFontSize(10);
    pdf.text(`${v} / ${p.max}`, cols.pts, y + 7.5, { align: "right" });
    y += rowH;
  });
  // súčet
  pdf.setFillColor(...SOFT);
  pdf.rect(M, y, CW, 11, "F");
  pdf.setFont("Geist", "bold"); pdf.setFontSize(11); pdf.setTextColor(...INK);
  pdf.text("Spolu", cols.crit, y + 7.3);
  pdf.text(`${sc.total} / 100`, cols.pts, y + 7.3, { align: "right" });
  y += 20;

  // certifikácie
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12);
  pdf.text("Certifikácia", M, y);
  y += 6;
  const cw = (CW - 9) / 4;
  CERTS.forEach((c, i) => {
    const on = s.certs.includes(c.id);
    const x = M + i * (cw + 3);
    pdf.setDrawColor(...(on ? RATING_RGB.A : LINE)); pdf.setLineWidth(0.4);
    pdf.setFillColor(...(on ? ([236, 253, 243] as [number, number, number]) : SOFT));
    pdf.roundedRect(x, y, cw, 14, 2, 2, "FD");
    // značka áno / nie
    const cx = x + 6, cy = y + 7;
    pdf.setLineWidth(0.7);
    if (on) { pdf.setDrawColor(...RATING_RGB.A); pdf.line(cx - 2, cy, cx - 0.5, cy + 1.6); pdf.line(cx - 0.5, cy + 1.6, cx + 2.2, cy - 1.8); }
    else { pdf.setDrawColor(...MUTED); pdf.line(cx - 1.6, cy - 1.6, cx + 1.6, cy + 1.6); pdf.line(cx + 1.6, cy - 1.6, cx - 1.6, cy + 1.6); }
    pdf.setFont("Geist", "bold"); pdf.setFontSize(9.5); pdf.setTextColor(...(on ? INK : MUTED));
    pdf.text(c.label, x + 11, y + 6.3);
    pdf.setFont("Geist", "normal"); pdf.setFontSize(7.5);
    pdf.text(on ? "certifikovaný" : "bez certifikátu", x + 11, y + 10.3);
  });
  y += 22;

  // dokumentácia
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
  pdf.text("Dokumentácia", M, y);
  y += 6;
  const dw = (CW - 4 * 3) / DOCS.length;
  DOCS.forEach((d, i) => {
    const on = s.docs.includes(d.id);
    const x = M + i * (dw + 3);
    pdf.setDrawColor(...(on ? RATING_RGB.A : LINE)); pdf.setLineWidth(0.4);
    pdf.setFillColor(...(on ? ([236, 253, 243] as [number, number, number]) : SOFT));
    pdf.roundedRect(x, y, dw, 14, 2, 2, "FD");
    const cx = x + 5, cy = y + 7;
    pdf.setLineWidth(0.7);
    if (on) { pdf.setDrawColor(...RATING_RGB.A); pdf.line(cx - 1.8, cy, cx - 0.4, cy + 1.5); pdf.line(cx - 0.4, cy + 1.5, cx + 2, cy - 1.6); }
    else { pdf.setDrawColor(...MUTED); pdf.line(cx - 1.4, cy - 1.4, cx + 1.4, cy + 1.4); pdf.line(cx + 1.4, cy - 1.4, cx - 1.4, cy + 1.4); }
    // názov (aj na dva riadky) + stav
    pdf.setFont("Geist", "bold"); pdf.setFontSize(8.3); pdf.setTextColor(...(on ? INK : MUTED));
    const lbl: string[] = pdf.splitTextToSize(d.label, dw - 11).slice(0, 2);
    const ly = lbl.length > 1 ? y + 4.6 : y + 6.2;
    pdf.text(lbl, x + 9, ly, { lineHeightFactor: 1.1 });
    pdf.setFont("Geist", "normal"); pdf.setFontSize(7);
    pdf.text(on ? "dodané" : "chýba", x + 9, lbl.length > 1 ? y + 11.8 : y + 10.2);
  });
  y += 22;

  // poznámka
  if (s.note.trim()) {
    pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
    pdf.text("Poznámka", M, y);
    y += 6;
    pdf.setFont("Geist", "normal"); pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(s.note.trim(), CW).slice(0, 8);
    pdf.text(lines, M, y);
    y += lines.length * 5 + 6;
  }

  // stupnica
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
  pdf.text("Stupnica hodnotenia", M, y);
  y += 5;
  (Object.keys(RATINGS) as (keyof typeof RATINGS)[]).forEach((r, i, arr) => {
    const x = M + i * (CW / arr.length);
    pdf.setFillColor(...RATING_RGB[r]);
    pdf.roundedRect(x, y, 7, 7, 1.5, 1.5, "F");
    pdf.setTextColor(255, 255, 255); pdf.setFont("Geist", "bold"); pdf.setFontSize(9);
    pdf.text(r, x + 3.5, y + 5, { align: "center" });
    pdf.setTextColor(...(r === sc.rating ? INK : MUTED)); pdf.setFontSize(8.5);
    pdf.setFont("Geist", r === sc.rating ? "bold" : "normal");
    const range = r === "A" ? "85 – 100" : r === "B" ? "70 – 84" : "0 – 69";
    pdf.text(`${RATINGS[r].label}`, x + 9, y + 3.2);
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED);
    pdf.text(`${range} b.`, x + 9, y + 6.8);
  });

  // podpisy dole
  const fy = 297 - M - 16;
  pdf.setDrawColor(...LINE); pdf.setLineWidth(0.3);
  const sw = (CW - 12) / 3;
  ["Vypracoval", "Dátum", "Podpis"].forEach((t, i) => {
    const x = M + i * (sw + 6);
    pdf.line(x, fy, x + sw, fy);
    pdf.setFont("Geist", "normal"); pdf.setFontSize(8); pdf.setTextColor(...MUTED);
    pdf.text(t, x, fy + 4);
    pdf.setTextColor(...INK); pdf.setFontSize(9.5);
    if (i === 0 && author) pdf.text(author, x, fy - 2);
    if (i === 1) pdf.text(new Date().toLocaleDateString("sk-SK"), x, fy - 2);
  });
  pdf.setFontSize(7.5); pdf.setTextColor(...MUTED);
  pdf.text("Vytvorené v Ticklydo", W - M, 297 - 8, { align: "right" });
}

const fileSafe = (t: string) =>
  (t || "dodavatel").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

// PDF jedného dodávateľa
export async function exportSupplierPdf(s: Supplier, author = "") {
  const pdf = await newDoc();
  drawSupplierPage(pdf, s, author);
  pdf.save(`hodnotenie-${fileSafe(s.name)}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

// jeden PDF súbor, v ňom každý dodávateľ na vlastnej strane
export async function exportSuppliersPdf(list: Supplier[], author = "") {
  if (!list.length) return;
  const pdf = await newDoc();
  list.forEach((s, i) => {
    if (i > 0) pdf.addPage();
    drawSupplierPage(pdf, s, author);
  });
  pdf.save(`hodnotenie-dodavatelov-${new Date().toISOString().slice(0, 10)}.pdf`);
}
