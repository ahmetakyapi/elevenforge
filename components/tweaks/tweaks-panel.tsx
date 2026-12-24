"use client";

import { Check, Moon, Sun } from "lucide-react";
import { useState } from "react";

type Theme = "dark" | "light";
type AccentKey = "indigo" | "emerald" | "cyan" | "gold" | "rose";

const ACCENTS: Record<AccentKey, { main: string; label: string }> = {
  indigo: { main: "#6366f1", label: "İndigo" },
  emerald: { main: "#10b981", label: "Zümrüt" },
  cyan: { main: "#22d3ee", label: "Camgöbeği" },
  gold: { main: "#facc15", label: "Altın" },
  rose: { main: "#f43f5e", label: "Gül" },
};

const STORAGE_KEY = "ef.tweaks";

type StoredTweaks = { theme?: Theme; accent?: AccentKey };

function readInitial(): Required<StoredTweaks> {
  if (typeof window === "undefined") {
    return { theme: "dark", accent: "indigo" };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { theme: "dark", accent: "indigo" };
    const parsed = JSON.parse(raw) as StoredTweaks;
    return {
      theme: parsed.theme ?? "dark",
      accent: parsed.accent ?? "indigo",
    };
  } catch {
    return { theme: "dark", accent: "indigo" };
  }
}

/**
 * Tema ve vurgu rengi. Masaüstünde "Diğer Sayfalar" menüsünün, telefonda ana
 * menünün altında durur; köşede yüzen dişli kaldırıldı (içeriğin ve sohbetin
 * gönder düğmesinin üstünü örtüyordu).
 *
 * Yalnız menü açıkken bağlanır, bu yüzden ilk değeri doğrudan depodan okur.
 * Sayfa yüklenirken kayıtlı değeri uygulayan app/layout.tsx'teki satır içi
 * betik.
 */
export function AppearanceControls() {
  const [{ theme, accent }, setLook] = useState(readInitial);

  const apply = (next: Required<StoredTweaks>) => {
    setLook(next);
    // Satır içi `--accent` DEĞİL: temanın kendi koyu tonunu ezerdi.
    document.documentElement.setAttribute("data-theme", next.theme);
    document.documentElement.setAttribute("data-accent", next.accent);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new Event("ef:look"));
  };

  return (
    <div className="look">
      <div>
        <span className="t-label">Tema</span>
        <div className="look-themes">
          {(["dark", "light"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`chip ${theme === t ? "active" : ""}`}
              aria-pressed={theme === t}
              onClick={() => apply({ theme: t, accent })}
            >
              {t === "dark" ? <Moon size={14} strokeWidth={1.8} aria-hidden /> : <Sun size={14} strokeWidth={1.8} aria-hidden />}
              {t === "dark" ? "Koyu" : "Açık"}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="t-label">Vurgu Rengi</span>
        <div className="look-accents">
          {(Object.entries(ACCENTS) as Array<[AccentKey, { main: string; label: string }]>).map(([k, v]) => (
            <button
              key={k}
              type="button"
              className="look-accent"
              style={{ ["--sw" as string]: v.main }}
              aria-label={v.label}
              title={v.label}
              aria-pressed={accent === k}
              onClick={() => apply({ theme, accent: k })}
            >
              {accent === k && <Check size={16} strokeWidth={2.4} color="#0b1020" aria-hidden />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
