import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { recentSince } from "@/lib/ai/valuation";
import { db } from "@/lib/db";
import { parseStaffJson } from "@/lib/staff";
import {
  clubs,
  players,
  scouts,
  transferBids,
  transferHistory,
  transferListings,
  transferWishlist,
} from "@/lib/schema";
import type { LeagueContext } from "@/lib/session";
import {
  transferWindow,
  type TransferWindowState,
} from "@/lib/transfer-window";

export type TransferListingView = {
  id: string;
  playerId: string;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  role: string;
  age: number;
  nationality: string;
  overall: number;
  potential: number;
  priceEur: number;
  /** Player's intrinsic market value (not the current listing price). */
  marketValueEur: number;
  hoursOn: number;
  sellerType: "bot" | "user";
  sellerName: string | null;
  sellerClubId: string | null;
  sellerClubName: string | null;
  trending: boolean;
  /** True if the user's club has bookmarked this player (wishlist). */
  watching: boolean;
  /** Set when this listing is an auction; null means fixed price, buy now. */
  bidsCloseAtMs: number | null;
  bidCount: number;
  topBidEur: number | null;
  /** The caller's own live bid, so the row can say "you are leading". */
  myBidEur: number | null;
  /** The ceiling this club set for an automatic purchase, if any. */
  myAutoBidEur: number | null;
  /**
   * The attributes, so the market row can show what you are buying.
   *
   * The squad screen, the player card and the scout report all print six
   * attributes; the market — the one screen where you commit money to a
   * player you have never seen — printed none. A rating and an age are not
   * enough to tell a quick winger from a slow one.
   */
  pace: number;
  shooting: number;
  passing: number;
  defending: number;
  physical: number;
  goalkeeping: number;
  /** Shirt number, printed on the seller's shirt in the row. */
  num: number | null;
};

export type GlobalTransferView = {
  buyer: string;
  buyerClubId: string;
  player: string;
  priceEur: number;
};

export type MyListingView = {
  id: string;
  playerId: string;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  age: number;
  overall: number;
  priceEur: number;
};

export type ActiveScoutView = {
  id: string;
  country: string;
  position: string;
  ageRange: string;
  returnsInSec: number;
  totalDurationSec: number;
};

export type ReturnedScoutCandidate = {
  name: string;
  nat: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  role: string;
  age: number;
  overall: number;
  potential: number;
  marketValueEur: number;
  /** Attributes, so the report can be read like a player card. */
  pace: number;
  shooting: number;
  passing: number;
  defending: number;
  physical: number;
  goalkeeping: number;
  /**
   * True for a real footballer carried with his actual age and position from
   * lib/scout-pool.ts. The report marks these, because a recognisable name is
   * only worth printing if what sits beside it can be trusted.
   */
  real: boolean;
};

export type ReturnedScoutView = {
  id: string;
  country: string;
  position: string;
  candidates: ReturnedScoutCandidate[];
};

export type CrestInfo = { color: string; color2: string; short: string };
export type CrestLookup = Record<string, CrestInfo>;

export type SellRowView = {
  playerId: string;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  role: string;
  age: number;
  overall: number;
  potential: number;
  lastFormRating: number | null;
  marketValueEur: number;
  isListed: boolean;
  num: number | null;
  /**
   * What he cost, when he joined in the last two weeks. Bots pay no more than
   * this for a fresh signing (lib/ai/valuation.ts), so the seller has to know.
   */
  recentCostEur: number | null;
};

export type TransferPageData = {
  listings: TransferListingView[];
  globalTicker: GlobalTransferView[];
  myListings: MyListingView[];
  /**
   * Every scout in the field. Three may be out at once and the sidebar showed
   * only the newest, so the other two were invisible until they returned —
   * there was no way to tell whether you had one running or three.
   */
  activeScouts: ActiveScoutView[];
  /**
   * The chief scout's tier, 0-3. Read by the scout screen because it decides
   * two things the manager needs to know BEFORE committing €500K: how long
   * the trip takes, and how far up the game the department can see (a club
   * with nobody in the role is not told about Mbappé — see scoutReach in
   * lib/jobs/scout.ts).
   */
  scoutTier: number;
  returnedScouts: ReturnedScoutView[];
  marketStats: { topPrice: number };
  userSquad: SellRowView[];
  crestLookup: CrestLookup;
  userClub: { id: string; name: string } & CrestInfo;
  balanceEur: number;
  window: TransferWindowState;
};

/** This club's automatic-purchase ceiling on a listing, in euros. */
function autoBidOf(raw: string, clubId: string): number | null {
  try {
    const bids = JSON.parse(raw) as Array<{ clubId: string; maxCents: number }>;
    const mine = bids.find((b) => b.clubId === clubId);
    return mine ? Math.round(mine.maxCents / 100) : null;
  } catch {
    return null;
  }
}

export async function loadTransferData(
  ctx: LeagueContext,
): Promise<TransferPageData> {
  const { league, club } = ctx;

  // Birbirini beklemeyen bütün okumalar tek turda: canlı veritabanına her
  // gidiş dönüş ayrı bir bekleme, bu sayfa on beş tanesini art arda yapıyordu.
  const [listingRows, allClubs, bidRows, history, scoutRows, userSquadRows, recentRows] =
    await Promise.all([
      // Açık ilanlar ve bu kulübün oyuncuyu izleyip izlemediği.
      db
        .select({
          listing: transferListings,
          player: players,
          watchedId: transferWishlist.playerId,
        })
        .from(transferListings)
        .innerJoin(players, eq(players.id, transferListings.playerId))
        .leftJoin(
          transferWishlist,
          and(eq(transferWishlist.playerId, players.id), eq(transferWishlist.clubId, club.id)),
        )
        .where(
          and(
            eq(transferListings.leagueId, league.id),
            eq(transferListings.status, "active"),
          ),
        ),
      // Satıcı adları, son transferler ve armalar hepsi buradan.
      db
        .select({
          id: clubs.id,
          name: clubs.name,
          shortName: clubs.shortName,
          color: clubs.color,
          color2: clubs.color2,
        })
        .from(clubs)
        .where(eq(clubs.leagueId, league.id)),
      // Bütün ilanların açık teklifleri.
      db
        .select({
          listingId: transferBids.listingId,
          amount: transferBids.amountCents,
          bidder: transferBids.bidderClubId,
        })
        .from(transferBids)
        .where(
          and(
            eq(transferBids.leagueId, league.id),
            eq(transferBids.status, "active"),
          ),
        ),
      // Ligin son transferleri, en yenisi önde.
      db
        .select({
          toClubId: transferHistory.toClubId,
          priceCents: transferHistory.priceCents,
          player: players.name,
        })
        .from(transferHistory)
        .innerJoin(players, eq(players.id, transferHistory.playerId))
        .where(eq(transferHistory.leagueId, league.id))
        .orderBy(desc(transferHistory.completedAt))
        .limit(12),
      // Yoldaki ve raporu bekleyen kaşifler.
      db
        .select()
        .from(scouts)
        .where(and(eq(scouts.clubId, club.id), inArray(scouts.status, ["active", "returned"])))
        .orderBy(desc(scouts.sentAt)),
      // Kendi kadrosu, satış sekmesi için.
      db.select().from(players).where(eq(players.clubId, club.id)),
      db
        .select({
          playerId: transferHistory.playerId,
          price: transferHistory.priceCents,
        })
        .from(transferHistory)
        .where(
          and(
            eq(transferHistory.toClubId, club.id),
            gt(transferHistory.completedAt, recentSince(new Date())),
          ),
        ),
    ]);
  const clubById = new Map(allClubs.map((c) => [c.id, c]));

  const bidStats = new Map<
    string,
    { count: number; top: number; mine: number | null }
  >();
  for (const b of bidRows) {
    const eur = Math.round(Number(b.amount) / 100);
    const cur = bidStats.get(b.listingId) ?? { count: 0, top: 0, mine: null };
    cur.count++;
    if (eur > cur.top) cur.top = eur;
    if (b.bidder === club.id) cur.mine = eur;
    bidStats.set(b.listingId, cur);
  }

  const now = Date.now();
  const listings: TransferListingView[] = listingRows
    // don't show user's own listings in buy feed
    .filter((r) => r.listing.sellerClubId !== club.id)
    .map((r) => {
      const hoursOn = Math.max(
        0,
        Math.floor(
          (now - new Date(r.listing.listedAt).getTime()) / 3600 / 1000,
        ),
      );
      const priceEur = Math.round(Number(r.listing.priceCents) / 100);
      const trending = hoursOn < 4;
      const sellerClub = r.listing.sellerClubId
        ? clubById.get(r.listing.sellerClubId) ?? null
        : null;
      return {
        id: r.listing.id,
        playerId: r.player.id,
        name: r.player.name,
        position: r.player.position,
        role: r.player.role,
        age: r.player.age,
        nationality: r.player.nationality,
        overall: r.player.overall,
        potential: r.player.potential,
        priceEur,
        marketValueEur: Math.round(Number(r.player.marketValueCents) / 100),
        hoursOn,
        sellerType: r.listing.isBotMarket ? "bot" : "user",
        sellerName: sellerClub?.name ?? null,
        sellerClubId: r.listing.sellerClubId,
        sellerClubName: sellerClub?.name ?? null,
        trending,
        watching: r.watchedId !== null,
        bidsCloseAtMs: r.listing.bidsCloseAt
          ? new Date(r.listing.bidsCloseAt).getTime()
          : null,
        bidCount: bidStats.get(r.listing.id)?.count ?? 0,
        topBidEur: bidStats.get(r.listing.id)?.top ?? null,
        myBidEur: bidStats.get(r.listing.id)?.mine ?? null,
        myAutoBidEur: autoBidOf(r.listing.autoBidsJson, club.id),
        pace: r.player.pace,
        shooting: r.player.shooting,
        passing: r.player.passing,
        defending: r.player.defending,
        physical: r.player.physical,
        goalkeeping: r.player.goalkeeping,
        num: r.player.jerseyNumber,
      };
    });

  const globalTicker: GlobalTransferView[] = history.map((h) => ({
    buyer: clubById.get(h.toClubId)?.name ?? "Bilinmeyen kulüp",
    buyerClubId: h.toClubId,
    player: h.player,
    priceEur: Math.round(Number(h.priceCents) / 100),
  }));

  const myListings: MyListingView[] = listingRows
    .filter((r) => r.listing.sellerClubId === club.id)
    .map((r) => ({
      id: r.listing.id,
      playerId: r.player.id,
      name: r.player.name,
      position: r.player.position,
      age: r.player.age,
      overall: r.player.overall,
      priceEur: Math.round(Number(r.listing.priceCents) / 100),
    }));

  const returnedScouts: ReturnedScoutView[] = scoutRows
    .filter((s) => s.status === "returned")
    .sort((a, b) => b.returnsAt.getTime() - a.returnsAt.getTime())
    .map((s) => {
      let candidates: ReturnedScoutCandidate[] = [];
      try {
        const parsed = JSON.parse(s.resultsJson ?? "[]") as Array<{
          name: string;
          nat: string;
          position: "GK" | "DEF" | "MID" | "FWD";
          role: string;
          age: number;
          overall: number;
          potential: number;
          marketValueCents: number;
          pace?: number;
          shooting?: number;
          passing?: number;
          defending?: number;
          physical?: number;
          goalkeeping?: number;
          real?: boolean;
        }>;
        candidates = parsed.map((c) => ({
          name: c.name,
          nat: c.nat,
          position: c.position,
          role: c.role,
          age: c.age,
          overall: c.overall,
          potential: c.potential,
          marketValueEur: Math.round(Number(c.marketValueCents) / 100),
          // Reports written before candidates carried attributes fall back to
          // the rating, so the card renders rather than showing six zeroes.
          pace: c.pace ?? c.overall,
          shooting: c.shooting ?? c.overall,
          passing: c.passing ?? c.overall,
          defending: c.defending ?? c.overall,
          physical: c.physical ?? c.overall,
          goalkeeping: c.goalkeeping ?? (c.position === "GK" ? c.overall : 30),
          real: c.real === true,
        }));
      } catch {}
      return {
        id: s.id,
        country: s.targetNationality,
        position: s.targetPosition,
        candidates,
      };
    })
    .filter((s) => s.candidates.length > 0);
  const activeScouts: ActiveScoutView[] = scoutRows
    .filter((s) => s.status === "active")
    .map((row) => ({
      id: row.id,
      country: row.targetNationality,
      position: row.targetPosition,
      ageRange: `${row.ageMin}-${row.ageMax}y`,
      returnsInSec: Math.max(
        0,
        Math.floor((new Date(row.returnsAt).getTime() - now) / 1000),
      ),
      // Measured from the row rather than assumed: the trip is 3h at base and
      // shorter with a chief scout on the payroll, so a hard-coded 8h made the
      // progress ring lie about how far along every scout was.
      totalDurationSec: Math.max(
        60,
        Math.round(
          (new Date(row.returnsAt).getTime() - new Date(row.sentAt).getTime()) /
            1000,
        ),
      ),
    }));

  const recentCost = new Map(
    recentRows.map((h) => [h.playerId, Math.round(Number(h.price) / 100)]),
  );
  const userSquad: SellRowView[] = userSquadRows.map((p) => {
    let ratings: number[] = [];
    try {
      ratings = JSON.parse(p.lastRatings);
    } catch {}
    const lastRating = ratings.length > 0 ? ratings[ratings.length - 1] : null;
    return {
      playerId: p.id,
      name: p.name,
      position: p.position,
      role: p.role,
      age: p.age,
      overall: p.overall,
      potential: p.potential,
      lastFormRating: lastRating,
      marketValueEur: Math.round(Number(p.marketValueCents) / 100),
      isListed: p.status === "listed",
      num: p.jerseyNumber,
      recentCostEur: recentCost.get(p.id) ?? null,
    };
  });

  // Crest lookup for all league clubs
  const crestLookup: CrestLookup = {};
  for (const c of allClubs) {
    crestLookup[c.id] = {
      color: c.color,
      color2: c.color2,
      short: c.shortName,
    };
  }

  return {
    window: transferWindow(league),
    listings,
    globalTicker,
    myListings,
    activeScouts,
    scoutTier: parseStaffJson(club.staffJson).scout?.tier ?? 0,
    returnedScouts,
    marketStats: { topPrice: listings.reduce((m, l) => Math.max(m, l.priceEur), 0) },
    userSquad,
    crestLookup,
    userClub: {
      id: club.id,
      name: club.name,
      color: club.color,
      color2: club.color2,
      short: club.shortName,
    },
    balanceEur: Math.round(Number(club.balanceCents) / 100),
  };
}
