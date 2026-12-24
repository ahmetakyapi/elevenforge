/**
 * Everything a manager may know about a rival club.
 *
 * The standings table listed eighteen clubs and none of them went anywhere.
 * You could see that Trabzonspor were third and had no way to find out who
 * they were third with — which players, which are for sale, whether their
 * keeper is injured before you play them. That is the information a manager
 * actually acts on, and all of it already existed behind other pages.
 *
 * WHAT IS PUBLIC. A squad list is public knowledge in football, so the roster,
 * ratings and market values are all here. The club's LINEUP and TACTICS are
 * not — those stay behind the scout report (lib/jobs/spy.ts), which is a paid
 * action and would be pointless if this page gave them away. Balance is also
 * withheld: knowing exactly what a rival can spend would break negotiation.
 */
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clubs, fixtures, players, users } from "@/lib/schema";
import { managerFor } from "@/lib/managers";
import type { LeagueContext } from "@/lib/session";
import { sortStandings } from "@/lib/standings";
import type { Position } from "@/types";

export type ClubDetailPlayer = {
  id: string;
  name: string;
  pos: Position;
  role: string;
  num: number | null;
  age: number;
  nat: string;
  ovr: number;
  pot: number;
  valueEur: number;
  status: string;
  isListed: boolean;
  form: number[];
};

export type ClubDetailFixture = {
  id: string;
  week: number;
  isHome: boolean;
  opponentName: string;
  opponentShort: string;
  opponentColor: string;
  opponentColor2: string;
  opponentId: string;
  homeScore: number | null;
  awayScore: number | null;
  result: "W" | "D" | "L" | null;
  played: boolean;
};

export type ClubDetail = {
  id: string;
  name: string;
  shortName: string;
  city: string;
  color: string;
  color2: string;
  division: number;
  prestige: number;
  isMine: boolean;
  isBot: boolean;
  /** Same name the newspaper prints for this dugout (lib/managers.ts). */
  managerName: string;
  position: number;
  divisionSize: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  squad: ClubDetailPlayer[];
  squadValueEur: number;
  avgOverall: number;
  avgAge: number;
  recent: ClubDetailFixture[];
  next: ClubDetailFixture | null;
};

export async function loadClubDetail(
  ctx: LeagueContext,
  clubId: string,
): Promise<ClubDetail | null> {
  const [leagueClubs, seasonFixtures, roster] = await Promise.all([
    // Scoped to the caller's league: a club id from another league must not
    // resolve, or the page becomes a cross-league information leak.
    db
      .select({
        id: clubs.id,
        name: clubs.name,
        shortName: clubs.shortName,
        city: clubs.city,
        color: clubs.color,
        color2: clubs.color2,
        division: clubs.division,
        prestige: clubs.prestige,
        aiManaged: clubs.aiManaged,
        ownerUserId: clubs.ownerUserId,
        ownerName: users.name,
        seasonPoints: clubs.seasonPoints,
        seasonWins: clubs.seasonWins,
        seasonDraws: clubs.seasonDraws,
        seasonLosses: clubs.seasonLosses,
        seasonGoalsFor: clubs.seasonGoalsFor,
        seasonGoalsAgainst: clubs.seasonGoalsAgainst,
      })
      .from(clubs)
      .leftJoin(users, eq(users.id, clubs.ownerUserId))
      .where(eq(clubs.leagueId, ctx.league.id)),
    // Kümenin bütün sezonu: eşitliği ikili maçlar bozar, sıra puan durumuyla
    // tutsun. Kulübün kendi maçları bunun içinden seçilir.
    db
      .select({
        id: fixtures.id,
        week: fixtures.weekNumber,
        homeClubId: fixtures.homeClubId,
        awayClubId: fixtures.awayClubId,
        homeScore: fixtures.homeScore,
        awayScore: fixtures.awayScore,
        status: fixtures.status,
      })
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, ctx.league.id),
          eq(fixtures.seasonNumber, ctx.league.seasonNumber),
          eq(
            fixtures.division,
            db.select({ division: clubs.division }).from(clubs).where(eq(clubs.id, clubId)),
          ),
        ),
      )
      .orderBy(fixtures.weekNumber),
    db
      .select()
      .from(players)
      .where(and(eq(players.clubId, clubId), eq(players.leagueId, ctx.league.id)))
      .orderBy(desc(players.overall)),
  ]);
  const club = leagueClubs.find((c) => c.id === clubId);
  if (!club) return null;

  const divisionClubs = leagueClubs.filter((c) => c.division === club.division);
  const position =
    sortStandings(divisionClubs, seasonFixtures).findIndex((c) => c.id === club.id) + 1;

  const squad: ClubDetailPlayer[] = roster.map((p) => {
    let form: number[] = [];
    try {
      const parsed = JSON.parse(p.lastRatings);
      if (Array.isArray(parsed)) form = parsed;
    } catch {
      /* unparseable ratings are simply absent */
    }
    return {
      id: p.id,
      name: p.name,
      pos: p.position as Position,
      role: p.role,
      num: p.jerseyNumber,
      age: p.age,
      nat: p.nationality,
      ovr: p.overall,
      pot: p.potential,
      valueEur: Math.round(Number(p.marketValueCents) / 100),
      status: p.status,
      isListed: p.status === "listed",
      form,
    };
  });

  // Recent results and the next fixture, both directions of the join folded
  // into one opponent-shaped row.
  const byId = new Map(leagueClubs.map((c) => [c.id, c]));
  const shape = (r: (typeof seasonFixtures)[number]): ClubDetailFixture | null => {
    const isHome = r.homeClubId === club.id;
    if (!isHome && r.awayClubId !== club.id) return null;
    const opp = byId.get(isHome ? r.awayClubId : r.homeClubId);
    if (!opp) return null;
    const played = r.status === "finished";
    const mine = isHome ? r.homeScore : r.awayScore;
    const theirs = isHome ? r.awayScore : r.homeScore;
    return {
      id: r.id,
      week: r.week,
      isHome,
      opponentName: opp.name,
      opponentShort: opp.shortName,
      opponentColor: opp.color,
      opponentColor2: opp.color2,
      opponentId: opp.id,
      homeScore: r.homeScore,
      awayScore: r.awayScore,
      result:
        !played || mine === null || theirs === null
          ? null
          : mine > theirs
            ? "W"
            : mine < theirs
              ? "L"
              : "D",
      played,
    };
  };

  const shaped = seasonFixtures.map(shape).filter((f): f is ClubDetailFixture => f !== null);
  const recent = shaped.filter((f) => f.played).slice(-5).reverse();
  const next = shaped.find((f) => !f.played) ?? null;

  const squadValueEur = squad.reduce((s, p) => s + p.valueEur, 0);

  return {
    id: club.id,
    name: club.name,
    shortName: club.shortName,
    city: club.city,
    color: club.color,
    color2: club.color2,
    division: club.division,
    prestige: club.prestige,
    isMine: club.id === ctx.club.id,
    isBot: club.aiManaged,
    managerName: managerFor(club).name,
    position,
    divisionSize: divisionClubs.length,
    played: club.seasonWins + club.seasonDraws + club.seasonLosses,
    wins: club.seasonWins,
    draws: club.seasonDraws,
    losses: club.seasonLosses,
    goalsFor: club.seasonGoalsFor,
    goalsAgainst: club.seasonGoalsAgainst,
    points: club.seasonPoints,
    squad,
    squadValueEur,
    avgOverall:
      squad.length === 0
        ? 0
        : Math.round(
            (squad.reduce((s, p) => s + p.ovr, 0) / squad.length) * 10,
          ) / 10,
    avgAge:
      squad.length === 0
        ? 0
        : Math.round((squad.reduce((s, p) => s + p.age, 0) / squad.length) * 10) /
          10,
    recent,
    next,
  };
}
