"use client";

/**
 * The light/dark switch, where people look for it.
 *
 * The theme already existed but the only way to reach it was a 40px unlabelled
 * gear pinned to the bottom-right corner, which is where a debug panel lives,
 * not a preference anyone is expected to find. This puts the choice in the two
 * places a visitor actually looks: the app's top bar and the landing header.
 *
 * It reads and writes the SAME localStorage key as the tweaks panel
 * (`ef.tweaks`) and stamps the same `data-theme` attribute, so the two controls
 * are two views of one setting rather than two settings that disagree. The
 * shape is `{ theme, accent }`; accent is preserved on write so toggling the
 * theme does not silently reset someone's accent colour.
 */
import { useSyncExternalStore, type MouseEvent } from "react";
import { Moon, Sun } from "lucide-react";

let activeTransition: ViewTransition | null = null;

const STORAGE_KEY = "ef.tweaks";
type Theme = "dark" | "light";

function readTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return "dark";
    const parsed = JSON.parse(raw) as { theme?: Theme };
    return parsed.theme === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("ef:look", onChange);
  return () => window.removeEventListener("ef:look", onChange);
}

export function ThemeToggle() {
  // Sunucu koyu çizer; gerçek değer bağlanınca depodan okunur.
  const theme = useSyncExternalStore(subscribe, readTheme, () => null);

  const apply = (next: Theme) => {
    document.documentElement.setAttribute("data-theme", next);
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...parsed, theme: next }),
      );
    } catch {
      /* storage blocked — the attribute is still applied for this session */
    }
    window.dispatchEvent(new Event("ef:look"));
  };

  /*
   * Yeni tema tıklanan noktadan büyüyen bir daireyle açılır (craft.css § 6,
   * dev-starter guides/03-theming.md § 3). Çapraz solma iki temanın arasında
   * hiçbir temaya ait olmayan bir gri gösterirdi. Üst üste iki tıklamada
   * sınıfı yalnız en son başlayan geçiş kaldırır.
   */
  const switchWithReveal = (e: MouseEvent<HTMLButtonElement>, next: Theme) => {
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof document.startViewTransition !== "function") {
      apply(next);
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.detail > 0 ? e.clientX : box.left + box.width / 2;
    const y = e.detail > 0 ? e.clientY : box.top + box.height / 2;
    root.style.setProperty("--vt-x", `${x}px`);
    root.style.setProperty("--vt-y", `${y}px`);
    root.classList.add("theme-switching");
    const transition = document.startViewTransition(() => apply(next));
    activeTransition = transition;
    void transition.finished.finally(() => {
      if (activeTransition !== transition) return;
      activeTransition = null;
      root.classList.remove("theme-switching");
    });
  };

  const isLight = theme === "light";
  const label = isLight ? "Koyu temaya geç" : "Açık temaya geç";

  return (
    <button
      type="button"
      onClick={(e) => switchWithReveal(e, isLight ? "dark" : "light")}
      title={label}
      aria-label={label}
      aria-pressed={theme ? isLight : undefined}
      className="btn btn-ghost"
      style={{ width: 44, padding: 0, opacity: theme ? 1 : 0 }}
    >
      {isLight ? (
        <Moon size={18} strokeWidth={1.7} />
      ) : (
        <Sun size={18} strokeWidth={1.7} />
      )}
    </button>
  );
}
