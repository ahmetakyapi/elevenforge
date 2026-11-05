"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navTransition } from "./nav-items";
import {
  ArrowLeftRight,
  Home,
  Play,
  Target,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  Icon: LucideIcon;
};

const ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Ana",      Icon: Home },
  { href: "/squad",     label: "Kadro",    Icon: Users },
  { href: "/transfer",  label: "Transfer", Icon: ArrowLeftRight },
  { href: "/tactic",    label: "Taktik",   Icon: Target },
  { href: "/cup",       label: "Kupa",     Icon: Trophy },
  { href: "/match",     label: "Maç",      Icon: Play },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="mobile-only"
      aria-label="Ana Menü"
      style={{
        viewTransitionName: "mobile-nav",
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        display: "grid",
        gridTemplateColumns: "repeat(6, 1fr)",
        background: "color-mix(in oklab, var(--bg) 90%, transparent)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderTop: "1px solid var(--border)",
        padding: "8px 4px calc(10px + env(safe-area-inset-bottom, 0px))",
      }}
    >
      {ITEMS.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            transitionTypes={navTransition(pathname, href, ITEMS)}
            aria-current={active ? "page" : undefined}
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 3,
              padding: "6px 0",
              textDecoration: "none",
              color: active ? "var(--accent)" : "var(--muted)",
              fontFamily: "var(--font-manrope)",
              fontWeight: 600,
              fontSize: 12,
              transition: "color var(--t) var(--ease)",
            }}
          >
            {active && <span className="mobile-nav-pill" aria-hidden />}
            <Icon size={18} strokeWidth={1.6} aria-hidden />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
