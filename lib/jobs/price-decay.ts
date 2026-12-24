/**
 * Satılmayan ilan altı saatte bir %8 ucuzlar, en çok ilk fiyatının beşte birine
 * kadar. Süresi dolan ya da dibe vuran ilan kapanır, oyuncu listeden iner.
 *
 * Ucuzlama geçen SÜREYE göre hesaplanır, işin kaç kez çalıştığına göre değil:
 * zamanlayıcı günde bir de gelse, saatte bir de gelse, menajer oyunu açınca da
 * gelse ilanın üstündeki fiyat aynı çıkar. Açık artırma ucuzlamaz, onu teklifler
 * belirler (lib/jobs/bids.ts).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { execRows } from "@/lib/db-batch";
import { players } from "@/lib/schema";
import { closeListings, settledStatus } from "@/lib/transfer-deal";

const STEP_SECONDS = 6 * 3600;
const STEP_RATE = 0.92;
const FLOOR_RATE = 0.2;

/** Listede görünen oyuncuyu kadroya döndürür; sakat ya da cezalıysa öyle kalır. */
export async function releasePlayers(playerIds: string[]): Promise<void> {
  if (playerIds.length === 0) return;
  await db
    .update(players)
    .set({ status: settledStatus() })
    .where(and(inArray(players.id, playerIds), eq(players.status, "listed")));
}

export async function runPriceDecay(
  opts: { leagueId?: string; now?: Date } = {},
): Promise<{ decayed: number; expired: number; released: number }> {
  const now = opts.now ?? new Date();
  const at = sql`${now.toISOString()}::timestamptz`;
  const inLeague = (column: string) =>
    opts.leagueId ? sql`AND ${sql.raw(column)} = ${opts.leagueId}::uuid` : sql``;
  const steps = sql`GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${at} - transfer_listings.last_decay_at)) / ${STEP_SECONDS}::int))::int`;
  const price = sql`ROUND(transfer_listings.price_cents * POWER(${STEP_RATE}::numeric, ${steps}))::bigint`;

  const closed = await closeListings(
    db,
    sql`transfer_listings.bids_close_at IS NULL ${inLeague("transfer_listings.league_id")}
      AND (transfer_listings.expires_at <= ${at}
        OR ${price} <= transfer_listings.original_price_cents * ${FLOOR_RATE}::numeric)`,
    "expired",
    now,
  );
  // İşaret "şimdi"ye değil, işlenen adım kadar ilerler: 7. saatte çalışan iş
  // kalan bir saati yakmaz.
  const decayed = await execRows<{ id: string }>(
    db,
    sql`UPDATE transfer_listings SET price_cents = ${price},
        last_decay_at = transfer_listings.last_decay_at + ${steps} * interval '6 hours'
      WHERE transfer_listings.status = 'active' AND transfer_listings.bids_close_at IS NULL
        ${inLeague("transfer_listings.league_id")} AND ${steps} > 0
      RETURNING transfer_listings.id`,
  );
  // Arkasında açık ilan kalmamış ama hâlâ "listede" görünen oyuncu
  // antrenmana giremez, yeniden satılamaz. Böylesi kalmışsa kadroya döner.
  const released = await execRows<{ id: string }>(
    db,
    sql`UPDATE players SET status = ${settledStatus(now)}
      WHERE players.status = 'listed' ${inLeague("players.league_id")}
        AND NOT EXISTS (
          SELECT 1 FROM transfer_listings l WHERE l.player_id = players.id AND l.status = 'active')
      RETURNING players.id`,
  );
  return { decayed: decayed.length, expired: closed.listings, released: released.length };
}
