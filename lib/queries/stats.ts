import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clubs, players } from "@/lib/schema";
import type { LeagueContext } from "@/lib/session";

export type StatsRow = {
  playerId: string;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  role: string;
  age: number;
  overall: number;
  num: number | null;
  clubId: string | null;
  clubName: string | null;
  /** The club's kit, so a leaderboard can wear the shirt. Null when unowned. */
  kit: { color: string; color2: string; short: string } | null;
  /** Plays for the viewer's own club. */
  isMine: boolean;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  ratingAvg: number | null;
};

export type TeamStatRow = {
  clubId: string;
  name: string;
  kit: { color: string; color2: string; short: string };
  isMine: boolean;
  played: number;
  value: number;
};

/** A form average of one match is that match, not form. */
const FORM_MIN_MATCHES = 3;

export type LeagueStats = {
  topScorers: StatsRow[];
  topAssists: StatsRow[];
  topRated: StatsRow[];
  cardsLeaders: StatsRow[];
  /** The viewer's division, by goals scored and by goals conceded. */
  bestAttack: TeamStatRow[];
  bestDefence: TeamStatRow[];
  divisionName: string;
  totalGoals: number;
  totalCards: number;
};

export async function loadLeagueStats(ctx: LeagueContext): Promise<LeagueStats> {
  const allPlayers = await db
    .select()
    .from(players)
    .where(eq(players.leagueId, ctx.league.id));
  const allClubs = await db
    .select()
    .from(clubs)
    .where(eq(clubs.leagueId, ctx.league.id));
  const clubMap = new Map(allClubs.map((c) => [c.id, c]));

  const ratedMatches = new Map<string, number>();
  const rows: StatsRow[] = allPlayers.map((p) => {
    let ratings: number[] = [];
    try {
      const parsed = JSON.parse(p.lastRatings);
      if (Array.isArray(parsed)) ratings = parsed;
    } catch {}
    ratedMatches.set(p.id, ratings.length);
    const ratingAvg =
      ratings.length > 0
        ? Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10
        : null;
    const club = p.clubId ? clubMap.get(p.clubId) ?? null : null;
    return {
      playerId: p.id,
      name: p.name,
      position: p.position,
      role: p.role,
      age: p.age,
      overall: p.overall,
      num: p.jerseyNumber,
      clubId: club?.id ?? null,
      clubName: club?.name ?? null,
      kit: club ? { color: club.color, color2: club.color2, short: club.shortName } : null,
      isMine: club?.id === ctx.club.id,
      goals: p.goalsSeason,
      assists: p.assistsSeason,
      yellow: p.yellowCardsSeason,
      red: p.redCardsSeason,
      ratingAvg,
    };
  });

  const sortBy = (key: keyof StatsRow, n = 10) =>
    [...rows]
      .filter((r) => Number(r[key]) > 0)
      .sort((a, b) => Number(b[key]) - Number(a[key]))
      .slice(0, n);

  const topScorers = sortBy("goals");
  const topAssists = sortBy("assists");
  const cardsLeaders = [...rows]
    .filter((r) => r.yellow + r.red > 0)
    .sort((a, b) => b.yellow + b.red * 3 - (a.yellow + a.red * 3))
    .slice(0, 10);
  // Early in a season nobody has three rated matches yet; ask for as many as
  // the best-supplied player has, so the list fills instead of standing empty.
  const minMatches = Math.min(FORM_MIN_MATCHES, Math.max(1, ...ratedMatches.values()));
  const topRated = [...rows]
    .filter((r) => r.ratingAvg !== null && (ratedMatches.get(r.playerId) ?? 0) >= minMatches)
    .sort((a, b) => (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) || b.goals - a.goals || b.overall - a.overall)
    .slice(0, 10);

  /*
    Two team tables instead of "Centilmen Oyuncular". That list was "no card,
    rating at least 6.5, sorted by rating", which is the form list with a few
    names missing: ten rows, the same ten faces, no new information.
  */
  const teams = allClubs
    .filter((c) => c.division === ctx.club.division)
    .map((c) => ({
      clubId: c.id,
      name: c.name,
      kit: { color: c.color, color2: c.color2, short: c.shortName },
      isMine: c.id === ctx.club.id,
      played: c.seasonWins + c.seasonDraws + c.seasonLosses,
      gf: c.seasonGoalsFor,
      ga: c.seasonGoalsAgainst,
    }))
    .filter((c) => c.played > 0);
  const team = (c: (typeof teams)[number], value: number): TeamStatRow => ({
    clubId: c.clubId,
    name: c.name,
    kit: c.kit,
    isMine: c.isMine,
    played: c.played,
    value,
  });
  const bestAttack = [...teams].sort((a, b) => b.gf - a.gf || a.ga - b.ga).slice(0, 5).map((c) => team(c, c.gf));
  const bestDefence = [...teams].sort((a, b) => a.ga - b.ga || b.gf - a.gf).slice(0, 5).map((c) => team(c, c.ga));

  return {
    topScorers,
    topAssists,
    topRated,
    cardsLeaders,
    bestAttack,
    bestDefence,
    divisionName: ctx.club.division === 1 ? "Süper Lig" : "1. Lig",
    totalGoals: rows.reduce((s, r) => s + r.goals, 0),
    totalCards: rows.reduce((s, r) => s + r.yellow + r.red, 0),
  };
}
