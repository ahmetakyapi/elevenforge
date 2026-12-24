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
  week: number;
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

/** Tablonun ve maç kartının okuduğu sütunlar; diziliş ve yapay zekâ JSON'u çekilmez. */
const clubColumns = {
  id: clubs.id,
  name: clubs.name,
  shortName: clubs.shortName,
  city: clubs.city,
  color: clubs.color,
  color2: clubs.color2,
  division: clubs.division,
  isBot: clubs.isBot,
  seasonPoints: clubs.seasonPoints,
  seasonWins: clubs.seasonWins,
  seasonDraws: clubs.seasonDraws,
  seasonLosses: clubs.seasonLosses,
  seasonGoalsFor: clubs.seasonGoalsFor,
  seasonGoalsAgainst: clubs.seasonGoalsAgainst,
};

// İki küme birden: akış ikisinin de sonuçlarını, bot sayısı bütün ligi ister.
const clubsOf = (ctx: LeagueContext) =>
  db.select(clubColumns).from(clubs).where(eq(clubs.leagueId, ctx.league.id));

// Yalnız bu sezon ve bu küme; anlatım ve istatistik JSON'u çekilmez.
const finishedOf = (ctx: LeagueContext) =>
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
        eq(fixtures.leagueId, ctx.league.id),
        eq(fixtures.seasonNumber, ctx.league.seasonNumber),
        eq(fixtures.division, ctx.club.division),
        eq(fixtures.status, "finished"),
      ),
    )
    .orderBy(desc(fixtures.playedAt));

function tableOf(
  ctx: LeagueContext,
  allClubs: Awaited<ReturnType<typeof clubsOf>>,
  finished: Awaited<ReturnType<typeof finishedOf>>,
): DashLeagueRow[] {
  // Yalnız menajerin kümesi: iki küme karışsa 1. Lig lideri Süper Lig
  // takımının üstünde görünürdü.
  const division = allClubs.filter((c) => c.division === ctx.club.division);

  // Burada sıralanır: eşitliği aralarındaki maç bozar, SQL bunu bilemez.
  const clubRows = sortStandings(division, finished);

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

  return clubRows.map((c) => ({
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
    isMe: c.id === ctx.club.id,
  }));
}

/** Puan durumu sayfası: menajerin kümesi, sıralı. */
export async function loadStandings(ctx: LeagueContext): Promise<DashLeagueRow[]> {
  const [allClubs, finished] = await Promise.all([clubsOf(ctx), finishedOf(ctx)]);
  return tableOf(ctx, allClubs, finished);
}

export async function loadDashboardData(
  ctx: LeagueContext,
): Promise<DashboardData> {
  const { league, club } = ctx;

  const [allClubs, finished, [nextRow], mySquad, streak] = await Promise.all([
    clubsOf(ctx),
    finishedOf(ctx),
    // Kulübün sıradaki maçı ve onun için casus ücreti ödendi mi.
    db
      .select({
        id: fixtures.id,
        homeClubId: fixtures.homeClubId,
        awayClubId: fixtures.awayClubId,
        scheduledAt: fixtures.scheduledAt,
        venue: fixtures.venue,
        rngSeed: fixtures.rngSeed,
      week: fixtures.weekNumber,
        spyId: tacticSpies.id,
      })
      .from(fixtures)
      .leftJoin(
        tacticSpies,
        and(eq(tacticSpies.fixtureId, fixtures.id), eq(tacticSpies.fromClubId, club.id)),
      )
      .where(
        and(
          eq(fixtures.leagueId, league.id),
          eq(fixtures.status, "scheduled"),
          or(eq(fixtures.homeClubId, club.id), eq(fixtures.awayClubId, club.id)),
          // `scheduledAt > now` koşulu bilerek yok: saati geçmiş ama henüz
          // oynatılmamış maç hâlâ sıradaki maçtır.
        ),
      )
      .orderBy(fixtures.scheduledAt)
      .limit(1),
    db.select({ status: players.status }).from(players).where(eq(players.clubId, club.id)),
    tickLoginStreak(ctx.user.id),
  ]);

  const standings = tableOf(ctx, allClubs, finished);
  const myPosition = standings.findIndex((s) => s.isMe) + 1;

  let nextFixture: DashNextFixture = null;
  if (nextRow) {
    const home = allClubs.find((c) => c.id === nextRow.homeClubId)!;
    const away = allClubs.find((c) => c.id === nextRow.awayClubId)!;
    nextFixture = {
      id: nextRow.id,
      week: nextRow.week,
      homeClubId: home.id,
      homeClubName: home.name,
      homeClubShort: home.shortName,
      awayClubId: away.id,
      awayClubName: away.name,
      awayClubShort: away.shortName,
      scheduledAtMs: nextRow.scheduledAt.getTime(),
      secondsLeft: Math.max(
        0,
        Math.floor((nextRow.scheduledAt.getTime() - Date.now()) / 1000),
      ),
      venue: nextRow.venue,
      isDerby: home.city === away.city,
      isHome: nextRow.homeClubId === club.id,
      spied: nextRow.spyId !== null,
      referee: refereeFor(nextRow.rngSeed ?? seedFromId(nextRow.id)),
    };
  }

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

  return {
    division: {
      number: club.division,
      name: club.division === 1 ? "Süper Lig" : "1. Lig",
      size: standings.length,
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
      points: standings[myPosition - 1]?.pts ?? 0,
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
