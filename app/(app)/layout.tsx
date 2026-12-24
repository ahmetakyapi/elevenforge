import type { ReactNode } from "react";
import { TopNav } from "@/components/layout/top-nav";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { LeagueTick } from "@/components/league-tick";
import { ToastProvider } from "@/components/ui/toast";
import { FooterCredit } from "@/components/layout/footer-credit";
import { leagueClock } from "@/lib/queries/league-clock";
import { tryLeagueContext } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await tryLeagueContext();
  const clock = ctx ? await leagueClock(ctx.league.id) : null;
  return (
    <ToastProvider>
      {/* A column, so the footer sits at the bottom of the window on short
          pages (an empty match or newspaper screen) instead of floating
          mid-screen with the background showing underneath it. The height
          lives in `.app-shell` (globals.css): below 900px the fixed bottom
          nav covers the window's last 70px, and a full-height shell put the
          footer underneath it. */}
      <div
        className="app-shell"
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <TopNav
          owned={ctx?.ownedLeagues ?? []}
          leagueId={ctx?.league.id ?? null}
          clubName={ctx?.club.name ?? null}
          balanceCents={ctx?.club.balanceCents ?? null}
          crest={ctx ? { color: ctx.club.color, color2: ctx.club.color2, short: ctx.club.shortName } : null}
        />
        <main data-page-enter style={{ flex: "1 0 auto" }}>
          {children}
        </main>
        {clock && <LeagueTick matchAt={clock.matchAt?.getTime() ?? null} nextAt={clock.nextAt?.getTime() ?? null} />}
        <FooterCredit />
        <MobileBottomNav />
      </div>
    </ToastProvider>
  );
}
