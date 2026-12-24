import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadDashboardData } from "@/lib/queries/dashboard";
import { requireLeagueContext } from "@/lib/session";
import { goalLabel, type BoardGoal } from "@/lib/season-rules";
import { SPONSORS } from "@/lib/sponsors";
import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { PageHeader } from "@/components/craft/page-header";
import { BoardBanner } from "./board-banner";
import { NextMatch } from "./next-match";
import { PlayNextRoundButton } from "./play-round-button";
import { PressWidget } from "./press-widget";
import { SponsorWidget } from "./sponsor-widget";
import { SpyButton } from "./spy-button";
import { StaffWidget } from "./staff-widget";
import { StreakBanner } from "./streak-banner";
import { TableWindow } from "./table-window";
import { UpgradeWidget } from "./upgrade-widget";
import s from "./dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ana Sayfa" };

function parseSponsor(json: string | null) {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Ana ekranın tek işi: sıradaki maça hazırlanmak. Altında yalnız iki cevap
 * var, "benden ne bekleniyor" ve "neredeyim". Lig akışı Sohbet'te, tablonun
 * tamamı Lig'de.
 */
export default async function DashboardPage() {
  const ctx = await requireLeagueContext();
  const d = await loadDashboardData(ctx);
  // playNextRound'un kendi iki koşulu: özellik açık, ve ya herkes
  // oynatabiliyor ya da kurucu sensin.
  const canPlay =
    ctx.league.manualAdvanceEnabled &&
    (!ctx.league.commissionerOnlyAdvance || ctx.isCommissioner);
  const out = [
    d.squadStatus.injured > 0 && `${d.squadStatus.injured} sakat`,
    d.squadStatus.suspended > 0 && `${d.squadStatus.suspended} cezalı`,
  ].filter(Boolean);

  return (
    <div className="page">
      <LiveRefresh intervalMs={30_000} />
      <PageHeader
        title={d.myClub.name}
        sub={[`Sezon ${d.leagueInfo.seasonNumber}, ${d.leagueInfo.weekNumber}. hafta`, ...out].join(", ")}
      />

      <NextMatch
        data={d}
        timeZone={ctx.league.timeZone}
        actions={
          <>
            {d.nextFixture && (
              <Link href="/tactic" className="btn btn-primary btn-lg">
                Taktiği Hazırla
              </Link>
            )}
            {d.nextFixture && <SpyButton spied={d.nextFixture.spied} />}
            {canPlay && d.nextFixture && <PlayNextRoundButton week={d.nextFixture.week} />}
          </>
        }
      />

      <div className={s.columns}>
        <section aria-labelledby="club-work">
          <h2 id="club-work" className={s.heading}>
            Kulüp İşleri
          </h2>
          <div className={`glass ${s.list}`}>
            <StreakBanner streak={d.streak} />
            <PressWidget />
            <SponsorWidget
              active={parseSponsor(ctx.club.activeSponsorJson)}
              offers={SPONSORS}
              prestige={ctx.club.prestige}
            />
            <StaffWidget staffJson={ctx.club.staffJson} />
            <UpgradeWidget stadiumLevel={ctx.club.stadiumLevel} trainingLevel={ctx.club.trainingLevel} />
            <BoardBanner
              goal={ctx.club.boardSeasonGoal as BoardGoal}
              label={goalLabel(ctx.club.boardSeasonGoal as BoardGoal)}
              confidence={ctx.club.boardConfidence}
              rank={d.myClub.position}
              size={d.division.size}
            />
          </div>
        </section>
        <section aria-labelledby="club-rank">
          <h2 id="club-rank" className={s.heading}>
            {d.division.name}
            <Link href="/standings">
              Tüm Tablo <ArrowRight size={16} strokeWidth={1.7} aria-hidden />
            </Link>
          </h2>
          <TableWindow rows={d.standings} />
        </section>
      </div>
    </div>
  );
}
