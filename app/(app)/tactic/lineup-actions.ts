"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { clubs, players } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { uuidSchema, validate } from "@/lib/validation";

const lineupSchema = z.object({
  // Boş metin boş yerdir: sıra sahadaki yeri söyler.
  xi: z.array(z.union([uuidSchema, z.literal("")])).max(11),
  bench: z.array(uuidSchema).max(12),
});

/**
 * Save the manager's team sheet.
 *
 * Everything is re-checked against the club's actual squad: the client
 * supplies ids, and an id that is not on this club's books (or is
 * duplicated) must never reach the engine.
 */
export async function saveLineup(input: { xi: string[]; bench: string[] }) {
  const ctx = await requireLeagueContext();
  const parsed = validate(lineupSchema, input);
  if (!parsed.ok) return parsed;

  const squad = await db
    .select()
    .from(players)
    .where(eq(players.clubId, ctx.club.id));
  const owned = new Set(squad.map((p) => p.id));

  const seen = new Set<string>();
  const clean = (ids: string[]) =>
    ids.filter((playerId) => {
      if (!owned.has(playerId) || seen.has(playerId)) return false;
      seen.add(playerId);
      return true;
    });

  const xi = parsed.data.xi.map((playerId) => {
    if (!owned.has(playerId) || seen.has(playerId)) return "";
    seen.add(playerId);
    return playerId;
  });
  const bench = clean(parsed.data.bench);

  // Eksik kadro geri çevrilmez: resolveLineup boşları maç günü doldurur.
  await db
    .update(clubs)
    .set({ lineupJson: JSON.stringify({ xi, bench, slotted: true }) })
    .where(eq(clubs.id, ctx.club.id));

  revalidatePath("/tactic");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const, saved: xi.filter(Boolean).length };
}
