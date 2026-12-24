/**
 * The bookkeeping every completed transfer needs, in one place.
 *
 * A player changes clubs along seven different paths (buy now, auto-buy,
 * auction, offer accepted by a human, offer accepted by a bot, free agent,
 * emergency cover) and each had grown its own copy of the clean-up, so each
 * forgot something different: a signing arrived wearing a team-mate's number,
 * an auction kept running for a player who had already left, a rival's offer
 * stayed open for a man the club no longer owned.
 */
import { and, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  players,
  transferBids,
  transferListings,
  transferOffers,
} from "@/lib/schema";

/** Lowest free shirt number (1-99) in a squad. Null only if all are taken. */
export async function freeJerseyNumber(clubId: string): Promise<number | null> {
  const squad = await db
    .select({ num: players.jerseyNumber })
    .from(players)
    .where(eq(players.clubId, clubId));
  const taken = new Set(squad.map((p) => p.num));
  for (let n = 1; n <= 99; n++) if (!taken.has(n)) return n;
  return null;
}

/**
 * The status a player goes back to when he stops being "listed".
 *
 * Listing overwrites `status`, so writing a plain "active" afterwards healed a
 * torn hamstring on paper: list an injured player, withdraw him, and the squad
 * screen called him fit. The injury date and the ban count are still on the
 * row, so the honest status can always be derived from them.
 */
export function settledStatus(): SQL {
  return sql`(CASE
    WHEN ${players.injuryUntil} IS NOT NULL AND ${players.injuryUntil} > ${new Date().toISOString()}::timestamptz THEN 'injured'
    WHEN ${players.suspensionMatchesLeft} > 0 THEN 'suspended'
    ELSE 'active' END)::player_status`;
}

/**
 * Close everything still open on a player who has just changed hands:
 * his listing, the bids on it, and every other club's offer for him.
 */
export async function closeDealsForPlayer(
  playerId: string,
  exceptOfferId?: string,
): Promise<void> {
  const pulled = await db
    .update(transferListings)
    .set({ status: "withdrawn" })
    .where(
      and(
        eq(transferListings.playerId, playerId),
        eq(transferListings.status, "active"),
      ),
    )
    .returning();
  if (pulled.length > 0) {
    await db
      .update(transferBids)
      .set({ status: "expired" })
      .where(
        and(
          inArray(
            transferBids.listingId,
            pulled.map((l) => l.id),
          ),
          eq(transferBids.status, "active"),
        ),
      );
  }
  await db
    .update(transferOffers)
    .set({
      status: "expired",
      respondedAt: new Date(),
      message: "Oyuncu başka bir kulübe gitti.",
    })
    .where(
      and(
        eq(transferOffers.playerId, playerId),
        inArray(transferOffers.status, ["pending", "countered"]),
        ...(exceptOfferId ? [ne(transferOffers.id, exceptOfferId)] : []),
      ),
    );
}
