/**
 * Sezon geçişi: biten sezonun hesabı kapanır, yenisinin takvimi çekilir.
 *
 * Hepsi bir işlemde olur. Eskiden önce sezon numarası artıyor, sonra bin iki yüz
 * sorgu tek tek koşuyordu; görev yarıda kesilince lig yeni sezona fikstürsüz ve
 * yarısı yaşlanmış oyuncularla giriyor, bir daha da düzelmiyordu.
 */
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { TRAINABLE, type TrainableAttr } from "@/lib/attributes";
import { seasonFixtures } from "@/lib/calendar";
import { db } from "@/lib/db";
import { execRows, updateRows, withRetry, type Exec } from "@/lib/db-batch";
import { marketValueCents, seasonBudgetCents, SEASON_PRIZES_CENTS } from "@/lib/economy";
import { backTo } from "@/lib/engine/apply-match";
import { postEntries, resetClubBalances } from "@/lib/money";
import { DECLINE_AGE, playedRecently, summerChange, willRetire } from "@/lib/progression";
import {
  clubs,
  cupFixtures,
  feedEvents,
  fixtures,
  leagues,
  players,
  seasonHistory,
  type Club,
  type DBPlayer,
  type League,
  type SeasonMemo,
} from "@/lib/schema";
import {
  confidenceChange,
  goalFor,
  prestigeAfter,
  prestigeOnMove,
  promotionPlan,
  STARTING_CONFIDENCE,
  type BoardGoal,
} from "@/lib/season-rules";
import { sortStandings } from "@/lib/standings";
import { awardAchievements, seasonAwards } from "./achievements";
import { CUP_FINAL_ROUND, generateCupBracket } from "./cup";
import { closeMarketForSeasonRoll, type MarketResetResult } from "./market-reset";
import { seasonIntake } from "./youth";

export type SeasonRoll = {
  rolled: boolean;
  newSeason?: number;
  /** Pazar kapanırken neler süpürüldü. */
  market?: MarketResetResult;
};

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Ligin bu sezonda oynanacak maçı kalmadıysa sezonu kapatıp yenisini açar. */
export async function rollSeasonIfDone(
  leagueId: string,
  opts: { now?: Date } = {},
): Promise<SeasonRoll> {
  const now = opts.now ?? new Date();
  const [season] = await execRows<{ open: boolean }>(
    db,
    sql`SELECT EXISTS (
        SELECT 1 FROM fixtures f
        WHERE f.league_id = l.id AND f.season_number = l.season_number AND f.status <> 'finished'
      ) AS open
      FROM leagues l WHERE l.id = ${leagueId}::uuid`,
  );
  if (!season || season.open) return { rolled: false };
  return withRetry(() => db.transaction((tx) => closeSeason(tx, leagueId, now)));
}

/** Fikstür ve kupa kurası; kaç hafta çekildiğini döndürür. */
async function openCalendar(
  tx: Exec,
  league: League,
  seasonNumber: number,
  clubRows: Club[],
  now: Date,
): Promise<number> {
  // İlk hafta ertesi gün oynanır: kadroyu kurmaya bir gün kalır.
  const rows = seasonFixtures({ league, seasonNumber, clubs: clubRows, from: now, firstDay: 1 });
  const weeks = Math.max(0, ...rows.map((f) => f.weekNumber));
  if (rows.length > 0) await tx.insert(fixtures).values(rows);
  await tx
    .update(leagues)
    .set({ seasonNumber, weekNumber: 0, seasonLength: weeks })
    .where(eq(leagues.id, league.id));
  await generateCupBracket(league.id, seasonNumber, tx);
  return weeks;
}

/** Oyuncunun geçen sezon oynanabilecek sürenin ne kadarında sahada olduğu. */
async function playingTime(tx: Exec, league: League): Promise<(p: DBPlayer) => number> {
  const rows = await execRows<{ id: string; share: number }>(
    tx,
    sql`WITH rated AS (
        SELECT week_number, stats_json::jsonb -> 'ratings' AS ratings FROM fixtures
        WHERE league_id = ${league.id}::uuid AND season_number = ${league.seasonNumber}
          AND status = 'finished' AND division <> 0 AND stats_json::jsonb -> 'ratings' IS NOT NULL
      )
      SELECT r.key AS id,
        (SUM((r.value ->> 'm')::int) / (90.0 * (SELECT COUNT(DISTINCT week_number) FROM rated)))::float8 AS share
      FROM rated, jsonb_each(rated.ratings) r GROUP BY r.key`,
  );
  const share = new Map(rows.map((r) => [r.id, Math.min(1, Number(r.share))]));
  // Süre kaydı tutulmadan başlamış sezonda elde yalnız son maçların puanı var.
  if (share.size === 0) return (p) => (playedRecently(p.lastRatings) ? 1 : 0);
  return (p) => share.get(p.id) ?? 0;
}

/** Biten sezonun tabloları ve her kulübün yeni sezona nasıl girdiği. */
function settleClubs(clubRows: Club[], played: Parameters<typeof sortStandings>[1]) {
  const top = sortStandings(clubRows.filter((c) => c.division === 1), played);
  const second = sortStandings(clubRows.filter((c) => c.division === 2), played);
  const { up, down } = promotionPlan(top, second);
  const settled = [top, second].flatMap((table) =>
    table.map((club, i) => {
      const rank = i + 1;
      const promoted = up.includes(club);
      const relegated = down.includes(club);
      const earned = prestigeAfter(club.prestige, rank, table.length);
      const confidence = clamp(
        club.boardConfidence +
          confidenceChange(club.boardSeasonGoal as BoardGoal, rank, table.length),
        0,
        100,
      );
      const fired = confidence === 0 && club.ownerUserId !== null;
      return {
        club,
        rank,
        promoted,
        relegated,
        fired,
        next: {
          ...club,
          division: promoted ? 1 : relegated ? 2 : club.division,
          prestige: promoted || relegated ? prestigeOnMove(earned, promoted) : earned,
          boardConfidence: fired ? STARTING_CONFIDENCE : confidence,
          ownerUserId: fired ? null : club.ownerUserId,
          isBot: club.isBot || fired,
          // Yoksa kulüp kimsenin yönetmediği bir bota dönüşürdü.
          aiManaged: club.aiManaged || fired,
        },
      };
    }),
  );
  const prestigeIn = (division: number) =>
    settled.filter((s) => s.next.division === division).map((s) => s.next.prestige);
  for (const { next } of settled) {
    next.boardSeasonGoal = goalFor(next, prestigeIn(next.division));
  }
  return { top, settled };
}

/** Kulüpsüz oyuncu sonsuza dek beklemez: yaşı geçen de umut vermeyen genç de bırakır. */
const driftsAway = (age: number, potential: number) =>
  age >= 32 || (age >= 20 && age <= 24 && potential < 74);

/** Yazın sonunda oyuncu: bir yaş büyük, yeni gücü ve ona göre fiyatıyla. */
function summerFor(p: DBPlayer, share: number) {
  const age = p.age + 1;
  const change = summerChange({ ...p, age }, share);
  const overall = clamp(p.overall + change.overall, 46, 99);
  const potential = age >= DECLINE_AGE ? overall : Math.max(overall, p.potential);
  const attrs = Object.fromEntries(
    TRAINABLE.map((k) => [k, clamp(p[k] + (change.attrs[k] ?? 0), 20, 99)]),
  ) as Record<TrainableAttr, number>;
  return {
    id: p.id,
    age,
    overall,
    potential,
    ...attrs,
    marketValueCents: marketValueCents(overall, potential, age, p.position),
  };
}

const names = (list: Array<{ name: string; overall: number }>) =>
  list.map((p) => `${p.name} (${p.overall})`).join(", ");

async function closeSeason(tx: Exec, leagueId: string, now: Date): Promise<SeasonRoll> {
  // Aynı sezonu iki görev kapatmasın: ikincisi burada bekler, kilit açılınca
  // yeni sezonun çoktan başladığını görür.
  const [league] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for("update");
  if (!league) return { rolled: false };
  const ended = league.seasonNumber;
  const played = await tx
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
        eq(fixtures.leagueId, leagueId),
        eq(fixtures.seasonNumber, ended),
        ne(fixtures.division, 0),
      ),
    );
  if (played.some((f) => f.status !== "finished")) return { rolled: false };
  const clubRows = await tx
    .select()
    .from(clubs)
    .where(eq(clubs.leagueId, leagueId))
    .orderBy(clubs.id)
    .for("update");
  if (clubRows.length < 2) return { rolled: false };
  if (played.length === 0) {
    // Takvimi yazılamadan kalmış lig: sezon atlanmaz, fikstürü çekilir.
    await openCalendar(tx, league, ended, clubRows, now);
    return { rolled: false };
  }

  const squad = await tx.select().from(players).where(eq(players.leagueId, leagueId));
  const shareOf = await playingTime(tx, league);
  const [cupFinal] = await tx
    .select({ winnerClubId: cupFixtures.winnerClubId })
    .from(cupFixtures)
    .where(
      and(
        eq(cupFixtures.leagueId, leagueId),
        eq(cupFixtures.seasonNumber, ended),
        eq(cupFixtures.round, CUP_FINAL_ROUND),
      ),
    );
  const cupWinnerId = cupFinal?.winnerClubId ?? null;
  const promotedBefore = await tx
    .select({ clubId: seasonHistory.clubId })
    .from(seasonHistory)
    .where(and(eq(seasonHistory.leagueId, leagueId), eq(seasonHistory.promoted, true)));

  // ─── Kulüpler ───
  const { top, settled } = settleClubs(clubRows, played);
  const nextClubs = settled.map((s) => s.next);
  await updateRows(
    tx,
    clubs,
    nextClubs,
    [
      "division",
      "prestige",
      "boardSeasonGoal",
      "boardConfidence",
      "ownerUserId",
      "isBot",
      "aiManaged",
    ],
    undefined,
    // Teknik ekip bir sezonluk anlaşır: her yıl yeniden seçilir.
    sql`season_points = 0, season_wins = 0, season_draws = 0, season_losses = 0,
      season_goals_for = 0, season_goals_against = 0,
      staff_json = NULL, last_economy_run_at = NULL`,
  );
  await awardAchievements(tx, {
    leagueId,
    season: ended,
    awards: seasonAwards({
      topFlight: top,
      allClubs: clubRows,
      promoted: settled.filter((s) => s.promoted).map((s) => s.club.id),
      cupWinnerId,
      promotedBefore: new Set(promotedBefore.map((r) => r.clubId)),
    }),
  });
  // Kasa kapanır, yeni sezon saygınlığa göre bir bütçeyle açılır. Ödül bunun
  // üstüne gelir: geçen sezon kazanılan, yeni sezonda harcanır.
  await resetClubBalances(
    tx,
    leagueId,
    nextClubs.map((c) => ({ clubId: c.id, opensAtCents: seasonBudgetCents(c.prestige, c.division) })),
  );
  await postEntries(
    tx,
    leagueId,
    top.slice(0, SEASON_PRIZES_CENTS.length).map((c, i) => ({
      clubId: c.id,
      kind: "prize" as const,
      amountCents: SEASON_PRIZES_CENTS[i],
      note: `Sezon ödülü, ${i + 1}. sıra`,
    })),
  );

  // ─── Oyuncular ───
  // Kiralık dönemi kalktı; kalmış bir kiralık asıl kulübüne döner.
  await tx
    .update(players)
    .set({ clubId: sql`${players.loanOwnerClubId}`, loanOwnerClubId: null, loanReturnsAt: null })
    .where(and(eq(players.leagueId, leagueId), sql`${players.loanOwnerClubId} IS NOT NULL`));
  const roster = squad.map((p) => ({ ...p, clubId: p.loanOwnerClubId ?? p.clubId }));
  const retired = roster.filter((p) => willRetire(p, ended));
  const retiredIds = new Set(retired.map((p) => p.id));
  const drifted = roster.filter(
    (p) => !retiredIds.has(p.id) && !p.clubId && driftsAway(p.age + 1, p.potential),
  );
  const gone = new Set([...retiredIds, ...drifted.map((p) => p.id)]);
  if (gone.size > 0) await tx.delete(players).where(inArray(players.id, [...gone]));
  const stayed = roster.filter((p) => !gone.has(p.id));
  const grown = stayed.map((p) => summerFor(p, shareOf(p)));
  await updateRows(
    tx,
    players,
    grown,
    ["age", "overall", "potential", ...TRAINABLE, "marketValueCents"],
    undefined,
    // Kimse yeni sezona sakat, cezalı ya da yorgun başlamaz.
    sql`status = (CASE WHEN players.status IN ('injured', 'suspended') THEN ${backTo}
        ELSE players.status::text END)::player_status,
      injury_until = NULL, suspension_matches_left = 0, fitness = 95, last_ratings = '[]',
      goals_season = 0, assists_season = 0, yellow_cards_season = 0, red_cards_season = 0`,
  );
  // Yukarıda her değer yeniden hesaplandı: açık kalan ilan ve teklifler geçen
  // sezonun fiyatını söylüyor (lib/jobs/market-reset.ts).
  const market = await closeMarketForSeasonRoll(leagueId, tx, now);

  const squads = new Map<string, DBPlayer[]>(clubRows.map((c) => [c.id, []]));
  for (const p of stayed) if (p.clubId) squads.get(p.clubId)?.push(p);
  const intake = seasonIntake({
    leagueId,
    clubs: clubRows,
    squads,
    taken: new Set(squad.map((p) => p.name)),
  });
  if (intake.rows.length > 0) await tx.insert(players).values(intake.rows);

  // ─── Arşiv ───
  const memo = new Map<string, SeasonMemo>(
    clubRows.map((c) => [c.id, { scorer: null, squad: {} }]),
  );
  for (const p of roster) {
    const m = p.clubId && memo.get(p.clubId);
    if (m && p.goalsSeason > (m.scorer?.goals ?? 0)) {
      m.scorer = { name: p.name, goals: p.goalsSeason };
    }
  }
  const clubOf = new Map(stayed.map((p) => [p.id, p.clubId]));
  for (const p of [...grown.map((g) => ({ ...g, clubId: clubOf.get(g.id) })), ...intake.rows]) {
    const m = p.clubId && memo.get(p.clubId);
    if (m) m.squad[p.id] = p.overall;
  }
  await tx
    .insert(seasonHistory)
    .values(
      settled.map(({ club: c, rank, promoted, relegated }) => ({
        leagueId,
        seasonNumber: ended,
        clubId: c.id,
        division: c.division,
        position: rank,
        points: c.seasonPoints,
        wins: c.seasonWins,
        draws: c.seasonDraws,
        losses: c.seasonLosses,
        goalsFor: c.seasonGoalsFor,
        goalsAgainst: c.seasonGoalsAgainst,
        wonCup: cupWinnerId === c.id,
        promoted,
        relegated,
        topScorerJson: JSON.stringify(memo.get(c.id)),
      })),
    )
    .onConflictDoNothing();

  // ─── Yeni takvim ───
  // Eşi hiç belli olmamış bir kupa maçı "oynanacak" diye kalmasın.
  await tx
    .update(cupFixtures)
    .set({ status: "finished" })
    .where(
      and(
        eq(cupFixtures.leagueId, leagueId),
        eq(cupFixtures.seasonNumber, ended),
        eq(cupFixtures.status, "scheduled"),
      ),
    );
  const newSeason = ended + 1;
  const weeks = await openCalendar(tx, league, newSeason, nextClubs, now);

  // ─── Haberler ───
  const news: Array<{ text: string; clubId?: string; eventType?: "morale" }> = [];
  if (top[0]) {
    news.push({
      clubId: top[0].id,
      text: `Sezon ${ended} şampiyonu ${top[0].name}! ${top[0].seasonPoints} puan.`,
    });
  }
  for (const { club, fired } of settled) {
    if (!fired) continue;
    news.push({
      clubId: club.id,
      eventType: "morale",
      text: `${club.name} yönetimi menajerle yollarını ayırdı, sezon hedefi tutmadı.`,
    });
  }
  const list = (rows: typeof settled) => rows.map((s) => s.club.name).join(", ");
  const relegated = settled.filter((s) => s.relegated);
  const promoted = settled.filter((s) => s.promoted);
  if (promoted.length > 0) {
    news.push(
      { text: `Süper Lig'e veda edenler: ${list(relegated)}.` },
      { text: `Süper Lig'e yükselenler: ${list(promoted)}.` },
    );
  }
  news.push({
    text: `Sezon sonu: ${retired.length} oyuncu emekli oldu, altyapıdan ${intake.academy} genç çıktı.`,
  });
  for (const c of nextClubs) {
    if (!c.ownerUserId) continue;
    const arrivals = intake.rows.filter((p) => p.clubId === c.id);
    const leavers = retired.filter((p) => p.clubId === c.id).map((p) => p.name);
    const parts = [
      arrivals.length > 0 && `altyapıdan ${names(arrivals)} çıktı`,
      leavers.length > 0 && `${leavers.join(", ")} futbolu bıraktı`,
    ].filter(Boolean);
    if (parts.length > 0) news.push({ clubId: c.id, text: `${c.name}: ${parts.join(", ")}.` });
  }
  news.push({ text: `Sezon ${newSeason} başladı. ${weeks} haftalık fikstür çekildi.` });
  await tx.insert(feedEvents).values(
    news.map(({ text, clubId, eventType }, i) => ({
      leagueId,
      clubId: clubId ?? null,
      eventType: eventType ?? ("paper" as const),
      text,
      createdAt: new Date(now.getTime() + i),
    })),
  );

  return { rolled: true, newSeason, market };
}
