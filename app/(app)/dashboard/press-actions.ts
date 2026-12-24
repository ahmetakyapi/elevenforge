"use server";

import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { pickPromptFor, promptByCode, type PressFacts } from "@/lib/press-conferences";
import { clubs, fixtures, players, pressConferences, transferOffers } from "@/lib/schema";
import { requireLeagueContext, type LeagueContext } from "@/lib/session";
import { sortStandings } from "@/lib/standings";
import { uuidSchema, validate } from "@/lib/validation";

async function gatherFacts({ club, league }: LeagueContext): Promise<PressFacts> {
  const mine = or(eq(fixtures.homeClubId, club.id), eq(fixtures.awayClubId, club.id));
  const [table, games, [offer], [hurt]] = await Promise.all([
    db.select().from(clubs).where(and(eq(clubs.leagueId, league.id), eq(clubs.division, club.division))),
    db
      .select({
        week: fixtures.weekNumber,
        status: fixtures.status,
        homeClubId: fixtures.homeClubId,
        awayClubId: fixtures.awayClubId,
        homeScore: fixtures.homeScore,
        awayScore: fixtures.awayScore,
      })
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, league.id),
          eq(fixtures.seasonNumber, league.seasonNumber),
          ne(fixtures.division, 0),
          mine,
        ),
      )
      .orderBy(desc(fixtures.weekNumber)),
    db
      .select({ id: transferOffers.id })
      .from(transferOffers)
      .where(and(eq(transferOffers.toClubId, club.id), eq(transferOffers.status, "pending")))
      .limit(1),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(players)
      .where(and(eq(players.clubId, club.id), eq(players.status, "injured"))),
  ]);
  const order = sortStandings(table, []).map((c) => c.id);
  const next = games.filter((g) => g.status === "scheduled").at(-1);
  const rivalId = next && (next.homeClubId === club.id ? next.awayClubId : next.homeClubId);
  const last = games.filter((g) => g.status === "finished").slice(0, 3);
  const points = last.reduce((sum, g) => {
    const diff = ((g.homeScore ?? 0) - (g.awayScore ?? 0)) * (g.homeClubId === club.id ? 1 : -1);
    return sum + (diff > 0 ? 3 : diff === 0 ? 1 : 0);
  }, 0);
  return {
    derby: !!rivalId && table.find((c) => c.id === rivalId)?.city === club.city,
    week: league.weekNumber,
    weeksLeft: league.seasonLength - league.weekNumber,
    rank: order.indexOf(club.id) + 1,
    clubs: order.length,
    lastThree: last.length === 3 ? points : null,
    rivalRank: rivalId ? order.indexOf(rivalId) + 1 : null,
    offers: !!offer,
    injured: Number(hurt?.n ?? 0),
  };
}

/** Bu haftanın toplantısı; sorulacak bir şey yoksa `row` boş döner. */
export async function getOrCreatePressConference() {
  const ctx = await requireLeagueContext();
  const { weekNumber: week, seasonNumber: season } = ctx.league;
  const thisWeek = and(
    eq(pressConferences.clubId, ctx.club.id),
    eq(pressConferences.season, season),
    eq(pressConferences.week, week),
  );
  const [existing] = await db.select().from(pressConferences).where(thisWeek);
  if (existing) return { ok: true as const, row: existing };
  const prompt = pickPromptFor({ clubId: ctx.club.id, season, week }, await gatherFacts(ctx));
  if (!prompt) return { ok: true as const, row: null };
  await db
    .insert(pressConferences)
    .values({ leagueId: ctx.league.id, clubId: ctx.club.id, week, season, promptCode: prompt.code })
    .onConflictDoNothing();
  const [row] = await db.select().from(pressConferences).where(thisWeek);
  return { ok: true as const, row: row ?? null };
}

export async function answerPressConference(input: { pressId: string; answerCode: string }) {
  const ctx = await requireLeagueContext();
  const id = validate(uuidSchema, input.pressId);
  if (!id.ok) return id;
  const [row] = await db
    .select()
    .from(pressConferences)
    .where(and(eq(pressConferences.id, id.data), eq(pressConferences.clubId, ctx.club.id)));
  if (!row) return { ok: false as const, error: "Toplantı bulunamadı." };
  if (row.season !== ctx.league.seasonNumber || row.week !== ctx.league.weekNumber) {
    return { ok: false as const, error: "Bu toplantı geçen haftada kaldı." };
  }
  const answer = promptByCode(row.promptCode)?.answers.find((a) => a.code === input.answerCode);
  if (!answer) return { ok: false as const, error: "Geçersiz cevap." };

  const said = await db.transaction(async (tx) => {
    // Önce cevap kapılır: iki kez basılan düğme morali iki kez oynatmaz.
    const claimed = await tx
      .update(pressConferences)
      .set({ answerCode: answer.code, answeredAt: new Date() })
      .where(and(eq(pressConferences.id, row.id), isNull(pressConferences.answerCode)))
      .returning();
    if (claimed.length === 0) return false;
    if (answer.morale !== 0) {
      await tx
        .update(players)
        .set({ morale: sql`LEAST(5, GREATEST(1, ${players.morale} + ${answer.morale}))` })
        .where(inArray(players.clubId, [ctx.club.id]));
    }
    return true;
  });
  if (!said) return { ok: false as const, error: "Bu soruya zaten cevap verdin." };
  revalidatePath("/dashboard");
  return { ok: true as const };
}
