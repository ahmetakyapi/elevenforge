import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { achievements, clubs, fixtures, leagues } from "@/lib/schema";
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
    season: number | null;
    leagueName: string;
  }>;
};

function seasonOf(payloadJson: string): number | null {
  try {
    const { season } = JSON.parse(payloadJson) as { season?: number };
    return typeof season === "number" ? season : null;
  } catch {
    return null;
  }
}

export async function loadManagerProfile(
  ctx: LeagueContext,
): Promise<ManagerProfile> {
  const leagueIds = ctx.ownedLeagues.map((o) => o.leagueId);
  const [clubRows, played, awards] = await Promise.all([
    db
      .select({
        club: {
          id: clubs.id,
          name: clubs.name,
          shortName: clubs.shortName,
          color: clubs.color,
          color2: clubs.color2,
          division: clubs.division,
          seasonPoints: clubs.seasonPoints,
          seasonGoalsFor: clubs.seasonGoalsFor,
          seasonGoalsAgainst: clubs.seasonGoalsAgainst,
        },
        league: {
          id: leagues.id,
          name: leagues.name,
          seasonNumber: leagues.seasonNumber,
          weekNumber: leagues.weekNumber,
          createdByUserId: leagues.createdByUserId,
        },
      })
      .from(clubs)
      .innerJoin(leagues, eq(leagues.id, clubs.leagueId))
      .where(inArray(clubs.leagueId, leagueIds)),
    // Bu sezonun biten maçları: puan tablosundaki ikili averaj için. Kupa
    // maçı 0. kümede durur, averaja girmez.
    db
      .select({
        homeClubId: fixtures.homeClubId,
        awayClubId: fixtures.awayClubId,
        homeScore: fixtures.homeScore,
        awayScore: fixtures.awayScore,
        status: fixtures.status,
      })
      .from(fixtures)
      .innerJoin(
        leagues,
        and(eq(leagues.id, fixtures.leagueId), eq(leagues.seasonNumber, fixtures.seasonNumber)),
      )
      .where(
        and(
          inArray(fixtures.leagueId, leagueIds),
          eq(fixtures.status, "finished"),
          ne(fixtures.division, 0),
        ),
      ),
    db
      .select({
        clubId: achievements.clubId,
        code: achievements.code,
        payloadJson: achievements.payloadJson,
        leagueName: leagues.name,
      })
      .from(achievements)
      .innerJoin(leagues, eq(leagues.id, achievements.leagueId))
      .where(inArray(achievements.clubId, ctx.ownedLeagues.map((o) => o.clubId)))
      .orderBy(desc(achievements.awardedAt)),
  ]);

  const ownedLeagues = ctx.ownedLeagues.flatMap(({ clubId }) => {
    const own = clubRows.find((r) => r.club.id === clubId);
    if (!own) return [];
    const { club, league } = own;
    // Puan tablosuyla aynı sıralama, aynı kümede. Eskiden iki küme tek
    // listede ve averajdan sonra eşitlik bozulmadan sıralanıyordu: tabloda
    // 4. olan kulüp burada 5. görünüyordu.
    const rivals = clubRows
      .filter((r) => r.league.id === league.id && r.club.division === club.division)
      .map((r) => r.club);
    return {
      leagueId: league.id,
      leagueName: league.name,
      seasonNumber: league.seasonNumber,
      weekNumber: league.weekNumber,
      clubName: club.name,
      clubColor: club.color,
      clubColor2: club.color2,
      clubShort: club.shortName,
      division: club.division,
      isCurrent: league.id === ctx.league.id,
      rank: sortStandings(rivals, played).findIndex((c) => c.id === clubId) + 1,
      points: club.seasonPoints,
      isCommissioner: league.createdByUserId === ctx.user.id,
    };
  });

  return {
    name: ctx.user.name,
    email: ctx.user.email,
    joinedAtMs: ctx.user.createdAt.getTime(),
    ownedLeagues,
    // Kulüp kulüp, her kulübün en yeni kupası önde.
    trophies: ctx.ownedLeagues.flatMap(({ clubId }) =>
      awards
        .filter((a) => a.clubId === clubId && a.code in ACHIEVEMENT_META)
        .map((a) => ({
          code: a.code as AchievementCode,
          season: seasonOf(a.payloadJson),
          leagueName: a.leagueName,
        })),
    ),
  };
}
