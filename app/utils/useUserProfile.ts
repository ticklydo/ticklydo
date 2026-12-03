"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";
import { AccountType, CompanyStatus, isAccountType, isCompanyStatus } from "./accountType";

export type UserProfile = {
  loading: boolean;
  uid: string | null;
  accountType: AccountType | null;
  companyStatus: CompanyStatus | null;
  isAdmin: boolean;
  // celý záznam users/{uid} pre stránky, ktoré z neho potrebujú ďalšie polia
  data: Record<string, unknown> | null;
};

// Živo sleduje záznam prihláseného používateľa (typ účtu, správca...).
export function useUserProfile(): UserProfile {
  const [state, setState] = useState<UserProfile>({ loading: true, uid: null, accountType: null, companyStatus: null, isAdmin: false, data: null });

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubDoc) { unsubDoc(); unsubDoc = null; }
      if (!user) { setState({ loading: false, uid: null, accountType: null, companyStatus: null, isAdmin: false, data: null }); return; }
      unsubDoc = onSnapshot(
        doc(db, "users", user.uid),
        (snap) => {
          const d = snap.data() ?? {};
          setState({
            loading: false,
            uid: user.uid,
            accountType: isAccountType(d.accountType) ? d.accountType : null,
            companyStatus: isCompanyStatus(d.companyStatus) ? d.companyStatus : null,
            isAdmin: d.isAdmin === true,
            data: d,
          });
        },
        () => setState(s => ({ ...s, loading: false, uid: user.uid })),
      );
    });
    return () => { unsubAuth(); if (unsubDoc) unsubDoc(); };
  }, []);

  return state;
}

// Firemné nástroje vidí firemný účet, ktorý schválil správca; správca ich vidí vždy.
export const canUseCompanyTools = (p: UserProfile) =>
  p.isAdmin || (p.accountType === "company" && p.companyStatus === "approved");

// Požiada o firemný účet (server nastaví stav „čaká“ a upozorní správcu). Volá sa po zvolení typu Firma.
export async function requestCompanyAccess(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    await fetch("/api/company-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
  } catch (e) {
    console.error("Žiadosť o firemný účet zlyhala:", e);
  }
}
