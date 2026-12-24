import { and, asc, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { formatInZone } from "@/lib/match-time";
import { clubs, fixtures, players } from "@/lib/schema";
import type { LeagueContext } from "@/lib/session";
import { refereeFor, seedFromId, type Referee } from "@/lib/engine/referees";
import type { MatchEvent, MatchStats } from "@/lib/engine/match";

type CrestInfo = { color: string; color2: string; short: string };

export type MatchReplayData = {
  fixtureId: string;
  homeClubId: string;
  homeClubName: string;
  homeClubCity: string;
  homeClubCrest: CrestInfo;
  homeScore: number;
  awayClubId: string;
  awayClubName: string;
  awayClubCity: string;
  awayClubCrest: CrestInfo;
  awayScore: number;
  /** "5. hafta" ya da "Kupa Çeyrek Finali". */
  round: string;
  seasonNumber: number;
  playedAt: Date;
  /** Pre-formatted in the league timezone — see formatInZone. */
  playedAtLabel: string;
  events: MatchEvent[];
  /** Olaylarda geçen oyuncuların adları (gol, asist, kart), kimliğe göre. */
  names: Record<string, string>;
  stats: MatchStats;
  /** Sahaya çıkanlar; kadro kaydı olmayan eski maçlarda null. */
  lineups: { home: Lineup; away: Lineup } | null;
} | null;

export type LineupPlayer = {
  id: string;
  name: string;
  /** Oynadığı yer. Eski kayıtlarda kâğıttaki mevkisi. */
  role: string;
  num?: number | null;
  /** Dizilişteki yeri (lib/formations.ts); eski kayıtlarda yok. */
  x?: number;
  y?: number;
};
/** Maça çıkılan taktik ayarları, 0-4; eski kayıtlarda yok. */
export type MatchTactics = Record<
  "mentality" | "pressing" | "tempo" | "defLine" | "passing" | "width" | "aggression",
  number
>;
export type Lineup = {
  formation: string | null;
  starters: LineupPlayer[];
  bench: LineupPlayer[];
  tactics?: Partial<MatchTactics>;
};

/** Kayıtlı kadroyu okur; bozuk ya da eksik kayıt ekranı düşürmez. */
function parseLineups(json: string | null): { home: Lineup; away: Lineup } | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const list = (v: unknown): LineupPlayer[] =>
      Array.isArray(v)
        ? v
            .filter((p) => typeof p?.id === "string" && typeof p.name === "string")
            .map((p) => ({ id: p.id, name: p.name, role: p.at ?? p.role ?? "", num: p.num, x: p.x, y: p.y }))
        : [];
    const side = (key: "home" | "away"): Lineup => {
      const formation = raw[`${key}Formation`];
      const tactics = raw[`${key}Tactics`];
      return {
        formation: typeof formation === "string" ? formation : null,
        starters: list(raw[key]),
        bench: list(raw[`${key}Bench`]),
        tactics: tactics && typeof tactics === "object" ? tactics : undefined,
      };
    };
    const [home, away] = [side("home"), side("away")];
    return home.starters.length && away.starters.length ? { home, away } : null;
  } catch {
    return null;
  }
}

/** Kupa maçı fikstürde bu kümeyle durur; lig sorguları onu dışarıda bırakır. */
const CUP_DIVISION = 0;
/** cup_fixtures.round sırasıyla. */
const CUP_ROUND = ["Kupa Ön Elemesi", "Kupa Son 16 Turu", "Kupa Çeyrek Finali", "Kupa Yarı Finali", "Kupa Finali"];

export async function loadLatestMatch(
  ctx: LeagueContext,
): Promise<MatchReplayData> {
  // Prefer user's own last finished match, cup ties included; fall back to
  // the league's latest.
  const [mine] = await db
    .select()
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, ctx.league.id),
        eq(fixtures.status, "finished"),
        or(
          eq(fixtures.homeClubId, ctx.club.id),
          eq(fixtures.awayClubId, ctx.club.id),
        ),
      ),
    )
    .orderBy(desc(fixtures.playedAt))
    .limit(1);

  const fixture =
    mine ??
    (
      await db
        .select()
        .from(fixtures)
        .where(
          and(
            eq(fixtures.leagueId, ctx.league.id),
            eq(fixtures.status, "finished"),
            ne(fixtures.division, CUP_DIVISION),
          ),
        )
        .orderBy(desc(fixtures.playedAt))
        .limit(1)
    )[0];

  if (!fixture || !fixture.commentaryJson || !fixture.statsJson) return null;

  let events: MatchEvent[] = [];
  try {
    events = JSON.parse(fixture.commentaryJson) as MatchEvent[];
  } catch {}
  // Olay kaydı oyuncuyu yalnız kimliğiyle tutuyor; gol ve kart listesi
  // "Fenerbahçe" yerine golü atanın adını yazabilsin.
  const ids = [
    ...new Set(
      events
        .flatMap((e) => [e.scorerId, e.assisterId, e.cardPlayerId, e.playerId, e.inId])
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const [home, away, named] = await Promise.all([
    db.select().from(clubs).where(eq(clubs.id, fixture.homeClubId)).limit(1),
    db.select().from(clubs).where(eq(clubs.id, fixture.awayClubId)).limit(1),
    ids.length
      ? db
          .select({ id: players.id, name: players.name })
          .from(players)
          .where(inArray(players.id, ids))
      : [],
  ]);
  if (!home[0] || !away[0]) return null;

  let stats: MatchStats = {
    possessionHome: 50,
    possessionAway: 50,
    shotsHome: 0,
    shotsAway: 0,
    shotsOnHome: 0,
    shotsOnAway: 0,
    cornersHome: 0,
    cornersAway: 0,
    cardsHome: 0,
    cardsAway: 0,
    crowdEnergy: 70,
    refereeName: "—",
    refereeStrictness: 3,
    xgHome: 0,
    xgAway: 0,
  };
  try {
    /*
      MERGED over the defaults, not assigned in place of them.

      Every match played before a stat existed has a `statsJson` without it,
      and the panel reads `stats.xgHome.toFixed(1)` — which throws on
      undefined and takes the whole İstatistik tab down with it. Assigning the
      parsed object wholesale meant the fallback above only protected against
      unparseable JSON, never against an OLD but perfectly valid shape, which
      is the case that actually happens: every fixture in a live league.
    */
    const parsed = JSON.parse(fixture.statsJson) as Partial<MatchStats>;
    if (parsed && typeof parsed === "object") stats = { ...stats, ...parsed };
  } catch {}
  // A merge cannot fix a key that is present but null, and it cannot fix a
  // number that arrived as a string from an older writer.
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  stats.xgHome = num(stats.xgHome, 0);
  stats.xgAway = num(stats.xgAway, 0);

  const lineups = parseLineups(fixture.lineupsJson);
  // Kadro kaydı o günkü adı taşır; oyuncu satılsa da silinse de raporda kalır.
  const onSheet = lineups
    ? [lineups.home, lineups.away].flatMap((l) => [...l.starters, ...l.bench])
    : [];

  return {
    fixtureId: fixture.id,
    homeClubId: home[0].id,
    homeClubName: home[0].name,
    homeClubCity: home[0].city,
    homeClubCrest: {
      color: home[0].color,
      color2: home[0].color2,
      short: home[0].shortName,
    },
    homeScore: fixture.homeScore ?? 0,
    awayClubId: away[0].id,
    awayClubName: away[0].name,
    awayClubCity: away[0].city,
    awayClubCrest: {
      color: away[0].color,
      color2: away[0].color2,
      short: away[0].shortName,
    },
    awayScore: fixture.awayScore ?? 0,
    round: fixture.division === CUP_DIVISION
      ? (CUP_ROUND[stats.cupRound ?? -1] ?? "Kupa Maçı")
      : `${fixture.weekNumber}. hafta`,
    seasonNumber: fixture.seasonNumber,
    playedAt: new Date(fixture.playedAt!),
    playedAtLabel: formatInZone(new Date(fixture.playedAt!), ctx.league.timeZone),
    events,
    names: Object.fromEntries([...named, ...onSheet].map((p) => [p.id, p.name])),
    stats,
    lineups,
  };
}

/**
 * The next fixture, for the match screen before anything has been played.
 *
 * "Henüz maç oynanmadı" with a button to the dashboard was all a new manager
 * saw on the Maç tab — one of the six tabs in the phone's bottom bar — for
 * the whole first day. The fixture list already knows who they play and
 * when; the empty screen now says so.
 */
export type NextFixturePreview = {
  homeClubName: string;
  homeClubCrest: CrestInfo;
  homeClubId: string;
  awayClubName: string;
  awayClubCrest: CrestInfo;
  awayClubId: string;
  isHome: boolean;
  scheduledAtMs: number;
  /** Pre-formatted in the league timezone. */
  scheduledAtLabel: string;
  weekNumber: number;
  /** Hakem fikstürden belli olur (lib/engine/referees.ts). */
  referee: Referee;
} | null;

export async function loadNextFixturePreview(
  ctx: LeagueContext,
): Promise<NextFixturePreview> {
  const [next] = await db
    .select()
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, ctx.league.id),
        eq(fixtures.status, "scheduled"),
        ne(fixtures.division, CUP_DIVISION),
        or(
          eq(fixtures.homeClubId, ctx.club.id),
          eq(fixtures.awayClubId, ctx.club.id),
        ),
      ),
    )
    .orderBy(asc(fixtures.scheduledAt))
    .limit(1);
  if (!next) return null;

  const [home, away] = await Promise.all([
    db.select().from(clubs).where(eq(clubs.id, next.homeClubId)).limit(1),
    db.select().from(clubs).where(eq(clubs.id, next.awayClubId)).limit(1),
  ]);
  if (!home[0] || !away[0]) return null;

  const crest = (c: typeof home[0]): CrestInfo => ({
    color: c.color,
    color2: c.color2,
    short: c.shortName,
  });
  const at = new Date(next.scheduledAt);
  return {
    homeClubName: home[0].name,
    homeClubCrest: crest(home[0]),
    homeClubId: home[0].id,
    awayClubName: away[0].name,
    awayClubCrest: crest(away[0]),
    awayClubId: away[0].id,
    isHome: next.homeClubId === ctx.club.id,
    scheduledAtMs: at.getTime(),
    scheduledAtLabel: formatInZone(at, ctx.league.timeZone, {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    }),
    weekNumber: next.weekNumber,
    referee: refereeFor(next.rngSeed ?? seedFromId(next.id)),
  };
}
