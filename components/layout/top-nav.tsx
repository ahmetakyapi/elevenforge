"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoLockup } from "@/components/brand/logo";
import type { KitClub } from "@/components/ui/crest";
import { ClubMenu, type OwnedLeague } from "./club-menu";
import { NAV_SECTIONS, navTransition, sectionOf } from "./nav-items";
import s from "./shell.module.css";

export function TopNav({
  owned,
  leagueId,
  clubName,
  balanceCents,
  crest,
}: {
  owned: OwnedLeague[];
  leagueId: string | null;
  clubName: string | null;
  balanceCents: number | null;
  crest: KitClub | null;
}) {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  const balance = balanceCents !== null ? `€${(balanceCents / 100 / 1_000_000).toFixed(1).replace(".", ",")}M` : null;

  return (
    <header className={s.bar} style={{ viewTransitionName: "site-header" }}>
      <div className={s.barInner}>
        <Link href="/dashboard" aria-label="ElevenForge, ana sayfa" className={s.logo}>
          <LogoLockup size={18} icon="anvil" />
        </Link>
        <nav className={s.nav} aria-label="Ana Menü">
          {NAV_SECTIONS.map((sec) => (
            <Link
              key={sec.label}
              href={sec.pages[0].href}
              transitionTypes={navTransition(pathname, sec.pages[0].href)}
              aria-current={sec === active ? "true" : undefined}
            >
              {sec === active && <span className={s.pill} aria-hidden />}
              {sec.label}
            </Link>
          ))}
        </nav>
        {balance && (
          <Link href="/finances" className={s.money} aria-label={`Kasa ${balance}, finans sayfasını aç`}>
            {balance}
          </Link>
        )}
        <ClubMenu crest={crest} clubName={clubName} leagueId={leagueId} owned={owned} balance={balance} />
      </div>
    </header>
  );
}
