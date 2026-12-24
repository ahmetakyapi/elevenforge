"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isActivePath, navTransition, sectionOf } from "./nav-items";

/**
 * Sayfa başlığı ve bölüm içi gezinme aynı satır: açık sayfa başlıktır,
 * kardeşleri yanında soluk durur. Ayrı bir sekme şeridi aynı kelimeyi iki kez
 * yazdırırdı.
 */
export function SectionTitle({ sub, right }: { sub?: ReactNode; right?: ReactNode }) {
  const pathname = usePathname();
  const section = sectionOf(pathname);
  if (!section) return null;
  return (
    <header className="page-head">
      <div className="page-head-text">
        <nav className="section-title" aria-label={`${section.label} Sayfaları`}>
          {section.pages.map(({ href, label }) =>
            isActivePath(pathname, href) ? (
              <h1 key={href} aria-current="page">
                {label}
              </h1>
            ) : (
              <Link key={href} href={href} transitionTypes={navTransition(pathname, href)}>
                {label}
              </Link>
            ),
          )}
        </nav>
        {sub && <p className="page-head-sub">{sub}</p>}
      </div>
      {right && <div className="page-head-right">{right}</div>}
    </header>
  );
}
