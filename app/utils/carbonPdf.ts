// PDF „Uhlíková stopa dielu“ — správa k jednému výpočtu (pri dlhých zoznamoch pokračuje na ďalšej strane).
import { CarbonForm, CarbonResult, GRIDS, TRANSPORTS, CAR_KG_PER_KM, computeCarbon, fmtCO2 as fmtCO2L, num, optLabel } from "./carbon";
import { Dict, Lang, tr } from "./toolsI18n";
import { ACCENT, INK, JsPDF, LINE, MUTED, RGB, SOFT, dateSk, fileSafe, footers, newPdf, signatureRow } from "./pdfBase";

// rovnaké farby ako v kalkulačke (materiál / výroba / doprava)
const PART_RGB: Record<"material" | "production" | "transport", RGB> = {
  material: [37, 125, 224], production: [244, 114, 48], transport: [0, 184, 148],
};
const PART_KEYS = ["material", "production", "transport"] as const;

const W = 210, M = 18, CW = W - 2 * M, BOTTOM = 297 - 40; // dole je miesto na podpisy

const pct = (v: number, total: number) => (total > 0 ? `${Math.round((v / total) * 100)} %` : "0 %");

type TableCol = { head: string; width: number; align?: "left" | "right" };

function drawPage(pdf: JsPDF, f: CarbonForm, r: CarbonResult, author: string, lang: Lang, savedAt?: number) {
  const T: Dict = tr(lang), t = T.carbon;
  const kg = (v: number, d = 3) => v.toLocaleString(T.locale, { maximumFractionDigits: d });
  const fmtCO2 = (v: number) => fmtCO2L(v, lang);
  const partName = f.name || t.unnamed;
  let y = M;

  const newPage = () => {
    pdf.addPage();
    y = M;
    pdf.setFillColor(...ACCENT); pdf.rect(0, 0, W, 3, "F");
    pdf.setFont("Geist", "bold"); pdf.setFontSize(9); pdf.setTextColor(...MUTED);
    pdf.text(`${t.titleUpper} · ${partName}`, M, y + 4);
    y += 12;
  };
  const ensure = (h: number) => { if (y + h > BOTTOM) newPage(); };

  // nadpis sekcie nesmie ostať sám na konci strany — `follow` = miesto pre začiatok obsahu pod ním
  const sectionTitle = (t: string, follow = 10) => {
    ensure(5 + follow);
    pdf.setFont("Geist", "bold"); pdf.setFontSize(12); pdf.setTextColor(...INK);
    pdf.text(t, M, y);
    y += 5;
  };

  const table = (cols: TableCol[], rows: string[][], totals?: string[]) => {
    const head = () => {
      pdf.setFillColor(...SOFT); pdf.rect(M, y, CW, 7.5, "F");
      pdf.setFont("Geist", "bold"); pdf.setFontSize(7.8); pdf.setTextColor(...MUTED);
      let x = M + 2;
      cols.forEach(c => {
        pdf.text(c.head.toUpperCase(), c.align === "right" ? x + c.width - 4 : x, y + 5, { align: c.align === "right" ? "right" : "left" });
        x += c.width;
      });
      y += 7.5;
    };
    ensure(7.5 + 8 * Math.min(rows.length, 3));
    head();
    rows.forEach(row => {
      const lines = row.map((v, i) => pdf.splitTextToSize(v, cols[i].width - 4) as string[]);
      const h = Math.max(8, Math.max(...lines.map(l => l.length)) * 4.2 + 3.8);
      if (y + h > BOTTOM) { newPage(); head(); }
      pdf.setFont("Geist", "normal"); pdf.setFontSize(9.2); pdf.setTextColor(...INK);
      let x = M + 2;
      lines.forEach((l, i) => {
        const c = cols[i];
        pdf.setFont("Geist", i === 1 ? "bold" : "normal");
        pdf.text(l, c.align === "right" ? x + c.width - 4 : x, y + 5.4, { align: c.align === "right" ? "right" : "left" });
        x += c.width;
      });
      pdf.setDrawColor(...LINE); pdf.setLineWidth(0.2);
      pdf.line(M, y + h, W - M, y + h);
      y += h;
    });
    if (totals) {
      ensure(9);
      pdf.setFillColor(...SOFT); pdf.rect(M, y, CW, 8.5, "F");
      pdf.setFont("Geist", "bold"); pdf.setFontSize(9.5); pdf.setTextColor(...INK);
      let x = M + 2;
      totals.forEach((v, i) => {
        const c = cols[i];
        if (v) pdf.text(v, c.align === "right" ? x + c.width - 4 : x, y + 5.7, { align: c.align === "right" ? "right" : "left" });
        x += c.width;
      });
      y += 8.5;
    }
    y += 8;
  };

  // ── hlavička ──
  pdf.setFillColor(...ACCENT); pdf.rect(0, 0, W, 3, "F");
  pdf.setFont("Geist", "bold"); pdf.setFontSize(9); pdf.setTextColor(...MUTED);
  pdf.text(t.titleUpper, M, y + 4);
  pdf.setFont("Geist", "normal");
  pdf.text(dateSk(savedAt ? new Date(savedAt) : new Date(), lang), W - M, y + 4, { align: "right" });
  y += 14;

  pdf.setFont("Geist", "bold"); pdf.setFontSize(22); pdf.setTextColor(...INK);
  const nameLines = pdf.splitTextToSize(partName, CW - 64) as string[];
  pdf.text(nameLines, M, y + 6);
  const nameBottom = y + 6 + (nameLines.length - 1) * 8;

  // výsledok vpravo hore
  const bx = W - M - 58, by = M + 12, bh = r.quantity > 1 ? 40 : 30;
  pdf.setFillColor(...INK);
  pdf.roundedRect(bx, by, 58, bh, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("Geist", "bold"); pdf.setFontSize(20);
  pdf.text(fmtCO2(r.perPiece), bx + 29, by + 13, { align: "center" });
  pdf.setFont("Geist", "normal"); pdf.setFontSize(8.5);
  pdf.text(t.perPiecePdf, bx + 29, by + 19.5, { align: "center" });
  if (r.quantity > 1) {
    pdf.setDrawColor(255, 255, 255); pdf.setLineWidth(0.15);
    pdf.line(bx + 8, by + 24, bx + 50, by + 24);
    pdf.setFont("Geist", "bold"); pdf.setFontSize(12);
    pdf.text(fmtCO2(r.batch), bx + 29, by + 31, { align: "center" });
    pdf.setFont("Geist", "normal"); pdf.setFontSize(8);
    pdf.text(t.perBatchPdf(r.quantity.toLocaleString(T.locale)), bx + 29, by + 36, { align: "center" });
  }

  // základné údaje
  y = nameBottom + 9;
  const grid = GRIDS.find(g => g.id === f.grid);
  const info: [string, string][] = [
    [t.finishedMass, `${kg(r.finishedMassKg)} kg`],
    [t.inputMass, `${kg(r.inputMassKg)} kg`],
    [t.waste, r.inputMassKg > r.finishedMassKg ? `${kg(r.inputMassKg - r.finishedMassKg)} kg (${pct(r.inputMassKg - r.finishedMassKg, r.inputMassKg)})` : "—"],
    [t.quantity, r.quantity.toLocaleString(T.locale)],
    [t.electricity, `${grid && grid.id !== "custom" ? optLabel(grid, lang) : t.customFactor} (${kg(num(f.gridFactor), 3)} kg CO2e/kWh)`],
  ];
  pdf.setFontSize(9.5);
  info.forEach(([k, v]) => {
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED); pdf.text(k, M, y);
    pdf.setFont("Geist", "bold"); pdf.setTextColor(...INK);
    pdf.text(pdf.splitTextToSize(v, CW - 64 - 46)[0], M + 46, y);
    y += 6;
  });
  y = Math.max(y, by + bh) + 9;

  // ── rozpis ──
  sectionTitle(t.breakdown, 30);
  const parts = PART_KEYS.map(key => ({ key, ...t.parts[key], v: r[key] }));
  const nonzero = parts.filter(p => p.v > 0);
  // šírky úsekov: malé podiely majú aspoň 1,5 mm, celok sa potom prepočíta presne na šírku strany
  const avail = CW - (nonzero.length - 1) * 0.8;
  const raw = nonzero.map(p => Math.max(1.5, avail * (p.v / r.perPiece)));
  const scale = avail / raw.reduce((a, b) => a + b, 0);
  let bxp = M;
  nonzero.forEach((p, i) => {
    const w = raw[i] * scale;
    pdf.setFillColor(...PART_RGB[p.key]);
    pdf.roundedRect(bxp, y, w, 5, i === 0 || i === nonzero.length - 1 ? 1.2 : 0, i === 0 || i === nonzero.length - 1 ? 1.2 : 0, "F");
    bxp += w + 0.8;
  });
  y += 10;
  parts.forEach(p => {
    pdf.setFillColor(...PART_RGB[p.key]); pdf.roundedRect(M, y - 3.2, 3.5, 3.5, 0.8, 0.8, "F");
    pdf.setFont("Geist", "bold"); pdf.setFontSize(10); pdf.setTextColor(...INK);
    pdf.text(p.label, M + 6, y);
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED); pdf.setFontSize(9);
    pdf.text(p.hint, M + 31, y);
    pdf.setFont("Geist", "bold"); pdf.setTextColor(...INK); pdf.setFontSize(10);
    pdf.text(fmtCO2(p.v), W - M - 18, y, { align: "right" });
    pdf.setFont("Geist", "normal"); pdf.setTextColor(...MUTED);
    pdf.text(pct(p.v, r.perPiece), W - M, y, { align: "right" });
    y += 6.5;
  });
  y += 6;

  // ── materiály ──
  sectionTitle(t.materials, 7.5 + 2 * 8 + 8);
  table(
    [{ head: "#", width: 9 }, { head: t.material, width: 66 }, { head: t.mass, width: 26, align: "right" },
      { head: t.factorKgKg, width: 27, align: "right" }, { head: t.emissions, width: 26, align: "right" }, { head: t.share, width: 20, align: "right" }],
    f.materials.map((m, i) => [`${i + 1}.`, m.name.trim() || t.materialN(i + 1), `${kg(num(m.massKg))} kg`,
      kg(num(m.factor), 2), fmtCO2(r.materialRows[i] ?? 0), pct(r.materialRows[i] ?? 0, r.perPiece)]),
    ["", T.common.total, `${kg(r.inputMassKg)} kg`, "", fmtCO2(r.material), pct(r.material, r.perPiece)],
  );

  // ── výroba ──
  if (f.processes.length) {
    sectionTitle(t.production, 7.5 + 2 * 8 + 8);
    table(
      [{ head: "#", width: 9 }, { head: t.process, width: 66 }, { head: t.kwhPerKg, width: 26, align: "right" },
        { head: t.kwhPerPiece, width: 27, align: "right" }, { head: t.emissions, width: 26, align: "right" }, { head: t.share, width: 20, align: "right" }],
      f.processes.map((p, i) => [`${i + 1}.`, p.name.trim() || t.processN(i + 1), kg(num(p.energyPerKg), 2),
        kg(num(p.energyPerKg) * r.finishedMassKg, 3), fmtCO2(r.processRows[i] ?? 0), pct(r.processRows[i] ?? 0, r.perPiece)]),
      ["", T.common.total, "", kg(f.processes.reduce((a, p) => a + num(p.energyPerKg), 0) * r.finishedMassKg, 3), fmtCO2(r.production), pct(r.production, r.perPiece)],
    );
  }

  // ── doprava ──
  const legs = f.legs.filter(l => num(l.km) > 0);
  if (legs.length) {
    sectionTitle(t.transportFull, 7.5 + 2 * 8 + 8);
    table(
      [{ head: "#", width: 9 }, { head: t.mode, width: 66 }, { head: t.distance, width: 26, align: "right" },
        { head: t.factorKgTkm, width: 27, align: "right" }, { head: t.emissions, width: 26, align: "right" }, { head: t.share, width: 20, align: "right" }],
      legs.map((l, i) => {
        const tm = TRANSPORTS.find(x => x.id === l.mode);
        const e = (r.finishedMassKg / 1000) * num(l.km) * (tm?.value ?? 0);
        return [`${i + 1}.`, tm ? optLabel(tm, lang) : l.mode, `${kg(num(l.km), 0)} km`, kg(tm?.value ?? 0, 3), fmtCO2(e), pct(e, r.perPiece)];
      }),
      ["", T.common.total, `${kg(legs.reduce((a, l) => a + num(l.km), 0), 0)} km`, "", fmtCO2(r.transport), pct(r.transport, r.perPiece)],
    );
  }

  // ── prirovnanie a metodika ──
  ensure(28);
  pdf.setFillColor(...SOFT);
  pdf.roundedRect(M, y, CW, 11, 2, 2, "F");
  pdf.setFont("Geist", "normal"); pdf.setFontSize(9.5); pdf.setTextColor(...INK);
  const carKm = Math.round(r.batch / CAR_KG_PER_KM).toLocaleString(T.locale);
  pdf.text(t.carSentence(r.quantity > 1, carKm), M + 4, y + 7);
  y += 17;
  pdf.setFontSize(7.8); pdf.setTextColor(...MUTED);
  const method = pdf.splitTextToSize(t.method, CW) as string[];
  ensure(method.length * 3.5);
  pdf.text(method, M, y);

  // podpisy na poslednej strane
  signatureRow(pdf, author, M, lang);
}

export async function exportCarbonPdf(form: CarbonForm, author = "", savedAt?: number, lang: Lang = "sk") {
  const t = tr(lang).carbon;
  const pdf = await newPdf();
  drawPage(pdf, form, computeCarbon(form), author, lang, savedAt);
  footers(pdf, M, lang);
  pdf.save(`${t.file}-${fileSafe(form.name, t.fileFallback)}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
