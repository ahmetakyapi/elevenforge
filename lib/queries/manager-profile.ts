import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  achievements,
  clubs,
  fixtures,
  leagues,
  players,
  transferHistory,
} from "@/lib/schema";
import {
  ACHIEVEMENT_META,
  type AchievementCode,
} from "@/lib/jobs/achievements";
import { sortStandings } from "@/lib/standings";
import type { LeagueContext } from "@/lib/session";

export type ManagerProfile = {
  name: string;
  email: string;
  joinedAtMs: number;
  ownedLeagues: Array<{
    leagueId: string;
    leagueName: string;
    seasonNumber: number;
    weekNumber: number;
    clubName: string;
    clubColor: string;
    clubColor2: string;
    clubShort: string;
    division: number;
    isCurrent: boolean;
    rank: number;
    points: number;
    isCommissioner: boolean;
  }>;
  trophies: Array<{
    code: AchievementCode;
    label: string;
    emoji: string;
    tint: string;
    season: number | null;
    leagueName: string;
    awardedAtMs: number;
  }>;
  totals: {
    leaguesPlayed: number;
    championships: number;
    cupsWon: number;
    perfectSeasons: number;
    totalSquadValueEur: number;
    totalBalanceEur: number;
    transfersMade: number;
  };
};

export async function loadManagerProfile(
  ctx: LeagueContext,
): Promise<ManagerProfile> {
  // 1. Owned clubs across all leagues
  const ownedRows = await db
    .select({
      clubId: clubs.id,
      clubName: clubs.name,
      clubColor: clubs.color,
      clubColor2: clubs.color2,
      clubShort: clubs.shortName,
      division: clubs.division,
      leagueId: leagues.id,
      leagueName: leagues.name,
      leagueSeason: leagues.seasonNumber,
      leagueWeek: leagues.weekNumber,
      leagueCommissioner: leagues.createdByUserId,
      seasonPoints: clubs.seasonPoints,
      balanceCents: clubs.balanceCents,
    })
    .from(clubs)
    .innerJoin(leagues, eq(leagues.id, clubs.leagueId))
    .where(eq(clubs.ownerUserId, ctx.user.id));

  // 2. For each league, compute the user's rank
  const ownedLeagues: ManagerProfile["ownedLeagues"] = [];
  let totalBalance = 0;
  let totalSquadValue = 0;
  for (const o of ownedRows) {
    // Puan tablosuyla aynı sıralama, aynı kümede. Eskiden iki küme tek
    // listede ve averajdan sonra eşitlik bozulmadan sıralanıyordu: tabloda
    // 4. olan kulüp burada 5. görünüyordu.
    const [leagueClubs, played] = await Promise.all([
      db
        .select()
        .from(clubs)
        .where(and(eq(clubs.leagueId, o.leagueId), eq(clubs.division, o.division))),
      db
        .select({
          homeClubId: fixtures.homeClubId,
          awayClubId: fixtures.awayClubId,
          homeScore: fixtures.homeScore,
          awayScore: fixtures.awayScore,
          status: fixtures.status,
        })
        .from(fixtures)
        .where(
          and(
            eq(fixtures.leagueId, o.leagueId),
            eq(fixtures.seasonNumber, o.leagueSeason),
            eq(fixtures.division, o.division),
            eq(fixtures.status, "finished"),
          ),
        ),
    ]);
    const sorted = sortStandings(leagueClubs, played);
    const rank = sorted.findIndex((c) => c.id === o.clubId) + 1;
    ownedLeagues.push({
      leagueId: o.leagueId,
      leagueName: o.leagueName,
      seasonNumber: o.leagueSeason,
      weekNumber: o.leagueWeek,
      clubName: o.clubName,
      clubColor: o.clubColor,
      clubColor2: o.clubColor2,
      clubShort: o.clubShort,
      division: o.division,
      isCurrent: o.leagueId === ctx.league.id,
      rank,
      points: o.seasonPoints,
      isCommissioner: o.leagueCommissioner === ctx.user.id,
    });
    totalBalance += Number(o.balanceCents);
    const squadRows = await db
      .select({ val: players.marketValueCents })
      .from(players)
      .where(eq(players.clubId, o.clubId));
    totalSquadValue += squadRows.reduce((s, r) => s + Number(r.val), 0);
  }

  // 3. Trophies — every achievement on any club this user owns
  const userClubIds = ownedRows.map((o) => o.clubId);
  const trophyRows: ManagerProfile["trophies"] = [];
  for (const cid of userClubIds) {
    const tRows = await db
      .select({
        ach: achievements,
        leagueName: leagues.name,
      })
      .from(achievements)
      .innerJoin(leagues, eq(leagues.id, achievements.leagueId))
      .where(eq(achievements.clubId, cid))
      .orderBy(desc(achievements.awardedAt));
    for (const r of tRows) {
      const meta = ACHIEVEMENT_META[r.ach.code as AchievementCode];
      if (!meta) continue;
      let season: number | null = null;
      try {
        const p = JSON.parse(r.ach.payloadJson) as { season?: number };
        if (typeof p.season === "number") season = p.season;
      } catch {}
      trophyRows.push({
        code: r.ach.code as AchievementCode,
        label: meta.label,
        emoji: meta.emoji,
        tint: meta.tint,
        season,
        leagueName: r.leagueName,
        awardedAtMs: new Date(r.ach.awardedAt).getTime(),
      });
    }
  }

  // 4. Transfer count across all owned clubs
  let transfersMade = 0;
  for (const cid of userClubIds) {
    const t = await db
      .select({ id: transferHistory.id })
      .from(transferHistory)
      .where(eq(transferHistory.toClubId, cid));
    transfersMade += t.length;
  }

  return {
    name: ctx.user.name,
    email: ctx.user.email,
    joinedAtMs: new Date(ctx.user.createdAt).getTime(),
    ownedLeagues,
    trophies: trophyRows,
    totals: {
      leaguesPlayed: ownedLeagues.length,
      championships: trophyRows.filter((t) => t.code === "champion").length,
      cupsWon: trophyRows.filter((t) => t.code === "cup-winner").length,
      perfectSeasons: trophyRows.filter((t) => t.code === "perfect-season").length,
      totalSquadValueEur: Math.round(totalSquadValue / 100),
      totalBalanceEur: Math.round(totalBalance / 100),
      transfersMade,
    },
  };
}
