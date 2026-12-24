"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { feedEvents, players, transferHistory, transferListings } from "@/lib/schema";
import { freeAgentFeeCents } from "@/lib/economy";
import { creditClub, debitClub } from "@/lib/money";
import { requireLeagueContext } from "@/lib/session";
import { freeJerseyNumber, settledStatus } from "@/lib/transfer-move";
import { uuidSchema, validate } from "@/lib/validation";
import {
  transferWindow,
  windowClosedError,
} from "@/lib/transfer-window";

/**
 * Sign a free agent (player with clubId=null in the same league). Costs
 * a signing-on fee (lib/economy.ts, freeAgentFeeCents).
 *
 * Race-safe: uses an UPDATE-where-clubId-IS-NULL clause; if another club
 * grabbed the player in between (rowCount=0), we bail without taking
 * money.
 */
export async function signFreeAgent(input: { playerId: string }) {
  const ctx = await requireLeagueContext();
  // Transfer window. Actions that ACQUIRE or LIST a player are gated; actions
  // that unwind a commitment (withdrawing a listing, a bid or an offer) stay
  // open, because trapping someone in a deal they no longer want is not what
  // a closed window means.
  {
    const w = transferWindow(ctx.league);
    if (!w.open) return windowClosedError(w) as { ok: false; error: string };
  }
  const id = validate(uuidSchema, input.playerId);
  if (!id.ok) return id;
  const [p] = await db
    .select()
    .from(players)
    .where(eq(players.id, id.data))
    .limit(1);
  if (!p) return { ok: false as const, error: "Oyuncu bulunamadı." };
  if (p.leagueId !== ctx.league.id) {
    return { ok: false as const, error: "Bu oyuncu ligimizde değil." };
  }
  if (p.clubId !== null) {
    return { ok: false as const, error: "Bu oyuncu serbest değil." };
  }

  // On the market ≠ free. This screen charges as little as 40% of
  // value; the market charges 95-130% for the same player and lets him be
  // relisted at up to 180%. Without this check every unowned listing was
  // buyable here at well under half its asking price — a risk-free round trip,
  // repeatable as often as the market restocked.
  const [openListing] = await db
    .select({ id: transferListings.id })
    .from(transferListings)
    .where(
      and(
        eq(transferListings.playerId, p.id),
        eq(transferListings.status, "active"),
      ),
    )
    .limit(1);
  if (openListing) {
    return {
      ok: false as const,
      error: "Bu oyuncu satışta. Transfer sayfasından alabilirsin.",
    };
  }

  // A signing-on fee, not a bargain bin. Too cheap, and a free agent
  // could be signed and immediately relisted at the top of the allowed band
  // for several times what he cost.
  const fee = freeAgentFeeCents(Number(p.marketValueCents), p.overall);

  // Charge first, with a guarded debit. `ctx.club.balanceCents` is a snapshot
  // taken at the start of the request, so two parallel signings of two
  // different free agents both passed the old check and both debited — the
  // club ended up in the red holding both players. Paying before the claim
  // (and refunding a lost race below) also means a refused payment can never
  // leave the club holding the player for free.
  const paid = await debitClub(ctx.club.id, fee, undefined, {
    kind: "free_agent_fee",
    note: p.name,
  });
  if (!paid) {
    return {
      ok: false as const,
      error: `Bütçen yetmiyor. İmza parası €${(fee / 100 / 1_000_000).toFixed(1).replace(".", ",")}M.`,
    };
  }

  // Optimistic claim: only succeed if still a free agent.
  const claimed = await db
    .update(players)
    .set({
      clubId: ctx.club.id,
      status: settledStatus(),
      jerseyNumber: await freeJerseyNumber(ctx.club.id),
    })
    .where(and(eq(players.id, p.id), isNull(players.clubId)))
    .returning();
  if (claimed.length === 0) {
    // Lost the race — hand the money back.
    await creditClub(ctx.club.id, fee, undefined, {
      kind: "transfer_refund",
      note: p.name,
    });
    return { ok: false as const, error: "Az önce başkası imzaladı." };
  }
  // On the books like any other signing. Without this row nothing showed what
  // he cost, and he could be flipped to a bot at full value the same day.
  await db.insert(transferHistory).values({
    leagueId: ctx.league.id,
    playerId: p.id,
    fromClubId: null,
    toClubId: ctx.club.id,
    priceCents: fee,
  });
  await db.insert(feedEvents).values({
    leagueId: ctx.league.id,
    clubId: ctx.club.id,
    eventType: "transfer",
    text: `${ctx.club.name} serbest oyuncu ${p.name} ile anlaştı.`,
  });

  revalidatePath("/free-agents");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const };
}
