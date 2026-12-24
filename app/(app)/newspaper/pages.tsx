"use client";

import { useState, type ReactNode } from "react";
import s from "./newspaper.module.css";

/**
 * Gazetenin sayfaları. Tek uzun şerit on bir ekran sürüyordu; gerçek gazete
 * gibi sayfa sayfa çevrilir, her sayfanın tek konusu vardır.
 */
export function Pages({ pages }: { pages: Array<{ title: string; body: ReactNode }> }) {
  const [at, setAt] = useState(0);
  return (
    <>
      <div className={s.tabs} role="tablist" aria-label="Gazetenin sayfaları">
        {pages.map((p, i) => (
          <button
            key={p.title}
            type="button"
            role="tab"
            id={`paper-tab-${i}`}
            aria-selected={i === at}
            aria-controls="paper-page"
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              const next = (at + step + pages.length) % pages.length;
              setAt(next);
              document.getElementById(`paper-tab-${next}`)?.focus();
            }}
          >
            {p.title}
          </button>
        ))}
      </div>
      <div key={at} id="paper-page" role="tabpanel" aria-labelledby={`paper-tab-${at}`} className={s.sheet}>
        {pages[at].body}
      </div>
    </>
  );
}
