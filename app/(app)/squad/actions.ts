"use server";

import { and, eq, gte, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { primaryAttr, TRAINABLE } from "@/lib/attributes";
import { db } from "@/lib/db";
import { writeGains } from "@/lib/growth";
import { debitClub } from "@/lib/money";
import {
  friendlyGrowthChance,
  FRIENDLY_COST_CENTS,
  FRIENDLY_DAILY_CAP,
  FRIENDLY_DRAIN,
  FRIENDLY_MIN_FITNESS,
} from "@/lib/progression";
import { clubs, friendlies, players } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { parseStaffJson } from "@/lib/staff";
import { learnableRoles, parseFocus, roleFocus } from "@/lib/training-focus";
import { uuidSchema, validate } from "@/lib/validation";

const refuse = (error: string) => ({ ok: false as const, error });

async function ownPlayer(playerId: string, clubId: string) {
  const id = validate(uuidSchema, playerId);
  if (!id.ok) return undefined;
  const [row] = await db
    .select()
    .from(players)
    .where(and(eq(players.id, id.data), eq(players.clubId, clubId)));
  return row;
}

/**
 * Oyuncuyu antrenmana alır ya da çıkarır. Her mevkide bir yer vardır: yenisi
 * gelince eskisi yerini bırakır. Çalışma alanı dolu olan oyuncu yerin sahibidir,
 * sakatlıktan dönünce de oraya döner; çıkarılınca alanı boşalır.
 */
export async function toggleTraining(playerId: string) {
  const ctx = await requireLeagueContext();
  const row = await ownPlayer(playerId, ctx.club.id);
  if (!row) return refuse("Oyuncu sende değil.");
  const leaving = row.status === "training";
  if (row.status === "injured" || row.status === "suspended") {
    return refuse("Sakat ya da cezalı oyuncu antrenmana alınamaz.");
  }
  if (row.status === "listed") return refuse("Transfer listesindeki oyuncu antrenmana alınamaz.");

  const moved = await db.transaction(async (tx) => {
    // Aynı anda basılan iki düğme aynı yere iki oyuncu koymasın.
    await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, ctx.club.id)).for("update");
    if (!leaving) {
      await tx
        .update(players)
        .set({
          status: sql`CASE WHEN ${players.status} = 'training' THEN 'active' ELSE ${players.status} END`,
          trainingFocus: null,
        })
        .where(
          and(
            eq(players.clubId, ctx.club.id),
            eq(players.position, row.position),
            ne(players.id, row.id),
            sql`(${players.status} = 'training' OR ${players.trainingFocus} IS NOT NULL)`,
          ),
        );
    }
    return tx
      .update(players)
      .set(
        leaving
          ? { status: "active", trainingFocus: null }
          : { status: "training", trainingFocus: row.trainingFocus ?? primaryAttr(row.role, row.position) },
      )
      .where(and(eq(players.id, row.id), eq(players.status, row.status)))
      .returning();
  });
  if (moved.length === 0) return refuse("Oyuncunun durumu az önce değişti.");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const, status: leaving ? ("active" as const) : ("training" as const) };
}

/**
 * Dostluk maçı: ligde süre bulamayan oyuncuya oyun. Geliştirir ve moral verir,
 * ama yorar; dinç olmayan oyuncu oynatılmaz. Günde üç hak vardır.
 */
export async function playFriendly(playerId: string) {
  const ctx = await requireLeagueContext();
  const row = await ownPlayer(playerId, ctx.club.id);
  if (!row) return refuse("Oyuncu sende değil.");
  if (row.status !== "active" && row.status !== "training") {
    return refuse("Bu oyuncu şu anda oynayamaz.");
  }
  if (row.fitness < FRIENDLY_MIN_FITNESS) {
    return refuse(`${row.name} yorgun. Kondisyonu ${FRIENDLY_MIN_FITNESS} olunca oynayabilir.`);
  }
  const chance = friendlyGrowthChance(row, {
    trainingLevel: ctx.club.trainingLevel,
    coachTier: parseStaffJson(ctx.club.staffJson).headCoach?.tier ?? 0,
  });
  const grew = Math.random() < chance;
  const focus = parseFocus(row);
  const attr = "attr" in focus ? focus.attr : primaryAttr(row.role, row.position);

  const played = await db.transaction(async (tx) => {
    await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, ctx.club.id)).for("update");
    const today = await tx
      .select({ id: friendlies.id })
      .from(friendlies)
      .where(
        and(
          eq(friendlies.clubId, ctx.club.id),
          gte(friendlies.playedAt, new Date(Date.now() - 24 * 3600 * 1000)),
        ),
      );
    if (today.length >= FRIENDLY_DAILY_CAP) return { error: "Bugünkü hakların bitti." };
    const paid = await debitClub(ctx.club.id, FRIENDLY_COST_CENTS, tx, {
      kind: "other",
      note: "Dostluk maçı",
    });
    if (!paid) return { error: "Bütçen yetmiyor." };
    await tx
      .insert(friendlies)
      .values({ leagueId: ctx.league.id, clubId: ctx.club.id, boostApplied: true });
    const [now] = await tx
      .update(players)
      .set({
        fitness: sql`GREATEST(0, ${players.fitness} - ${FRIENDLY_DRAIN})`,
        morale: sql`LEAST(5, ${players.morale} + 1)`,
      })
      .where(eq(players.id, row.id))
      .returning();
    if (grew) await writeGains(tx, [{ player: row, attr, up: true }]);
    return { fitness: now.fitness, morale: now.morale, remaining: FRIENDLY_DAILY_CAP - today.length - 1 };
  });
  if (played.error !== undefined) return refuse(played.error);
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return {
    ok: true as const,
    fitness: played.fitness,
    morale: played.morale,
    ovrBump: grew ? 1 : 0,
    remaining: played.remaining,
  };
}

/** Antrenmandaki oyuncu neye çalışsın: bir özellik ("pace") ya da yeni bir mevki ("role:RB"). */
export async function setTrainingFocus(input: { playerId: string; focus: string }) {
  const ctx = await requireLeagueContext();
  const row = await ownPlayer(input.playerId, ctx.club.id);
  if (!row) return refuse("Bu oyuncu senin kadronda değil.");
  if (row.status !== "training") return refuse("Önce oyuncuyu antrenmana al.");
  const focus = String(input.focus);
  const role = focus.startsWith("role:") ? focus.split(":")[1] : null;
  if (role !== null) {
    const now = parseFocus(row);
    // Aynı mevkiyi yeniden seçmek geçen günleri silmez.
    if ("role" in now && now.role === role) return { ok: true as const };
    if (!learnableRoles(row).some((r) => r.role === role)) return refuse("Bu mevkiyi öğrenemez.");
  } else if (!(TRAINABLE as readonly string[]).includes(focus)) {
    return refuse("Geçersiz antrenman alanı.");
  }
  await db
    .update(players)
    .set({ trainingFocus: role === null ? focus : roleFocus(role) })
    .where(and(eq(players.id, row.id), eq(players.clubId, ctx.club.id)));
  revalidatePath("/squad");
  return { ok: true as const };
}
