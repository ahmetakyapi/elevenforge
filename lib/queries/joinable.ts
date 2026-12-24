/**
 * Davetle gelenin seçebileceği kulüpler. Kulüp bütün sezonu belirler; küme,
 * kadro gücü, yönetimin hedefi ve kasa bu yüzden seçimden önce görünür.
 */
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clubs, leagues, players } from "@/lib/schema";
import { goalLabel, type BoardGoal } from "@/lib/season-rules";

/**
 * Davet kodunun ligi ve boştaki kulüpleri; katılınamıyorsa nedeni. Kayıtta
 * daha hesap yoktur, `userId` o zaman boş kalır.
 */
export async function loadInvite(inviteCode: string, userId?: string) {
  const [league] = await db
    .select({
      id: leagues.id,
      name: leagues.name,
      status: leagues.status,
      seasonNumber: leagues.seasonNumber,
      weekNumber: leagues.weekNumber,
      seasonLength: leagues.seasonLength,
      matchTime: leagues.matchTime,
    })
    .from(leagues)
    .where(eq(leagues.inviteCode, inviteCode))
    .limit(1);
  if (!league) return { ok: false as const, error: "Davet kodu bulunamadı." };
  if (league.status === "finished") return { ok: false as const, error: "Bu lig sona ermiş." };

  const [all, squads] = await Promise.all([
    db
      .select({
        id: clubs.id,
        name: clubs.name,
        shortName: clubs.shortName,
        color: clubs.color,
        color2: clubs.color2,
        division: clubs.division,
        boardSeasonGoal: clubs.boardSeasonGoal,
        balanceCents: clubs.balanceCents,
        isBot: clubs.isBot,
        ownerUserId: clubs.ownerUserId,
      })
      .from(clubs)
      .where(eq(clubs.leagueId, league.id)),
    db
      .select({ clubId: players.clubId, name: players.name, overall: players.overall })
      .from(players)
      .where(eq(players.leagueId, league.id)),
  ]);
  if (userId && all.some((c) => c.ownerUserId === userId)) {
    return { ok: false as const, error: "Zaten bu ligdesin." };
  }

  const available = all
    .filter((c) => c.isBot && !c.ownerUserId)
    .map((c) => {
      const squad = squads.filter((p) => p.clubId === c.id).sort((a, b) => b.overall - a.overall);
      const total = squad.reduce((sum, p) => sum + p.overall, 0);
      return {
        id: c.id,
        name: c.name,
        shortName: c.shortName,
        color: c.color,
        color2: c.color2,
        division: c.division,
        budgetEur: Math.round(Number(c.balanceCents) / 100),
        avgOverall: Math.round((total / (squad.length || 1)) * 10) / 10,
        starName: squad[0]?.name ?? null,
        goal: goalLabel(c.boardSeasonGoal as BoardGoal),
      };
    })
    // Kümesinde güçlüden zayıfa: seçim, işe ne kadar önde başlayacağındır.
    .sort((a, b) => a.division - b.division || b.avgOverall - a.avgOverall);
  if (available.length === 0) return { ok: false as const, error: "Lig dolu, boş kulüp kalmadı." };
  return { ok: true as const, league, clubs: available };
}
