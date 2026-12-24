"use client";

/**
 * "Takımını izle": ağaçta bir kulübün üstüne gelince o kulübün oynadığı her
 * eşleşme yanar, geri kalanı söner; kupadaki yolu tek bakışta okunur.
 * Tek dinleyici, kökte; eşleşmeler `data-clubs` taşır. React yeniden
 * çizmez, yalnız `data-lit` öznitelikleri değişir (stiller cup.module.css).
 */
import { useRef, type ReactNode } from "react";

export function CupFollow({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const current = useRef<string | null>(null);

  const light = (club: string | null) => {
    const el = root.current;
    if (!el || club === current.current) return;
    current.current = club;
    el.toggleAttribute("data-following", club !== null);
    el.querySelectorAll<HTMLElement>("[data-clubs]").forEach((tie) => {
      tie.toggleAttribute("data-lit", club !== null && (tie.dataset.clubs ?? "").split(" ").includes(club));
    });
  };

  return (
    <div
      ref={root}
      className={className}
      onPointerOver={(e) => {
        if (e.pointerType === "touch") return;
        const side = (e.target as Element).closest<HTMLElement>("[data-club]");
        light(side?.dataset.club ?? null);
      }}
      onPointerLeave={() => light(null)}
    >
      {children}
    </div>
  );
}
