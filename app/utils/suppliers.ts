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

// dokumentácia od dodávateľa — evidencia, do bodov sa nezapočítava
export const DOCS = [
  { id: "reach", label: "REACH" },
  { id: "rohs", label: "RoHS" },
  { id: "conflictMinerals", label: "Conflict Minerals" },
  { id: "scip", label: "SCIP" },
  { id: "qualityAgreement", label: "Quality Agreement" },
] as const;

export type DocId = (typeof DOCS)[number]["id"];

// reklamácie podľa severity: 0 = najmenej závažná, 3 = najzávažnejšia; váha = koľko „bežných“ reklamácií predstavuje
export const SEVERITIES = [
  { key: "c0", label: "Severita 0", short: "S0", weight: 0.5 },
  { key: "c1", label: "Severita 1", short: "S1", weight: 1 },
  { key: "c2", label: "Severita 2", short: "S2", weight: 2 },
  { key: "c3", label: "Severita 3", short: "S3", weight: 4 },
] as const;

export type SeverityKey = (typeof SEVERITIES)[number]["key"];

export type Supplier = {
  id: string;
  name: string;
  turnover: string;     // obrat v €
  group: string;        // skupina
  groupShort: string;   // skratka skupiny
  certs: CertId[];
  c0: string;           // počet reklamácií so severitou 0
  c1: string;
  c2: string;
  c3: string;
  docs: DocId[];
  complaints?: string;  // staršia verzia: reklamácie bez severity
  onTimePct: string;    // preprava — % dodávok načas
  orders: string;       // počet objednávok
  ppm: string;          // PPM (chybné kusy na milión)
  note: string;
  updatedAt: number;
};

export const emptySupplier = (): Supplier => ({
  id: "", name: "", turnover: "", group: "", groupShort: "", certs: [],
  c0: "", c1: "", c2: "", c3: "", docs: [],
  onTimePct: "", orders: "", ppm: "", note: "", updatedAt: 0,
});

// doplní chýbajúce polia u dodávateľov uložených staršou verziou
// (staré reklamácie bez severity sa presunú do severity 1)
export function normalizeSupplier(raw: Partial<Supplier>): Supplier {
  const s = { ...emptySupplier(), ...raw } as Supplier;
  if (raw.c0 === undefined && raw.c1 === undefined && raw.c2 === undefined && raw.c3 === undefined && raw.complaints) {
    s.c1 = raw.complaints;
  }
  delete s.complaints;
  s.certs = Array.isArray(raw.certs) ? raw.certs : [];
  s.docs = Array.isArray(raw.docs) ? raw.docs : [];
  return s;
}

export const complaintCount = (s: Supplier) => SEVERITIES.reduce((a, x) => a + (n(s[x.key]) ?? 0), 0);
export const weightedComplaints = (s: Supplier) => SEVERITIES.reduce((a, x) => a + (n(s[x.key]) ?? 0) * x.weight, 0);

// čísla píšu ľudia aj s desatinnou čiarkou a medzerami („1 250 000“)
export function n(v: string | undefined): number | null {
  if (v === undefined || String(v).trim() === "") return null;
  const x = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : null;
}

export type Score = {
  quality: number;    // max 35 — PPM
  complaints: number; // max 20 — vážené reklamácie voči počtu objednávok
  delivery: number;   // max 25 — preprava načas
  certs: number;      // max 20 — certifikácie
  total: number;      // max 100
  rating: "A" | "B" | "C";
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
  C: { label: "Podmienečný", min: 0 },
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

// reklamácie sa vážia podľa severity (S0 = 0,5 · S1 = 1 · S2 = 2 · S3 = 4) a porovnajú s počtom objednávok
function complaintPoints(weighted: number, orders: number | null): number {
  if (weighted === 0) return 20;
  if (!orders) return 0;
  const rate = weighted / orders;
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
  const complaints = complaintPoints(weightedComplaints(s), n(s.orders));
  const delivery = deliveryPoints(onTime);
  const certs = CERTS.filter(c => s.certs.includes(c.id)).reduce((a, c) => a + c.points, 0);
  const total = quality + complaints + delivery + certs;
  const rating = total >= RATINGS.A.min ? "A" : total >= RATINGS.B.min ? "B" : "C";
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
    ...CERTS.map(c => c.label), ...SEVERITIES.map(x => `Reklamácie ${x.label.toLowerCase()}`),
    "Preprava načas (%)", "Počet objednávok", "PPM", "Poznámka", ...DOCS.map(d => d.label)];
  const esc = (v: string | number) => {
    const t = String(v ?? "");
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const rows = list.map(s => {
    const sc = scoreSupplier(s);
    return [s.name, s.turnover, s.group, s.groupShort, sc.rating, sc.total,
      ...CERTS.map(c => (s.certs.includes(c.id) ? "áno" : "nie")),
      ...SEVERITIES.map(x => s[x.key]), s.onTimePct, s.orders, s.ppm, s.note,
      ...DOCS.map(d => (s.docs.includes(d.id) ? "áno" : "nie"))].map(esc).join(";");
  });
  return "﻿" + [head.map(esc).join(";"), ...rows].join("\r\n");
}
