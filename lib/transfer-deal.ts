/**
 * El değiştiren her oyuncunun geçtiği tek kapı.
 *
 * Bir oyuncu yedi ayrı yoldan kulüp değiştiriyor: hemen al, otomatik alım,
 * açık artırma, insanın ya da botun kabul ettiği teklif, serbest imza, acil
 * satış. Her yolun kendi zinciri vardı (ilanı kap, parayı al, oyuncuyu taşı,
 * satıcıya öde, defteri yaz) ve zincir ortada kesilince ya para ya oyuncu
 * kayboluyordu. Burada hepsi tek ifadede: ya tamamı olur ya hiçbiri.
 *
 * Koşullar da aynı ifadenin içinde: oyuncu hâlâ satıcının mı, kasa yetiyor mu,
 * ilan ya da teklif hâlâ açık mı. Aynı oyuncuya aynı anda uzanan iki kulüpten
 * biri kilitte bekler, sırası gelince koşullar yeniden sınanır.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { execRows, recordset, withRetry, type Exec } from "@/lib/db-batch";
import { normalizeAmount } from "@/lib/money";
import type { DBPlayer, TransferOffer } from "@/lib/schema";

/**
 * Listeden inen oyuncunun döneceği durum.
 *
 * İlan `status` alanının üstüne yazdığı için düz "active" yazmak sakat oyuncuyu
 * kâğıt üstünde iyileştiriyordu. Sakatlık tarihi ve ceza sayısı satırda durur,
 * doğru durum her zaman onlardan çıkar.
 */
export function settledStatus(now: Date = new Date()): SQL {
  return sql`(CASE
    WHEN players.injury_until IS NOT NULL AND players.injury_until > ${now.toISOString()}::timestamptz THEN 'injured'
    WHEN players.suspension_matches_left > 0 THEN 'suspended'
    ELSE 'active' END)::player_status`;
}

export type DealInput = {
  leagueId: string;
  playerId: string;
  /** Boş havuzdaki oyuncu için null. */
  sellerClubId: string | null;
  buyerClubId: string;
  /** Anlaşılan bedel. Verilmezse ilanın o anki etiketi ödenir. */
  priceCents?: number;
  listingId?: string;
  /** Açık artırmada kazanan teklif. */
  bidId?: string;
  offer?: { id: string; status: TransferOffer["status"]; message?: string };
  kind?: "transfer_in" | "free_agent_fee";
  /** Lig akışına düşen cümle; `{oyuncu}` ve `{bedel}` yerine konur. */
  feed?: string;
  now?: Date;
};

export type Deal = {
  ok: true;
  playerName: string;
  priceCents: number;
  status: DBPlayer["status"];
  jerseyNumber: number | null;
};

export type DealFailure = {
  ok: false;
  /**
   * unpaid: alıcının kasası yetmedi. gone: oyuncu artık satıcıda değil.
   * stale: ilan ya da teklif bu arada kapandı.
   */
  reason: "unpaid" | "gone" | "stale";
};

/** Oyuncu gidince üzerinde açık duran ilan, artırma ve teklifler kapanır. */
function closeOpenDeals(
  now: string,
  ids: { listingId?: string; bidId?: string; offer?: DealInput["offer"] } = {},
): SQL {
  const listing = sql`${ids.listingId ?? null}::uuid`;
  const bid = sql`${ids.bidId ?? null}::uuid`;
  const offer = sql`${ids.offer?.id ?? null}::uuid`;
  return sql`shelf AS (
      UPDATE transfer_listings
      SET status = (CASE WHEN transfer_listings.id = ${listing} THEN 'sold' ELSE 'withdrawn' END)::listing_status
      FROM moved WHERE transfer_listings.player_id = moved.id AND transfer_listings.status = 'active'
      RETURNING transfer_listings.id
    ),
    bids AS (
      UPDATE transfer_bids
      SET status = (CASE WHEN transfer_bids.id = ${bid} THEN 'won' WHEN ${bid} IS NOT NULL THEN 'lost' ELSE 'expired' END)::bid_status
      FROM shelf WHERE transfer_bids.listing_id = shelf.id AND transfer_bids.status = 'active'
    ),
    offers AS (
      UPDATE transfer_offers
      SET status = (CASE WHEN transfer_offers.id = ${offer} THEN 'accepted' ELSE 'expired' END)::offer_status,
        amount_cents = CASE WHEN transfer_offers.id = ${offer} THEN moved.price ELSE transfer_offers.amount_cents END,
        message = CASE WHEN transfer_offers.id = ${offer}
          THEN COALESCE(${ids.offer?.message ?? null}::text, transfer_offers.message)
          ELSE 'Oyuncu başka bir kulübe gitti.' END,
        responded_at = ${now}::timestamptz
      FROM moved WHERE transfer_offers.player_id = moved.id AND transfer_offers.status IN ('pending', 'countered')
    )`;
}

/** Transferi tamamlar ya da hiçbir şeye dokunmadan nedenini söyler. */
export async function completeDeal(input: DealInput): Promise<Deal | DealFailure> {
  const { leagueId, playerId, sellerClubId, buyerClubId, listingId, bidId, offer } = input;
  if (input.priceCents === undefined && !listingId) {
    throw new Error("Bedel ya da ilan gerekli.");
  }
  const now = input.now ?? new Date();
  const stamp = now.toISOString();
  const price =
    input.priceCents === undefined
      ? sql`l.price_cents`
      : sql`${normalizeAmount(input.priceCents)}::bigint`;
  const buyer = sql`${buyerClubId}::uuid`;
  const seller = sql`${sellerClubId}::uuid`;
  const joinListing = listingId
    ? sql`JOIN transfer_listings l ON l.id = ${listingId}::uuid AND l.player_id = p.id AND l.status = 'active'`
    : sql``;
  const joinOffer = offer
    ? sql`JOIN transfer_offers o ON o.id = ${offer.id}::uuid AND o.player_id = p.id AND o.status = ${offer.status}::offer_status`
    : sql``;
  // Listedeki boş oyuncu serbest değildir: orada satılır, burada imzalanmaz.
  const notOnShelf =
    !listingId && !sellerClubId
      ? sql`AND NOT EXISTS (SELECT 1 FROM transfer_listings x WHERE x.player_id = p.id AND x.status = 'active')`
      : sql``;

  const [done] = await withRetry(() =>
    execRows<{
      name: string;
      price: string | number;
      status: DBPlayer["status"];
      jersey_number: number | null;
    }>(
      db,
      sql`WITH party AS MATERIALIZED (
        SELECT id, balance_cents FROM clubs
        WHERE league_id = ${leagueId}::uuid AND id IN (${buyer}, ${seller})
        ORDER BY id FOR UPDATE
      ),
      deal AS MATERIALIZED (
        SELECT p.id, ${price} AS price
        FROM players p JOIN party b ON b.id = ${buyer} ${joinListing} ${joinOffer}
        WHERE p.id = ${playerId}::uuid AND p.league_id = ${leagueId}::uuid
          AND p.club_id IS NOT DISTINCT FROM ${seller} AND b.balance_cents >= ${price} ${notOnShelf}
        FOR UPDATE OF p ${listingId ? sql`, l` : sql``} ${offer ? sql`, o` : sql``}
      ),
      shirt AS (
        SELECT MIN(n) AS n FROM generate_series(1, 99) AS n
        WHERE n NOT IN (SELECT jersey_number FROM players WHERE club_id = ${buyer} AND jersey_number IS NOT NULL)
      ),
      moved AS (
        UPDATE players SET club_id = ${buyer}, jersey_number = shirt.n, training_focus = NULL,
          status = ${settledStatus(now)}
        FROM deal, shirt WHERE players.id = deal.id
        RETURNING players.id, players.name, players.status, players.jersey_number, deal.price
      ),
      paid AS (
        UPDATE clubs SET balance_cents = clubs.balance_cents
          + CASE WHEN clubs.id = ${buyer} THEN -moved.price ELSE moved.price END
        FROM moved WHERE clubs.id IN (${buyer}, ${seller})
        RETURNING clubs.id, clubs.balance_cents
      ),
      booked AS (
        INSERT INTO club_ledger (league_id, club_id, kind, amount_cents, balance_after_cents, note)
        SELECT ${leagueId}::uuid, paid.id,
          (CASE WHEN paid.id = ${buyer} THEN ${input.kind ?? "transfer_in"} ELSE 'transfer_out' END)::ledger_kind,
          CASE WHEN paid.id = ${buyer} THEN -moved.price ELSE moved.price END,
          paid.balance_cents, moved.name
        FROM paid CROSS JOIN moved WHERE moved.price > 0
      ),
      history AS (
        INSERT INTO transfer_history (league_id, player_id, from_club_id, to_club_id, price_cents, completed_at)
        SELECT ${leagueId}::uuid, moved.id, ${seller}, ${buyer}, moved.price, ${stamp}::timestamptz FROM moved
      ),
      news AS (
        INSERT INTO feed_events (league_id, club_id, event_type, text, created_at)
        SELECT ${leagueId}::uuid, ${buyer}, 'transfer',
          replace(replace(${input.feed ?? ""}::text, '{oyuncu}', moved.name), '{bedel}', ${euroText(sql`moved.price`)}),
          ${stamp}::timestamptz
        FROM moved WHERE ${input.feed ?? ""}::text <> ''
      ),
      ${closeOpenDeals(stamp, { listingId, bidId, offer })}
      SELECT name, price, status, jersey_number FROM moved`,
    ),
  );
  if (done) {
    return {
      ok: true,
      playerName: done.name,
      priceCents: Number(done.price),
      status: done.status,
      jerseyNumber: done.jersey_number,
    };
  }

  const [why] = await execRows<{ open: boolean; owned: boolean; funded: boolean }>(
    db,
    sql`SELECT
      ${listingId ? sql`EXISTS (SELECT 1 FROM transfer_listings WHERE id = ${listingId}::uuid AND status = 'active')` : sql`true`}
      AND ${offer ? sql`EXISTS (SELECT 1 FROM transfer_offers WHERE id = ${offer.id}::uuid AND status = ${offer.status}::offer_status)` : sql`true`} AS open,
      EXISTS (SELECT 1 FROM players WHERE id = ${playerId}::uuid AND club_id IS NOT DISTINCT FROM ${seller}) AS owned,
      EXISTS (SELECT 1 FROM clubs WHERE id = ${buyer} AND balance_cents >= ${
        input.priceCents === undefined
          ? sql`(SELECT price_cents FROM transfer_listings WHERE id = ${listingId ?? null}::uuid)`
          : price
      }) AS funded`,
  );
  return {
    ok: false,
    reason: !why?.open ? "stale" : !why.owned ? "gone" : !why.funded ? "unpaid" : "stale",
  };
}

/** Kuruş tutarı oyundaki gibi yazar: €12,5M. */
function euroText(cents: SQL): SQL {
  return sql`'€' || replace(to_char(${cents} / 100000000.0, 'FM999999990.0'), '.', ',') || 'M'`;
}

export type SettleResult =
  | { ok: true; playerName: string; deal: Deal }
  | { ok: false; reason: DealFailure["reason"] };

/** Kabul edilen teklifi kapatır; olmuyorsa teklife nedenini yazar. */
export async function settleOffer(
  offer: TransferOffer,
  amountCents: number,
  opts: { sellerName: string; buyerName: string; message?: string; now?: Date },
): Promise<SettleResult> {
  const deal = await completeDeal({
    leagueId: offer.leagueId,
    playerId: offer.playerId,
    sellerClubId: offer.toClubId,
    buyerClubId: offer.fromClubId,
    priceCents: amountCents,
    offer: { id: offer.id, status: offer.status, message: opts.message },
    feed: `{oyuncu}, ${opts.sellerName} kulübünden ${opts.buyerName} kulübüne geçti ({bedel}).`,
    now: opts.now,
  });
  if (deal.ok) return { ok: true, playerName: deal.playerName, deal };
  if (deal.reason !== "stale") {
    await execRows(
      db,
      sql`UPDATE transfer_offers SET status = 'rejected', responded_at = now(), message = ${
        deal.reason === "unpaid"
          ? "Teklif eden kulübün kasasında bu para yok."
          : "Oyuncu artık bu kulüpte değil."
      } WHERE id = ${offer.id}::uuid AND status = ${offer.status}::offer_status`,
    );
  }
  return deal;
}

export type Departure = {
  playerId: string;
  clubId: string;
  /** Yurt dışına satışta kulübe yazılan bedel. */
  feeCents?: number;
  /** Defter satırı ve akış cümlesi yalnız bedelli ayrılıkta yazılır. */
  note?: string;
  feed?: string;
};

/**
 * Oyuncuları kulüpten boşa çıkarır: serbest bırakılanlar ve kasası eksiye düşen
 * kulübün zorunlu satışları. Bir lig için hepsi tek ifadede. Gerçekten ayrılan
 * oyuncuların kimliklerini döndürür.
 */
export async function letGo(
  leagueId: string,
  departures: Departure[],
  now: Date = new Date(),
): Promise<string[]> {
  if (departures.length === 0) return [];
  const rows = departures.map((d, seq) => ({
    player_id: d.playerId,
    club_id: d.clubId,
    fee: normalizeAmount(d.feeCents ?? 0),
    note: d.note ?? null,
    feed: d.feed ?? null,
    seq,
  }));
  const gone = await withRetry(() =>
    execRows<{ id: string }>(
      db,
      sql`WITH leaving AS MATERIALIZED (
        SELECT * FROM ${recordset(rows, {
          player_id: "uuid",
          club_id: "uuid",
          fee: "bigint",
          note: "text",
          feed: "text",
          seq: "int",
        })}
      ),
      moved AS (
        UPDATE players SET club_id = NULL, jersey_number = NULL, training_focus = NULL,
          status = ${settledStatus(now)}
        FROM leaving
        WHERE players.id = leaving.player_id AND players.club_id = leaving.club_id
          AND players.league_id = ${leagueId}::uuid
        RETURNING players.id, leaving.club_id, leaving.fee AS price, leaving.note, leaving.feed, leaving.seq
      ),
      paid AS (
        UPDATE clubs SET balance_cents = clubs.balance_cents + s.total
        FROM (SELECT club_id, SUM(price)::bigint AS total FROM moved GROUP BY club_id HAVING SUM(price) > 0) s
        WHERE clubs.id = s.club_id
        RETURNING clubs.id, clubs.balance_cents
      ),
      booked AS (
        INSERT INTO club_ledger (league_id, club_id, kind, amount_cents, balance_after_cents, note, created_at)
        SELECT ${leagueId}::uuid, moved.club_id, 'transfer_out', moved.price,
          paid.balance_cents - COALESCE(SUM(moved.price) OVER (
            PARTITION BY moved.club_id ORDER BY moved.seq ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING), 0)::bigint,
          moved.note, now() + moved.seq * interval '1 microsecond'
        FROM moved JOIN paid ON paid.id = moved.club_id WHERE moved.price > 0
      ),
      news AS (
        INSERT INTO feed_events (league_id, club_id, event_type, text, created_at)
        SELECT ${leagueId}::uuid, moved.club_id, 'transfer', moved.feed, ${now.toISOString()}::timestamptz
        FROM moved WHERE moved.feed IS NOT NULL
      ),
      ${closeOpenDeals(now.toISOString())}
      SELECT id FROM moved`,
    ),
  );
  return gone.map((r) => r.id);
}

/**
 * İlanları kapatır: üstlerindeki artırma teklifleri düşer, oyuncu listeden
 * iner. `where`, `transfer_listings` üzerinde bir koşuldur.
 */
export async function closeListings(
  exec: Exec,
  where: SQL,
  status: "expired" | "withdrawn",
  now: Date = new Date(),
): Promise<{ listings: number; bids: number }> {
  const [closed] = await execRows<{ listings: number; bids: number }>(
    exec,
    sql`WITH shelf AS (
      UPDATE transfer_listings SET status = ${status}::listing_status
      WHERE transfer_listings.status = 'active' AND ${where}
      RETURNING transfer_listings.id, transfer_listings.player_id
    ),
    dropped AS (
      UPDATE transfer_bids SET status = 'expired'
      FROM shelf WHERE transfer_bids.listing_id = shelf.id AND transfer_bids.status = 'active'
      RETURNING transfer_bids.id
    ),
    freed AS (
      UPDATE players SET status = ${settledStatus(now)}
      FROM shelf WHERE players.id = shelf.player_id AND players.status = 'listed'
    )
    SELECT (SELECT count(*) FROM shelf)::int AS listings, (SELECT count(*) FROM dropped)::int AS bids`,
  );
  return { listings: Number(closed?.listings ?? 0), bids: Number(closed?.bids ?? 0) };
}
