/**
 * Oyunun günü: her lig için, tek elden ve baştan sona.
 *
 * Zamanlayıcı, oyunu açan menajer ve "Sıradaki Haftayı Oyna" düğmesi aynı günü
 * çalıştırır. Eskiden zamanlayıcı her işi bütün ligler için sırayla yapıyor,
 * süresi dolunca son işler (gazete, pazar) hiç koşmuyordu; düğme de günün
 * yarısını atlıyordu. Şimdi bir ligin günü ya biter ya da sıradaki çağrıya kalır.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { runAiManagers } from "@/lib/ai/manager";
import { db } from "@/lib/db";
import { execRows, withRetry } from "@/lib/db-batch";
import { matchKickoff, zonedCalendarDate } from "@/lib/match-time";
import { feedEvents, fixtures, leagues, type League } from "@/lib/schema";
import { resolveTransferBids } from "./bids";
import { runCupRound } from "./cup";
import { closeMarketsOutsideWindow } from "./market-reset";
import { dueRounds, playRound } from "./match-day";
import { runWeeklyNewspaper } from "./newspaper";
import { runPriceDecay } from "./price-decay";
import { processScoutReturns } from "./scout";
import { rollSeasonIfDone } from "./season";
import { lockLeague, unlockLeague, type Tick } from "./tick";
import { runDailyTraining, runWeeklyEconomy, type TrainingResult } from "./training";
import { runTransferBots } from "./transfer-bots";

const DAY = 24 * 3600 * 1000;

/** Bu kadar hafta birikince hepsi birden oynanmaz, takvim ileri kayar. */
const STALLED_ROUNDS = 3;

const loadLeague = async (id: string): Promise<League | undefined> =>
  (await db.select().from(leagues).where(eq(leagues.id, id)))[0];

/** İki anın ligin takvimindeki gün farkı. */
function daysBetween(from: Date, to: Date, timeZone: string): number {
  const day = (at: Date) => {
    const { year, monthIndex, day: d } = zonedCalendarDate(at, timeZone);
    return Date.UTC(year, monthIndex, d) / DAY;
  };
  return Math.round(day(to) - day(from));
}

/** Ligin geçmişte kalan son maç saati. */
function lastMatchHour(league: League, now: Date): Date {
  const today = matchKickoff(now, 0, league.matchTime, league.timeZone);
  return today <= now ? today : matchKickoff(now, -1, league.matchTime, league.timeZone);
}

/** Oynanmamış lig ve kupa maçlarını tam gün kaydırır; saat yerel kalır. */
async function shiftCalendar(league: League, days: number): Promise<void> {
  if (days === 0) return;
  const moved = sql`((scheduled_at AT TIME ZONE ${league.timeZone}) + ${days}::int * interval '1 day') AT TIME ZONE ${league.timeZone}`;
  for (const table of ["fixtures", "cup_fixtures"]) {
    await execRows(
      db,
      sql`UPDATE ${sql.identifier(table)} SET scheduled_at = ${moved}
        WHERE league_id = ${league.id}::uuid AND season_number = ${league.seasonNumber} AND status = 'scheduled'`,
    );
  }
}

/**
 * Elle oynanan hafta da bir gündür: iyileşme, ilan süresi, kaşif yolu o kadar
 * ilerler. Yoksa beş hafta oynayan menajerin sakatı beş maç daha beklerdi.
 */
async function passTime(leagueId: string, days: number): Promise<void> {
  if (days <= 0) return;
  const back = (column: string) =>
    sql`${sql.identifier(column)} = ${sql.identifier(column)} - ${days}::int * interval '1 day'`;
  const move = (table: string, columns: string[], where: ReturnType<typeof sql>) =>
    execRows(
      db,
      sql`UPDATE ${sql.identifier(table)} SET ${sql.join(columns.map(back), sql`, `)}
        WHERE league_id = ${leagueId}::uuid AND ${where}`,
    );
  await move("players", ["injury_until"], sql`injury_until IS NOT NULL`);
  await move("transfer_listings", ["listed_at", "last_decay_at", "expires_at", "bids_close_at"], sql`status = 'active'`);
  await move("transfer_offers", ["expires_at"], sql`status IN ('pending', 'countered')`);
  await move("scouts", ["returns_at"], sql`status IN ('active', 'returned')`);
  await move("friendlies", ["played_at"], sql`true`);
}

export type DayReport = {
  weekNumber: number | null;
  simulated: number;
  cup: number;
  trained: TrainingResult | null;
  scoutReturned: number;
  econRan: boolean;
  newspaper: number;
};

/** Bir oyun günü. `week` boşsa maçsız gündür: pazar ve antrenman yine yürür. */
async function playDay(leagueId: string, week: number | null, tick: Tick): Promise<DayReport> {
  const opts = { leagueId, tick };
  const now = tick.at;
  // Bot menajer kadrosunu maçtan önce kurar.
  await runAiManagers(opts);
  let simulated = 0;
  if (week !== null) {
    const league = await loadLeague(leagueId);
    if (league) simulated = await playRound(league, week, now);
  }
  const { played: cup } = await runCupRound({ leagueId, now });
  const trained = await runDailyTraining(opts);
  if (week !== null) await runWeeklyEconomy(opts);
  const { returned } = await processScoutReturns({ leagueId, now });
  await runPriceDecay({ leagueId, now });
  await resolveTransferBids({ leagueId, now });
  await closeMarketsOutsideWindow({ leagueId, now });
  await runTransferBots({ leagueId, now });
  const { generated } = await runWeeklyNewspaper({ leagueId });
  return {
    weekNumber: week,
    simulated,
    cup,
    trained,
    scoutReturned: returned,
    econRan: week !== null,
    newspaper: generated,
  };
}

/** Kilidi alır, işi yapar, kilidi bırakır. Lig meşgulse null. */
async function holding<T>(leagueId: string, work: () => Promise<T>): Promise<T | null> {
  const stamp = await lockLeague(leagueId);
  if (!stamp) return null;
  try {
    return await work();
  } finally {
    await unlockLeague(leagueId, stamp);
  }
}

export type Advance = { days: DayReport[]; rolled: boolean; left: number };

/**
 * Ligi şimdiye getirir: günü geçmiş haftaları sırayla oynar, yapacak hafta yoksa
 * maçsız günü işler. Aynı gün içinde yeniden çağrılınca yapacak iş bulamaz.
 */
export async function advanceLeague(
  leagueId: string,
  opts: { now?: Date; deadline?: number } = {},
): Promise<Advance | null> {
  const now = opts.now ?? new Date();
  return holding(leagueId, async () => {
    // Fikstürü bitmiş ama sezonu dönmemiş lig önce buradan kurtulur.
    let rolled = (await rollSeasonIfDone(leagueId, { now })).rolled;
    const league = await loadLeague(leagueId);
    if (!league) return { days: [], rolled, left: 0 };
    let due = await dueRounds(leagueId, now);
    if (due.length >= STALLED_ROUNDS) {
      const days = daysBetween(due[0].kickoff, lastMatchHour(league, now), league.timeZone);
      if (days > 0) {
        await withRetry(() => shiftCalendar(league, days));
        await db.insert(feedEvents).values({
          leagueId,
          eventType: "paper",
          text: `Fikstür ${days} gün ileri alındı. Kalan haftalar günde bir oynanır.`,
        });
        due = await dueRounds(leagueId, now);
      }
    }
    const days: DayReport[] = [];
    if (due.length === 0) {
      const tick = { due: lastMatchHour(league, now), at: now };
      return { days: [await playDay(leagueId, null, tick)], rolled, left: 0 };
    }
    for (const [i, round] of due.entries()) {
      if (opts.deadline && i > 0 && Date.now() > opts.deadline) break;
      const latest = i === due.length - 1;
      days.push(
        await playDay(leagueId, round.weekNumber, {
          due: round.kickoff,
          at: latest ? now : round.kickoff,
        }),
      );
    }
    const left = due.length - days.length;
    if (left === 0) rolled = (await rollSeasonIfDone(leagueId, { now })).rolled || rolled;
    return { days, rolled, left };
  });
}

export type PlayedWeek =
  | { ok: true; day: DayReport; rolled: boolean }
  | { ok: false; error: string };

/**
 * Sıradaki haftayı beklemeden oynatır. `expected`, ekranda yazan haftadır: iki
 * kez basılan düğme iki hafta oynatmaz. Sonraki hafta yarına kurulur.
 */
export async function playNextWeek(leagueId: string, expected?: number): Promise<PlayedWeek> {
  const now = new Date();
  const result = await holding<PlayedWeek>(leagueId, async () => {
    await rollSeasonIfDone(leagueId, { now });
    const league = await loadLeague(leagueId);
    if (!league) return { ok: false, error: "Lig bulunamadı." };
    const open = and(
      eq(fixtures.leagueId, leagueId),
      eq(fixtures.seasonNumber, league.seasonNumber),
      eq(fixtures.status, "scheduled"),
    );
    const upcoming = () =>
      db
        .select({ week: fixtures.weekNumber, at: fixtures.scheduledAt })
        .from(fixtures)
        .where(open)
        .orderBy(asc(fixtures.weekNumber))
        .limit(1);
    const [next] = await upcoming();
    if (!next) return { ok: false, error: "Oynanacak maç kalmadı." };
    if (expected !== undefined && next.week !== expected) {
      return { ok: false, error: `${expected}. hafta zaten oynandı.` };
    }
    await passTime(leagueId, daysBetween(now, next.at, league.timeZone));
    const at = now.toISOString();
    await execRows(
      db,
      sql`UPDATE cup_fixtures SET scheduled_at = ${at}::timestamptz
        WHERE league_id = ${leagueId}::uuid AND season_number = ${league.seasonNumber}
          AND status = 'scheduled' AND scheduled_at <= ${next.at.toISOString()}::timestamptz`,
    );
    await db.update(fixtures).set({ scheduledAt: now }).where(and(open, eq(fixtures.weekNumber, next.week)));
    const day = await playDay(leagueId, next.week, { due: now, at: now });
    const { rolled } = await rollSeasonIfDone(leagueId, { now });
    const [following] = rolled ? [] : await upcoming();
    if (following) {
      await withRetry(() => shiftCalendar(league, 1 - daysBetween(now, following.at, league.timeZone)));
    }
    return { ok: true, day, rolled };
  });
  return result ?? { ok: false, error: "Hafta şu anda oynanıyor. Birazdan yeniden bak." };
}

const AT_ONCE = 3;

export type LoopReport = {
  leagues: number;
  done: number;
  busy: number;
  left: number;
  failed: Array<{ leagueId: string; error: string }>;
  roundTripMs: number;
};

/** Bütün ligler: önce menajeri olan ve en çok bekleyen. Süre bitince durur. */
export async function runGameLoop(opts: { budgetMs: number }): Promise<LoopReport> {
  const started = Date.now();
  const deadline = started + opts.budgetMs;
  await db.execute(sql`SELECT 1`);
  const probe = Date.now();
  await db.execute(sql`SELECT 1`);
  const roundTripMs = Date.now() - probe;

  const queue = await execRows<{ id: string }>(
    db,
    sql`SELECT l.id FROM leagues l
      ORDER BY EXISTS (SELECT 1 FROM clubs c WHERE c.league_id = l.id AND c.owner_user_id IS NOT NULL AND NOT c.ai_managed) DESC,
        (SELECT MIN(f.scheduled_at) FROM fixtures f WHERE f.league_id = l.id AND f.status = 'scheduled') ASC NULLS FIRST`,
  );
  const report: LoopReport = {
    leagues: queue.length,
    done: 0,
    busy: 0,
    left: 0,
    failed: [],
    roundTripMs,
  };
  const worker = async () => {
    for (let league = queue.shift(); league; league = queue.shift()) {
      if (Date.now() > deadline) {
        report.left++;
        continue;
      }
      try {
        const result = await advanceLeague(league.id, { deadline });
        if (!result) report.busy++;
        else if (result.left > 0) report.left++;
        else report.done++;
      } catch (err) {
        console.error(`[oyun günü] ${league.id} yarıda kaldı`, err);
        report.failed.push({
          leagueId: league.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return report;
}
