// PDF „Hodnotenie dodávateľa“ — jedna strana A4 na dodávateľa.
// Písmo Geist (public/fonts, licencia SIL OFL) sa vkladá do PDF kvôli slovenskej diakritike.

import {
  CERTS, DOCS, L, RATINGS, SCORE_PARTS, SEVERITIES, Supplier,
  complaintCount, fmtMoney, fmtNum, n, scoreSupplier,
} from "./suppliers";
import { ACCENT, INK, JsPDF, LINE, MUTED, SOFT, dateSk, fileSafe, newPdf, signatureRow } from "./pdfBase";
import { Lang, tr } from "./toolsI18n";

const RATING_RGB: Record<string, [number, number, number]> = {
  A: [22, 163, 74], B: [217, 119, 6], C: [220, 38, 38],
};

function detail(s: Supplier, key: (typeof SCORE_PARTS)[number]["key"], lang: Lang): string {
  const t = tr(lang).sup;
  switch (key) {
    case "quality": return n(s.ppm) === null ? t.notEntered : `${fmtNum(s.ppm, 0, lang)} PPM`;
    case "complaints": {
      const total = complaintCount(s);
      if (total === 0) return t.noComplaints;
      const bySev = SEVERITIES.map(x => `${x.short}: ${n(s[x.key]) ?? 0}`).join(" · ");
      return n(s.orders) ? `${bySev} ${t.ofOrders(total, fmtNum(s.orders, 0, lang))}` : bySev;
    }
    case "delivery": return n(s.onTimePct) === null ? t.notEntered : t.onTimeDetail(fmtNum(s.onTimePct, 1, lang));
    case "certs": {
      const has = CERTS.filter(c => s.certs.includes(c.id)).map(c => c.label);
      return has.length ? has.join(", ") : t.noneCert;
    }
  }
}

function drawSupplierPage(pdf: JsPDF, s: Supplier, author: string, lang: Lang) {
  const T = tr(lang), t = T.sup;
  const W = 210, M = 18, CW = W - 2 * M;
  const sc = scoreSupplier(s);
  const rc = RATING_RGB[sc.rating];
  let y = M;

  // hlavička
  pdf.setFillColor(...ACCENT);
  pdf.rect(0, 0, W, 3, "F");
  pdf.setFont("Geist", "bold"); pdf.setFontSize(9); pdf.setTextColor(...MUTED);
  pdf.text(t.titleUpper, M, y + 4);
  pdf.setFont("Geist", "normal");
  pdf.text(dateSk(new Date(), lang), W - M, y + 4, { align: "right" });
  y += 14;

  // meno a základné údaje
  pdf.setFont("Geist", "bold"); pdf.setFontSize(22); pdf.setTextColor(...INK);
  const nameLines = pdf.splitTextToSize(s.name || t.unnamed, CW - 50);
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
  pdf.text(L(RATINGS[sc.rating], lang).toUpperCase(), boxX + 21, boxY + 22, { align: "center" });
  pdf.setFont("Geist", "normal"); pdf.setFontSize(9);
  pdf.text(t.pointsOf100(sc.total), boxX + 21, boxY + 28.5, { align: "center" });

  y += 9;
  const info: [string, string][] = [
    [t.group, [s.groupShort, s.group].filter(Boolean).join(" · ") || "—"],
    [t.turnover, fmtMoney(s.turnover, lang)],
    [t.orders, fmtNum(s.orders, 0, lang)],
  ];
  pdf.setFontSize(10);
  info.forEach(([k, v]) => {
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED); pdf.text(k, M, y);
    pdf.setFont("Geist", "bold"); pdf.setTextColor(...INK); pdf.text(v, M + 38, y);
    y += 6.5;
  });
  y = Math.max(y, boxY + 34) + 10;

  // tabuľka kritérií
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
  pdf.text(t.criteria, M, y);
  y += 5;
  const cols = { crit: M + 3, val: M + 46, bar: M + 118, pts: W - M - 3 };
  pdf.setFillColor(...SOFT);
  pdf.rect(M, y, CW, 8, "F");
  pdf.setFont("Geist", "bold"); pdf.setFontSize(8); pdf.setTextColor(...MUTED);
  pdf.text(t.critHead.crit, cols.crit, y + 5.3);
  pdf.text(t.critHead.val, cols.val, y + 5.3);
  pdf.text(t.critHead.bar, cols.bar, y + 5.3);
  pdf.text(t.critHead.pts, cols.pts, y + 5.3, { align: "right" });
  y += 8;

  SCORE_PARTS.forEach(p => {
    const v = sc[p.key];
    const rowH = 12;
    pdf.setDrawColor(...LINE); pdf.setLineWidth(0.2);
    pdf.line(M, y + rowH, W - M, y + rowH);
    pdf.setFont("Geist", "bold"); pdf.setFontSize(10); pdf.setTextColor(...INK);
    pdf.text(L(p, lang), cols.crit, y + 7.5);
    pdf.setFont("Geist", "normal"); pdf.setFontSize(9); pdf.setTextColor(...INK);
    const val = pdf.splitTextToSize(detail(s, p.key, lang), cols.bar - cols.val - 4);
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
  pdf.text(T.common.total, cols.crit, y + 7.3);
  pdf.text(`${sc.total} / 100`, cols.pts, y + 7.3, { align: "right" });
  y += 20;

  // certifikácie
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12);
  pdf.text(t.certification, M, y);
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
    pdf.text(on ? t.certified : t.notCertified, x + 11, y + 10.3);
  });
  y += 22;

  // dokumentácia
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
  pdf.text(t.documentation, M, y);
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
    pdf.text(on ? t.provided : t.missing, x + 9, lbl.length > 1 ? y + 11.8 : y + 10.2);
  });
  y += 22;

  // poznámka
  if (s.note.trim()) {
    pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
    pdf.text(t.note, M, y);
    y += 6;
    pdf.setFont("Geist", "normal"); pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(s.note.trim(), CW).slice(0, 8);
    pdf.text(lines, M, y);
    y += lines.length * 5 + 6;
  }

  // stupnica
  pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
  pdf.text(t.scale, M, y);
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
    pdf.text(L(RATINGS[r], lang), x + 9, y + 3.2);
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED);
    pdf.text(`${range} ${t.pts}`, x + 9, y + 6.8);
  });

  // podpisy dole
  signatureRow(pdf, author, M, lang);
  pdf.setFont("Geist", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...MUTED);
  pdf.text(T.common.createdIn, W - M, 297 - 8, { align: "right" });
}

// PDF jedného dodávateľa
export async function exportSupplierPdf(s: Supplier, author = "", lang: Lang = "sk") {
  const t = tr(lang).sup;
  const pdf = await newPdf();
  drawSupplierPage(pdf, s, author, lang);
  pdf.save(`${t.file}-${fileSafe(s.name, t.fileFallback)}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

// jeden PDF súbor, v ňom každý dodávateľ na vlastnej strane
export async function exportSuppliersPdf(list: Supplier[], author = "", lang: Lang = "sk") {
  if (!list.length) return;
  const t = tr(lang).sup;
  const pdf = await newPdf();
  list.forEach((s, i) => {
    if (i > 0) pdf.addPage();
    drawSupplierPage(pdf, s, author, lang);
  });
  pdf.save(`${t.fileAll}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
