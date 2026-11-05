import type { CSSProperties } from "react";

/**
 * Maç günü afişinin süsleri — ikisi de sunucuda çizilir, JS yok.
 *
 * MatchdayBackdrop: ev sahibinin rengi soldan, deplasmanınki sağdan kartı
 * aydınlatır; arkada orta saha çizgisi ve orta yuvarlak. Her fikstür kendi
 * renkleriyle gelir, afiş her hafta başka görünür.
 *
 * SeasonTicks: sezonun her haftası bir çentik. Geçen haftalar dolu, içinde
 * bulunulan hafta yanıp söner; sezonun neresinde olunduğu tek bakışta okunur.
 */
export function MatchdayBackdrop({
  home,
  away,
  centered = false,
}: {
  home?: string;
  away?: string;
  /** Saha çizgileri kartın ortasında, tam genişlikte (maç tabelası). */
  centered?: boolean;
}) {
  const h = home ?? "var(--accent)";
  const a = away ?? "var(--accent-2)";
  return (
    <div
      aria-hidden
      className="matchday-backdrop"
      data-centered={centered || undefined}
      style={{ "--home": h, "--away": a } as CSSProperties}
    >
      <svg className="matchday-lines" viewBox="0 0 800 320" preserveAspectRatio="xMidYMid slice">
        <line x1="400" y1="-10" x2="400" y2="330" />
        <circle cx="400" cy="160" r="92" />
        <circle cx="400" cy="160" r="3.5" className="dot" />
        <rect x="-2" y="70" width="96" height="180" />
        <rect x="706" y="70" width="96" height="180" />
        <path d="M94 118 A60 60 0 0 1 94 202" />
        <path d="M706 118 A60 60 0 0 0 706 202" />
      </svg>
    </div>
  );
}

export function SeasonTicks({ week, length }: { week: number; length: number }) {
  const ticks = Array.from({ length }, (_, i) => i + 1);
  return (
    <div
      className="season-ticks"
      role="img"
      aria-label={`Sezonun ${length} haftasından ${week}. hafta`}
    >
      {ticks.map((t) => (
        <span
          key={t}
          data-state={t < week ? "done" : t === week ? "now" : undefined}
          style={{ "--i": t } as CSSProperties}
        />
      ))}
    </div>
  );
}
