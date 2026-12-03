"use client";

import React, { useState, useRef, useEffect } from "react";
import { getAuth, EmailAuthProvider, reauthenticateWithCredential, updatePassword, sendPasswordResetEmail } from "firebase/auth";
import { initializeApp, getApps } from "firebase/app";
import { useTheme } from "../context/ThemeContext";
import { Emoji, EmojiText, AVATAR_EMOJIS } from "../components/Emoji";
import AvatarContent from "../components/Avatar";
import { accountAuth, removeAccount, logoutCurrent } from "../utils/accounts";
import { getFirestore, doc as fsDoc, onSnapshot as fsOnSnapshot, setDoc as fsSetDoc } from "firebase/firestore";
import { ACCOUNT_TYPES, AccountType, CompanyStatus, isAccountType, isCompanyStatus } from "../utils/accountType";
import { requestCompanyAccess } from "../utils/useUserProfile";
import AccountTypeIcon from "../components/AccountTypeIcon";
import { enablePush, disablePush, pushEnabledHere, pushSupported } from "../utils/push";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

const PRESETS = [
  { a: "#e040fb", b: "#7c63ff" },
  { a: "#ff6b6b", b: "#ffa34d" },
  { a: "#00c6ff", b: "#0072ff" },
  { a: "#43e97b", b: "#38f9d7" },
  { a: "#f7971e", b: "#ffd200" },
  { a: "#ff0099", b: "#493240" },
  { a: "#8e2de2", b: "#4a00e0" },
  { a: "#11998e", b: "#38ef7d" },
];

const AVATARS: { id: string; svg: (c1: string, c2: string) => React.ReactElement }[] = [
  { id: "robot", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><rect x="16" y="20" width="32" height="28" rx="8" fill={c1}/><rect x="22" y="28" width="8" height="8" rx="2" fill="white" opacity="0.9"/><rect x="34" y="28" width="8" height="8" rx="2" fill="white" opacity="0.9"/><rect x="24" y="30" width="4" height="4" rx="1" fill={c2}/><rect x="36" y="30" width="4" height="4" rx="1" fill={c2}/><rect x="27" y="40" width="10" height="3" rx="1.5" fill="white" opacity="0.7"/><rect x="30" y="12" width="4" height="8" rx="2" fill={c1}/><circle cx="32" cy="11" r="3" fill={c2}/><rect x="8" y="26" width="6" height="12" rx="3" fill={c1}/><rect x="50" y="26" width="6" height="12" rx="3" fill={c1}/></svg>) },
  { id: "cat", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><ellipse cx="32" cy="36" rx="18" ry="16" fill={c1}/><polygon points="16,22 12,8 22,18" fill={c1}/><polygon points="48,22 52,8 42,18" fill={c1}/><polygon points="17,20 14,10 21,17" fill={c2} opacity="0.6"/><polygon points="47,20 50,10 43,17" fill={c2} opacity="0.6"/><circle cx="25" cy="34" r="4" fill="white"/><circle cx="39" cy="34" r="4" fill="white"/><circle cx="26" cy="35" r="2" fill={c2}/><circle cx="40" cy="35" r="2" fill={c2}/><path d="M28 42 Q32 45 36 42" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none"/></svg>) },
  { id: "fox", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><polygon points="32,8 16,28 20,28" fill={c1}/><polygon points="32,8 48,28 44,28" fill={c1}/><polygon points="32,12 18,28 22,28" fill={c2} opacity="0.5"/><polygon points="32,12 46,28 42,28" fill={c2} opacity="0.5"/><ellipse cx="32" cy="38" rx="18" ry="14" fill={c1}/><circle cx="25" cy="35" r="4" fill="white"/><circle cx="39" cy="35" r="4" fill="white"/><circle cx="26" cy="36" r="2" fill={c2}/><circle cx="40" cy="36" r="2" fill={c2}/></svg>) },
  { id: "panda", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><circle cx="32" cy="36" r="18" fill="white"/><circle cx="20" cy="24" r="8" fill={c1}/><circle cx="44" cy="24" r="8" fill={c1}/><circle cx="24" cy="35" r="5" fill={c1}/><circle cx="40" cy="35" r="5" fill={c1}/><circle cx="24" cy="35" r="3" fill="white"/><circle cx="40" cy="35" r="3" fill="white"/><circle cx="25" cy="36" r="1.5" fill={c2}/><circle cx="41" cy="36" r="1.5" fill={c2}/></svg>) },
  { id: "unicorn", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><ellipse cx="32" cy="38" rx="18" ry="14" fill="white"/><path d="M32 8 L36 22 L28 22 Z" fill={c2}/><path d="M32 10 L35 20 L29 20 Z" fill={c1} opacity="0.6"/><path d="M14 26 Q10 18 16 14 Q18 22 20 24" fill={c1}/><circle cx="25" cy="36" r="4" fill="white"/><circle cx="39" cy="36" r="4" fill="white"/><circle cx="26" cy="37" r="2" fill={c2}/><circle cx="40" cy="37" r="2" fill={c2}/></svg>) },
  { id: "alien", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><ellipse cx="32" cy="34" rx="16" ry="20" fill={c1}/><ellipse cx="24" cy="30" rx="6" ry="8" fill={c2} opacity="0.9"/><ellipse cx="40" cy="30" rx="6" ry="8" fill={c2} opacity="0.9"/><ellipse cx="24" cy="31" rx="3" ry="4" fill="white"/><ellipse cx="40" cy="31" rx="3" ry="4" fill="white"/><circle cx="24" cy="32" r="2" fill="#111"/><circle cx="40" cy="32" r="2" fill="#111"/></svg>) },
  { id: "ghost", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><path d="M14 52 L14 28 Q14 12 32 12 Q50 12 50 28 L50 52 L44 46 L38 52 L32 46 L26 52 L20 46 Z" fill={c1}/><circle cx="24" cy="30" r="5" fill="white"/><circle cx="40" cy="30" r="5" fill="white"/><circle cx="25" cy="31" r="3" fill={c2}/><circle cx="41" cy="31" r="3" fill={c2}/><circle cx="26" cy="30" r="1" fill="white"/><circle cx="42" cy="30" r="1" fill="white"/></svg>) },
  { id: "dragon", svg: (c1, c2) => (<svg viewBox="0 0 64 64" fill="none" width="100%" height="100%"><ellipse cx="32" cy="38" rx="16" ry="14" fill={c1}/><polygon points="20,24 14,10 24,20" fill={c1}/><polygon points="44,24 50,10 40,20" fill={c1}/><polygon points="21,22 16,12 23,19" fill={c2} opacity="0.5"/><polygon points="43,22 48,12 41,19" fill={c2} opacity="0.5"/><circle cx="25" cy="35" r="4" fill="white"/><circle cx="39" cy="35" r="4" fill="white"/><circle cx="26" cy="36" r="2.5" fill={c2}/><circle cx="40" cy="36" r="2.5" fill={c2}/></svg>) },
];

const gradientText = (grad: string) => ({
  backgroundImage: grad,
  WebkitBackgroundClip: "text" as const,
  WebkitTextFillColor: "transparent" as const,
  backgroundClip: "text" as const,
});

export default function ProfilePage() {
  const {
    darkMode, setDarkMode,
    appliedA, appliedB, setAppliedA, setAppliedB,
    grad, theme,
    userName, setUserName,
    avatarId, setAvatarId,
    avatarPhoto, setAvatarPhoto, googlePhoto,
    userEmail,
  } = useTheme();

  const [colorA, setColorA] = useState(appliedA);
  const [colorB, setColorB] = useState(appliedB);
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [applyLabel, setApplyLabel] = useState("Použiť farbu");
  const [toggles, setToggles] = useState([false, true, true]);
  const [editingName, setEditingName] = useState(false);
  const [pickingAvatar, setPickingAvatar] = useState(false);

  const currentAvatar = AVATARS.find(a => a.id === avatarId) ?? AVATARS[0];
  const [photoError, setPhotoError] = useState("");
  const [gcalOn, setGcalOn] = useState(false);
  const [gcalLast, setGcalLast] = useState<number | null>(null);
  const [gcalBusy, setGcalBusy] = useState(false);
  const [gcalMsg, setGcalMsg] = useState("");
  const [pwOld, setPwOld] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwNew2, setPwNew2] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwDone, setPwDone] = useState("");
  const [hasPassword, setHasPassword] = useState(true);
  const [pushOn, setPushOn] = useState(false);
  const [pushOk, setPushOk] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState("");
  const [uidNow, setUidNow] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [typeBusy, setTypeBusy] = useState(false);
  const [typeMsg, setTypeMsg] = useState("");
  const [companyStatus, setCompanyStatus] = useState<CompanyStatus | null>(null);

  useEffect(() => {
    pushSupported().then(setPushOk);
    const unsub = getAuth(app).onAuthStateChanged(u => {
      setUidNow(u?.uid ?? null);
      setHasPassword(!!u?.providerData?.some(p => p.providerId === "password"));
      setPushOn(u ? pushEnabledHere(u.uid) : false);
    });
    return () => unsub();
  }, []);

  // Google Kalendár: stav prepojenia z databázy + výsledok po návrate z Google
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("gcal");
      if (q === "ok") setGcalMsg("Google Kalendár je prepojený. Termíny sa zapísali do tvojho kalendára.");
      else if (q === "error") setGcalMsg("Prepojenie s Google Kalendárom sa nepodarilo. Skús to znova.");
      if (q) window.history.replaceState({}, "", "/profile");
    } catch {}
    let unsubDoc: (() => void) | null = null;
    const unsub = getAuth(app).onAuthStateChanged(u => {
      if (unsubDoc) { unsubDoc(); unsubDoc = null; }
      if (!u) { setGcalOn(false); return; }
      unsubDoc = fsOnSnapshot(fsDoc(getFirestore(app), "users", u.uid), snap => {
        const d = snap.data();
        setGcalOn(d?.gcalConnected === true);
        setGcalLast(d?.gcalLastSync ?? null);
        setAccountType(isAccountType(d?.accountType) ? d.accountType : null);
        setCompanyStatus(isCompanyStatus(d?.companyStatus) ? d.companyStatus : null);
      }, () => {});
    });
    return () => { unsub(); if (unsubDoc) unsubDoc(); };
  }, []);

  async function gcalCall(path: string) {
    const user = auth.currentUser;
    if (!user) throw new Error("Nie si prihlásený.");
    const idToken = await user.getIdToken();
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error || "Chyba servera");
    return data;
  }

  async function gcalConnect() {
    setGcalBusy(true); setGcalMsg("");
    try {
      const { url } = await gcalCall("/api/gcal/start");
      window.location.href = url;
    } catch (e: any) {
      setGcalMsg(e.message || "Prepojenie sa nepodarilo.");
      setGcalBusy(false);
    }
  }

  async function gcalSyncNow() {
    setGcalBusy(true); setGcalMsg("");
    try {
      const r = await gcalCall("/api/gcal/sync");
      setGcalMsg(`Hotovo. Nové: ${r.created}, upravené: ${r.updated}, odstránené: ${r.deleted}.`);
    } catch (e: any) {
      setGcalMsg(e.message === "REVOKED" ? "Prístup bol odvolaný. Prepoj kalendár znova." : "Synchronizácia zlyhala. Skús to znova.");
    }
    setGcalBusy(false);
  }

  async function gcalDisconnect() {
    if (!window.confirm("Odpojiť Google Kalendár? Udalosti, ktoré Ticklydo vytvorilo, sa z kalendára odstránia.")) return;
    setGcalBusy(true); setGcalMsg("");
    try {
      await gcalCall("/api/gcal/disconnect");
      setGcalMsg("Google Kalendár bol odpojený.");
    } catch {
      setGcalMsg("Odpojenie zlyhalo. Skús to znova.");
    }
    setGcalBusy(false);
  }

  const pwInputStyle: React.CSSProperties = {
    width: "100%", padding: "10px 12px", borderRadius: 10, boxSizing: "border-box",
    background: theme.card2, border: `1px solid ${theme.border}`, color: theme.text,
    fontSize: 16, outline: "none", fontFamily: "var(--font-geist-sans)",
  };

  async function changePassword() {
    setPwError(""); setPwDone("");
    const user = auth.currentUser;
    if (!user || !user.email) return;
    if (!pwOld) return setPwError("Zadaj svoje aktuálne heslo.");
    if (pwNew.length < 8) return setPwError("Nové heslo musí mať aspoň 8 znakov.");
    if (!/[A-Z]/.test(pwNew)) return setPwError("Nové heslo musí obsahovať aspoň jedno veľké písmeno.");
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(pwNew)) return setPwError("Nové heslo musí obsahovať aspoň jeden špeciálny znak.");
    if (pwNew !== pwNew2) return setPwError("Nové heslá sa nezhodujú.");
    if (pwNew === pwOld) return setPwError("Nové heslo musí byť iné ako aktuálne.");
    setPwBusy(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, pwOld));
      await updatePassword(user, pwNew);
      // aktualizuj aj uloženú reláciu tohto účtu (prepínanie účtov)
      try { await accountAuth(user.uid).updateCurrentUser(auth.currentUser); } catch {}
      setPwOld(""); setPwNew(""); setPwNew2("");
      setPwDone("Heslo bolo zmenené.");
    } catch (e: any) {
      const code = e?.code || "";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") setPwError("Aktuálne heslo nie je správne.");
      else if (code === "auth/too-many-requests") setPwError("Príliš veľa pokusov. Skús to o chvíľu.");
      else if (code === "auth/weak-password") setPwError("Nové heslo je príliš slabé.");
      else setPwError("Zmena hesla zlyhala. Skús to znova.");
    }
    setPwBusy(false);
  }

  async function sendSetPasswordEmail() {
    setPwError(""); setPwDone("");
    const user = auth.currentUser;
    if (!user?.email) return;
    setPwBusy(true);
    try {
      let sent = false;
      try {
        const r = await fetch("/api/send-reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email }),
        });
        sent = r.ok;
      } catch {}
      if (!sent) await sendPasswordResetEmail(auth, user.email);
      setPwDone("Poslali sme ti email s odkazom na nastavenie hesla.");
    } catch {
      setPwError("Email sa nepodarilo odoslať. Skús to znova.");
    }
    setPwBusy(false);
  }

  async function togglePush() {
    if (!uidNow || pushBusy) return;
    setPushBusy(true);
    setPushMsg("");
    if (pushOn) {
      await disablePush(uidNow);
      setPushOn(false);
    } else {
      const r = await enablePush(uidNow);
      if (r.ok) setPushOn(true);
      else setPushMsg(r.error || "Nepodarilo sa zapnúť upozornenia.");
    }
    setPushBusy(false);
  }
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Fotka z galérie: orežeme na štvorec 256×256 a zmenšíme (aby sa zmestila do databázy)
  function handlePhotoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoError("");
    if (!file.type.startsWith("image/")) { setPhotoError("Vyber obrázok (JPG, PNG…)."); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) { setPhotoError("Fotku sa nepodarilo spracovať."); URL.revokeObjectURL(url); return; }
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      setAvatarPhoto(canvas.toDataURL("image/jpeg", 0.85));
      setAvatarId("photo");
      setPickingAvatar(false);
    };
    img.onerror = () => { URL.revokeObjectURL(url); setPhotoError("Fotku sa nepodarilo načítať."); };
    img.src = url;
  }

  function applyColors() {
    setAppliedA(colorA);
    setAppliedB(colorB);
    setApplyLabel("✓ Aplikované!");
    setTimeout(() => setApplyLabel("Použiť farbu"), 1800);
  }

  function pickPreset(i: number) {
    setSelectedPreset(i);
    setColorA(PRESETS[i].a);
    setColorB(PRESETS[i].b);
    setAppliedA(PRESETS[i].a);
    setAppliedB(PRESETS[i].b);
  }

  async function changeAccountType(t: AccountType) {
    const u = getAuth(app).currentUser;
    if (!u || t === accountType) return;
    setTypeBusy(true);
    setTypeMsg("");
    try {
      await fsSetDoc(fsDoc(getFirestore(app), "users", u.uid), { accountType: t }, { merge: true });
      // firemný režim musí schváliť správca
      if (t === "company" && companyStatus !== "approved") await requestCompanyAccess();
      setTypeMsg("Uložené.");
    } catch (e) {
      setTypeMsg("Uloženie zlyhalo: " + (e instanceof Error ? e.message : String(e)));
    }
    setTypeBusy(false);
  }

  function handleToggle(i: number) {
    if (i === 0) setDarkMode(!darkMode);
    else setToggles(t => t.map((v, j) => j === i ? !v : v));
  }

  return (
    <div style={{
      flex: 1, overflowY: "auto",
      padding: "28px 28px 60px",
      display: "flex", flexDirection: "column", gap: 16,
      background: theme.bg, color: theme.text,
      fontFamily: "var(--font-geist-sans)",
      transition: "background .3s, color .3s",
    }}>
      <div style={{ fontSize: 22, fontWeight: 900, display: "flex", alignItems: "center", gap: 10 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={appliedA} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
        <span style={gradientText(grad)}>Profil & Nastavenia</span>
      </div>

      {/* Avatar & meno */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20,
        display: "flex", alignItems: "center", gap: 16, maxWidth: 480,
        transition: "background .3s", position: "relative",
      }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <div onClick={() => setPickingAvatar(v => !v)} style={{
            width: 64, height: 64, borderRadius: "50%",
            background: grad, padding: 4, cursor: "pointer",
            boxShadow: `0 4px 16px ${appliedA}55`,
          }}>
            <AvatarContent fallback={currentAvatar.svg(appliedA, appliedB)} />
          </div>
          <div style={{
            position: "absolute", bottom: 0, right: 0,
            width: 20, height: 20, borderRadius: "50%",
            background: grad, display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 10, cursor: "pointer", color: "#fff",
            boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
          }} onClick={() => setPickingAvatar(v => !v)}><EmojiText>✏️</EmojiText></div>

          {pickingAvatar && (
            <div style={{
              position: "absolute", top: 74, left: 0,
              background: theme.card, border: `1px solid ${theme.border}`,
              borderRadius: 16, padding: 12,
              zIndex: 100, boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
              width: 300, maxWidth: "calc(100vw - 48px)", maxHeight: "70vh", overflowY: "auto",
            }}>
              <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoFile} style={{ display: "none" }} />

              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: theme.muted, marginBottom: 8 }}>Fotka</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                {googlePhoto && (
                  <div onClick={() => { setAvatarId("google"); setPickingAvatar(false); }}
                    title="Fotka z tvojho Google účtu"
                    style={{
                      display: "flex", alignItems: "center", gap: 8, padding: "6px 12px 6px 6px", borderRadius: 999, cursor: "pointer",
                      background: avatarId === "google" ? grad : theme.card2,
                      border: avatarId === "google" ? `2px solid ${appliedA}` : "2px solid transparent",
                      color: avatarId === "google" ? "#fff" : theme.text, fontSize: 12.5, fontWeight: 700,
                    }}>
                    <img src={googlePhoto} alt="" referrerPolicy="no-referrer" style={{ width: 30, height: 30, borderRadius: "50%", objectFit: "cover" }} />
                    Z Google účtu
                  </div>
                )}
                <div onClick={() => fileRef.current?.click()}
                  style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "6px 14px 6px 6px", borderRadius: 999, cursor: "pointer",
                    background: avatarId === "photo" ? grad : theme.card2,
                    border: avatarId === "photo" ? `2px solid ${appliedA}` : "2px solid transparent",
                    color: avatarId === "photo" ? "#fff" : theme.text, fontSize: 12.5, fontWeight: 700,
                  }}>
                  {avatarPhoto
                    ? <img src={avatarPhoto} alt="" style={{ width: 30, height: 30, borderRadius: "50%", objectFit: "cover" }} />
                    : <span style={{ width: 30, height: 30, borderRadius: "50%", background: theme.card, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>+</span>}
                  Z galérie
                </div>
              </div>
              {photoError && <div style={{ color: "#ef4444", fontSize: 12, marginBottom: 6 }}>{photoError}</div>}

              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: theme.muted, margin: "12px 0 8px" }}>Emotikony</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 6 }}>
                {AVATAR_EMOJIS.map(e => {
                  const id = "emoji:" + e;
                  return (
                    <div key={e} onClick={() => { setAvatarId(id); setPickingAvatar(false); }}
                      style={{
                        aspectRatio: "1", borderRadius: 12, cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        background: theme.card2, fontSize: 26,
                        border: avatarId === id ? `2px solid ${appliedA}` : "2px solid transparent",
                      }}>
                      <Emoji char={e} size="70%" />
                    </div>
                  );
                })}
              </div>

              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: theme.muted, margin: "12px 0 8px" }}>Postavičky</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
                {AVATARS.map(a => (
                  <div key={a.id} onClick={() => { setAvatarId(a.id); setPickingAvatar(false); }}
                    style={{
                      aspectRatio: "1", borderRadius: 12, cursor: "pointer",
                      background: avatarId === a.id ? grad : theme.card2, padding: 6,
                      border: avatarId === a.id ? `2px solid ${appliedA}` : `2px solid transparent`,
                      transition: "all .15s",
                    }}>
                    {a.svg(appliedA, appliedB)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          {editingName ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <input autoFocus type="text" value={userName}
                onChange={e => setUserName(e.target.value)}
                placeholder="Tvoje meno..."
                onKeyDown={e => { if (e.key === "Enter") setEditingName(false); }}
                style={{
                  background: theme.card2, border: `1px solid ${theme.border}`,
                  borderRadius: 10, padding: "7px 12px", color: theme.text,
                  fontFamily: "var(--font-geist-sans)", fontWeight: 700, fontSize: 15,
                  outline: "none", flex: 1,
                }}
              />
              <button onClick={() => setEditingName(false)} style={{
                background: grad, border: "none", borderRadius: 10,
                padding: "7px 14px", color: "#fff", fontWeight: 800,
                fontSize: 13, cursor: "pointer", fontFamily: "var(--font-geist-sans)",
              }}>Uložiť</button>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{userName || "Pridaj svoje meno"}</div>
              <button onClick={() => setEditingName(true)} style={{
                background: "none", border: "none", cursor: "pointer", fontSize: 14, color: theme.muted, padding: 0,
              }}><EmojiText>✏️</EmojiText></button>
            </div>
          )}
          <div style={{ fontSize: 12, fontWeight: 600, color: theme.muted }}>{userEmail}</div>
        </div>
      </div>

      {/* Farba */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20,
        display: "flex", flexDirection: "column", gap: 16, maxWidth: 480,
        transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted }}><EmojiText>🎨</EmojiText> Farba aplikácie</div>
        <div style={{ height: 6, borderRadius: 4, background: grad }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
          {PRESETS.map((p, i) => (
            <div key={i} onClick={() => pickPreset(i)} style={{
              height: 48, borderRadius: 13, cursor: "pointer",
              background: `linear-gradient(135deg, ${p.a}, ${p.b})`,
              border: selectedPreset === i ? "3px solid #fff" : "3px solid transparent",
              boxShadow: selectedPreset === i ? "0 0 0 2px rgba(255,255,255,0.3)" : "none",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 16, color: "#fff", fontWeight: 900,
            }}>{selectedPreset === i ? "✓" : ""}</div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>Vlastná farba</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: theme.muted, marginTop: 2 }}>Nastav si akúkoľvek kombináciu</div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {[
              { val: colorA, set: (v: string) => { setColorA(v); setSelectedPreset(-1); }, label: "OD" },
              { val: colorB, set: (v: string) => { setColorB(v); setSelectedPreset(-1); }, label: "DO" },
            ].map((c, i) => (
              <div key={i} style={{ textAlign: "center" }}>
                <label style={{
                  display: "block", width: 36, height: 36, borderRadius: 10,
                  background: c.val, border: `2px solid ${theme.border}`, cursor: "pointer", overflow: "hidden",
                }}>
                  <input type="color" value={c.val} onChange={e => c.set(e.target.value)}
                    style={{ opacity: 0, width: 0, height: 0 }} />
                </label>
                <div style={{ fontSize: 10, fontWeight: 800, color: theme.muted, marginTop: 3 }}>{c.label}</div>
              </div>
            ))}
          </div>
        </div>
        <button onClick={applyColors} style={{
          background: grad, color: "#fff", border: "none", borderRadius: 13, padding: 14,
          fontFamily: "var(--font-geist-sans)", fontWeight: 800, fontSize: 14,
          cursor: "pointer", width: "100%", boxShadow: `0 6px 20px ${appliedA}55`,
        }}>{applyLabel}</button>
      </div>

      {/* Upozornenia v zariadení */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20, maxWidth: 480, transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, marginBottom: 14 }}>Upozornenia v zariadení</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>Push upozornenia</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: theme.muted, marginTop: 2, lineHeight: 1.5 }}>
              {pushOk
                ? "Termíny úloh a nové udalosti ti prídu na toto zariadenie, aj keď je aplikácia zatvorená."
                : "Tento prehliadač push upozornenia nepodporuje. Na iPhone najprv pridaj Ticklydo na plochu (Zdieľať → Pridať na plochu)."}
            </div>
          </div>
          {pushOk && (
            <div onClick={togglePush} style={{
              width: 44, height: 24, borderRadius: 12, cursor: pushBusy ? "default" : "pointer",
              background: pushOn ? grad : theme.border, position: "relative", transition: "background .25s",
              flexShrink: 0, opacity: pushBusy ? 0.6 : 1,
            }}>
              <div style={{
                position: "absolute", top: 3, left: pushOn ? 23 : 3, width: 18, height: 18, borderRadius: "50%",
                background: "#fff", transition: "left .25s", boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
              }} />
            </div>
          )}
        </div>
        {pushMsg && <div style={{ color: "#ef4444", fontSize: 12.5, marginTop: 10 }}>{pushMsg}</div>}
        <div style={{ fontSize: 11.5, color: theme.muted, marginTop: 10, lineHeight: 1.5 }}>
          Nastavenie platí pre tento účet na tomto zariadení. Ak používaš viac účtov, zapni ho v každom z nich.
        </div>
      </div>

      {/* Všeobecné */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20,
        display: "flex", flexDirection: "column", gap: 18, maxWidth: 480,
        transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted }}><EmojiText>🛠</EmojiText> Všeobecné</div>
        {[
          { name: "Tmavý režim", desc: "Prepni medzi tmavým a svetlým" },
          { name: "Notifikácie", desc: "Upozornenia o zmenách v projektoch" },
          { name: "Animácie",    desc: "Plynulé prechody a efekty" },
        ].map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{s.name}</div>
              <div style={{ fontSize: 11, fontWeight: 600, color: theme.muted, marginTop: 2 }}>{s.desc}</div>
            </div>
            <div onClick={() => handleToggle(i)} style={{
              width: 44, height: 24, borderRadius: 12, cursor: "pointer",
              background: i === 0 ? (darkMode ? grad : theme.border) : (toggles[i] ? grad : theme.border),
              position: "relative", transition: "background .25s", flexShrink: 0,
            }}>
              <div style={{
                position: "absolute", top: 3,
                left: (i === 0 ? darkMode : toggles[i]) ? 23 : 3,
                width: 18, height: 18, borderRadius: "50%",
                background: "#fff", transition: "left .25s",
                boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
              }} />
            </div>
          </div>
        ))}
      </div>

      {/* Typ účtu */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20, maxWidth: 480, transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, marginBottom: 12 }}>Typ účtu</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
          {ACCOUNT_TYPES.map(at => {
            const on = accountType === at.id;
            return (
              <button key={at.id} type="button" onClick={() => changeAccountType(at.id)} disabled={typeBusy} title={at.desc}
                style={{
                  padding: "12px 6px", borderRadius: 12, cursor: typeBusy ? "default" : "pointer", textAlign: "center",
                  background: on ? grad : theme.card2, color: on ? "#fff" : theme.text,
                  border: on ? `2px solid ${appliedA}` : "2px solid transparent",
                  fontFamily: "var(--font-geist-sans)", opacity: typeBusy && !on ? 0.6 : 1,
                }}>
                <div style={{ display: "flex", justifyContent: "center", marginBottom: 6, color: on ? "#fff" : appliedA }}><AccountTypeIcon type={at.id} size={24} /></div>
                <div style={{ fontSize: 13, fontWeight: 800 }}>{at.label}</div>
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: 12.5, color: theme.muted, lineHeight: 1.6, marginTop: 10 }}>
          {accountType ? ACCOUNT_TYPES.find(x => x.id === accountType)?.desc + "." : "Zatiaľ nemáš zvolený typ účtu. Vyber, na čo Ticklydo používaš."}
        </div>
        {accountType === "company" && (
          <div style={{
            marginTop: 10, padding: "10px 12px", borderRadius: 10, fontSize: 12.5, lineHeight: 1.6,
            background: companyStatus === "approved" ? "#16a34a18" : companyStatus === "rejected" ? "#ef444418" : "#f59e0b18",
            color: companyStatus === "approved" ? "#16a34a" : companyStatus === "rejected" ? "#ef4444" : "#d97706",
          }}>
            {companyStatus === "approved"
              ? "Firemný účet je schválený. Firemné nástroje nájdeš v bočnom paneli."
              : companyStatus === "rejected"
                ? "Žiadosť o firemný účet nebola schválená. Ak ide o omyl, napíš na support@ticklydo.com."
                : "Firemný účet čaká na schválenie správcom. Firemné nástroje sa ti sprístupnia hneď po schválení."}
            {companyStatus === "rejected" && (
              <button onClick={async () => { setTypeBusy(true); await requestCompanyAccess(); setTypeBusy(false); }} disabled={typeBusy}
                style={{ display: "block", marginTop: 8, background: "transparent", border: "1px solid currentColor", borderRadius: 8, padding: "6px 12px", color: "inherit", fontWeight: 700, fontSize: 12.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}>
                Požiadať znova
              </button>
            )}
          </div>
        )}
        {typeMsg && <div style={{ fontSize: 12.5, marginTop: 6, color: typeMsg === "Uložené." ? "#22c55e" : "#ef4444" }}>{typeMsg}</div>}
      </div>

      {/* Google Kalendár */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20, maxWidth: 480, transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, marginBottom: 12 }}>Google Kalendár</div>
        <div style={{ fontSize: 13, color: theme.muted, lineHeight: 1.6, marginBottom: 14 }}>
          {gcalOn
            ? `Termíny tvojich úloh a udalosti z projektov sa automaticky zapisujú do tvojho Google Kalendára.${gcalLast ? " Naposledy: " + new Date(gcalLast).toLocaleString("sk-SK") + "." : ""}`
            : "Prepoj si Google Kalendár a termíny úloh a udalosti z projektov sa ti budú samy zapisovať do kalendára v telefóne aj v počítači. Čítame len udalosti, ktoré vytvorí Ticklydo."}
        </div>
        {gcalMsg && <div style={{ fontSize: 12.5, marginBottom: 10, color: gcalMsg.startsWith("Hotovo") || gcalMsg.includes("prepojený") || gcalMsg.includes("odpojený") ? "#22c55e" : "#ef4444" }}>{gcalMsg}</div>}
        {gcalOn ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={gcalSyncNow} disabled={gcalBusy} style={{
              background: grad, border: "none", borderRadius: 10, padding: "11px 16px", color: "#fff",
              fontWeight: 800, fontSize: 14, cursor: gcalBusy ? "default" : "pointer", opacity: gcalBusy ? 0.6 : 1,
              fontFamily: "var(--font-geist-sans)",
            }}>{gcalBusy ? "Pracujem..." : "Synchronizovať teraz"}</button>
            <button onClick={gcalDisconnect} disabled={gcalBusy} style={{
              background: "transparent", border: `1px solid ${theme.border}`, borderRadius: 10, padding: "11px 16px", color: theme.text,
              fontWeight: 700, fontSize: 14, cursor: gcalBusy ? "default" : "pointer", fontFamily: "var(--font-geist-sans)",
            }}>Odpojiť</button>
          </div>
        ) : (
          <button onClick={gcalConnect} disabled={gcalBusy} style={{
              background: grad, border: "none", borderRadius: 10, padding: "11px 16px", color: "#fff",
              fontWeight: 800, fontSize: 14, cursor: gcalBusy ? "default" : "pointer", opacity: gcalBusy ? 0.6 : 1,
              fontFamily: "var(--font-geist-sans)",
            }}>{gcalBusy ? "Presmerovávam..." : "Prepojiť Google Kalendár"}</button>
        )}
      </div>

      {/* Zmena hesla */}
      <div style={{
        background: theme.card, border: `1px solid ${theme.border}`,
        borderRadius: 18, padding: 20, maxWidth: 480, transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: theme.muted, marginBottom: 14 }}>Heslo</div>
        {hasPassword ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input type="password" autoComplete="current-password" placeholder="Aktuálne heslo" value={pwOld} onChange={e => setPwOld(e.target.value)} style={pwInputStyle} />
            <input type="password" autoComplete="new-password" placeholder="Nové heslo" value={pwNew} onChange={e => setPwNew(e.target.value)} style={pwInputStyle} />
            {pwNew.length > 0 && (
              <div style={{ fontSize: 12, lineHeight: 1.6 }}>
                <div style={{ color: pwNew.length >= 8 ? "#22c55e" : "#ef4444" }}>{pwNew.length >= 8 ? "✓" : "✗"} Minimálne 8 znakov</div>
                <div style={{ color: /[A-Z]/.test(pwNew) ? "#22c55e" : "#ef4444" }}>{/[A-Z]/.test(pwNew) ? "✓" : "✗"} Veľké písmeno</div>
                <div style={{ color: /[!@#$%^&*(),.?":{}|<>]/.test(pwNew) ? "#22c55e" : "#ef4444" }}>{/[!@#$%^&*(),.?":{}|<>]/.test(pwNew) ? "✓" : "✗"} Špeciálny znak</div>
              </div>
            )}
            <input type="password" autoComplete="new-password" placeholder="Nové heslo znova" value={pwNew2} onChange={e => setPwNew2(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") changePassword(); }} style={pwInputStyle} />
            {pwError && <div style={{ color: "#ef4444", fontSize: 12.5 }}>{pwError}</div>}
            {pwDone && <div style={{ color: "#22c55e", fontSize: 12.5 }}>{pwDone}</div>}
            <button onClick={changePassword} disabled={pwBusy} style={{
              background: grad, border: "none", borderRadius: 10, padding: "11px 16px", color: "#fff",
              fontWeight: 800, fontSize: 14, cursor: pwBusy ? "default" : "pointer", opacity: pwBusy ? 0.6 : 1,
              fontFamily: "var(--font-geist-sans)",
            }}>{pwBusy ? "Ukladám..." : "Zmeniť heslo"}</button>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: 13, color: theme.muted, lineHeight: 1.6, marginBottom: 12 }}>
              Do účtu sa prihlasuješ cez Google, takže heslo v Ticklydo nemáš. Ak si chceš nastaviť vlastné heslo (a prihlasovať sa aj emailom), pošleme ti odkaz na email.
            </div>
            {pwError && <div style={{ color: "#ef4444", fontSize: 12.5, marginBottom: 8 }}>{pwError}</div>}
            {pwDone && <div style={{ color: "#22c55e", fontSize: 12.5, marginBottom: 8 }}>{pwDone}</div>}
            <button onClick={sendSetPasswordEmail} disabled={pwBusy} style={{
              background: grad, border: "none", borderRadius: 10, padding: "11px 16px", color: "#fff",
              fontWeight: 800, fontSize: 14, cursor: pwBusy ? "default" : "pointer", opacity: pwBusy ? 0.6 : 1,
              fontFamily: "var(--font-geist-sans)",
            }}>{pwBusy ? "Odosielam..." : "Poslať odkaz na nastavenie hesla"}</button>
          </div>
        )}
      </div>

      {/* Nebezpečná zóna */}
      <div style={{
        background: theme.card, border: `1px solid #ef4444`,
        borderRadius: 18, padding: 20,
        display: "flex", flexDirection: "column", gap: 12, maxWidth: 480,
        transition: "background .3s",
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: "#ef4444" }}><EmojiText>⚠️</EmojiText> Nebezpečná zóna</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: theme.muted }}>Po vymazaní účtu budú všetky tvoje dáta nenávratne odstránené.</div>
        <button onClick={async () => {
          if (!window.confirm("Naozaj chceš vymazať svoj účet? Táto akcia je nevratná.")) return;
          const user = auth.currentUser;
          if (!user) return;
          try {
            const { getFirestore, doc, deleteDoc } = await import("firebase/firestore");
            const db = getFirestore();
            await deleteDoc(doc(db, "users", user.uid));
            const deletedUid = user.uid;
            await user.delete();
            await removeAccount(deletedUid);
            window.location.href = "/";
          } catch (err: any) {
            if (err.code === "auth/requires-recent-login") {
              alert("Z bezpečnostných dôvodov sa musíš znova prihlásiť pred vymazaním účtu.");
              await logoutCurrent();
            } else {
              alert("Chyba pri mazaní účtu: " + err.message);
            }
          }
        }} style={{
          background: "transparent", border: "1px solid #ef4444",
          borderRadius: 13, padding: 14, color: "#ef4444",
          fontFamily: "var(--font-geist-sans)", fontWeight: 800, fontSize: 14,
          cursor: "pointer", width: "100%", transition: "background .2s",
        }}
        onMouseEnter={e => (e.currentTarget.style.background = "rgba(239,68,68,0.1)")}
        onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
        >Vymazať účet</button>
      </div>
    </div>
  );
}