/**
 * Lig sezonunun yanında yürüyen 16 takımlı eleme kupası.
 *
 * Son 16 (8 maç) → çeyrek final (4) → yarı final (2) → final (1). R turunun N
 * numaralı maçı, bir önceki turun 2N ve 2N+1 numaralı maçlarının kazananları
 * arasındadır. Turlar sezona yayılır, final son haftalardadır. Oynanan maçın
 * kaydı lig maçlarıyla aynı arşive de girer (`fixtures`, 0. lig), böylece kupa
 * maçı da izlenir.
 */
import { and, asc, eq, lte, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { recordset, withRetry, type Exec } from "@/lib/db-batch";
import { CUP_RUNNER_UP_PRIZE_CENTS, CUP_WINNER_PRIZE_CENTS } from "@/lib/economy";
import { applyMatches, claimMatches } from "@/lib/engine/apply-match";
import { playFixture, squadsOf, teamSheets } from "@/lib/engine/play";
import { seedFromId } from "@/lib/engine/referees";
import { matchKickoff } from "@/lib/match-time";
import { postEntries } from "@/lib/money";
import {
  clubs,
  cupFixtures,
  feedEvents,
  fixtures,
  leagues,
  players,
  type Club,
  type CupFixture,
} from "@/lib/schema";
import { awardAchievements } from "./achievements";

/** Turların sezonun neresinde oynandığı: 34 haftada 6., 14., 23. ve 32. hafta. */
const ROUND_AT = [0.18, 0.41, 0.68, 0.94] as const;
const ENTRANTS = 16;
export const CUP_FINAL_ROUND = 4;

const ROUND_LABEL: Record<number, string> = {
  1: "Kupa Son 16",
  2: "Kupa Çeyrek Final",
  3: "Kupa Yarı Final",
  4: "Kupa Finali",
};

function shuffle<T>(list: T[], r: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Kupaya kimler girer: menajeri olan her kulüp, sonra üst ligin, sonra alt ligin
 * en saygın kulüpleri. Sıra eşleşmedir (1-2, 3-4…): iki menajer, yer oldukça ilk
 * turda karşılaşmaz.
 */
export function cupEntrants(pool: Club[], r: () => number = Math.random): Club[] {
  const chosen = shuffle(pool, r)
    .sort(
      (a, b) =>
        Number(Boolean(b.ownerUserId)) - Number(Boolean(a.ownerUserId)) ||
        a.division - b.division ||
        b.prestige - a.prestige,
    )
    .slice(0, ENTRANTS);
  const half = chosen.length / 2;
  const ties = shuffle(chosen.slice(0, half).map((c, i) => shuffle([c, chosen[half + i]], r)), r);
  return ties.flat();
}

/** Sezonun kupa kurasını çeker. Kura zaten çekildiyse dokunmaz. */
export async function generateCupBracket(
  leagueId: string,
  seasonNumber: number,
  exec: Exec = db,
): Promise<{ matches: number }> {
  const [drawn] = await exec
    .select({ id: cupFixtures.id })
    .from(cupFixtures)
    .where(and(eq(cupFixtures.leagueId, leagueId), eq(cupFixtures.seasonNumber, seasonNumber)))
    .limit(1);
  if (drawn) return { matches: 0 };

  const pool = await exec.select().from(clubs).where(eq(clubs.leagueId, leagueId));
  const [league] = await exec.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!league || pool.length < ENTRANTS) return { matches: 0 };
  const calendar = await exec
    .select({
      week: fixtures.weekNumber,
      kickoff: sql<string | Date>`MIN(${fixtures.scheduledAt})`,
    })
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, leagueId),
        eq(fixtures.seasonNumber, seasonNumber),
        ne(fixtures.division, 0),
      ),
    )
    .groupBy(fixtures.weekNumber);
  const dayOf = new Map(calendar.map((c) => [c.week, new Date(c.kickoff)]));
  const now = new Date();

  const entrants = cupEntrants(pool);
  const rows: Array<typeof cupFixtures.$inferInsert> = [];
  const weeks = Math.max(1, ...dayOf.keys());
  ROUND_AT.forEach((share, i) => {
    const round = i + 1;
    const week = Math.max(round, Math.round(share * weeks));
    const scheduledAt =
      dayOf.get(week) ?? matchKickoff(now, week - 1, league.matchTime, league.timeZone);
    for (let slot = 0; slot < ENTRANTS / 2 ** round; slot++) {
      rows.push({
        leagueId,
        seasonNumber,
        round,
        slot,
        // İlk turdan sonrası boş durur, kazananlar geldikçe dolar.
        homeClubId: round === 1 ? entrants[slot * 2].id : null,
        awayClubId: round === 1 ? entrants[slot * 2 + 1].id : null,
        scheduledAt,
        status: "scheduled",
      });
    }
  });
  await exec.insert(cupFixtures).values(rows);
  return { matches: rows.length };
}

type Tie = {
  fx: CupFixture;
  home: Club;
  away: Club;
  winner: Club;
  loser: Club;
  result: ReturnType<typeof playFixture>;
  sheets: string;
};

function tieLine({ fx, home, winner, loser, result }: Tie): string {
  const homeWon = winner.id === home.id;
  const pick = (h: number, a: number) => (homeWon ? `${h}-${a}` : `${a}-${h}`);
  const pens = result.shootout
    ? ` (penaltılar ${pick(result.shootout.home, result.shootout.away)})`
    : "";
  return `${ROUND_LABEL[fx.round]}: ${winner.name} ${pick(result.homeScore, result.awayScore)} ${loser.name}${pens}`;
}

/** Final: ödül, saygınlık, rozet ve haber. */
async function crownCupWinner(
  exec: Exec,
  leagueId: string,
  final: Tie,
  at: Date,
): Promise<void> {
  const { winner, loser, fx } = final;
  await postEntries(exec, leagueId, [
    {
      clubId: winner.id,
      kind: "prize",
      amountCents: CUP_WINNER_PRIZE_CENTS,
      note: "Kupa şampiyonluğu",
    },
    {
      clubId: loser.id,
      kind: "prize",
      amountCents: CUP_RUNNER_UP_PRIZE_CENTS,
      note: "Kupa ikinciliği",
    },
  ]);
  await exec.execute(sql`UPDATE clubs SET prestige = LEAST(100, clubs.prestige + v.gain)
    FROM ${recordset(
      [
        { id: winner.id, gain: 5 },
        { id: loser.id, gain: 3 },
      ],
      { id: "uuid", gain: "int" },
    )} WHERE clubs.id = v.id`);
  await awardAchievements(exec, {
    leagueId,
    season: fx.seasonNumber,
    awards: [{ clubId: winner.id, code: "cup-winner" }],
  });
  await exec.insert(feedEvents).values({
    leagueId,
    clubId: winner.id,
    eventType: "paper",
    text: `Kupanın sahibi ${winner.name}. Sezon ${fx.seasonNumber} kupası kaldırıldı.`,
    createdAt: at,
  });
}

/** Bir turun oynanabilir maçlarını oynatır; kazananı sonraki tura yazar. */
async function playTies(leagueId: string, ties: CupFixture[], now: Date): Promise<number> {
  const ids = ties.flatMap((t) => [t.homeClubId!, t.awayClubId!]);
  const members = sql`${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}`;
  const [clubRows, playerRows] = await Promise.all([
    db.select().from(clubs).where(sql`${clubs.id} IN (${members})`),
    db.select().from(players).where(sql`${players.clubId} IN (${members})`),
  ]);
  const clubById = new Map(clubRows.map((c) => [c.id, c]));
  const squads = squadsOf(playerRows);

  const played: Tie[] = ties.flatMap((fx) => {
    const home = clubById.get(fx.homeClubId!);
    const away = clubById.get(fx.awayClubId!);
    if (!home || !away) return [];
    const result = playFixture({ home, away, squads, seed: seedFromId(fx.id), now, knockout: true });
    const homeWon = result.shootout
      ? result.shootout.home > result.shootout.away
      : result.homeScore > result.awayScore;
    const sheets = teamSheets({ home, away, squads, now });
    return [{ fx, home, away, result, sheets, winner: homeWon ? home : away, loser: homeWon ? away : home }];
  });

  return withRetry(() =>
    db.transaction(async (tx) => {
      const claimed = await claimMatches(
        tx,
        leagueId,
        "cup_fixtures",
        played.map((t) => ({
          id: t.fx.id,
          home_score: t.result.homeScore,
          away_score: t.result.awayScore,
          winner_club_id: t.winner.id,
        })),
        { home_score: "int", away_score: "int", winner_club_id: "uuid" },
        now,
      );
      const mine = played.filter((t) => claimed.has(t.fx.id));
      if (mine.length === 0) return 0;
      await applyMatches(tx, {
        leagueId,
        at: now,
        competition: "cup",
        matches: mine,
        players: new Map(playerRows.map((p) => [p.id, p])),
      });
      await tx
        .insert(fixtures)
        .values(
          mine.map((t) => ({
            id: t.fx.id,
            leagueId,
            seasonNumber: t.fx.seasonNumber,
            weekNumber: sql<number>`(SELECT week_number FROM leagues WHERE id = ${leagueId}::uuid)`,
            division: 0,
            homeClubId: t.home.id,
            awayClubId: t.away.id,
            venue: `${t.home.city} Arena`,
            scheduledAt: t.fx.scheduledAt,
            playedAt: now,
            status: "finished" as const,
            homeScore: t.result.homeScore,
            awayScore: t.result.awayScore,
            commentaryJson: JSON.stringify(t.result.events),
            statsJson: JSON.stringify({
              ...t.result.stats,
              cupRound: t.fx.round,
              shootout: t.result.shootout,
            }),
            lineupsJson: t.sheets,
            rngSeed: seedFromId(t.fx.id),
          })),
        )
        .onConflictDoNothing();
      await tx.insert(feedEvents).values(
        mine.map((t) => ({
          leagueId,
          clubId: t.winner.id,
          eventType: "match" as const,
          text: tieLine(t),
          createdAt: now,
        })),
      );
      const advancing = mine.filter((t) => t.fx.round < CUP_FINAL_ROUND);
      if (advancing.length > 0) {
        await tx.execute(sql`UPDATE cup_fixtures SET
            home_club_id = COALESCE(w.home, cup_fixtures.home_club_id),
            away_club_id = COALESCE(w.away, cup_fixtures.away_club_id)
          FROM (
            SELECT v.season, v.round, v.slot,
              (array_agg(v.club) FILTER (WHERE v.at_home))[1] AS home,
              (array_agg(v.club) FILTER (WHERE NOT v.at_home))[1] AS away
            FROM ${recordset(
              advancing.map((t) => ({
                season: t.fx.seasonNumber,
                round: t.fx.round + 1,
                slot: Math.floor(t.fx.slot / 2),
                at_home: t.fx.slot % 2 === 0,
                club: t.winner.id,
              })),
              { season: "int", round: "int", slot: "int", at_home: "boolean", club: "uuid" },
            )} GROUP BY v.season, v.round, v.slot
          ) w
          WHERE cup_fixtures.league_id = ${leagueId}::uuid AND cup_fixtures.season_number = w.season
            AND cup_fixtures.round = w.round AND cup_fixtures.slot = w.slot`);
      }
      const final = mine.find((t) => t.fx.round === CUP_FINAL_ROUND);
      if (final) await crownCupWinner(tx, leagueId, final, now);
      return mine.length;
    }),
  );
}

/**
 * Günü gelen kupa maçlarını tur tur oynatır.
 *
 * Yalnız içinde bulunulan sezon: önceki sezondan oynanmadan kalmış bir maç,
 * bitmiş bir kupanın ödülünü sonraki sezonda dağıtmamalı.
 */
export async function runCupRound(opts: {
  leagueId: string;
  now?: Date;
}): Promise<{ played: number }> {
  const now = opts.now ?? new Date();
  let played = 0;
  for (let pass = 0; pass < CUP_FINAL_ROUND; pass++) {
    const due = await db
      .select({ fx: cupFixtures })
      .from(cupFixtures)
      .innerJoin(
        leagues,
        and(
          eq(leagues.id, cupFixtures.leagueId),
          eq(leagues.seasonNumber, cupFixtures.seasonNumber),
        ),
      )
      .where(
        and(
          eq(cupFixtures.leagueId, opts.leagueId),
          eq(cupFixtures.status, "scheduled"),
          lte(cupFixtures.scheduledAt, now),
          sql`${cupFixtures.homeClubId} IS NOT NULL AND ${cupFixtures.awayClubId} IS NOT NULL`,
        ),
      )
      .orderBy(asc(cupFixtures.round), asc(cupFixtures.slot));
    if (due.length === 0) break;
    const round = due[0].fx.round;
    const done = await playTies(
      opts.leagueId,
      due.map((d) => d.fx).filter((fx) => fx.round === round),
      now,
    );
    if (done === 0) break;
    played += done;
  }
  return { played };
}
