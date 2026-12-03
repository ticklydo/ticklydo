"use client";

import React, { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { initializeApp, getApps } from "firebase/app";
import AvatarContent from "./Avatar";
import { useTheme } from "../context/ThemeContext";
import GlobalSearch from "./GlobalSearch";
import AccountSwitcher, { useAccounts } from "./AccountSwitcher";
import { logoutCurrent } from "../utils/accounts";
import { useUserProfile, canUseCompanyTools } from "../utils/useUserProfile";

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

const AVATARS: Record<string, (c1: string, c2: string) => React.ReactElement> = {
  robot: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <rect x="16" y="20" width="32" height="28" rx="8" fill={c1}/>
      <rect x="22" y="28" width="8" height="8" rx="2" fill="white" opacity="0.9"/>
      <rect x="34" y="28" width="8" height="8" rx="2" fill="white" opacity="0.9"/>
      <rect x="24" y="30" width="4" height="4" rx="1" fill={c2}/>
      <rect x="36" y="30" width="4" height="4" rx="1" fill={c2}/>
      <rect x="27" y="40" width="10" height="3" rx="1.5" fill="white" opacity="0.7"/>
      <rect x="30" y="12" width="4" height="8" rx="2" fill={c1}/>
      <circle cx="32" cy="11" r="3" fill={c2}/>
      <rect x="8" y="26" width="6" height="12" rx="3" fill={c1}/>
      <rect x="50" y="26" width="6" height="12" rx="3" fill={c1}/>
    </svg>
  ),
  cat: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <ellipse cx="32" cy="36" rx="18" ry="16" fill={c1}/>
      <polygon points="16,22 12,8 22,18" fill={c1}/>
      <polygon points="48,22 52,8 42,18" fill={c1}/>
      <circle cx="25" cy="34" r="4" fill="white"/>
      <circle cx="39" cy="34" r="4" fill="white"/>
      <circle cx="26" cy="35" r="2" fill={c2}/>
      <circle cx="40" cy="35" r="2" fill={c2}/>
      <path d="M28 42 Q32 45 36 42" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
    </svg>
  ),
  fox: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <polygon points="32,8 16,28 20,28" fill={c1}/>
      <polygon points="32,8 48,28 44,28" fill={c1}/>
      <ellipse cx="32" cy="38" rx="18" ry="14" fill={c1}/>
      <circle cx="25" cy="35" r="4" fill="white"/>
      <circle cx="39" cy="35" r="4" fill="white"/>
      <circle cx="26" cy="36" r="2" fill={c2}/>
      <circle cx="40" cy="36" r="2" fill={c2}/>
    </svg>
  ),
  panda: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <circle cx="32" cy="36" r="18" fill="white"/>
      <circle cx="20" cy="24" r="8" fill={c1}/>
      <circle cx="44" cy="24" r="8" fill={c1}/>
      <circle cx="24" cy="35" r="5" fill={c1}/>
      <circle cx="40" cy="35" r="5" fill={c1}/>
      <circle cx="25" cy="36" r="1.5" fill={c2}/>
      <circle cx="41" cy="36" r="1.5" fill={c2}/>
    </svg>
  ),
  unicorn: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <ellipse cx="32" cy="38" rx="18" ry="14" fill="white"/>
      <path d="M32 8 L36 22 L28 22 Z" fill={c2}/>
      <circle cx="25" cy="36" r="4" fill="white"/>
      <circle cx="39" cy="36" r="4" fill="white"/>
      <circle cx="26" cy="37" r="2" fill={c2}/>
      <circle cx="40" cy="37" r="2" fill={c2}/>
    </svg>
  ),
  alien: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <ellipse cx="32" cy="34" rx="16" ry="20" fill={c1}/>
      <ellipse cx="24" cy="30" rx="6" ry="8" fill={c2} opacity="0.9"/>
      <ellipse cx="40" cy="30" rx="6" ry="8" fill={c2} opacity="0.9"/>
      <circle cx="24" cy="32" r="2" fill="#111"/>
      <circle cx="40" cy="32" r="2" fill="#111"/>
    </svg>
  ),
  ghost: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <path d="M14 52 L14 28 Q14 12 32 12 Q50 12 50 28 L50 52 L44 46 L38 52 L32 46 L26 52 L20 46 Z" fill={c1}/>
      <circle cx="24" cy="30" r="5" fill="white"/>
      <circle cx="40" cy="30" r="5" fill="white"/>
      <circle cx="25" cy="31" r="3" fill={c2}/>
      <circle cx="41" cy="31" r="3" fill={c2}/>
    </svg>
  ),
  dragon: (c1, c2) => (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <ellipse cx="32" cy="38" rx="16" ry="14" fill={c1}/>
      <polygon points="20,24 14,10 24,20" fill={c1}/>
      <polygon points="44,24 50,10 40,20" fill={c1}/>
      <circle cx="25" cy="35" r="4" fill="white"/>
      <circle cx="39" cy="35" r="4" fill="white"/>
      <circle cx="26" cy="36" r="2.5" fill={c2}/>
      <circle cx="40" cy="36" r="2.5" fill={c2}/>
    </svg>
  ),
};

const NAV: { id: string; label: string; path: string; svg: React.ReactElement }[] = [
  {
    id: "home", label: "Domov", path: "/home",
    svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  },
  {
    id: "weekly-plan", label: "Týždenný plán", path: "/weekly-plan",
    svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h2M14 14h2M8 17h2"/></svg>,
  },
  {
    id: "notes", label: "Poznámky", path: "/notes",
    svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
  },
  {
    id: "work", label: "Moja práca", path: "/work",
    svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>,
  },
  {
    id: "notifications", label: "Notifikácie", path: "/notifications",
    svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>,
  },
];

// Položka "Nástroje" — firemné nástroje (kalkulačka uhlíkovej stopy...), len pre firemné účty a správcu
const TOOLS_NAV = {
  id: "tools", label: "Firemné nástroje", path: "/tools",
  svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>,
};

// Položka "Admin" — zobrazí sa len správcovi (používateľ s poľom isAdmin: true)
const ADMIN_NAV = {
  id: "admin", label: "Admin: schvaľovanie registrácií", path: "/admin",
  svg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>,
};

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { darkMode, appliedA, appliedB, grad, theme, avatarId } = useTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isAuthed, setIsAuthed] = useState<boolean | null>(null);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [showAccounts, setShowAccounts] = useState(false);
  const { accounts: savedAccounts, unread: accountUnread, activeUid } = useAccounts();
  const otherUnread = savedAccounts.filter(a => a.uid !== activeUid).reduce((sum, a) => sum + (accountUnread[a.uid] || 0), 0);

  // Panel je verejne viditeľný aj na stránke zdieľanej poznámky (/notes/shared/[token]),
  // kam prichádzajú aj neprihlásení návštevníci z verejného odkazu.
  const isPublicSharedPage = pathname.startsWith("/notes/shared/");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => setIsAuthed(!!user));
    return () => unsub();
  }, []);

  // Odznak s počtom nečítaných notifikácií na ikonke "Notifikácie" — počúva v reálnom čase
  useEffect(() => {
    if (!isAuthed) { setUnreadCount(0); return; }
    const user = auth.currentUser;
    if (!user) return;
    let unsubNotif: (() => void) | null = null;
    (async () => {
      const { getFirestore, collection, query, where, onSnapshot } = await import("firebase/firestore");
      const db = getFirestore();
      const q = query(collection(db, "notifications"), where("userId", "==", user.uid), where("read", "==", false));
      unsubNotif = onSnapshot(q, (snap) => setUnreadCount(snap.size));
    })();
    return () => { if (unsubNotif) unsubNotif(); };
  }, [isAuthed]);

  // Správca: zisti, či má používateľ isAdmin, a počúvaj počet čakajúcich registrácií (odznak pri položke Admin)
  useEffect(() => {
    if (!isAuthed) { setIsAdmin(false); setPendingCount(0); return; }
    const user = auth.currentUser;
    if (!user) return;
    let unsubPending: (() => void) | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { getFirestore, doc, getDoc, collection, query, where, onSnapshot } = await import("firebase/firestore");
        const db = getFirestore();
        const me = await getDoc(doc(db, "users", user.uid));
        if (cancelled) return;
        const admin = me.exists() && me.data().isAdmin === true;
        setIsAdmin(admin);
        if (!admin) return;
        // odznak = čakajúce registrácie + čakajúce žiadosti o firemný účet
        let regs = 0, firms = 0;
        const unsubRegs = onSnapshot(
          query(collection(db, "users"), where("approved", "==", false)),
          (snap) => { regs = snap.docs.filter(d => d.data().rejected !== true).length; setPendingCount(regs + firms); },
          () => { regs = 0; setPendingCount(firms); }
        );
        const unsubFirms = onSnapshot(
          query(collection(db, "users"), where("accountType", "==", "company")),
          (snap) => {
            firms = snap.docs.filter(d => { const x = d.data(); return x.isAdmin !== true && x.companyStatus !== "approved" && x.companyStatus !== "rejected"; }).length;
            setPendingCount(regs + firms);
          },
          () => { firms = 0; setPendingCount(regs); }
        );
        unsubPending = () => { unsubRegs(); unsubFirms(); };
      } catch {
        setIsAdmin(false);
      }
    })();
    return () => { cancelled = true; if (unsubPending) unsubPending(); };
  }, [isAuthed]);

  const profile = useUserProfile();
  const navItems = [
    ...NAV,
    ...(isAuthed && canUseCompanyTools(profile) ? [TOOLS_NAV] : []),
    ...(isAdmin ? [ADMIN_NAV] : []),
  ];

  // Ak návštevník príde z verejného odkazu na poznámku a NIE JE prihlásený, klik na
  // čokoľvek v paneli namiesto navigácie zobrazí výzvu na prihlásenie. Prihlásený
  // používateľ (napr. si otvoril vlastný zdieľaný link) má panel plne funkčný ako inde.
  const guardedAction = (action: () => void) => {
    if (isPublicSharedPage && isAuthed === false) {
      setShowLoginPrompt(true);
      return;
    }
    action();
  };

  const avatarFn = AVATARS[avatarId] ?? AVATARS.robot;

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 720);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  function isActive(path: string) {
    return pathname === path || pathname.startsWith(path + "/");
  }

  function isProfileActive() {
    return pathname === "/profile";
  }

  return (
    <>
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />

      <aside style={{
        width: isMobile ? 52 : 72,
        background: theme.card,
        borderRight: `1px solid ${theme.border}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: isMobile ? "10px 0 14px" : "18px 0 24px",
        gap: isMobile ? 2 : 4,
        flexShrink: 0,
        transition: "background .3s, border-color .3s",
        zIndex: 50,
      }}>
        <img
          src="/IKONA.png"
          alt="TicklyDo"
          onClick={() => guardedAction(() => router.push("/home"))}
          style={{
            width: isMobile ? 32 : 42, height: isMobile ? 32 : 42, borderRadius: isMobile ? 10 : 13,
            marginBottom: isMobile ? 10 : 18, cursor: "pointer",
            objectFit: "contain",
          }}
        />

        <button
          title="Hľadať úlohy (Ctrl+K)"
          onClick={() => guardedAction(() => setSearchOpen(true))}
          style={{
            width: isMobile ? 36 : 46, height: isMobile ? 36 : 46, borderRadius: isMobile ? 10 : 13,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", border: "none",
            background: "transparent",
            color: theme.muted,
            transition: "all .2s",
          }}
          onMouseEnter={e => { e.currentTarget.style.background = theme.card2; e.currentTarget.style.color = appliedA; }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = theme.muted; }}
        >
          <svg width={isMobile ? 16 : 20} height={isMobile ? 16 : 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
        </button>

        <div style={{ width: isMobile ? 26 : 36, height: 1, background: theme.border, margin: "2px 0" }} />

        {navItems.map((item) => (
          <button
            key={item.id}
            title={item.label}
            onClick={() => guardedAction(() => router.push(item.path))}
            style={{
              width: isMobile ? 38 : 46, height: isMobile ? 38 : 46, borderRadius: isMobile ? 10 : 13,
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", border: "none",
              background: isActive(item.path) ? theme.card2 : "transparent",
              color: isActive(item.path) ? appliedA : theme.muted,
              position: "relative", transition: "all .2s",
            }}
          >
            {isActive(item.path) && (
              <span style={{
                position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)",
                width: 3, height: isMobile ? 18 : 24, borderRadius: "0 3px 3px 0",
                background: grad,
              }} />
            )}
            <span style={{ display: "flex", transform: isMobile ? "scale(0.8)" : "none" }}>{item.svg}</span>
            {item.id === "admin" && pendingCount > 0 && (
              <span style={{
                position: "absolute", top: isMobile ? 2 : 4, right: isMobile ? 2 : 4,
                minWidth: isMobile ? 14 : 16, height: isMobile ? 14 : 16, borderRadius: 8,
                background: "#ef4444", color: "#fff", fontSize: isMobile ? 8.5 : 9.5, fontWeight: 800,
                display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px",
                border: `1.5px solid ${theme.card}`, lineHeight: 1,
              }}>
                {pendingCount > 9 ? "9+" : pendingCount}
              </span>
            )}
            {item.id === "notifications" && unreadCount > 0 && (
              <span style={{
                position: "absolute", top: isMobile ? 2 : 4, right: isMobile ? 2 : 4,
                minWidth: isMobile ? 14 : 16, height: isMobile ? 14 : 16, borderRadius: 8,
                background: "#ef4444", color: "#fff", fontSize: isMobile ? 8.5 : 9.5, fontWeight: 800,
                display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px",
                border: `1.5px solid ${theme.card}`, lineHeight: 1,
              }}>
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        ))}

        <div style={{ width: isMobile ? 26 : 36, height: 1, background: theme.border, margin: "6px 0" }} />

        <button
          title="Profil & Nastavenia"
          onClick={() => guardedAction(() => router.push("/profile"))}
          style={{
            width: isMobile ? 38 : 46, height: isMobile ? 38 : 46, borderRadius: isMobile ? 10 : 13,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", border: "none",
            background: isProfileActive() ? theme.card2 : "transparent",
            color: isProfileActive() ? appliedA : theme.muted,
            position: "relative", transition: "all .2s",
          }}
        >
          {isProfileActive() && (
            <span style={{
              position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)",
              width: 3, height: isMobile ? 18 : 24, borderRadius: "0 3px 3px 0",
              background: grad,
            }} />
          )}
          <svg width={isMobile ? 16 : 20} height={isMobile ? 16 : 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
          </svg>
        </button>

        <div style={{ flex: 1 }} />

        <div
          onClick={() => guardedAction(() => setShowAccounts(v => !v))}
          style={{
            position: "relative",
            width: isMobile ? 28 : 36, height: isMobile ? 28 : 36, borderRadius: "50%",
            background: grad, padding: isMobile ? 2 : 3,
            cursor: "pointer", marginBottom: isMobile ? 6 : 8,
            boxShadow: `0 2px 10px ${appliedA}44`,
          }}
          title="Účty a prepínanie"
        >
          <AvatarContent fallback={avatarFn(appliedA, appliedB)} />
          {otherUnread > 0 && (
            <span style={{
              position: "absolute", top: -4, right: -4,
              minWidth: 16, height: 16, borderRadius: 8,
              background: "#ef4444", color: "#fff", fontSize: 9.5, fontWeight: 800,
              display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px",
              border: `1.5px solid ${theme.card}`, lineHeight: 1,
            }}>
              {otherUnread > 9 ? "9+" : otherUnread}
            </span>
          )}
        </div>
        {showAccounts && <AccountSwitcher isMobile={isMobile} onClose={() => setShowAccounts(false)} />}

        <button
          title="Odhlásiť sa"
          onClick={() => guardedAction(() => {
            logoutCurrent();
          })}
          style={{
            width: isMobile ? 38 : 46, height: isMobile ? 38 : 46, borderRadius: isMobile ? 10 : 13,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            gap: isMobile ? 2 : 3, cursor: "pointer", border: "none",
            background: "transparent", color: theme.muted,
            fontSize: isMobile ? 8.5 : 10, fontWeight: 700, transition: "color .2s",
          }}
          onMouseEnter={e => e.currentTarget.style.color = "#ef4444"}
          onMouseLeave={e => e.currentTarget.style.color = theme.muted}
        >
          <svg width={isMobile ? 15 : 18} height={isMobile ? 15 : 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
          {!isMobile && "Odhlásiť"}
        </button>
      </aside>

      {/* ── LOGIN PROMPT MODAL — zobrazí sa len neprihlásenému návštevníkovi na stránke zdieľanej poznámky ── */}
      {showLoginPrompt && (
        <div
          onClick={() => setShowLoginPrompt(false)}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 2000,
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: theme.card, borderRadius: 20, padding: 28, maxWidth: 380, width: "100%",
              border: `1px solid ${theme.border}`, boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
              textAlign: "center",
            }}
          >
            <img src="/IKONA.png" alt="TicklyDo" style={{ width: 48, height: 48, borderRadius: 14, margin: "0 auto 16px", display: "block", objectFit: "contain" }} />
            <div style={{ fontSize: 17, fontWeight: 800, color: theme.text, marginBottom: 8 }}>Prihlás sa do Ticklydo</div>
            <div style={{ fontSize: 13, color: theme.muted, lineHeight: 1.5, marginBottom: 22 }}>
              Táto poznámka je zdieľaná verejným odkazom. Pre prístup k ostatným funkciám Ticklydo sa najprv prihlás alebo si vytvor účet.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                onClick={() => router.push("/login")}
                style={{ background: grad, border: "none", borderRadius: 12, padding: "11px", color: "#fff", fontWeight: 800, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)", boxShadow: `0 4px 14px ${appliedA}44` }}
              >
                Prihlásiť sa
              </button>
              <button
                onClick={() => router.push("/register")}
                style={{ background: "none", border: `1px solid ${theme.border}`, borderRadius: 12, padding: "11px", color: theme.text, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}
              >
                Vytvoriť účet
              </button>
              <button
                onClick={() => setShowLoginPrompt(false)}
                style={{ background: "none", border: "none", padding: "6px", color: theme.muted, fontWeight: 600, fontSize: 12.5, cursor: "pointer", fontFamily: "var(--font-geist-sans)" }}
              >
                Zrušiť
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}