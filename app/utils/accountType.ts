// Typ účtu, ktorý si používateľ zvolí pri registrácii (dá sa zmeniť v profile).
// Ukladá sa do users/{uid}.accountType. Firemné účty neskôr dostanú vlastnú sekciu nástrojov.

export type AccountType = "personal" | "student" | "company";

export const ACCOUNT_TYPES: { id: AccountType; label: string; desc: string }[] = [
  { id: "personal", label: "Osobný", desc: "Úlohy, poznámky a plány pre seba" },
  { id: "student", label: "Študent", desc: "Škola, zadania, skúšky a projekty" },
  { id: "company", label: "Firma", desc: "Tímové projekty a firemné nástroje" },
];

// Firemný režim musí schváliť správca. Stav zapisuje server (/api/company-request) a správca (/admin).
export type CompanyStatus = "pending" | "approved" | "rejected";
export const isCompanyStatus = (v: unknown): v is CompanyStatus => v === "pending" || v === "approved" || v === "rejected";

export const isAccountType = (v: unknown): v is AccountType =>
  v === "personal" || v === "student" || v === "company";

export const accountTypeLabel = (v: unknown): string =>
  ACCOUNT_TYPES.find(t => t.id === v)?.label ?? "neuvedený";

// Typ zvolený na registračnej stránke si podržíme v prehliadači, kým sa nezaloží záznam používateľa
// (zakladá ho LayoutShell hneď po prihlásení).
const SIGNUP_KEY = "ticklydo_signup_account_type";

export function rememberSignupAccountType(t: AccountType) {
  try { localStorage.setItem(SIGNUP_KEY, t); } catch {}
}

export function takeSignupAccountType(): AccountType | null {
  try {
    const v = localStorage.getItem(SIGNUP_KEY);
    localStorage.removeItem(SIGNUP_KEY);
    return isAccountType(v) ? v : null;
  } catch {
    return null;
  }
}
