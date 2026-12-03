"use client";

import { useEffect, useState } from "react";
import { deleteField, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

// Firemné údaje (hodnotenie dodávateľov, výpočty uhlíkovej stopy) sú v samostatnej kolekcii
// companyData/{uid}. Záznam users/{uid} môžu čítať všetci prihlásení (kvôli pozvánkam cez email),
// companyData len jeho vlastník so schváleným firemným účtom — viď pravidlá Firestore.
export type CompanyData = Record<string, unknown>;

const MOVED_FIELDS = ["suppliers", "carbonCalcs"] as const;

export function useCompanyData(uid: string | null, userData: Record<string, unknown> | null) {
  const [state, setState] = useState<{ uid: string | null; data: CompanyData | null; error: string }>({ uid: null, data: null, error: "" });

  useEffect(() => {
    if (!uid) return;
    const ref = doc(db, "companyData", uid);
    let migrating = false;
    const unsub = onSnapshot(
      ref,
      async (snap) => {
        const data = snap.data() ?? {};
        setState({ uid, data, error: "" });
        // jednorazový presun zo staršieho umiestnenia (users/{uid})
        const old = MOVED_FIELDS.filter(f => Array.isArray(userData?.[f]) && !Array.isArray(data[f]));
        if (old.length && !migrating) {
          migrating = true;
          try {
            await setDoc(ref, Object.fromEntries(old.map(f => [f, userData![f]])), { merge: true });
            await updateDoc(doc(db, "users", uid), Object.fromEntries(old.map(f => [f, deleteField()])));
          } catch (e) {
            console.error("Presun firemných údajov zlyhal:", e);
          }
          migrating = false;
        }
      },
      (e) => setState({ uid, data: null, error: "Firemné údaje sa nepodarilo načítať: " + e.message }),
    );
    return () => unsub();
    // userData sa mení často; presun stačí skontrolovať pri otvorení
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const ready = state.uid === uid && state.data !== null;
  return {
    loading: !!uid && state.uid !== uid,
    data: ready ? state.data : null,
    error: state.uid === uid ? state.error : "",
    save: (patch: CompanyData) => {
      if (!uid) return Promise.reject(new Error("Nie si prihlásená"));
      return setDoc(doc(db, "companyData", uid), patch, { merge: true });
    },
  };
}
