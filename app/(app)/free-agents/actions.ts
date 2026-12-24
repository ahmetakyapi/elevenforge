"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { freeAgentFeeCents } from "@/lib/economy";
import { players } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { completeDeal } from "@/lib/transfer-deal";
import { transferWindow, windowClosedError } from "@/lib/transfer-window";
import { euroM } from "@/lib/utils";
import { uuidSchema, validate } from "@/lib/validation";

/** Kulüpsüz oyuncuyu imza parasıyla (lib/economy.ts, freeAgentFeeCents) alır. */
export async function signFreeAgent(input: { playerId: string }) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const id = validate(uuidSchema, input.playerId);
  if (!id.ok) return id;
  const [p] = await db
    .select()
    .from(players)
    .where(and(eq(players.id, id.data), eq(players.leagueId, ctx.league.id)))
    .limit(1);
  if (!p) return { ok: false as const, error: "Bu oyuncu ligimizde değil." };
  if (p.clubId !== null) return { ok: false as const, error: "Bu oyuncu serbest değil." };

  const priceCents = freeAgentFeeCents(Number(p.marketValueCents), p.overall);
  const deal = await completeDeal({
    leagueId: ctx.league.id,
    playerId: p.id,
    sellerClubId: null,
    buyerClubId: ctx.club.id,
    priceCents,
    kind: "free_agent_fee",
    feed: `${ctx.club.name} serbest oyuncu {oyuncu} ile anlaştı.`,
  });
  if (!deal.ok) {
    return {
      ok: false as const,
      error: {
        unpaid: `Bütçen yetmiyor. İmza parası ${euroM(priceCents)}.`,
        gone: "Az önce başkası imzaladı.",
        stale: "Bu oyuncu satışta. Transfer sayfasından alabilirsin.",
      }[deal.reason],
    };
  }

  revalidatePath("/free-agents");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const };
}
