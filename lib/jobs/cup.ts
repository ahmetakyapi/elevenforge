/**
 * Single-elimination 16-team cup that runs alongside the league season.
 *
 * Bracket: R1 (8 ties) → QF (4) → SF (2) → Final (1) = 15 fixtures total.
 * Round R fixture in slot N is between the winners of slot 2N and 2N+1
 * from round R-1.
 *
 * Cup matches are scheduled on weeks 4, 8, 12 of the league season (so
 * roughly one cup round every 4 league rounds), with the final on week 15.
 * Prizes: €15M champion, €5M runner-up, +5/+3 prestige.
 */
import { and, asc, eq, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { clubs, cupFixtures, feedEvents, leagues, players } from "@/lib/schema";
import { simulateMatch } from "@/lib/engine/match";
import { tacticsFrom } from "@/lib/tactics";
import {
  applyPlayerUpdates,
  decrementSuspensions,
} from "@/lib/engine/apply-player-updates";
import { seedFromId } from "@/lib/engine/referees";
import { parseLineup } from "@/lib/lineup";
import { physioTier } from "@/lib/staff";
import { parseSubPlan } from "@/lib/sub-plan";
import { creditClub } from "@/lib/money";
import {
  CUP_RUNNER_UP_PRIZE_CENTS,
  CUP_WINNER_PRIZE_CENTS,
} from "@/lib/economy";
import { matchKickoff } from "@/lib/match-time";

const CUP_WEEK_BY_ROUND: Record<number, number> = {
  1: 4,
  2: 8,
  3: 12,
  4: 15,
};

export async function generateCupBracket(
  leagueId: string,
  seasonNumber: number,
): Promise<{ matches: number }> {
  // Wipe any existing cup fixtures for this season (idempotent).
  const existing = await db
    .select({ id: cupFixtures.id })
    .from(cupFixtures)
    .where(
      and(
        eq(cupFixtures.leagueId, leagueId),
        eq(cupFixtures.seasonNumber, seasonNumber),
      ),
    );
  if (existing.length > 0) return { matches: 0 };

  const cs = await db.select().from(clubs).where(eq(clubs.leagueId, leagueId));
  if (cs.length < 16) return { matches: 0 };
  const [lg] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!lg) return { matches: 0 };

  // Random pairing for R1, scheduled at the league's matchTime.
  // A real draw: sorting by a coin flip leaves clubs near where they started.
  const shuffled = [...cs];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const now = new Date();

  const rows: Array<typeof cupFixtures.$inferInsert> = [];
  // R1: 8 ties from the 16-team pool
  for (let slot = 0; slot < 8; slot++) {
    const home = shuffled[slot * 2];
    const away = shuffled[slot * 2 + 1];
    const day = matchKickoff(now, CUP_WEEK_BY_ROUND[1] - 1, lg.matchTime, lg.timeZone);
    rows.push({
      leagueId,
      seasonNumber,
      round: 1,
      slot,
      homeClubId: home.id,
      awayClubId: away.id,
      scheduledAt: day,
      status: "scheduled",
    });
  }
  // R2-R4: empty placeholders, populated as winners advance
  for (let round = 2; round <= 4; round++) {
    const slots = round === 2 ? 4 : round === 3 ? 2 : 1;
    for (let slot = 0; slot < slots; slot++) {
      const day = matchKickoff(
        now,
        CUP_WEEK_BY_ROUND[round] - 1,
        lg.matchTime,
        lg.timeZone,
      );
      rows.push({
        leagueId,
        seasonNumber,
        round,
        slot,
        homeClubId: null,
        awayClubId: null,
        scheduledAt: day,
        status: "scheduled",
      });
    }
  }
  await db.insert(cupFixtures).values(rows);
  return { matches: rows.length };
}

/**
 * Play any cup fixtures that are due (scheduledAt <= now). Advances winners
 * into the next round's slot. Called from runMatchDay after league fixtures
 * for the day are processed.
 */
export async function runCupRound(opts: { leagueId: string }): Promise<{
  played: number;
}> {
  const now = new Date();
  const [lg] = await db
    .select()
    .from(leagues)
    .where(eq(leagues.id, opts.leagueId))
    .limit(1);
  if (!lg) return { played: 0 };

  // Scoped to the CURRENT season. Without this, a tie left unplayed in an
  // earlier season (a bracket slot whose feeder round never resolved) stayed
  // 'scheduled' with a date in the past, so the very next cron tick of a
  // later season played it — awarding cup prize money and adding goals to
  // players' totals for a competition that had already finished.
  const due = await db
    .select()
    .from(cupFixtures)
    .where(
      and(
        eq(cupFixtures.leagueId, opts.leagueId),
        eq(cupFixtures.seasonNumber, lg.seasonNumber),
        eq(cupFixtures.status, "scheduled"),
        lte(cupFixtures.scheduledAt, now),
      ),
    )
    .orderBy(asc(cupFixtures.round), asc(cupFixtures.slot));

  let played = 0;
  for (const fx of due) {
    if (!fx.homeClubId || !fx.awayClubId) continue; // bracket not yet filled
    const [home] = await db.select().from(clubs).where(eq(clubs.id, fx.homeClubId));
    const [away] = await db.select().from(clubs).where(eq(clubs.id, fx.awayClubId));
    if (!home || !away) continue;
    const [homeSquad, awaySquad] = await Promise.all([
      db.select().from(players).where(eq(players.clubId, home.id)),
      db.select().from(players).where(eq(players.clubId, away.id)),
    ]);
    const seed = seedFromId(fx.id);
    const result = simulateMatch({
      homeClubId: home.id,
      awayClubId: away.id,
      homeClubName: home.name,
      awayClubName: away.name,
      homeSquad,
      awaySquad,
      homeTactics: tacticsFrom(home),
      awayTactics: tacticsFrom(away),
      homeCity: home.city,
      awayCity: away.city,
      // The managers' saved team sheets apply in the cup too. Without these
      // the engine auto-picked, so arranging a squad mattered in the league
      // and silently did not in a cup tie.
      homeLineup: parseLineup(home.lineupJson),
      awayLineup: parseLineup(away.lineupJson),
      homeStadiumLevel: home.stadiumLevel,
      homePrestige: home.prestige,
      homeSubPlan: parseSubPlan(home.subPlanJson),
      awaySubPlan: parseSubPlan(away.subPlanJson),
      homePhysioTier: physioTier(home.staffJson),
      awayPhysioTier: physioTier(away.staffJson),
      // Level after ninety: extra time, then penalties. The tie used to be
      // settled by whether the seed was even, with a goal added to match.
      knockout: true,
      seed,
    });

    const { homeScore, awayScore, shootout } = result;
    const homeWon = shootout ? shootout.home > shootout.away : homeScore > awayScore;
    const winnerId = homeWon ? home.id : away.id;

    // Claimed the same way a league fixture is: a second run of the job finds
    // the tie finished and leaves the players, the bracket and the prize alone.
    const claimed = await db
      .update(cupFixtures)
      .set({ status: "finished", homeScore, awayScore, winnerClubId: winnerId, playedAt: now })
      .where(and(eq(cupFixtures.id, fx.id), eq(cupFixtures.status, "scheduled")))
      .returning();
    if (claimed.length === 0) continue;

    // A cup tie is a real match: bans are served, new bans are triggered,
    // players get injured and rated. Previously only the raw goal/assist/card
    // COUNTS were written, so cup yellows inflated a player's tally without
    // ever producing the five-card ban, and nobody was ever injured in a cup
    // tie. The league path and the cup path now run identical logic.
    await decrementSuspensions([home.id, away.id]);
    await applyPlayerUpdates(result.playerUpdates, now);

    // Per-round feed event so users see cup progression in their feed,
    // not just a single line at the final.
    const winnerName =
      winnerId === home.id ? home.name : away.name;
    const loserName = winnerId === home.id ? away.name : home.name;
    const roundLabel: Record<number, string> = {
      1: "Kupa Son 16",
      2: "Kupa Çeyrek Final",
      3: "Kupa Yarı Final",
      4: "KUPA FİNALİ",
    };
    await db.insert(feedEvents).values({
      leagueId: opts.leagueId,
      clubId: winnerId,
      eventType: "match",
      text: `${roundLabel[fx.round]}: ${winnerName} ${Math.max(homeScore, awayScore)}-${Math.min(homeScore, awayScore)} ${loserName}${
        shootout ? ` (penaltılar ${Math.max(shootout.home, shootout.away)}-${Math.min(shootout.home, shootout.away)})` : ""
      }`,
    });

    // Advance winner to next round's slot.
    if (fx.round < 4) {
      const nextSlot = Math.floor(fx.slot / 2);
      const isHomeOfNext = fx.slot % 2 === 0;
      const [nextFix] = await db
        .select()
        .from(cupFixtures)
        .where(
          and(
            eq(cupFixtures.leagueId, opts.leagueId),
            eq(cupFixtures.seasonNumber, fx.seasonNumber),
            eq(cupFixtures.round, fx.round + 1),
            eq(cupFixtures.slot, nextSlot),
          ),
        )
        .limit(1);
      if (nextFix) {
        await db
          .update(cupFixtures)
          .set(
            isHomeOfNext
              ? { homeClubId: winnerId }
              : { awayClubId: winnerId },
          )
          .where(eq(cupFixtures.id, nextFix.id));
      }
    } else {
      // Final — award prize money + prestige + cup-winner achievement
      const [winner] = await db.select().from(clubs).where(eq(clubs.id, winnerId));
      if (winner) {
        const { awardAchievement } = await import("./achievements");
        await awardAchievement({
          leagueId: opts.leagueId,
          clubId: winner.id,
          code: "cup-winner",
          season: fx.seasonNumber,
        });
        // Prize money as an SQL delta, not an absolute write computed from a
        // row read earlier: a transfer completing in between would otherwise
        // be silently erased by the payout.
        await creditClub(winner.id, CUP_WINNER_PRIZE_CENTS, undefined, {
          kind: "prize",
          note: "Kupa şampiyonluğu",
        });
        await db
          .update(clubs)
          .set({ prestige: Math.min(100, winner.prestige + 5) })
          .where(eq(clubs.id, winner.id));
        const runnerUpId = winnerId === home.id ? away.id : home.id;
        const [runnerUp] = await db.select().from(clubs).where(eq(clubs.id, runnerUpId));
        if (runnerUp) {
          await creditClub(runnerUp.id, CUP_RUNNER_UP_PRIZE_CENTS, undefined, {
            kind: "prize",
            note: "Kupa ikinciliği",
          });
          await db
            .update(clubs)
            .set({ prestige: Math.min(100, runnerUp.prestige + 3) })
            .where(eq(clubs.id, runnerUp.id));
        }
        await db.insert(feedEvents).values({
          leagueId: opts.leagueId,
          clubId: winner.id,
          eventType: "paper",
          text: `KUPA ${winner.name}'IN! Sezon ${fx.seasonNumber} kupası kaldırıldı.`,
        });
      }
    }
    played++;
  }
  return { played };
}
