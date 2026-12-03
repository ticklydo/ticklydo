// Kalkulačka uhlíkovej stopy dielu — orientačný výpočet „od ťažby po bránu továrne“ + doprava.
// Všetky faktory sú zaokrúhlené priemerné hodnoty z verejných zdrojov (ICE databáza, PlasticsEurope,
// EEA/Ember pre elektrinu, DEFRA/GLEC pre dopravu). Používateľ ich môže v kalkulačke prepísať.
// Nie je to certifikovaný výpočet podľa ISO 14067 / EPD.

export type Option = { id: string; label: string; value: number };

// kg CO2e na 1 kg materiálu
export const MATERIALS: Option[] = [
  { id: "steel", label: "Oceľ – bežná (s podielom recyklátu)", value: 1.9 },
  { id: "steel-primary", label: "Oceľ – primárna (vysoká pec)", value: 2.3 },
  { id: "steel-eaf", label: "Oceľ – recyklovaná (elektrická pec)", value: 0.7 },
  { id: "stainless", label: "Nerezová oceľ", value: 6.2 },
  { id: "cast-iron", label: "Liatina", value: 1.6 },
  { id: "alu-primary", label: "Hliník – primárny (svetový priemer)", value: 16 },
  { id: "alu-recycled", label: "Hliník – recyklovaný", value: 0.9 },
  { id: "copper", label: "Meď", value: 3.8 },
  { id: "brass", label: "Mosadz", value: 2.5 },
  { id: "titanium", label: "Titán", value: 35 },
  { id: "pp", label: "Plast PP (polypropylén)", value: 1.7 },
  { id: "pe", label: "Plast PE-HD", value: 1.8 },
  { id: "abs", label: "Plast ABS", value: 3.5 },
  { id: "pa6", label: "Plast PA6 (nylon)", value: 6.7 },
  { id: "pc", label: "Plast PC (polykarbonát)", value: 6.0 },
  { id: "pet", label: "Plast PET", value: 2.2 },
  { id: "pla", label: "Plast PLA (bioplast)", value: 1.3 },
  { id: "rubber", label: "Guma (EPDM)", value: 3.0 },
  { id: "custom", label: "Vlastný materiál", value: 0 },
];

// kWh elektriny na 1 kg hotového dielu + typický odpad materiálu (%)
export const PROCESSES: (Option & { waste: number })[] = [
  { id: "cnc", label: "Obrábanie (CNC)", value: 3, waste: 40 },
  { id: "injection", label: "Vstrekovanie plastov", value: 1.8, waste: 5 },
  { id: "stamping", label: "Lisovanie plechu", value: 0.5, waste: 25 },
  { id: "casting", label: "Tlakové odlievanie", value: 3, waste: 10 },
  { id: "forging", label: "Kovanie", value: 2, waste: 15 },
  { id: "welding", label: "Zváranie a montáž", value: 0.8, waste: 3 },
  { id: "fdm", label: "3D tlač z plastu (FDM)", value: 15, waste: 5 },
  { id: "slm", label: "3D tlač z kovu (SLM / DMLS)", value: 100, waste: 5 },
  { id: "custom", label: "Vlastný proces", value: 0, waste: 0 },
];

// kg CO2e na 1 kWh elektriny (približne, rok 2023)
export const GRIDS: Option[] = [
  { id: "sk", label: "Slovensko", value: 0.11 },
  { id: "cz", label: "Česko", value: 0.42 },
  { id: "at", label: "Rakúsko", value: 0.1 },
  { id: "de", label: "Nemecko", value: 0.38 },
  { id: "pl", label: "Poľsko", value: 0.66 },
  { id: "hu", label: "Maďarsko", value: 0.2 },
  { id: "eu", label: "Priemer EÚ", value: 0.24 },
  { id: "green", label: "Zelená elektrina (obnoviteľné zdroje)", value: 0.02 },
  { id: "custom", label: "Vlastný faktor", value: 0 },
];

// kg CO2e na 1 tonokilometer (1 tona prevezená 1 km)
export const TRANSPORTS: Option[] = [
  { id: "truck", label: "Kamión", value: 0.1 },
  { id: "van", label: "Dodávka", value: 0.6 },
  { id: "rail", label: "Vlak", value: 0.03 },
  { id: "ship", label: "Loď (kontajnerová)", value: 0.016 },
  { id: "air", label: "Letecky", value: 0.9 },
];

// priemerné osobné auto, kg CO2e na km — na prirovnanie výsledku
export const CAR_KG_PER_KM = 0.17;

export type TransportLeg = { mode: string; km: string };

// jeden krok výroby komponentu (napr. odlievanie, potom CNC)
export type ProcessStep = { process: string; energyPerKg: string; wastePct: string };

// komponent dielu — vlastný materiál, hmotnosť a postup výroby
export type Component = {
  name: string;
  material: string;
  materialFactor: string;
  massKg: string;
  steps: ProcessStep[];
};

export type CarbonForm = {
  name: string;
  components: Component[];
  grid: string;
  gridFactor: string;
  legs: TransportLeg[];
  quantity: string;
};

export type ComponentResult = {
  material: number;
  production: number;
  total: number;
  massKg: number;
  inputMassKg: number;
};

export type CarbonResult = {
  material: number;
  production: number;
  transport: number;
  perPiece: number;
  batch: number;
  quantity: number;
  massKg: number;
  inputMassKg: number;
  components: ComponentResult[];
};

// čísla píšu ľudia aj s desatinnou čiarkou („0,35“)
export function num(v: string | undefined): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function computeComponent(c: Component, gridFactor: number): ComponentResult {
  const massKg = num(c.massKg);
  // odpad sa násobí cez kroky: každý krok odoberie svoje percento z materiálu, ktorý doň vošiel
  const keep = c.steps.reduce((k, s) => k * (1 - Math.min(num(s.wastePct), 95) / 100), 1);
  const inputMassKg = massKg / keep;
  const material = inputMassKg * num(c.materialFactor);
  // spotreba elektriny je na kg hotového komponentu
  const production = c.steps.reduce((sum, s) => sum + massKg * num(s.energyPerKg), 0) * gridFactor;
  return { material, production, total: material + production, massKg, inputMassKg };
}

export function computeCarbon(f: CarbonForm): CarbonResult {
  const gridFactor = num(f.gridFactor);
  const components = f.components.map(c => computeComponent(c, gridFactor));
  const massKg = components.reduce((s, c) => s + c.massKg, 0);
  const inputMassKg = components.reduce((s, c) => s + c.inputMassKg, 0);
  const material = components.reduce((s, c) => s + c.material, 0);
  const production = components.reduce((s, c) => s + c.production, 0);
  // doprava hotového dielu (všetky komponenty spolu)
  const transport = f.legs.reduce((sum, leg) => {
    const factor = TRANSPORTS.find(t => t.id === leg.mode)?.value ?? 0;
    return sum + (massKg / 1000) * num(leg.km) * factor;
  }, 0);
  const perPiece = material + production + transport;
  const quantity = Math.max(1, Math.round(num(f.quantity)) || 1);
  return { material, production, transport, perPiece, batch: perPiece * quantity, quantity, massKg, inputMassKg, components };
}

export function defaultStep(processId = PROCESSES[0].id): ProcessStep {
  const p = PROCESSES.find(x => x.id === processId) ?? PROCESSES[0];
  return { process: p.id, energyPerKg: p.id === "custom" ? "" : String(p.value), wastePct: String(p.waste) };
}

export function defaultComponent(): Component {
  return { name: "", material: MATERIALS[0].id, materialFactor: String(MATERIALS[0].value), massKg: "", steps: [defaultStep()] };
}

export function defaultCarbonForm(): CarbonForm {
  return {
    name: "",
    components: [defaultComponent()],
    grid: GRIDS[0].id,
    gridFactor: String(GRIDS[0].value),
    legs: [{ mode: "truck", km: "" }],
    quantity: "1",
  };
}

// Uložené výpočty zo staršej verzie mali jeden materiál a jeden proces priamo vo formulári.
// Prevedie ich na diel s jedným komponentom.
export function normalizeCarbonForm(raw: unknown): CarbonForm {
  const f = (raw ?? {}) as Record<string, unknown>;
  const base = defaultCarbonForm();
  const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
  const components = Array.isArray(f.components) && f.components.length > 0
    ? (f.components as Component[])
    : [{
        name: "",
        material: str(f.material, base.components[0].material),
        materialFactor: str(f.materialFactor, base.components[0].materialFactor),
        massKg: str(f.massKg, ""),
        steps: [{
          process: str(f.process, PROCESSES[0].id),
          energyPerKg: str(f.energyPerKg, String(PROCESSES[0].value)),
          wastePct: str(f.wastePct, String(PROCESSES[0].waste)),
        }],
      }];
  return {
    name: str(f.name, ""),
    components,
    grid: str(f.grid, base.grid),
    gridFactor: str(f.gridFactor, base.gridFactor),
    legs: Array.isArray(f.legs) ? (f.legs as TransportLeg[]) : base.legs,
    quantity: str(f.quantity, "1"),
  };
}

// pekný zápis kg CO2e: malé hodnoty v gramoch, veľké v tonách
export function fmtCO2(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) return "0 kg";
  if (kg < 1) return `${(kg * 1000).toLocaleString("sk-SK", { maximumFractionDigits: kg < 0.01 ? 1 : 0 })} g`;
  if (kg >= 1000) return `${(kg / 1000).toLocaleString("sk-SK", { maximumFractionDigits: 2 })} t`;
  return `${kg.toLocaleString("sk-SK", { maximumFractionDigits: kg < 10 ? 2 : 1 })} kg`;
}
