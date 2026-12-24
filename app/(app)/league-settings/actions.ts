"use server";

import { and, eq, sql, type AnyColumn } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { cupFixtures, fixtures, leagues } from "@/lib/schema";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/match-time";
import { requireLeagueContext } from "@/lib/session";
import { matchTimeSchema, validate } from "@/lib/validation";

const settingsSchema = z.object({
  matchTime: matchTimeSchema.optional(),
  commissionerOnlyAdvance: z.boolean().optional(),
  manualAdvanceEnabled: z.boolean().optional(),
});

/** Yalnız değişen ayarlar gelir. */
export async function updateLeagueSettings(input: z.input<typeof settingsSchema>) {
  const ctx = await requireLeagueContext();
  if (ctx.league.createdByUserId !== ctx.user.id) {
    return { ok: false as const, error: "Sadece lig kurucusu değiştirebilir." };
  }
  const parsed = validate(settingsSchema, input);
  if (!parsed.ok) return parsed;
  const updates = parsed.data;
  if (Object.values(updates).every((v) => v === undefined)) {
    return { ok: false as const, error: "Değişiklik yok." };
  }

  await db.transaction(async (tx) => {
    await tx.update(leagues).set(updates).where(eq(leagues.id, ctx.league.id));
    if (!updates.matchTime) return;

    // Maçlar kayıtlı saatlerine göre oynanır, ayarı değiştirmek yetmez. Kupa
    // da taşınır, yoksa iki takvim ayrışır. Gün ligin diliminde aynı kalır
    // (lib/match-time.ts matchKickoff ile aynı sonuç). Tek komut: maç başına
    // ayrı yazmak bir dakika sürüyordu.
    const zone = isValidTimeZone(ctx.league.timeZone) ? ctx.league.timeZone : DEFAULT_TIME_ZONE;
    const moved = (at: AnyColumn) =>
      sql`((${at} at time zone ${zone})::date + ${updates.matchTime}::time) at time zone ${zone}`;
    await tx
      .update(fixtures)
      .set({ scheduledAt: moved(fixtures.scheduledAt) })
      .where(and(eq(fixtures.leagueId, ctx.league.id), eq(fixtures.status, "scheduled")));
    await tx
      .update(cupFixtures)
      .set({ scheduledAt: moved(cupFixtures.scheduledAt) })
      .where(and(eq(cupFixtures.leagueId, ctx.league.id), eq(cupFixtures.status, "scheduled")));
  });

  revalidatePath("/dashboard");
  revalidatePath("/league-settings");
  revalidatePath("/cup");
  return { ok: true as const };
}
