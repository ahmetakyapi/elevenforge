"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { Crest } from "@/components/ui/primitives";
import { LogoLockup } from "@/components/brand/logo";
import { LeagueSwitcher, type OwnedLeague } from "@/app/(app)/league-switcher";
import { PushSubscribeButton } from "@/components/push-subscribe";
import { MobileDrawer } from "./mobile-drawer";
import { signOutAction } from "@/app/(app)/session-actions";
import { NavOverflow } from "./nav-overflow";
import { ThemeToggle } from "@/components/tweaks/theme-toggle";
import { NAV_MAIN, isActivePath, navTransition } from "./nav-items";

export function TopNav({
  owned,
  currentLeagueId,
  currentLeagueName,
  balanceCents,
  clubCrest,
}: {
  owned: OwnedLeague[];
  currentLeagueId: string | null;
  currentLeagueName: string | null;
  balanceCents: number | null;
  clubCrest: { clubId: string; color: string; color2: string; short: string } | null;
}) {
  const pathname = usePathname();
  const current =
    currentLeagueId && currentLeagueName
      ? owned.find((o) => o.leagueId === currentLeagueId) ?? {
          leagueId: currentLeagueId,
          leagueName: currentLeagueName,
          clubId: "",
          clubName: "",
        }
      : null;
  const balanceLabel =
    balanceCents !== null
      ? `€${(balanceCents / 100 / 1_000_000).toFixed(1)}M`
      : "—";

  return (
    <header
      className="topnav"
      style={{
        viewTransitionName: "site-header",
        position: "sticky",
        top: 0,
        zIndex: 40,
        borderBottom: "1px solid var(--border)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        background: "color-mix(in oklab, var(--bg) 82%, transparent)",
      }}
    >
      <div
        data-topnav-container
        style={{
          maxWidth: 1600,
          margin: "0 auto",
          padding: "12px 24px",
          display: "flex",
          alignItems: "center",
          gap: 16,
        }}
      >
        <Link
          href="/"
          style={{ display: "flex", alignItems: "center", textDecoration: "none" }}
        >
          <LogoLockup size={18} icon="anvil" />
        </Link>

        <nav
          className="desktop-only"
          aria-label="Ana Menü"
          style={{
            display: "flex",
            gap: 2,
            flex: 1,
            marginLeft: 20,
            // No overflowX: the secondary links moved into NavOverflow, so the
            // primary row fits. A horizontal scrollbar on top-level navigation
            // hides where you are going.
            flexWrap: "nowrap",
            minWidth: 0,
          }}
        >
          {NAV_MAIN.map(({ href, label, Icon, tier }) => {
            const active = isActivePath(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                transitionTypes={navTransition(pathname, href)}
                aria-current={active ? "page" : undefined}
                className={`topnav-link${tier === 2 ? " topnav-tier-2" : ""}`}
                data-active={active || undefined}
              >
                {active && <span className="topnav-pill" aria-hidden />}
                <Icon className="topnav-link-icon" size={14} strokeWidth={1.6} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>

        <div data-topnav-right style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <NavOverflow />
          <ThemeToggle compact />
          <PushSubscribeButton />
          <MobileDrawer />
          <div className="v-divider desktop-only" style={{ height: 22 }} />
          {clubCrest && (
            <span data-topnav-crest style={{ display: "inline-flex" }}>
              <Crest
                clubId={clubCrest.clubId}
                size={28}
                club={{
                  color: clubCrest.color,
                  color2: clubCrest.color2,
                  short: clubCrest.short,
                }}
              />
            </span>
          )}
          {current && (
            <span data-topnav-league className="desktop-only">
              <LeagueSwitcher current={current} owned={owned} />
            </span>
          )}
          {/* There was no way to sign out anywhere in the app. */}
          <form action={signOutAction} className="desktop-only">
            <button
              type="submit"
              className="btn btn-ghost btn-sm"
              title="Çıkış Yap"
              aria-label="Çıkış Yap"
            >
              <LogOut size={14} strokeWidth={1.6} />
            </button>
          </form>
          <span
            data-topnav-balance
            className="t-mono"
            style={{ fontSize: 13, color: "var(--emerald)" }}
          >
            {balanceLabel}
          </span>
        </div>
      </div>
    </header>
  );
}
