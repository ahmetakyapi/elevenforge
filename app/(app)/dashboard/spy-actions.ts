"use server";

import { and, asc, eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { planForFixture } from "@/lib/ai/game-plan";
import { db } from "@/lib/db";
import { squadsOf } from "@/lib/engine/play";
import { slotsOf } from "@/lib/formations";
import { parseLineup, resolveLineup } from "@/lib/lineup";
import { debitClub } from "@/lib/money";
import { clubs, feedEvents, fixtures, players, tacticSpies } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { tacticsFrom } from "@/lib/tactics";
import { euroM } from "@/lib/utils";

const SPY_COST_CENTS = 100_000_000;

export type SpyReport = {
  formation: string;
  mentality: number;
  pressing: number;
  tempo: number;
  /** Eski raporlarda bu dördü yok. */
  defLine?: number;
  passingStyle?: number;
  width?: number;
  aggression?: number;
  lineup: Array<{ name: string; role: string; ovr: number; pos: string }>;
  /** Bu maç için daha önce alınmış rapor; yeniden ücret alınmadı. */
  cached: boolean;
  targetName: string;
};

class Refusal extends Error {}

/**
 * Sıradaki rakibin on birini ve taktiğini öğrenir. Maç başına bir kez ödenir,
 * aynı maçın raporu yeniden açılınca ücret alınmaz.
 *
 * Bot rakip kadrosunu maç gününde kurar; rapor onun o gün kuracağı planı aynı
 * hesapla çıkarır. İnsan rakibin raporu o anki kaydıdır, sonradan değişebilir.
 */
export async function sendSpy(): Promise<
  { ok: true; report: SpyReport } | { ok: false; error: string }
> {
  const { club, league } = await requireLeagueContext();
  const [next] = await db
    .select()
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, league.id),
        eq(fixtures.seasonNumber, league.seasonNumber),
        eq(fixtures.status, "scheduled"),
        or(eq(fixtures.homeClubId, club.id), eq(fixtures.awayClubId, club.id)),
      ),
    )
    .orderBy(asc(fixtures.weekNumber))
    .limit(1);
  if (!next) return { ok: false, error: "Önündeki maç yok." };
  const targetId = next.homeClubId === club.id ? next.awayClubId : next.homeClubId;
  const [[target], [known], men] = await Promise.all([
    db.select().from(clubs).where(eq(clubs.id, targetId)),
    db
      .select()
      .from(tacticSpies)
      .where(and(eq(tacticSpies.fromClubId, club.id), eq(tacticSpies.fixtureId, next.id))),
    db.select().from(players).where(inArray(players.clubId, [club.id, targetId])),
  ]);
  if (!target) return { ok: false, error: "Rakip bulunamadı." };
  if (known) {
    return {
      ok: true,
      report: { ...JSON.parse(known.resultJson), cached: true, targetName: target.name },
    };
  }

  const squads = squadsOf(men);
  const squad = squads.get(targetId) ?? [];
  const plan =
    target.aiManaged && !target.ownerUserId
      ? planForFixture({ clubId: targetId, fixture: next, squadOf: (id) => squads.get(id) ?? [] })
      : null;
  const { formation, ...dials } = plan
    ? { ...plan.dials, formation: plan.formation }
    : tacticsFrom(target);
  const sheet = resolveLineup(squad, formation, plan?.lineup ?? parseLineup(target.lineupJson));
  const payload = {
    formation,
    ...dials,
    lineup: slotsOf(formation).flatMap((slot, i) => {
      const p = sheet.slots[i];
      return p ? [{ name: p.name, role: slot.r, ovr: p.overall, pos: p.position }] : [];
    }),
  };

  try {
    await db.transaction(async (tx) => {
      const paid = await debitClub(club.id, SPY_COST_CENTS, tx, { kind: "scout", note: "Casus raporu" });
      if (!paid) throw new Refusal(`Bütçe yetersiz (${euroM(SPY_COST_CENTS)} gerek).`);
      const filed = await tx
        .insert(tacticSpies)
        .values({
          leagueId: league.id,
          fromClubId: club.id,
          targetClubId: targetId,
          fixtureId: next.id,
          resultJson: JSON.stringify(payload),
        })
        .onConflictDoNothing()
        .returning();
      if (filed.length === 0) throw new Refusal("Bu maç için zaten casus gönderdin.");
      await tx.insert(feedEvents).values({
        leagueId: league.id,
        clubId: club.id,
        eventType: "scout",
        text: `${club.name}, sıradaki rakibi ${target.name} için casus gönderdi.`,
      });
    });
  } catch (err) {
    if (err instanceof Refusal) return { ok: false, error: err.message };
    throw err;
  }
  revalidatePath("/dashboard");
  return { ok: true, report: { ...payload, cached: false, targetName: target.name } };
}
