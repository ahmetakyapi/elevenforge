/**
 * Saati gelen maçları oynatır.
 *
 * Bir hafta tek parçadır: maçlar bellekte oynanır, sonuçların tamamı bir
 * işlemde yazılır. Yarıda kesilen hafta hiç oynanmamış sayılır ve yeniden
 * denenir; iki kez çağrılan hafta bir kez oynanır.
 */
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { withRetry } from "@/lib/db-batch";
import { applyMatches, claimMatches } from "@/lib/engine/apply-match";
import { playFixture, squadsOf, teamSheets } from "@/lib/engine/play";
import { seedFromId } from "@/lib/engine/referees";
import { promptByCode } from "@/lib/press-conferences";
import { pushResults } from "@/lib/push-dispatch";
import { clubs, fixtures, leagues, players, pressConferences, type League } from "@/lib/schema";
import { runCupRound } from "./cup";
import { rollSeasonIfDone } from "./season";

/** Ligin saati gelmiş haftaları, eskiden yeniye. */
export async function dueRounds(
  leagueId: string,
  now: Date,
): Promise<Array<{ weekNumber: number; kickoff: Date }>> {
  const rows = await db
    .select({
      weekNumber: fixtures.weekNumber,
      kickoff: sql<string | Date>`MIN(${fixtures.scheduledAt})`,
    })
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, leagueId),
        // Önceki sezondan kalmış bir maç yeni sezonun puanını etkilemez.
        sql`${fixtures.seasonNumber} = (SELECT season_number FROM leagues WHERE id = ${leagueId}::uuid)`,
        eq(fixtures.status, "scheduled"),
        lte(fixtures.scheduledAt, now),
      ),
    )
    .groupBy(fixtures.weekNumber)
    .orderBy(asc(fixtures.weekNumber));
  return rows.map((r) => ({ weekNumber: r.weekNumber, kickoff: new Date(r.kickoff) }));
}

/** Basın önünde verilen söz: kazanan sözünü tutmuştur, kaybeden bedelini öder. */
async function settleClaims(
  league: Pick<League, "id" | "seasonNumber">,
  weekNumber: number,
  matches: Array<{ home: { id: string }; away: { id: string }; result: { homeScore: number; awayScore: number } }>,
): Promise<void> {
  const said = await db
    .select()
    .from(pressConferences)
    .where(
      and(
        eq(pressConferences.leagueId, league.id),
        eq(pressConferences.season, league.seasonNumber),
        // Toplantı, maçtan önceki haftanın numarasını taşır.
        eq(pressConferences.week, weekNumber - 1),
      ),
    );
  for (const row of said) {
    const answer = promptByCode(row.promptCode)?.answers.find((a) => a.code === row.answerCode);
    const match = matches.find((m) => m.home.id === row.clubId || m.away.id === row.clubId);
    if (!answer?.claim || !match) continue;
    const margin =
      (match.result.homeScore - match.result.awayScore) * (match.home.id === row.clubId ? 1 : -1);
    if (margin === 0) continue;
    const step = margin > 0 ? 1 : -1;
    await db
      .update(clubs)
      .set({ prestige: sql`LEAST(100, GREATEST(10, ${clubs.prestige} + ${step}))` })
      .where(eq(clubs.id, row.clubId));
    if (step < 0) {
      await db
        .update(players)
        .set({ morale: sql`GREATEST(1, ${players.morale} - 1)` })
        .where(eq(players.clubId, row.clubId));
    }
  }
}

/** Bir haftanın oynanmamış maçlarını oynatır, kaçının oynandığını döndürür. */
export async function playRound(
  league: Pick<League, "id" | "seasonNumber">,
  weekNumber: number,
  now: Date,
): Promise<number> {
  const [round, clubRows, playerRows] = await Promise.all([
    db
      .select()
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, league.id),
          eq(fixtures.seasonNumber, league.seasonNumber),
          eq(fixtures.weekNumber, weekNumber),
          eq(fixtures.status, "scheduled"),
        ),
      ),
    db.select().from(clubs).where(eq(clubs.leagueId, league.id)),
    db.select().from(players).where(eq(players.leagueId, league.id)),
  ]);
  const clubById = new Map(clubRows.map((c) => [c.id, c]));
  const playerById = new Map(playerRows.map((p) => [p.id, p]));
  const squads = squadsOf(playerRows);

  const played = round.flatMap((fx) => {
    const home = clubById.get(fx.homeClubId);
    const away = clubById.get(fx.awayClubId);
    if (!home || !away) return [];
    // Tohum maçın kendisinden gelir: tekrar izlenen maç aynı maçtır.
    const seed = fx.rngSeed ?? seedFromId(fx.id);
    return [
      {
        id: fx.id,
        home,
        away,
        seed,
        sheets: teamSheets({ home, away, squads, now }),
        result: playFixture({ home, away, squads, seed, now }),
      },
    ];
  });
  if (played.length === 0) return 0;

  const mine = await withRetry(() =>
    db.transaction(async (tx) => {
      const claimed = await claimMatches(
        tx,
        league.id,
        "fixtures",
        played.map((m) => ({
          id: m.id,
          home_score: m.result.homeScore,
          away_score: m.result.awayScore,
          commentary_json: JSON.stringify(m.result.events),
          stats_json: JSON.stringify(m.result.stats),
          lineups_json: m.sheets,
          rng_seed: m.seed,
        })),
        {
          home_score: "int",
          away_score: "int",
          commentary_json: "text",
          stats_json: "text",
          lineups_json: "text",
          rng_seed: "bigint",
        },
        now,
      );
      const matches = played.filter((m) => claimed.has(m.id));
      await applyMatches(tx, {
        leagueId: league.id,
        at: now,
        competition: "league",
        matches,
        players: playerById,
      });
      // Haftanın numarası maçlardan gelir, bir artırılmaz: aynı hafta iki kez
      // işlense de, bir gün atlansa da doğru kalır.
      await tx
        .update(leagues)
        .set({ weekNumber: sql`GREATEST(${leagues.weekNumber}, ${weekNumber})` })
        .where(and(eq(leagues.id, league.id), eq(leagues.seasonNumber, league.seasonNumber)));
      return matches;
    }),
  );

  await settleClaims(league, weekNumber, mine);
  await pushResults(weekNumber, mine);
  return mine.length;
}

/**
 * Saati gelmiş her şeyi oynatır: haftalar sırayla, ardından kupa turları.
 * Günün geri kalanını (antrenman, pazar, gazete) lib/jobs/game-loop.ts yürütür.
 */
export async function runMatchDay(
  opts: {
    leagueId?: string;
    /**
     * Son maçtan sonra yeni sezona geçer. Testler `false` verir ki sezon
     * sonu tablosu sıfırlanmadan okunabilsin.
     */
    autoRoll?: boolean;
    now?: Date;
  } = {},
): Promise<{ simulated: number }> {
  const now = opts.now ?? new Date();
  const rows = await db
    .select()
    .from(leagues)
    .where(opts.leagueId ? eq(leagues.id, opts.leagueId) : sql`true`);
  let simulated = 0;
  for (const league of rows) {
    const rounds = await dueRounds(league.id, now);
    for (const { weekNumber } of rounds) {
      simulated += await playRound(league, weekNumber, now);
    }
    await runCupRound({ leagueId: league.id, now });
    if (rounds.length > 0 && opts.autoRoll !== false) {
      await rollSeasonIfDone(league.id, { now });
    }
  }
  return { simulated };
}
