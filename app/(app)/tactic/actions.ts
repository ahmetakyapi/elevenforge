"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { FORMATION_KEYS } from "@/lib/formations";
import { BENCH_SIZE } from "@/lib/lineup";
import { clubs, players } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { MAX_PLANNED_SUBS, SUB_CONDITIONS } from "@/lib/sub-plan";
import { TACTIC_KEYS } from "@/lib/tactics";
import { dialSchema, uuidSchema, validate } from "@/lib/validation";
import { parsePresets, PRESET_SLOTS, rowOf, writePresets } from "./sheet";

const setup = {
  formation: z.enum(FORMATION_KEYS),
  dials: z.record(z.enum(TACTIC_KEYS), dialSchema),
  /** Sıra sahadaki yerdir, boş metin boş yer. */
  xi: z.array(uuidSchema.or(z.literal(""))).length(11),
};

const tacticSchema = z.object({
  ...setup,
  /** Boşsa kulübe her maç kendiliğinden kurulur. */
  bench: z.array(uuidSchema).max(BENCH_SIZE),
  plan: z
    .array(
      z.object({
        minute: z.number().int().min(1).max(90),
        outId: uuidSchema,
        inId: uuidSchema.or(z.literal("")),
        when: z.enum(SUB_CONDITIONS),
      }),
    )
    .max(MAX_PLANNED_SUBS, `En çok ${MAX_PLANNED_SUBS} değişiklik planlayabilirsin.`),
});

/**
 * Taktiğin tamamını tek seferde yazar: ya hepsi geçer ya hiçbiri.
 *
 * Kimlikler istemciden gelir, kadroda olmayan ya da ikinci kez yazılan oyuncu
 * motora ulaşmaz. O arada satılmış biri kaydı durdurmaz, yalnız yeri boşalır.
 */
export async function saveTactic(input: z.input<typeof tacticSchema>) {
  const ctx = await requireLeagueContext();
  const parsed = validate(tacticSchema, input);
  if (!parsed.ok) return parsed;
  const { formation, dials, plan } = parsed.data;

  const squad = await db.select({ id: players.id }).from(players).where(eq(players.clubId, ctx.club.id));
  const ours = new Set(squad.map((p) => p.id));
  const free = new Set(ours);
  const claim = (playerId: string) => (free.delete(playerId) ? playerId : "");
  const xi = parsed.data.xi.map(claim);
  const bench = parsed.data.bench.map(claim).filter(Boolean);

  await db
    .update(clubs)
    .set(
      rowOf({
        formation,
        dials,
        lineup: { xi, bench, slotted: true, f: formation, benchPicked: bench.length > 0 },
        plan: plan
          .filter((item) => ours.has(item.outId))
          .map((item) => ({ ...item, inId: ours.has(item.inId) ? item.inId : "" })),
      }),
    )
    .where(eq(clubs.id, ctx.club.id));
  revalidatePath("/tactic");
  return { ok: true as const };
}

const presetSchema = z.object({
  ...setup,
  slot: z.number().int().min(0).max(PRESET_SLOTS.length - 1),
  name: z.string().trim().min(1, "Kayda bir ad ver.").max(24, "Ad en çok 24 karakter olabilir."),
});

/** Ekrandaki taktiği bir yuvaya yazar. Etkin taktiğe dokunmaz. */
export async function savePreset(input: z.input<typeof presetSchema>) {
  const ctx = await requireLeagueContext();
  const parsed = validate(presetSchema, input);
  if (!parsed.ok) return parsed;
  const { slot, ...preset } = parsed.data;

  const presets = parsePresets(ctx.club.tacticPresets).map((p, i) => (i === slot ? preset : p));
  await db.update(clubs).set({ tacticPresets: writePresets(presets) }).where(eq(clubs.id, ctx.club.id));
  revalidatePath("/tactic");
  return { ok: true as const };
}
