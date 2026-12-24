/**
 * Günlük giriş serisi: menajerin bugün uğradığını yazar, seriyi ilerletir ve
 * günün ödülünü öder.
 *
 * "Bugün" ligin saat dilimindeki takvim günüdür. Sunucunun günü sayılırken gece
 * yarısından sonra giren menajerin günü bir öncekine yazılıyordu.
 */
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { execRows } from "@/lib/db-batch";
import { DEFAULT_TIME_ZONE, zonedCalendarDate } from "@/lib/match-time";
import { creditClub } from "@/lib/money";
import { clubs, feedEvents, leagues, users } from "@/lib/schema";
import { euroM } from "@/lib/utils";

const DAY_MS = 24 * 3600 * 1000;
/** Ödül yedinci günde tepeye çıkar, sonrası aynı kalır. */
const TOP_DAY = 7;

const rewardEurFor = (streak: number) => {
  const day = Math.min(TOP_DAY, streak);
  return day * 200_000 + (day === TOP_DAY ? 500_000 : 0);
};

function daysBetween(from: Date, to: Date, timeZone: string): number {
  const [a, b] = [from, to].map((d) => {
    const { year, monthIndex, day } = zonedCalendarDate(d, timeZone);
    return Date.UTC(year, monthIndex, day);
  });
  return Math.round((b - a) / DAY_MS);
}

export async function tickLoginStreak(userId: string): Promise<{
  streak: number;
  rewardAvailable: boolean;
  rewardEur: number;
}> {
  const [row] = await db
    .select({ user: users, timeZone: leagues.timeZone })
    .from(users)
    .leftJoin(leagues, eq(leagues.id, users.currentLeagueId))
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) return { streak: 0, rewardAvailable: false, rewardEur: 0 };
  const { user } = row;
  const now = new Date();
  const gap = user.lastLoginAt
    ? daysBetween(user.lastLoginAt, now, row.timeZone ?? DEFAULT_TIME_ZONE)
    : null;
  const streak =
    gap === 0 ? Math.max(1, user.loginStreak) : gap === 1 ? user.loginStreak + 1 : 1;
  // Seri kopunca alınmış ödülün kaydı da sıfırlanır; yoksa yeniden başlayan
  // menajer eski serisini geçene kadar ödül alamıyordu.
  const claimed = gap === 0 || gap === 1 ? user.lastStreakRewardDay : 0;

  if (gap !== 0) {
    // Her yeni günde yazılır, seri değişmese de: menajerin burada olduğunu
    // yalnız bu tarih söyler. Kulübü de aynı ifadede yardımcıdan geri alır.
    await execRows(
      db,
      sql`WITH here AS (
        UPDATE users SET login_streak = ${streak}, last_streak_reward_day = ${claimed},
          last_login_at = ${now.toISOString()}::timestamptz
        WHERE id = ${userId}::uuid
          AND last_login_at IS NOT DISTINCT FROM ${user.lastLoginAt?.toISOString() ?? null}::timestamptz
      )
      UPDATE clubs SET ai_managed = false
      WHERE owner_user_id = ${userId}::uuid AND ai_managed AND NOT is_bot`,
    );
  }
  return { streak, rewardAvailable: claimed < streak, rewardEur: rewardEurFor(streak) };
}

export async function claimLoginReward(
  userId: string,
): Promise<{ ok: true; granted: number } | { ok: false; error: string }> {
  const owned = await db
    .select({ club: clubs, current: users.currentLeagueId })
    .from(clubs)
    .innerJoin(users, eq(users.id, clubs.ownerUserId))
    .where(eq(users.id, userId));
  // Para, menajerin o an oynadığı ligdeki kulübüne gider.
  const club = (owned.find((o) => o.club.leagueId === o.current) ?? owned[0])?.club;
  if (!club) return { ok: false, error: "Kulüp bulunamadı." };

  return db.transaction(async (tx) => {
    // Ödül önce alınmış sayılır: art arda iki basıştan yalnız biri satır bulur.
    const [taken] = await tx
      .update(users)
      .set({ lastStreakRewardDay: sql`${users.loginStreak}` })
      .where(and(eq(users.id, userId), lt(users.lastStreakRewardDay, users.loginStreak)))
      .returning();
    if (!taken) return { ok: false as const, error: "Bugünün ödülünü zaten aldın." };

    const granted = rewardEurFor(taken.loginStreak);
    await creditClub(club.id, granted * 100, tx, { kind: "other", note: "Giriş serisi ödülü" });
    if (taken.loginStreak === TOP_DAY) {
      await tx.insert(feedEvents).values({
        leagueId: club.leagueId,
        clubId: club.id,
        eventType: "morale",
        text: `${club.name} menajeri yedi gündür takımının başında, kulübü ${euroM(granted * 100)} kazandı.`,
      });
    }
    return { ok: true as const, granted };
  });
}
