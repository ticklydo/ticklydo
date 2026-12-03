"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "../context/ThemeContext";
import CompanyGate from "./CompanyGate";
import LangSwitch, { useToolsLang } from "./LangSwitch";
import type { Dict } from "../utils/toolsI18n";

const TOOLS = [
  {
    path: "/tools/carbon",
    title: (t: Dict) => t.carbon.title,
    desc: (t: Dict) => t.tools.carbonDesc,
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
      </svg>
    ),
  },
  {
    path: "/tools/suppliers",
    title: (t: Dict) => t.sup.title,
    desc: (t: Dict) => t.tools.suppliersDesc,
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" />
        <path d="m3 7.5 9 4.5 9-4.5M12 12v9" />
      </svg>
    ),
  },
];

export default function ToolsPage() {
  const { theme, grad, appliedA } = useTheme();
  const router = useRouter();
  const { t } = useToolsLang();

  return (
    <CompanyGate>
      <div style={{ padding: "28px 24px 60px", maxWidth: 900, width: "100%", margin: "0 auto", color: theme.text, fontFamily: "var(--font-geist-sans)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 22 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>
              <span style={{ backgroundImage: grad, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>{t.tools.title}</span>
            </div>
            <div style={{ fontSize: 13.5, color: theme.muted }}>{t.tools.subtitle}</div>
          </div>
          <LangSwitch />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
          {TOOLS.map(tool => (
            <button key={tool.path} onClick={() => router.push(tool.path)} style={{
              textAlign: "left", background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 18,
              padding: 20, cursor: "pointer", color: theme.text, fontFamily: "var(--font-geist-sans)",
              transition: "border-color .2s, transform .2s",
            }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = appliedA; e.currentTarget.style.transform = "translateY(-2px)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = theme.border; e.currentTarget.style.transform = "none"; }}
            >
              <div style={{ width: 46, height: 46, borderRadius: 14, background: theme.card2, color: appliedA, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                {tool.icon}
              </div>
              <div style={{ fontSize: 15.5, fontWeight: 800, marginBottom: 6 }}>{tool.title(t)}</div>
              <div style={{ fontSize: 13, color: theme.muted, lineHeight: 1.55 }}>{tool.desc(t)}</div>
            </button>
          ))}
        </div>
      </div>
    </CompanyGate>
  );
}
