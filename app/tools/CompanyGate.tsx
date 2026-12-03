"use client";

import { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "../context/ThemeContext";
import { useUserProfile, canUseCompanyTools } from "../utils/useUserProfile";
import AccountTypeIcon from "../components/AccountTypeIcon";

// Firemné nástroje sú len pre firemné účty (a správcu). Ostatným ukáže, ako si typ účtu zmeniť.
export default function CompanyGate({ children }: { children: ReactNode }) {
  const profile = useUserProfile();
  const { theme, grad, appliedA } = useTheme();
  const router = useRouter();

  if (profile.loading) {
    return <div style={{ padding: 32, color: theme.muted, fontFamily: "var(--font-geist-sans)" }}>Načítavam...</div>;
  }

  if (canUseCompanyTools(profile)) return <>{children}</>;

  const isCompany = profile.accountType === "company";
  const pending = isCompany && profile.companyStatus !== "rejected";
  const rejected = isCompany && profile.companyStatus === "rejected";

  return (
    <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "var(--font-geist-sans)" }}>
      <div style={{ background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 18, padding: "32px 28px", maxWidth: 420, textAlign: "center", color: theme.text }}>
        <div style={{ display: "flex", justifyContent: "center", color: appliedA, marginBottom: 14 }}>
          <AccountTypeIcon type="company" size={40} strokeWidth={1.5} />
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
          {pending ? "Čaká sa na schválenie" : rejected ? "Firemný účet nebol schválený" : "Firemné nástroje"}
        </div>
        <div style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.6, marginBottom: 20 }}>
          {pending
            ? "Tvoju žiadosť o firemný účet musí potvrdiť správca. Hneď ako to urobí, nástroje sa ti sprístupnia, stránku nemusíš obnovovať."
            : rejected
              ? "Žiadosť o firemný účet sme zatiaľ nepotvrdili. Znova o ňu môžeš požiadať v profile alebo nám napíš na support@ticklydo.com."
              : "Tieto nástroje sú dostupné pre firemné účty. Ak Ticklydo používaš vo firme, zmeň si typ účtu v profile. Firemný účet potom schváli správca."}
        </div>
        <button onClick={() => router.push("/profile")} style={{
          background: grad, border: "none", borderRadius: 12, padding: "11px 18px", color: "#fff",
          fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-geist-sans)",
        }}>Prejsť do profilu</button>
      </div>
    </div>
  );
}
