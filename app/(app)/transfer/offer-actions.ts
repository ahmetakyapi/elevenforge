"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  clubs,
  players,
  transferListings,
  transferOffers,
} from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { settleOffer } from "@/lib/transfer-settle";
import { euroAmountSchema, uuidSchema, validate } from "@/lib/validation";
import {
  transferWindow,
  windowClosedError,
} from "@/lib/transfer-window";

const OFFER_TTL_MS = 3 * 24 * 3600 * 1000;
const MAX_PENDING_OFFERS = 5;

/**
 * Bid for a player who is NOT on the transfer list.
 *
 * This is the piece that makes a squad feel owned rather than shelved: you
 * approach the club that holds the player and they decide. Bot clubs answer
 * on the next AI tick (lib/ai/manager.ts); human clubs answer by hand.
 *
 * Money is NOT taken here — only when the offer is accepted. Escrowing on a
 * pending offer would let a rival freeze your budget for three days by
 * bidding on someone you would never sell.
 */
export async function sendTransferOffer(input: {
  playerId: string;
  amountEur: number;
}) {
  const ctx = await requireLeagueContext();
  // Transfer window. Actions that ACQUIRE or LIST a player are gated; actions
  // that unwind a commitment (withdrawing a listing, a bid or an offer) stay
  // open, because trapping someone in a deal they no longer want is not what
  // a closed window means.
  {
    const w = transferWindow(ctx.league);
    if (!w.open) return windowClosedError(w) as { ok: false; error: string };
  }
  const parsed = validate(
    z.object({ playerId: uuidSchema, amountEur: euroAmountSchema }),
    input,
  );
  if (!parsed.ok) return parsed;

  const amountCents = Math.round(parsed.data.amountEur * 100);
  if (amountCents <= 0) {
    return { ok: false as const, error: "Teklif 0'dan büyük olmalı." };
  }

  const [p] = await db
    .select()
    .from(players)
    .where(eq(players.id, parsed.data.playerId))
    .limit(1);
  if (!p) return { ok: false as const, error: "Oyuncu bulunamadı." };
  if (p.leagueId !== ctx.league.id) {
    return { ok: false as const, error: "Bu oyuncu ligimizde değil." };
  }
  if (!p.clubId) {
    return {
      ok: false as const,
      error: "Bu oyuncu serbest. Serbest Oyuncular sayfasından imzalayabilirsin.",
    };
  }
  if (p.clubId === ctx.club.id) {
    return { ok: false as const, error: "Kendi oyuncun için teklif veremezsin." };
  }

  // On the market already: the price is on the tag, there is nothing to ask.
  const [listing] = await db
    .select({ auction: transferListings.bidsCloseAt })
    .from(transferListings)
    .where(
      and(
        eq(transferListings.playerId, p.id),
        eq(transferListings.status, "active"),
      ),
    )
    .limit(1);
  if (listing) {
    return {
      ok: false as const,
      error: listing.auction
        ? "Bu oyuncu açık artırmada. Transfer sayfasından teklif ver."
        : "Bu oyuncu satışta. Transfer sayfasından satın alabilirsin.",
    };
  }

  // A lowball wastes everyone's time; the receiving club would auto-reject.
  const floor = Math.round(Number(p.marketValueCents) * 0.5);
  if (amountCents < floor) {
    return {
      ok: false as const,
      error: `Teklif en az €${(floor / 100 / 1_000_000).toFixed(1).replace(".", ",")}M olmalı.`,
    };
  }

  // Must be able to pay if it is accepted — checked again at acceptance.
  if (ctx.club.balanceCents < amountCents) {
    return { ok: false as const, error: "Bütçen bu teklifi karşılamıyor." };
  }

  const pending = await db
    .select({ id: transferOffers.id })
    .from(transferOffers)
    .where(
      and(
        eq(transferOffers.fromClubId, ctx.club.id),
        eq(transferOffers.status, "pending"),
      ),
    );
  if (pending.length >= MAX_PENDING_OFFERS) {
    return {
      ok: false as const,
      error: `Aynı anda en fazla ${MAX_PENDING_OFFERS} açık teklifin olabilir.`,
    };
  }

  try {
    await db.insert(transferOffers).values({
      leagueId: ctx.league.id,
      playerId: p.id,
      fromClubId: ctx.club.id,
      toClubId: p.clubId,
      amountCents,
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
    });
  } catch {
    return {
      ok: false as const,
      error: "Bu oyuncu için zaten bekleyen bir teklifin var.",
    };
  }

  revalidatePath("/transfer");
  return { ok: true as const };
}

/** Withdraw an offer you sent while it is still pending. */
export async function withdrawTransferOffer(input: { offerId: string }) {
  const ctx = await requireLeagueContext();
  const parsed = validate(z.object({ offerId: uuidSchema }), input);
  if (!parsed.ok) return parsed;
  const updated = await db
    .update(transferOffers)
    .set({ status: "withdrawn", respondedAt: new Date() })
    .where(
      and(
        eq(transferOffers.id, parsed.data.offerId),
        eq(transferOffers.fromClubId, ctx.club.id),
        // Only a live offer can be pulled. "Anything but accepted" let a
        // refused or expired one be relabelled as withdrawn.
        inArray(transferOffers.status, ["pending", "countered"]),
      ),
    )
    .returning();
  if (updated.length === 0) {
    return { ok: false as const, error: "Bu teklif geri çekilemez." };
  }
  revalidatePath("/transfer");
  return { ok: true as const };
}

/**
 * Answer an offer for one of your players.
 *
 * The transfer itself is a chain of conditional writes: claim the offer,
 * take the money, move the player only if you still own him, and refund if
 * any step refuses. That ordering is what keeps two simultaneous acceptances
 * from selling the same player twice.
 */
export async function respondToTransferOffer(input: {
  offerId: string;
  action: "accept" | "reject" | "counter";
  counterEur?: number;
}) {
  const ctx = await requireLeagueContext();
  const parsed = validate(
    z.object({
      offerId: uuidSchema,
      action: z.enum(["accept", "reject", "counter"]),
      counterEur: euroAmountSchema.optional(),
    }),
    input,
  );
  if (!parsed.ok) return parsed;

  const [offer] = await db
    .select()
    .from(transferOffers)
    .where(eq(transferOffers.id, parsed.data.offerId))
    .limit(1);
  if (!offer) return { ok: false as const, error: "Teklif bulunamadı." };
  if (offer.toClubId !== ctx.club.id) {
    return { ok: false as const, error: "Bu teklif sana yapılmadı." };
  }
  if (offer.status !== "pending") {
    return { ok: false as const, error: "Bu teklif artık geçerli değil." };
  }

  if (parsed.data.action === "reject") {
    await db
      .update(transferOffers)
      .set({ status: "rejected", message: null, respondedAt: new Date() })
      .where(
        and(
          eq(transferOffers.id, offer.id),
          eq(transferOffers.status, "pending"),
        ),
      );
    revalidatePath("/transfer");
    return { ok: true as const };
  }

  // Saying no is unwinding, so it works all year. Naming a price or selling is
  // trading, and trading waits for the window.
  const w = transferWindow(ctx.league);
  if (!w.open) return windowClosedError(w) as { ok: false; error: string };
  if (offer.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: "Bu teklifin süresi doldu." };
  }

  if (parsed.data.action === "counter") {
    const counterCents = Math.round((parsed.data.counterEur ?? 0) * 100);
    if (counterCents <= Number(offer.amountCents)) {
      return {
        ok: false as const,
        error: "Karşı teklif, gelen tekliften yüksek olmalı.",
      };
    }
    const countered = await db
      .update(transferOffers)
      .set({
        status: "countered",
        counterCents,
        respondedAt: new Date(),
        message: null,
        expiresAt: new Date(Date.now() + OFFER_TTL_MS),
      })
      .where(
        and(
          eq(transferOffers.id, offer.id),
          eq(transferOffers.status, "pending"),
        ),
      )
      .returning();
    if (countered.length === 0) {
      return { ok: false as const, error: "Bu teklif artık geçerli değil." };
    }
    revalidatePath("/transfer");
    return { ok: true as const };
  }

  // ── Accept ────────────────────────────────────────────────────
  const refusal = await saleRefusal(ctx.club.id, offer.playerId, "Kadron");
  if (refusal) return { ok: false as const, error: refusal };

  const settled = await settleOffer(offer, Number(offer.amountCents));
  if (!settled.ok) {
    return {
      ok: false as const,
      error: {
        stale: "Bu teklif artık geçerli değil.",
        unpaid: "Teklifi yapan kulübün kasasında artık bu para yok.",
        gone: "Bu oyuncu artık kadronda değil.",
      }[settled.reason],
    };
  }

  revalidatePath("/transfer");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const };
}

/** Why a club may not let this player go, or null when it may. */
async function saleRefusal(
  clubId: string,
  playerId: string,
  whose: "Kadron" | "Kadroları",
): Promise<string | null> {
  const squad = await db
    .select({ id: players.id, position: players.position })
    .from(players)
    .where(eq(players.clubId, clubId));
  if (squad.length <= 14) {
    return whose === "Kadron"
      ? "Kadron 14 oyuncunun altına inemez. Önce takviye yap."
      : "Kadroları çok daraldı, artık satmıyorlar.";
  }
  const player = squad.find((p) => p.id === playerId);
  if (
    player?.position === "GK" &&
    squad.filter((p) => p.position === "GK").length <= 1
  ) {
    return whose === "Kadron"
      ? "Bu senin son kalecin. Önce yeni bir kaleci al."
      : "Son kalecileri kaldı, artık satmıyorlar.";
  }
  return null;
}

/**
 * Accept a counter-offer the selling club named.
 *
 * A bot already said yes when it named the price, so the transfer completes on
 * the spot. A human seller is asked to confirm, as before.
 */
export async function acceptCounterOffer(input: { offerId: string }) {
  const ctx = await requireLeagueContext();
  // Transfer window. Actions that ACQUIRE or LIST a player are gated; actions
  // that unwind a commitment (withdrawing a listing, a bid or an offer) stay
  // open, because trapping someone in a deal they no longer want is not what
  // a closed window means.
  {
    const w = transferWindow(ctx.league);
    if (!w.open) return windowClosedError(w) as { ok: false; error: string };
  }
  const parsed = validate(z.object({ offerId: uuidSchema }), input);
  if (!parsed.ok) return parsed;

  const [offer] = await db
    .select()
    .from(transferOffers)
    .where(eq(transferOffers.id, parsed.data.offerId))
    .limit(1);
  if (!offer) return { ok: false as const, error: "Teklif bulunamadı." };
  if (offer.fromClubId !== ctx.club.id) {
    return { ok: false as const, error: "Bu teklif senin değil." };
  }
  if (offer.status !== "countered" || offer.counterCents === null) {
    return { ok: false as const, error: "Bekleyen bir karşı teklif yok." };
  }

  if (offer.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: "Bu karşı teklifin süresi doldu." };
  }
  if (ctx.club.balanceCents < Number(offer.counterCents)) {
    return { ok: false as const, error: "Bütçen bu rakamı karşılamıyor." };
  }

  const [seller] = await db
    .select({ aiManaged: clubs.aiManaged })
    .from(clubs)
    .where(eq(clubs.id, offer.toClubId))
    .limit(1);
  if (seller?.aiManaged) {
    const refusal = await saleRefusal(offer.toClubId, offer.playerId, "Kadroları");
    if (refusal) return { ok: false as const, error: refusal };
    const settled = await settleOffer(offer, Number(offer.counterCents));
    if (!settled.ok) {
      return {
        ok: false as const,
        error: {
          stale: "Bu teklif artık geçerli değil.",
          unpaid: "Bütçen bu rakamı karşılamıyor.",
          gone: "Bu oyuncu artık o kulüpte değil.",
        }[settled.reason],
      };
    }
    revalidatePath("/transfer");
    revalidatePath("/squad");
    revalidatePath("/dashboard");
    return { ok: true as const, playerName: settled.playerName };
  }

  // Re-open at the counter price; the human who named it confirms.
  const reopened = await db
    .update(transferOffers)
    .set({
      amountCents: offer.counterCents,
      status: "pending",
      counterCents: null,
      respondedAt: null,
      message: null,
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
    })
    .where(
      and(
        eq(transferOffers.id, offer.id),
        eq(transferOffers.status, "countered"),
      ),
    )
    .returning();
  if (reopened.length === 0) {
    return { ok: false as const, error: "Bu teklif artık geçerli değil." };
  }
  revalidatePath("/transfer");
  return { ok: true as const, playerName: null };
}
