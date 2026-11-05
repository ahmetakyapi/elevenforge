"use client";

/**
 * "Takımını izle": ağaçta bir kulübün üstüne gelince o kulübün oynadığı her
 * eşleşme yanar, geri kalanı söner — kupadaki yolu tek bakışta okunur.
 * Tek dinleyici, kökte; eşleşmeler `data-clubs` taşır. React yeniden
 * çizmez, yalnız `data-lit` öznitelikleri değişir (stiller craft.css § 15).
 */
import { useRef, type ReactNode } from "react";

export function CupFollow({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const current = useRef<string | null>(null);

  const light = (club: string | null) => {
    const el = root.current;
    if (!el || club === current.current) return;
    current.current = club;
    if (club) el.setAttribute("data-following", "");
    else el.removeAttribute("data-following");
    el.querySelectorAll<HTMLElement>(".cup-tie").forEach((tie) => {
      const on = club !== null && (tie.dataset.clubs ?? "").split(" ").includes(club);
      if (on) tie.setAttribute("data-lit", "");
      else tie.removeAttribute("data-lit");
    });
  };

  return (
    <div
      ref={root}
      onPointerOver={(e) => {
        const side = (e.target as Element).closest<HTMLElement>("[data-club]");
        light(side?.dataset.club ?? null);
      }}
      onPointerLeave={() => light(null)}
    >
      {children}
    </div>
  );
}
