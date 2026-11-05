"use client";

/**
 * İmleç ışığı — üzerinde durulan `.glass` kartına imlecin konumunu yazar.
 *
 * Tek bir belge dinleyicisi, karta değil: otuz kartın her birine dinleyici
 * bağlamak yerine olay `closest(".glass")` ile hedefini bulur. Yazma işi
 * requestAnimationFrame ile kareye toplanır; React hiç yeniden çizmez.
 * Işığın kendisi CSS'te (`.glass` arka planının ilk katmanı, craft.css).
 *
 * Yalnız ince işaretçide ve hareketi azaltmayan okuyucuda çalışır.
 */
import { useEffect } from "react";

export function PointerLight() {
  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || reduce.matches) return;

    let frame = 0;
    let target: HTMLElement | null = null;
    let x = 0;
    let y = 0;

    const flush = () => {
      frame = 0;
      if (!target) return;
      const box = target.getBoundingClientRect();
      target.style.setProperty("--mx", `${x - box.left}px`);
      target.style.setProperty("--my", `${y - box.top}px`);
    };

    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(".glass") as HTMLElement | null;
      target = el;
      if (!el) return;
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(flush);
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      document.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
