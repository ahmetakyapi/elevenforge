import { refereeFor, seedFromId, type Referee } from "@/lib/engine/referees";
import { and, desc, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  clubs,
  fixtures,
  players,
  tacticSpies,
} from "@/lib/schema";
import type { LeagueContext } from "@/lib/session";
import { sortStandings } from "@/lib/standings";
import { tickLoginStreak } from "@/lib/actions/login-streak";

export type DashLeagueRow = {
  clubId: string;
  name: string;
  shortName: string;
  color: string;
  color2: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  form: Array<"W" | "D" | "L">;
  isMe: boolean;
};

export type DashNextFixture = {
  id: string;
  homeClubId: string;
  homeClubName: string;
  homeClubShort: string;
  awayClubId: string;
  awayClubName: string;
  awayClubShort: string;
  scheduledAtMs: number;
  /** Sorgu anında kalan süre: sayaç sunucuda da doğru rakamla çizilsin. */
  secondsLeft: number;
  venue: string;
  isDerby: boolean;
  isHome: boolean;
  /** Bu maç için casus ücreti ödendi mi. */
  spied: boolean;
  /** Hakem fikstürden belli olur (lib/engine/referees.ts). */
  referee: Referee;
} | null;

export type StreakInfo = {
  streak: number;
  rewardAvailable: boolean;
  rewardEur: number;
};

export type DashSquadStatus = {
  total: number;
  injured: number;
  suspended: number;
  training: number;
};

export type CrestLookup = Record<
  string,
  { color: string; color2: string; short: string }
>;

export type DashboardData = {
  myClub: {
    id: string;
    name: string;
    shortName: string;
    color: string;
    color2: string;
    balanceEur: number;
    morale: number;
    position: number;
    points: number;
  };
  leagueInfo: {
    name: string;
    seasonNumber: number;
    weekNumber: number;
    seasonLength: number;
    inviteCode: string;
    memberCount: number;
    botCount: number;
  };
  nextFixture: DashNextFixture;
  standings: DashLeagueRow[];
  /** Which tier the manager is in, and what it is called. */
  division: { number: number; name: string; size: number };
  squadStatus: DashSquadStatus;
  crestLookup: CrestLookup;
  streak: StreakInfo;
};


export async function loadDashboardData(
  ctx: LeagueContext,
): Promise<DashboardData> {
  const { league, club } = ctx;

  // The table shows the division the manager is actually in. Mixing both
  // tiers into one list would put a second-division leader above a Süper Lig
  // side on points and make the standings meaningless.
  // Every club is still loaded once: the league feed reports both tiers, and
  // with only one of them in the crest lookup every 1. Lig result came out
  // without a crest (and the bot count missed half the league).
  const allClubs = await db
    .select()
    .from(clubs)
    .where(eq(clubs.leagueId, league.id));
  const unsortedClubs = allClubs.filter((c) => c.division === club.division);

  // Finished fixtures for THIS season only, and without the commentary/stats
  // JSON blobs — the previous query pulled every fixture ever played in the
  // league along with its full minute-by-minute commentary, on every
  // dashboard load.
  const finished = await db
    .select({
      homeClubId: fixtures.homeClubId,
      awayClubId: fixtures.awayClubId,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      status: fixtures.status,
      playedAt: fixtures.playedAt,
    })
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, league.id),
        eq(fixtures.seasonNumber, league.seasonNumber),
        eq(fixtures.division, club.division),
        eq(fixtures.status, "finished"),
      ),
    )
    .orderBy(desc(fixtures.playedAt));

  // Sorted in application code so head-to-head can act as a tiebreak; SQL
  // ordering alone left clubs level on points/GD/GF in arbitrary row order.
  const clubRows = sortStandings(unsortedClubs, finished);

  const formByClub = new Map<string, Array<"W" | "D" | "L">>();
  for (const c of clubRows) formByClub.set(c.id, []);
  for (const f of finished) {
    const hRes: "W" | "D" | "L" =
      (f.homeScore ?? 0) > (f.awayScore ?? 0)
        ? "W"
        : (f.homeScore ?? 0) < (f.awayScore ?? 0)
          ? "L"
          : "D";
    const aRes: "W" | "D" | "L" =
      hRes === "W" ? "L" : hRes === "L" ? "W" : "D";
    const hArr = formByClub.get(f.homeClubId);
    const aArr = formByClub.get(f.awayClubId);
    if (hArr && hArr.length < 5) hArr.push(hRes);
    if (aArr && aArr.length < 5) aArr.push(aRes);
  }

  const standings: DashLeagueRow[] = clubRows.map((c) => ({
    clubId: c.id,
    name: c.name,
    shortName: c.shortName,
    color: c.color,
    color2: c.color2,
    p: c.seasonWins + c.seasonDraws + c.seasonLosses,
    w: c.seasonWins,
    d: c.seasonDraws,
    l: c.seasonLosses,
    gf: c.seasonGoalsFor,
    ga: c.seasonGoalsAgainst,
    pts: c.seasonPoints,
    form: formByClub.get(c.id) ?? [],
    isMe: c.id === club.id,
  }));

  const myStanding = standings.find((s) => s.isMe);
  const myPosition = standings.findIndex((s) => s.isMe) + 1;

  // Next fixture for user's club
  const nextRow = (
    await db
      .select()
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, league.id),
          eq(fixtures.status, "scheduled"),
          or(eq(fixtures.homeClubId, club.id), eq(fixtures.awayClubId, club.id)),
          // No `scheduledAt > now` filter. A fixture whose kick-off has
          // passed but which the cron has not simulated yet is still the
          // next match — excluding it made the dashboard advertise the
          // FOLLOWING week's game, with a countdown to the wrong date,
          // for as long as the cron was delayed.
        ),
      )
      .orderBy(fixtures.scheduledAt)
      .limit(1)
  )[0];
  let nextFixture: DashNextFixture = null;
  if (nextRow) {
    const home = allClubs.find((c) => c.id === nextRow.homeClubId)!;
    const away = allClubs.find((c) => c.id === nextRow.awayClubId)!;
    const [spied] = await db
      .select({ id: tacticSpies.id })
      .from(tacticSpies)
      .where(and(eq(tacticSpies.fromClubId, club.id), eq(tacticSpies.fixtureId, nextRow.id)))
      .limit(1);
    nextFixture = {
      id: nextRow.id,
      homeClubId: home.id,
      homeClubName: home.name,
      homeClubShort: home.shortName,
      awayClubId: away.id,
      awayClubName: away.name,
      awayClubShort: away.shortName,
      scheduledAtMs: new Date(nextRow.scheduledAt).getTime(),
      secondsLeft: Math.max(
        0,
        Math.floor((new Date(nextRow.scheduledAt).getTime() - Date.now()) / 1000),
      ),
      venue: nextRow.venue,
      isDerby: home.city === away.city,
      isHome: nextRow.homeClubId === club.id,
      spied: !!spied,
      referee: refereeFor(nextRow.rngSeed ?? seedFromId(nextRow.id)),
    };
  }

  // Squad status
  const mySquad = await db
    .select({
      id: players.id,
      status: players.status,
    })
    .from(players)
    .where(eq(players.clubId, club.id));
  const squadStatus: DashSquadStatus = {
    total: mySquad.length,
    injured: mySquad.filter((p) => p.status === "injured").length,
    suspended: mySquad.filter((p) => p.status === "suspended").length,
    training: mySquad.filter((p) => p.status === "training").length,
  };

  const crestLookup: CrestLookup = {};
  for (const c of allClubs) {
    crestLookup[c.id] = {
      color: c.color,
      color2: c.color2,
      short: c.shortName,
    };
  }

  const streak = await tickLoginStreak(ctx.user.id);

  return {
    division: {
      number: club.division,
      name: club.division === 1 ? "Süper Lig" : "1. Lig",
      size: clubRows.length,
    },
    myClub: {
      id: club.id,
      name: club.name,
      shortName: club.shortName,
      color: club.color,
      color2: club.color2,
      balanceEur: Math.round(Number(club.balanceCents) / 100),
      morale: club.morale,
      position: myPosition,
      points: myStanding?.pts ?? 0,
    },
    streak,
    leagueInfo: {
      name: league.name,
      seasonNumber: league.seasonNumber,
      weekNumber: league.weekNumber,
      seasonLength: league.seasonLength,
      inviteCode: league.inviteCode,
      memberCount: allClubs.filter((c) => !c.isBot).length,
      botCount: allClubs.filter((c) => c.isBot).length,
    },
    nextFixture,
    standings,
    squadStatus,
    crestLookup,
  };
}
