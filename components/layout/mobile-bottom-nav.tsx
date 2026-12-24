"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_SECTIONS, navTransition, sectionOf } from "./nav-items";
import s from "./shell.module.css";

export function MobileBottomNav() {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  return (
    <nav className={s.dock} aria-label="Ana Menü" style={{ viewTransitionName: "mobile-nav" }}>
      {NAV_SECTIONS.map((sec) => (
        <Link
          key={sec.label}
          href={sec.pages[0].href}
          transitionTypes={navTransition(pathname, sec.pages[0].href)}
          aria-current={sec === active ? "true" : undefined}
        >
          <sec.Icon size={21} strokeWidth={1.7} aria-hidden />
          {sec.label}
        </Link>
      ))}
    </nav>
  );
}
