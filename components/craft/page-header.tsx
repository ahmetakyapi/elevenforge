import type { ReactNode } from "react";

/**
 * Sayfa başlığı: ikon karosu, başlık, alt satır ve altından ışıkla çizilen
 * saha çizgisi (craft.css § 7). Altı sayfa aynı bloğu elle tekrar ediyordu;
 * şimdi tek yerde. `tone` ikon karosunun rengi (CSS değişkeni).
 */
export function PageHeader({
  icon,
  title,
  sub,
  tone = "var(--accent)",
  right,
}: {
  icon: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  tone?: string;
  right?: ReactNode;
}) {
  return (
    <header className="page-head" style={{ ["--tone" as string]: tone }}>
      <div className="page-head-icon" aria-hidden>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <h1 className="page-head-title">{title}</h1>
        {sub && <p className="page-head-sub">{sub}</p>}
      </div>
      {right && <div className="page-head-right">{right}</div>}
    </header>
  );
}
