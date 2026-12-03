// Hodnotenie dodávateľov — údaje a výpočet bodov.
// Body (0–100) sa skladajú zo štyroch častí; hodnotenie A–D sa odvodí z bodov.
// Hranice sú bežné v automotive a dajú sa upraviť na jednom mieste nižšie.

export const CERTS = [
  { id: "iso9001", label: "ISO 9001", points: 8 },
  { id: "iso14001", label: "ISO 14001", points: 4 },
  { id: "iso45001", label: "ISO 45001", points: 4 },
  { id: "iatf16949", label: "IATF 16949", points: 4 },
] as const;

export type CertId = (typeof CERTS)[number]["id"];

export type Supplier = {
  id: string;
  name: string;
  turnover: string;     // obrat v €
  group: string;        // skupina
  groupShort: string;   // skratka skupiny
  certs: CertId[];
  complaints: string;   // počet reklamácií
  onTimePct: string;    // preprava — % dodávok načas
  orders: string;       // počet objednávok
  ppm: string;          // PPM (chybné kusy na milión)
  note: string;
  updatedAt: number;
};

export const emptySupplier = (): Supplier => ({
  id: "", name: "", turnover: "", group: "", groupShort: "", certs: [],
  complaints: "", onTimePct: "", orders: "", ppm: "", note: "", updatedAt: 0,
});

// čísla píšu ľudia aj s desatinnou čiarkou a medzerami („1 250 000“)
export function n(v: string | undefined): number | null {
  if (v === undefined || String(v).trim() === "") return null;
  const x = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : null;
}

export type Score = {
  quality: number;    // max 35 — PPM
  complaints: number; // max 20 — reklamácie voči počtu objednávok
  delivery: number;   // max 25 — preprava načas
  certs: number;      // max 20 — certifikácie
  total: number;      // max 100
  rating: "A" | "B" | "C" | "D";
  complete: boolean;  // vyplnené všetky údaje potrebné na výpočet
};

export const SCORE_PARTS = [
  { key: "quality", label: "Kvalita (PPM)", max: 35 },
  { key: "complaints", label: "Reklamácie", max: 20 },
  { key: "delivery", label: "Preprava načas", max: 25 },
  { key: "certs", label: "Certifikácie", max: 20 },
] as const;

export const RATINGS = {
  A: { label: "Preferovaný", min: 85 },
  B: { label: "Schválený", min: 70 },
  C: { label: "Podmienečný", min: 50 },
  D: { label: "Nevyhovujúci", min: 0 },
} as const;

function qualityPoints(ppm: number | null): number {
  if (ppm === null) return 0;
  if (ppm <= 50) return 35;
  if (ppm <= 100) return 30;
  if (ppm <= 250) return 25;
  if (ppm <= 500) return 18;
  if (ppm <= 1000) return 10;
  return 0;
}

function complaintPoints(complaints: number | null, orders: number | null): number {
  const c = complaints ?? 0;
  if (c === 0) return 20;
  if (!orders) return 0;
  const rate = c / orders;
  if (rate <= 0.01) return 16;
  if (rate <= 0.02) return 12;
  if (rate <= 0.05) return 6;
  return 0;
}

function deliveryPoints(pct: number | null): number {
  if (pct === null) return 0;
  if (pct >= 98) return 25;
  if (pct >= 95) return 20;
  if (pct >= 90) return 14;
  if (pct >= 85) return 8;
  return 0;
}

export function scoreSupplier(s: Supplier): Score {
  const ppm = n(s.ppm);
  const onTime = n(s.onTimePct);
  const quality = qualityPoints(ppm);
  const complaints = complaintPoints(n(s.complaints), n(s.orders));
  const delivery = deliveryPoints(onTime);
  const certs = CERTS.filter(c => s.certs.includes(c.id)).reduce((a, c) => a + c.points, 0);
  const total = quality + complaints + delivery + certs;
  const rating = total >= RATINGS.A.min ? "A" : total >= RATINGS.B.min ? "B" : total >= RATINGS.C.min ? "C" : "D";
  return { quality, complaints, delivery, certs, total, rating, complete: ppm !== null && onTime !== null };
}

export const fmtMoney = (v: string) => {
  const x = n(v);
  return x === null ? "—" : x.toLocaleString("sk-SK", { maximumFractionDigits: 0 }) + " €";
};
export const fmtNum = (v: string, digits = 0) => {
  const x = n(v);
  return x === null ? "—" : x.toLocaleString("sk-SK", { maximumFractionDigits: digits });
};

// export do CSV (otvorí sa v Exceli; bodkočiarka a BOM kvôli slovenskému Excelu)
export function suppliersToCsv(list: Supplier[]): string {
  const head = ["Dodávateľ", "Obrat (€)", "Skupina", "Skratka skupiny", "Hodnotenie", "Body",
    ...CERTS.map(c => c.label), "Reklamácie", "Preprava načas (%)", "Počet objednávok", "PPM", "Poznámka"];
  const esc = (v: string | number) => {
    const t = String(v ?? "");
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const rows = list.map(s => {
    const sc = scoreSupplier(s);
    return [s.name, s.turnover, s.group, s.groupShort, sc.rating, sc.total,
      ...CERTS.map(c => (s.certs.includes(c.id) ? "áno" : "nie")),
      s.complaints, s.onTimePct, s.orders, s.ppm, s.note].map(esc).join(";");
  });
  return "﻿" + [head.map(esc).join(";"), ...rows].join("\r\n");
}
