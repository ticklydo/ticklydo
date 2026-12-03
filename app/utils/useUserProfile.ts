"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";
import { AccountType, isAccountType } from "./accountType";

export type UserProfile = {
  loading: boolean;
  uid: string | null;
  accountType: AccountType | null;
  isAdmin: boolean;
  // celý záznam users/{uid} pre stránky, ktoré z neho potrebujú ďalšie polia
  data: Record<string, unknown> | null;
};

// Živo sleduje záznam prihláseného používateľa (typ účtu, správca...).
export function useUserProfile(): UserProfile {
  const [state, setState] = useState<UserProfile>({ loading: true, uid: null, accountType: null, isAdmin: false, data: null });

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubDoc) { unsubDoc(); unsubDoc = null; }
      if (!user) { setState({ loading: false, uid: null, accountType: null, isAdmin: false, data: null }); return; }
      unsubDoc = onSnapshot(
        doc(db, "users", user.uid),
        (snap) => {
          const d = snap.data() ?? {};
          setState({
            loading: false,
            uid: user.uid,
            accountType: isAccountType(d.accountType) ? d.accountType : null,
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

// Firemné nástroje vidí firemný účet; správca ich vidí vždy (na testovanie).
export const canUseCompanyTools = (p: UserProfile) => p.accountType === "company" || p.isAdmin;
