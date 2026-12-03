"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "../context/ThemeContext";
import { LANGS, Lang, getToolsLang, setToolsLang, subscribeToolsLang, tr } from "../utils/toolsI18n";

// aktuálny jazyk firemných nástrojov + slovník
export function useToolsLang() {
  const lang = useSyncExternalStore<Lang>(subscribeToolsLang, getToolsLang, () => "sk");
  return { lang, t: tr(lang), setLang: setToolsLang };
}

// prepínač SK | EN do hlavičky nástroja
export default function LangSwitch() {
  const { theme, appliedA } = useTheme();
  const { lang, t, setLang } = useToolsLang();
  return (
    <div role="radiogroup" aria-label={t.common.langLabel}
      style={{ display: "inline-flex", padding: 3, gap: 2, borderRadius: 11, border: `1px solid ${theme.border}`, background: theme.card, flexShrink: 0 }}>
      {LANGS.map(l => {
        const on = l === lang;
        return (
          <button key={l} role="radio" aria-checked={on} onClick={() => setLang(l)}
            title={l === "sk" ? "Slovenčina" : "English"}
            style={{
              minWidth: 38, padding: "6px 10px", borderRadius: 8, border: "none", cursor: on ? "default" : "pointer",
              background: on ? appliedA : "transparent", color: on ? "#fff" : theme.muted,
              fontSize: 12, fontWeight: 800, letterSpacing: 0.5, fontFamily: "var(--font-geist-sans)",
            }}>{l.toUpperCase()}</button>
        );
      })}
    </div>
  );
}
