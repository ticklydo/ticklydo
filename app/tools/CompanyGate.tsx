"use client";

import { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "../context/ThemeContext";
import { useUserProfile, canUseCompanyTools } from "../utils/useUserProfile";
import AccountTypeIcon from "../components/AccountTypeIcon";
import { useToolsLang } from "./LangSwitch";

// Firemné nástroje sú len pre firemné účty (a správcu). Ostatným ukáže, ako si typ účtu zmeniť.
export default function CompanyGate({ children }: { children: ReactNode }) {
  const profile = useUserProfile();
  const { theme, grad, appliedA } = useTheme();
  const router = useRouter();
  const { t: T } = useToolsLang();
  const t = T.gate;

  if (profile.loading) {
    return <div style={{ padding: 32, color: theme.muted, fontFamily: "var(--font-geist-sans)" }}>{T.common.loading}</div>;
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
          {pending ? t.pendingTitle : rejected ? t.rejectedTitle : t.title}
        </div>
        <div style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.6, marginBottom: 20 }}>
          {pending ? t.pending : rejected ? t.rejected : t.notCompany}
        </div>
        <button onClick={() => router.push("/profile")} style={{
          background: grad, border: "none", borderRadius: 12, padding: "11px 18px", color: "#fff",
          fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-geist-sans)",
        }}>{t.toProfile}</button>
      </div>
    </div>
  );
}
