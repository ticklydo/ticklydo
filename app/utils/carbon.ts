// Kalkulačka uhlíkovej stopy dielu — orientačný výpočet „od ťažby po bránu továrne“ + doprava.
// Všetky faktory sú zaokrúhlené priemerné hodnoty z verejných zdrojov (ICE databáza, PlasticsEurope,
// EEA/Ember pre elektrinu, DEFRA/GLEC pre dopravu). Používateľ ich môže v kalkulačke prepísať.
// Nie je to certifikovaný výpočet podľa ISO 14067 / EPD.

export type Option = { id: string; label: string; en: string; value: number };

// názov položky v zvolenom jazyku
export const optLabel = (o: Option, lang: "sk" | "en" = "sk") => (lang === "en" ? o.en : o.label);

// kg CO2e na 1 kg materiálu
export const MATERIALS: Option[] = [
  { id: "steel", label: "Oceľ – bežná (s podielom recyklátu)", en: "Steel – typical (with recycled content)", value: 1.9 },
  { id: "steel-primary", label: "Oceľ – primárna (vysoká pec)", en: "Steel – primary (blast furnace)", value: 2.3 },
  { id: "steel-eaf", label: "Oceľ – recyklovaná (elektrická pec)", en: "Steel – recycled (electric arc furnace)", value: 0.7 },
  { id: "stainless", label: "Nerezová oceľ", en: "Stainless steel", value: 6.2 },
  { id: "cast-iron", label: "Liatina", en: "Cast iron", value: 1.6 },
  { id: "alu-primary", label: "Hliník – primárny (svetový priemer)", en: "Aluminium – primary (world average)", value: 16 },
  { id: "alu-recycled", label: "Hliník – recyklovaný", en: "Aluminium – recycled", value: 0.9 },
  { id: "copper", label: "Meď", en: "Copper", value: 3.8 },
  { id: "brass", label: "Mosadz", en: "Brass", value: 2.5 },
  { id: "titanium", label: "Titán", en: "Titanium", value: 35 },
  { id: "pp", label: "Plast PP (polypropylén)", en: "Plastic PP (polypropylene)", value: 1.7 },
  { id: "pe", label: "Plast PE-HD", en: "Plastic HDPE", value: 1.8 },
  { id: "abs", label: "Plast ABS", en: "Plastic ABS", value: 3.5 },
  { id: "pa6", label: "Plast PA6 (nylon)", en: "Plastic PA6 (nylon)", value: 6.7 },
  { id: "pc", label: "Plast PC (polykarbonát)", en: "Plastic PC (polycarbonate)", value: 6.0 },
  { id: "pet", label: "Plast PET", en: "Plastic PET", value: 2.2 },
  { id: "pla", label: "Plast PLA (bioplast)", en: "Plastic PLA (bioplastic)", value: 1.3 },
  { id: "rubber", label: "Guma (EPDM)", en: "Rubber (EPDM)", value: 3.0 },
];

// kWh elektriny na 1 kg hotového dielu (waste = typický odpad, už sa nepoužíva vo výpočte — odpad je v nakúpenej hmotnosti)
export const PROCESSES: (Option & { waste: number })[] = [
  { id: "cnc", label: "Obrábanie (CNC)", en: "Machining (CNC)", value: 3, waste: 40 },
  { id: "injection", label: "Vstrekovanie plastov", en: "Plastic injection moulding", value: 1.8, waste: 5 },
  { id: "stamping", label: "Lisovanie plechu", en: "Sheet metal stamping", value: 0.5, waste: 25 },
  { id: "casting", label: "Tlakové odlievanie", en: "Die casting", value: 3, waste: 10 },
  { id: "forging", label: "Kovanie", en: "Forging", value: 2, waste: 15 },
  { id: "welding", label: "Zváranie a montáž", en: "Welding and assembly", value: 0.8, waste: 3 },
  { id: "fdm", label: "3D tlač z plastu (FDM)", en: "Plastic 3D printing (FDM)", value: 15, waste: 5 },
  { id: "slm", label: "3D tlač z kovu (SLM / DMLS)", en: "Metal 3D printing (SLM / DMLS)", value: 100, waste: 5 },
];

// kg CO2e na 1 kWh elektriny (približne, rok 2023)
export const GRIDS: Option[] = [
  { id: "sk", label: "Slovensko", en: "Slovakia", value: 0.11 },
  { id: "cz", label: "Česko", en: "Czechia", value: 0.42 },
  { id: "at", label: "Rakúsko", en: "Austria", value: 0.1 },
  { id: "de", label: "Nemecko", en: "Germany", value: 0.38 },
  { id: "pl", label: "Poľsko", en: "Poland", value: 0.66 },
  { id: "hu", label: "Maďarsko", en: "Hungary", value: 0.2 },
  { id: "eu", label: "Priemer EÚ", en: "EU average", value: 0.24 },
  { id: "green", label: "Zelená elektrina (obnoviteľné zdroje)", en: "Green electricity (renewables)", value: 0.02 },
  { id: "custom", label: "Vlastný faktor", en: "Custom factor", value: 0 },
];

// kg CO2e na 1 tonokilometer (1 tona prevezená 1 km)
export const TRANSPORTS: Option[] = [
  { id: "truck", label: "Kamión", en: "Truck", value: 0.1 },
  { id: "van", label: "Dodávka", en: "Van", value: 0.6 },
  { id: "rail", label: "Vlak", en: "Rail", value: 0.03 },
  { id: "ship", label: "Loď (kontajnerová)", en: "Ship (container)", value: 0.016 },
  { id: "air", label: "Letecky", en: "Air", value: 0.9 },
];

// priemerné osobné auto, kg CO2e na km — na prirovnanie výsledku
export const CAR_KG_PER_KM = 0.17;

export type TransportLeg = { mode: string; km: string };

// vstupný materiál — nakúpená hmotnosť (vrátane toho, čo skončí ako odpad); názov je voľný text
export type MaterialRow = { name: string; massKg: string; factor: string };

// výrobný proces — voľný text + spotreba elektriny na kg hotového dielu
export type ProcessRow = { name: string; energyPerKg: string };

export type CarbonForm = {
  name: string;
  materials: MaterialRow[];
  finishedMassKg: string; // prázdne = súčet vstupných materiálov
  processes: ProcessRow[];
  grid: string;
  gridFactor: string;
  legs: TransportLeg[];
  quantity: string;
};

export type CarbonResult = {
  material: number;
  production: number;
  transport: number;
  perPiece: number;
  batch: number;
  quantity: number;
  inputMassKg: number;
  finishedMassKg: number;
  materialRows: number[]; // emisie jednotlivých materiálov (v poradí formulára)
  processRows: number[];  // emisie jednotlivých procesov
};

// čísla píšu ľudia aj s desatinnou čiarkou („0,35“)
export function num(v: string | undefined): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function computeCarbon(f: CarbonForm): CarbonResult {
  const materialRows = f.materials.map(m => num(m.massKg) * num(m.factor));
  const inputMassKg = f.materials.reduce((s, m) => s + num(m.massKg), 0);
  const finishedMassKg = num(f.finishedMassKg) || inputMassKg;
  const gridFactor = num(f.gridFactor);
  const processRows = f.processes.map(p => finishedMassKg * num(p.energyPerKg) * gridFactor);
  const material = materialRows.reduce((a, b) => a + b, 0);
  const production = processRows.reduce((a, b) => a + b, 0);
  // doprava hotového dielu
  const transport = f.legs.reduce((sum, leg) => {
    const factor = TRANSPORTS.find(t => t.id === leg.mode)?.value ?? 0;
    return sum + (finishedMassKg / 1000) * num(leg.km) * factor;
  }, 0);
  const perPiece = material + production + transport;
  const quantity = Math.max(1, Math.round(num(f.quantity)) || 1);
  return { material, production, transport, perPiece, batch: perPiece * quantity, quantity, inputMassKg, finishedMassKg, materialRows, processRows };
}

// Názvy materiálov a procesov sa píšu voľne. Ak sa napísaný text zhoduje s položkou zo zoznamu
// (bez ohľadu na veľké písmená), vrátime ju, aby sa dali doplniť predvolené faktory.
// Platí slovenský aj anglický názov.
const norm = (s: string) => s.trim().toLocaleLowerCase("sk");
const matches = (o: Option, text: string) => norm(o.label) === norm(text) || norm(o.en) === norm(text);
export const findMaterial = (text: string) => MATERIALS.find(m => matches(m, text));
export const findProcess = (text: string) => PROCESSES.find(p => matches(p, text));

export const emptyMaterial = (): MaterialRow => ({ name: "", massKg: "", factor: "" });
export const emptyProcess = (): ProcessRow => ({ name: "", energyPerKg: "" });

export function defaultCarbonForm(): CarbonForm {
  return {
    name: "",
    materials: [emptyMaterial()],
    finishedMassKg: "",
    processes: [emptyProcess()],
    grid: GRIDS[0].id,
    gridFactor: String(GRIDS[0].value),
    legs: [{ mode: "truck", km: "" }],
    quantity: "1",
  };
}

// ── prevod uložených výpočtov zo starších verzií ──
// v1: jeden materiál + jeden proces priamo vo formulári (materiál/proces ako id zo zoznamu)
// v2: komponenty, každý s materiálom, hotovou hmotnosťou a krokmi (elektrina na kg, odpad v %)
type OldStep = { process?: string; energyPerKg?: string; wastePct?: string };
type OldComponent = { material?: string; materialFactor?: string; massKg?: string; steps?: OldStep[] };
const materialText = (v = "") => MATERIALS.find(m => m.id === v)?.label ?? v;
const processText = (v = "") => PROCESSES.find(p => p.id === v)?.label ?? v;
const fmtNum = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

export function normalizeCarbonForm(raw: unknown): CarbonForm {
  const f = (raw ?? {}) as Record<string, unknown>;
  const base = defaultCarbonForm();
  const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
  const common = {
    name: str(f.name, ""),
    grid: str(f.grid, base.grid),
    gridFactor: str(f.gridFactor, base.gridFactor),
    legs: Array.isArray(f.legs) ? (f.legs as TransportLeg[]) : base.legs,
    quantity: str(f.quantity, "1"),
  };

  if (Array.isArray(f.materials)) {
    return {
      ...common,
      materials: f.materials as MaterialRow[],
      finishedMassKg: str(f.finishedMassKg, ""),
      processes: Array.isArray(f.processes) ? (f.processes as ProcessRow[]) : [],
    };
  }

  const comps: OldComponent[] = Array.isArray(f.components)
    ? (f.components as OldComponent[])
    : [{
        material: str(f.material, ""), materialFactor: str(f.materialFactor, ""), massKg: str(f.massKg, ""),
        steps: [{ process: str(f.process, ""), energyPerKg: str(f.energyPerKg, ""), wastePct: str(f.wastePct, "") }],
      }];
  const finished = comps.reduce((s, c) => s + num(c.massKg), 0);
  const materials: MaterialRow[] = comps.map(c => {
    const keep = (c.steps ?? []).reduce((k, st) => k * (1 - Math.min(num(st.wastePct), 95) / 100), 1);
    const input = num(c.massKg) / keep;
    return { name: materialText(c.material), massKg: input > 0 ? fmtNum(input) : "", factor: c.materialFactor ?? "" };
  });
  // spotrebu prepočítaj tak, aby sedela na hmotnosť celého dielu
  const processes: ProcessRow[] = comps.flatMap(c => (c.steps ?? []).map(st => ({
    name: processText(st.process),
    energyPerKg: finished > 0 ? fmtNum((num(c.massKg) * num(st.energyPerKg)) / finished) : (st.energyPerKg ?? ""),
  })));
  return { ...common, materials, finishedMassKg: finished > 0 ? fmtNum(finished) : "", processes };
}

// pekný zápis kg CO2e: malé hodnoty v gramoch, veľké v tonách
export function fmtCO2(kg: number, lang: "sk" | "en" = "sk"): string {
  const loc = lang === "en" ? "en-GB" : "sk-SK";
  if (!Number.isFinite(kg) || kg <= 0) return "0 kg";
  if (kg < 1) return `${(kg * 1000).toLocaleString(loc, { maximumFractionDigits: kg < 0.01 ? 1 : 0 })} g`;
  if (kg >= 1000) return `${(kg / 1000).toLocaleString(loc, { maximumFractionDigits: 2 })} t`;
  return `${kg.toLocaleString(loc, { maximumFractionDigits: kg < 10 ? 2 : 1 })} kg`;
}
