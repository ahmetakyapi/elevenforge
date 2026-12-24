/**
 * Süresi dolan açık artırmaları sonuçlandırır.
 *
 * Teklif vermek bedava ve hiçbir parayı bağlamaz; para yalnız kazanan için, bu
 * anda el değiştirir. Bu yüzden en yüksek teklifin sahibi arada parasını harcamış
 * olabilir: o zaman oyuncu bir sonraki teklife geçer. Transferin kendisi, bütün
 * diğer yollar gibi, tek kapıdan yapılır (lib/transfer-deal.ts).
 */
import { and, asc, desc, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { pushTransfer } from "@/lib/push-dispatch";
import { clubs, players, transferBids, transferListings } from "@/lib/schema";
import { closeListings, completeDeal } from "@/lib/transfer-deal";
import { euroM } from "@/lib/utils";

export type BidResolutionResult = {
  auctionsClosed: number;
  awarded: number;
  unsold: number;
};

export async function resolveTransferBids(
  opts: {
    leagueId?: string;
    now?: Date;
    /** Süresi dolmayanlar da sonuçlanır: transfer dönemi kapanıyor. */
    all?: boolean;
  } = {},
): Promise<BidResolutionResult> {
  const now = opts.now ?? new Date();
  const due = await db
    .select({
      id: transferListings.id,
      leagueId: transferListings.leagueId,
      playerId: transferListings.playerId,
      playerName: players.name,
      sellerClubId: transferListings.sellerClubId,
      sellerOwner: clubs.ownerUserId,
    })
    .from(transferListings)
    .innerJoin(players, eq(players.id, transferListings.playerId))
    .leftJoin(clubs, eq(clubs.id, transferListings.sellerClubId))
    .where(
      and(
        opts.leagueId ? eq(transferListings.leagueId, opts.leagueId) : undefined,
        eq(transferListings.status, "active"),
        isNotNull(transferListings.bidsCloseAt),
        opts.all ? undefined : lte(transferListings.bidsCloseAt, now),
      ),
    )
    .orderBy(asc(transferListings.bidsCloseAt));
  if (due.length === 0) return { auctionsClosed: 0, awarded: 0, unsold: 0 };

  const offers = await db
    .select({
      id: transferBids.id,
      listingId: transferBids.listingId,
      clubId: transferBids.bidderClubId,
      amountCents: transferBids.amountCents,
      name: clubs.name,
      owner: clubs.ownerUserId,
    })
    .from(transferBids)
    .innerJoin(clubs, eq(clubs.id, transferBids.bidderClubId))
    .where(
      and(
        inArray(transferBids.listingId, due.map((l) => l.id)),
        eq(transferBids.status, "active"),
      ),
    )
    // Eşit teklifte önce davranan kazanır.
    .orderBy(desc(transferBids.amountCents), asc(transferBids.createdAt));

  const unsold: string[] = [];
  const broke: string[] = [];
  for (const listing of due) {
    const rivals = offers.filter((o) => o.listingId === listing.id);
    const contest = rivals.length > 1 ? `${rivals.length} kulübün yarıştığı açık artırmada` : "açık artırmada";
    let sold = false;
    for (const bid of rivals) {
      const deal = await completeDeal({
        leagueId: listing.leagueId,
        playerId: listing.playerId,
        sellerClubId: listing.sellerClubId,
        buyerClubId: bid.clubId,
        priceCents: Number(bid.amountCents),
        listingId: listing.id,
        bidId: bid.id,
        feed: `${bid.name}, ${contest} {oyuncu} transferini bitirdi ({bedel}).`,
        now,
      });
      if (deal.ok) {
        sold = true;
        const fee = euroM(deal.priceCents);
        await Promise.all([
          pushTransfer({
            userId: bid.owner,
            title: "Açık Artırmayı Kazandın",
            body: `${deal.playerName} ${fee} bedelle kadronda.`,
          }),
          pushTransfer({
            userId: listing.sellerOwner,
            title: "Oyuncun Satıldı",
            body: `${deal.playerName}, ${fee} bedelle ${bid.name} kulübüne gitti.`,
          }),
        ]);
        break;
      }
      // Oyuncu artık satıcıda değilse sıradaki teklife de satılamaz.
      if (deal.reason !== "unpaid") break;
      broke.push(bid.id);
    }
    if (!sold) unsold.push(listing.id);
  }

  if (broke.length > 0) {
    await db.update(transferBids).set({ status: "failed" }).where(inArray(transferBids.id, broke));
  }
  if (unsold.length > 0) {
    await closeListings(
      db,
      sql`transfer_listings.id IN (${sql.join(unsold.map((id) => sql`${id}::uuid`), sql`, `)})`,
      "expired",
      now,
    );
  }
  return {
    auctionsClosed: due.length,
    awarded: due.length - unsold.length,
    unsold: unsold.length,
  };
}
