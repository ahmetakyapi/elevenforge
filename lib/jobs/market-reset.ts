/**
 * Pazarı kapatır: sezon değişirken ve transfer dönemi bitince.
 *
 * İkisi aynı sebeple aynı şeyi ister. Sezon değişince her oyuncunun değeri
 * yeniden hesaplanır, dönem bitince alım satım durur; iki durumda da eski
 * koşullarda söylenmiş bir fiyat yeni koşullarda bağlayıcı kalmamalı. Dört
 * sezonluk ölçümde açık kalan ilanlar değerinin 4,58 katına ya da üçte birine
 * satılıyordu.
 *
 * İlanın fiyatı güncellenmez, ilan kapanır: o fiyatı bir menajer seçti. İsterse
 * görebildiği yeni değerle yeniden koyar. Her şey tek bir ligle sınırlıdır.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Exec } from "@/lib/db-batch";
import { leagues, transferOffers } from "@/lib/schema";
import { closeListings } from "@/lib/transfer-deal";
import { transferWindow } from "@/lib/transfer-window";
import { resolveTransferBids } from "./bids";

export type MarketResetResult = {
  listingsCleared: number;
  playersReleased: number;
  offersExpired: number;
  bidsCancelled: number;
};

/** Bir ligde açık duran her ilanı, artırma teklifini ve transfer teklifini kapatır. */
export async function closeMarketForSeasonRoll(
  leagueId: string,
  exec: Exec = db,
  now: Date = new Date(),
): Promise<MarketResetResult> {
  const closed = await closeListings(
    exec,
    sql`transfer_listings.league_id = ${leagueId}::uuid`,
    "expired",
    now,
  );
  // "countered" da kapanır: karşı teklif, kabul edildiği an geçen sezonun
  // fiyatından tamamlanan bir satıştır.
  const offers = await exec
    .update(transferOffers)
    .set({ status: "expired", respondedAt: now })
    .where(
      and(
        eq(transferOffers.leagueId, leagueId),
        inArray(transferOffers.status, ["pending", "countered"]),
      ),
    )
    .returning();
  return {
    listingsCleared: closed.listings,
    playersReleased: closed.listings,
    offersExpired: offers.length,
    bidsCancelled: closed.bids,
  };
}

/**
 * Transfer dönemi kapanmış liglerin pazarını süpürür. Dönem açıkken ve daha önce
 * süpürülmüş ligde yapacak iş bulamaz, bu yüzden her çalışmada çağrılabilir.
 */
export async function closeMarketsOutsideWindow(
  opts: { leagueId?: string; now?: Date } = {},
): Promise<{ leaguesClosed: number; offersExpired: number; listingsCleared: number }> {
  const rows = await db
    .select({
      id: leagues.id,
      weekNumber: leagues.weekNumber,
      seasonLength: leagues.seasonLength,
    })
    .from(leagues)
    .where(opts.leagueId ? eq(leagues.id, opts.leagueId) : sql`true`);

  const out = { leaguesClosed: 0, offersExpired: 0, listingsCleared: 0 };
  for (const league of rows) {
    if (transferWindow(league).open) continue;
    // Süren artırma boşa gitmez: o an önde olan kazanır.
    await resolveTransferBids({ leagueId: league.id, now: opts.now, all: true });
    const swept = await closeMarketForSeasonRoll(league.id, db, opts.now);
    if (swept.listingsCleared + swept.offersExpired === 0) continue;
    out.leaguesClosed++;
    out.offersExpired += swept.offersExpired;
    out.listingsCleared += swept.listingsCleared;
  }
  return out;
}
