/**
 * Complete a direct transfer at an agreed price.
 *
 * The transfer is a chain of conditional writes: claim the offer, take the
 * money, move the player only if the seller still owns him, and refund if any
 * step refuses. That ordering is what keeps two simultaneous acceptances from
 * selling the same player twice.
 */
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { creditClub, debitClub } from "@/lib/money";
import {
  clubs,
  feedEvents,
  players,
  transferHistory,
  transferOffers,
  type TransferOffer,
} from "@/lib/schema";
import {
  closeDealsForPlayer,
  freeJerseyNumber,
  settledStatus,
} from "@/lib/transfer-move";

export type SettleResult =
  | { ok: true; playerName: string }
  | { ok: false; reason: "stale" | "unpaid" | "gone" };

export async function settleOffer(
  offer: TransferOffer,
  amountCents: number,
): Promise<SettleResult> {
  const claimed = await db
    .update(transferOffers)
    .set({ status: "accepted", amountCents, respondedAt: new Date() })
    .where(
      and(
        eq(transferOffers.id, offer.id),
        eq(transferOffers.status, offer.status),
      ),
    )
    .returning();
  if (claimed.length === 0) return { ok: false, reason: "stale" };

  const [player] = await db
    .select({ name: players.name })
    .from(players)
    .where(eq(players.id, offer.playerId))
    .limit(1);
  const note = player?.name;

  const paid = await debitClub(offer.fromClubId, amountCents, undefined, {
    kind: "transfer_in",
    note,
  });
  if (!paid) {
    await db
      .update(transferOffers)
      .set({
        status: "rejected",
        message: "Teklif eden kulübün kasasında bu para yok.",
      })
      .where(eq(transferOffers.id, offer.id));
    return { ok: false, reason: "unpaid" };
  }

  const moved = await db
    .update(players)
    .set({
      clubId: offer.fromClubId,
      status: settledStatus(),
      jerseyNumber: await freeJerseyNumber(offer.fromClubId),
    })
    .where(
      and(eq(players.id, offer.playerId), eq(players.clubId, offer.toClubId)),
    )
    .returning();
  if (moved.length === 0) {
    await creditClub(offer.fromClubId, amountCents, undefined, {
      kind: "transfer_refund",
      note,
    });
    await db
      .update(transferOffers)
      .set({ status: "rejected", message: "Oyuncu artık bu kulüpte değil." })
      .where(eq(transferOffers.id, offer.id));
    return { ok: false, reason: "gone" };
  }

  await creditClub(offer.toClubId, amountCents, undefined, {
    kind: "transfer_out",
    note,
  });
  await closeDealsForPlayer(offer.playerId, offer.id);
  await db.insert(transferHistory).values({
    leagueId: offer.leagueId,
    playerId: offer.playerId,
    fromClubId: offer.toClubId,
    toClubId: offer.fromClubId,
    priceCents: amountCents,
  });
  const names = new Map(
    (
      await db
        .select({ id: clubs.id, name: clubs.name })
        .from(clubs)
        .where(eq(clubs.leagueId, offer.leagueId))
    ).map((c) => [c.id, c.name]),
  );
  await db.insert(feedEvents).values({
    leagueId: offer.leagueId,
    clubId: offer.fromClubId,
    eventType: "transfer",
    text: `${moved[0].name}, ${names.get(offer.toClubId) ?? "eski"} kulübünden ${names.get(offer.fromClubId) ?? "yeni kulübüne"} kulübüne geçti (€${(amountCents / 100 / 1_000_000).toFixed(1).replace(".", ",")}M).`,
  });
  return { ok: true, playerName: moved[0].name };
}
