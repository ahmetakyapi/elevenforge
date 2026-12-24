/**
 * Menajeri olmayan kulüpleri bir günlüğüne yönetir.
 *
 * Bot da insan gibi davranır: eksik mevkiyi kapatır, gelen teklife gerekçeli
 * cevap verir, fazlasını satar, ihtiyacını alır, genci antrenmana koyar, sponsor
 * ve personel tutar, sıradaki maça göre kadro kurar.
 *
 * Lig bir kez okunur ve bellekte yaşar (LeagueState); kulüpler kararlarını oradan
 * verir. Oyuncu ya da para el değiştiren her iş hemen ve tek kapıdan yapılır
 * (lib/transfer-deal.ts); ilan, teklif, antrenman, kadro gibi öteki her şey
 * birikir, sonunda toplu yazılır. Eskiden bir lig 1.500 sorgu tutuyordu.
 *
 * Kulüp başına kararlar günün zarından gelir ve `clubs.ai_last_run_at` ile günde
 * bir kez alınır: yeniden çalışan görev iki kez alışveriş yapmaz.
 */
import { and, asc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { primaryAttr } from "@/lib/attributes";
import { db } from "@/lib/db";
import { execRows, recordset, updateRows, withRetry } from "@/lib/db-batch";
import {
  DISTRESS_SALE_RATE,
  freeAgentFeeCents,
  MIN_AI_ASKING_MULTIPLIER,
  seasonBudgetCents,
} from "@/lib/economy";
import { FACILITY_NAME, upgradeCostCents } from "@/lib/facilities";
import type { Tick } from "@/lib/jobs/tick";
import { isAvailable } from "@/lib/lineup";
import { investForClubs, type Investment } from "@/lib/money";
import { growthChance } from "@/lib/progression";
import { pushTransfer } from "@/lib/push-dispatch";
import {
  clubs,
  fixtures,
  leagues,
  players,
  transferBids,
  transferHistory,
  transferListings,
  transferOffers,
  type Club,
  type DBPlayer,
  type Fixture,
  type League,
  type TransferBid,
  type TransferListingRow,
  type TransferOffer,
} from "@/lib/schema";
import { SPONSORS } from "@/lib/sponsors";
import { STAFF } from "@/lib/staff";
import { completeDeal, letGo, settleOffer, type Departure } from "@/lib/transfer-deal";
import {
  nextBid,
  OFFER_TTL_MS,
  openingBid,
  saleRefusal,
  tidyPrice,
} from "@/lib/transfer-rules";
import { transferWindow } from "@/lib/transfer-window";
import { euroM } from "@/lib/utils";
import { chooseGamePlan, planForFixture } from "./game-plan";
import { syncInactiveManagers } from "./inactivity";
import { dailyRng, traitForClub, type AiTrait } from "./profile";
import {
  askingPriceCents,
  buyerContext,
  capForRecentSigning,
  counterReason,
  demandFactor,
  fitFor,
  isExpendable,
  isProspect,
  listingCapCents,
  POSITION_CAP,
  POSITION_FLOOR,
  POSITIONS,
  recentSince,
  refusalReason,
  refusesToDrop,
  STARTERS,
  standingOf,
  walkAwayMultiplier,
  type Fit,
  type RecentMove,
} from "./valuation";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

/** Bu sayıdaki kadro on biri ve sakatların yerini her zaman doldurur. */
const HARD_MIN_SQUAD = 16;
const MAX_SQUAD = 26;
/** Dolu kadro, ilk on bire girecek adama yine yer açar. */
const STARTER_ROOM = 2;
/** Açık artırma günde bir kez giren menajerin de göreceği kadar sürer. */
const AUCTION_WINDOW_MS = 36 * HOUR;
/** Bir kulübün masasında aynı anda bekleyen en çok bot teklifi. */
const MAX_APPROACHES_PER_CLUB = 3;
/** Bot aynı oyuncuyu bu süre dolmadan yeniden sormaz. */
const APPROACH_PAUSE_MS = 10 * DAY;
/** Kendi sınırının bu kadar üstündeki karşı teklif hâlâ pazarlıktır. */
const SERIOUS_COUNTER = 1.25;
const SALES_PER_DAY = 2;
/** Bundan değerlisi serbest bırakılmaz, önce ilanı satılmadan bitmiş olmalı. */
const WORTH_SELLING_CENTS = 200_000_000;
const TRAINING_AGE = 24;

type Listing = TransferListingRow;
type Bid = TransferBid;

type Draft = {
  listings: Array<{
    player_id: string;
    club_id: string;
    price: number;
    expires_at: string;
    bids_close_at: string | null;
  }>;
  newBids: Array<{ listing_id: string; club_id: string; amount: number }>;
  raisedBids: Array<{ id: string; amount: number }>;
  newOffers: Array<typeof transferOffers.$inferInsert>;
  answers: Array<{
    id: string;
    was: string;
    status: string;
    amount: number;
    counter: number | null;
    message: string;
    expires_at: string;
    responded_at: string | null;
  }>;
  departures: Departure[];
  train: Array<{ id: string; trainingFocus: string }>;
  rest: string[];
  sponsors: Array<{ id: string; activeSponsorJson: string }>;
  investments: Investment[];
  sheets: Array<{ id: string } & Partial<Club>>;
};

type LeagueState = {
  league: League;
  now: Date;
  open: boolean;
  clubs: Map<string, Club>;
  players: Map<string, DBPlayer>;
  /** Tarama başlarken açık olan ilanlar; botlar yalnız bunlara bakar. */
  listings: Listing[];
  bids: Map<string, Bid[]>;
  offers: TransferOffer[];
  /** Son on günde her botun sorduğu oyuncular. */
  approached: Set<string>;
  recent: Map<string, RecentMove>;
  /** İnsan kulüplerinin son iki haftada botlara sattığı oyuncu sayısı. */
  soldToBots: Map<string, number>;
  /** Bu gece bir botun oyuncu aldığı insan kulüpleri. */
  raided: Set<string>;
  unsold: Set<string>;
  next: Map<string, Fixture>;
  draft: Draft;
  news: Array<{ userId: string | null | undefined; title: string; body: string }>;
};

const isHuman = (club: Club | undefined) => !!club && (!club.aiManaged || !!club.ownerUserId);

async function loadState(leagueId: string, now: Date): Promise<LeagueState | null> {
  const [league] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!league) return null;
  const [clubRows, playerRows, listings, offers, asked, moves, unsold, games] = await Promise.all([
    db.select().from(clubs).where(eq(clubs.leagueId, leagueId)),
    db.select().from(players).where(eq(players.leagueId, leagueId)),
    db
      .select()
      .from(transferListings)
      .where(and(eq(transferListings.leagueId, leagueId), eq(transferListings.status, "active"))),
    db
      .select()
      .from(transferOffers)
      .where(
        and(
          eq(transferOffers.leagueId, leagueId),
          inArray(transferOffers.status, ["pending", "countered"]),
          gt(transferOffers.expiresAt, now),
        ),
      )
      .orderBy(asc(transferOffers.createdAt)),
    db
      .select({ from: transferOffers.fromClubId, player: transferOffers.playerId })
      .from(transferOffers)
      .where(
        and(
          eq(transferOffers.leagueId, leagueId),
          gt(transferOffers.createdAt, new Date(now.getTime() - APPROACH_PAUSE_MS)),
        ),
      ),
    db
      .select()
      .from(transferHistory)
      .where(
        and(
          eq(transferHistory.leagueId, leagueId),
          gt(transferHistory.completedAt, recentSince(now)),
        ),
      )
      .orderBy(asc(transferHistory.completedAt)),
    db
      .select({ player: transferListings.playerId })
      .from(transferListings)
      .where(
        and(
          eq(transferListings.leagueId, leagueId),
          eq(transferListings.status, "expired"),
          sql`${transferListings.sellerClubId} IS NOT NULL`,
          gt(transferListings.listedAt, recentSince(now)),
        ),
      ),
    db
      .select()
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, leagueId),
          eq(fixtures.seasonNumber, league.seasonNumber),
          eq(fixtures.status, "scheduled"),
          sql`${fixtures.weekNumber} = (SELECT MIN(f.week_number) FROM fixtures f
            WHERE f.league_id = ${leagueId}::uuid AND f.season_number = ${league.seasonNumber} AND f.status = 'scheduled')`,
        ),
      ),
  ]);
  const auctions = listings.filter((l) => l.bidsCloseAt).map((l) => l.id);
  const bidRows = auctions.length
    ? await db
        .select()
        .from(transferBids)
        .where(and(inArray(transferBids.listingId, auctions), eq(transferBids.status, "active")))
    : [];

  const clubMap = new Map(clubRows.map((c) => [c.id, { ...c, balanceCents: Number(c.balanceCents) }]));
  const recent = new Map<string, RecentMove>();
  const soldToBots = new Map<string, number>();
  for (const m of moves) {
    const [from, to] = [clubMap.get(m.fromClubId ?? ""), clubMap.get(m.toClubId ?? "")];
    const paid = Number(m.priceCents);
    const before = recent.get(m.playerId);
    if (m.toClubId) {
      // İki arkadaş oyuncuyu aralarında pahalıya geçirip bota satamasın.
      const priceCents = before && isHuman(from) && isHuman(to) ? Math.min(paid, before.priceCents) : paid;
      recent.set(m.playerId, { clubId: m.toClubId, priceCents });
    }
    if (from && to && isHuman(from) && !isHuman(to)) {
      soldToBots.set(from.id, (soldToBots.get(from.id) ?? 0) + 1);
    }
  }
  const bids = new Map<string, Bid[]>();
  for (const b of bidRows) bids.set(b.listingId, [...(bids.get(b.listingId) ?? []), b]);
  return {
    league,
    now,
    open: transferWindow(league).open,
    clubs: clubMap,
    players: new Map(playerRows.map((p) => [p.id, p])),
    listings,
    bids,
    offers,
    approached: new Set(asked.map((a) => `${a.from}:${a.player}`)),
    recent,
    soldToBots,
    raided: new Set(),
    unsold: new Set(unsold.map((u) => u.player)),
    next: new Map(games.flatMap((g) => [[g.homeClubId, g] as const, [g.awayClubId, g] as const])),
    draft: {
      listings: [],
      newBids: [],
      raisedBids: [],
      newOffers: [],
      answers: [],
      departures: [],
      train: [],
      rest: [],
      sponsors: [],
      investments: [],
      sheets: [],
    },
    news: [],
  };
}

// ─── Bellekteki lig ───────────────────────────────────────────

const squadOf = (s: LeagueState, clubId: string): DBPlayer[] =>
  [...s.players.values()].filter((p) => p.clubId === clubId);

const isListed = (s: LeagueState, playerId: string) =>
  s.players.get(playerId)?.status === "listed" || s.listings.some((l) => l.playerId === playerId);

/** Boştaki ve satılıkta olmayan oyuncular. */
const unattached = (s: LeagueState): DBPlayer[] => {
  const onShelf = new Set(s.listings.map((l) => l.playerId));
  return [...s.players.values()].filter((p) => !p.clubId && !onShelf.has(p.id));
};

const hasRoomFor = (squad: DBPlayer[], fit: Fit) =>
  squad.length < MAX_SQUAD + (fit.kind === "starter" ? STARTER_ROOM : 0);

/** Oyuncu gidince belleğe de işlenir: üstündeki ilan ve teklifler düşer. */
function forget(s: LeagueState, playerId: string) {
  s.listings = s.listings.filter((l) => l.playerId !== playerId);
  s.offers = s.offers.filter((o) => o.playerId !== playerId);
}

function moved(
  s: LeagueState,
  player: DBPlayer,
  buyerId: string,
  deal: { priceCents: number; status: DBPlayer["status"]; jerseyNumber: number | null },
) {
  const seller = s.clubs.get(player.clubId ?? "");
  const buyer = s.clubs.get(buyerId);
  if (seller) seller.balanceCents += deal.priceCents;
  if (buyer) buyer.balanceCents -= deal.priceCents;
  if (seller && isHuman(seller) && !isHuman(buyer)) {
    s.raided.add(seller.id);
    s.soldToBots.set(seller.id, (s.soldToBots.get(seller.id) ?? 0) + 1);
  }
  Object.assign(player, {
    clubId: buyerId,
    status: deal.status,
    jerseyNumber: deal.jerseyNumber,
    trainingFocus: null,
  });
  s.recent.set(player.id, { clubId: buyerId, priceCents: deal.priceCents });
  forget(s, player.id);
}

/** Kulübün gün sonunda ödeyebileceği: önde olduğu artırmalar düşülmüş kasa. */
function spendable(s: LeagueState, club: Club, trait: AiTrait): number {
  let promised = 0;
  for (const rows of s.bids.values()) {
    const top = leader(rows);
    if (top?.bidderClubId === club.id) promised += Number(top.amountCents);
  }
  return Math.round(Math.max(0, club.balanceCents - promised) * trait.splurge);
}

const leader = (rows: Bid[]): Bid | undefined =>
  [...rows].sort(
    (a, b) => Number(b.amountCents) - Number(a.amountCents) || a.createdAt.getTime() - b.createdAt.getTime(),
  )[0];

/** Kulübe ne kadar gerekli: satarken en az gerekli olan önce gider. */
function valueToClub(p: DBPlayer, trait: AiTrait): number {
  const age = p.age <= 22 ? trait.youthBias * 12 : p.age >= 31 ? -10 : 0;
  return p.overall + age + (p.potential - p.overall) * 0.8;
}

// ─── Kadro acili ──────────────────────────────────────────────

/** Sahaya çıkacak on üç sağlam oyuncu ve bir kaleci yoksa boştan tamamlar. */
async function emergencyCover(s: LeagueState, club: Club): Promise<number> {
  const fit = squadOf(s, club.id).filter((p) => isAvailable(p, s.now));
  if (fit.length >= 12 && fit.some((p) => p.position === "GK")) return 0;
  // Bedava gelirler, bu yüzden geçici çözümdürler: en zayıfından başlanır.
  const pool = unattached(s)
    .filter((p) => isAvailable(p, s.now))
    .sort((a, b) => a.overall - b.overall);
  const have = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of fit) have[p.position]++;
  let count = fit.length;
  let signed = 0;
  while (count < 13 || have.GK === 0) {
    const want = [...POSITIONS]
      .filter((pos) => pool.some((p) => p.position === pos))
      .sort((a, b) => have[a] / STARTERS[a] - have[b] / STARTERS[b])[0];
    if (!want || (count >= 13 && want !== "GK")) break;
    const [p] = pool.splice(pool.findIndex((x) => x.position === want), 1);
    const deal = await completeDeal({
      leagueId: s.league.id,
      playerId: p.id,
      sellerClubId: null,
      buyerClubId: club.id,
      priceCents: 0,
      now: s.now,
    });
    if (!deal.ok) continue;
    moved(s, p, club.id, deal);
    have[want]++;
    count++;
    signed++;
  }
  return signed;
}

/**
 * Kasası eksiye düşen kulüp oyuncu satarak düze çıkar. Alıcı yurt dışından gelir
 * ve az öder; bu bir ceza, para musluğu değil.
 */
function emergencySales(s: LeagueState, club: Club): number {
  if (club.balanceCents >= 0) return 0;
  const squad = squadOf(s, club.id);
  let sold = 0;
  for (const p of [...squad].sort((a, b) => Number(b.marketValueCents) - Number(a.marketValueCents))) {
    if (club.balanceCents >= 0 || squad.length <= HARD_MIN_SQUAD) break;
    if (p.status === "injured" || p.loanOwnerClubId || !isExpendable(p, squad)) continue;
    const fee = Math.round(Number(p.marketValueCents) * DISTRESS_SALE_RATE);
    s.draft.departures.push({
      playerId: p.id,
      clubId: club.id,
      feeCents: fee,
      note: `${p.name} (zorunlu satış)`,
      feed: `${club.name} mali sıkıntı nedeniyle ${p.name} ile yollarını ayırdı (${euroM(fee)}).`,
    });
    club.balanceCents += fee;
    squad.splice(squad.indexOf(p), 1);
    leave(s, p);
    sold++;
  }
  return sold;
}

/** Ayrılan oyuncu bu gece kimseye imza atamaz: ayrılık önce yazılmalı. */
function leave(s: LeagueState, p: DBPlayer) {
  s.players.delete(p.id);
  forget(s, p.id);
}

// ─── Gelen teklifler ──────────────────────────────────────────

/**
 * Kulübe gelen teklifleri cevaplar: iyisi kabul, yakını karşı teklif, düşüğü
 * ret, her birinde gerekçe. Pazar kapalıyken yalnız geri çevrilir.
 */
async function respondToOffers(s: LeagueState, club: Club): Promise<number> {
  const trait = traitForClub(club.id);
  const incoming = s.offers
    .filter((o) => o.toClubId === club.id && o.status === "pending")
    .sort((a, b) => Number(b.amountCents) - Number(a.amountCents));
  let sales = 0;
  for (const offer of incoming) {
    const squad = squadOf(s, club.id);
    const p = squad.find((x) => x.id === offer.playerId);
    const buyer = s.clubs.get(offer.fromClubId);
    const reject = (reason: string) => answer(s, offer, "rejected", reason);
    // Listedekiler gitmiş sayılır.
    const staying = squad.filter((x) => x.id === offer.playerId || x.status !== "listed");

    if (!p) reject("Bu oyuncu artık kadromuzda değil.");
    else if (!s.open) reject("Transfer dönemi kapalı, teklifi görüşemiyoruz.");
    else if (squad.length <= Math.max(HARD_MIN_SQUAD, trait.minSquad - 2)) {
      reject("Kadromuz zaten dar, satış düşünmüyoruz.");
    } else if (sales >= SALES_PER_DAY) reject("Bugün yeterince oyuncu sattık, bu transferi görüşmüyoruz.");
    else if (s.recent.get(p.id)?.clubId === club.id) {
      reject(`${p.name} kulübe daha yeni katıldı, satılık değil.`);
    } else if (!isExpendable(p, staying)) {
      reject(
        p.position === "GK"
          ? `${p.name} giderse kalede yedeksiz kalırız, satılık değil.`
          : `Bu mevkide zaten eksiğiz, ${p.name} satılık değil.`,
      );
    } else if (refusesToDrop(p, squad, club, buyer)) {
      reject(`${p.name} alt ligde oynamak istemiyor.`);
    } else {
      const asking = askingPriceCents(p, squad, club, buyer);
      const amount = Number(offer.amountCents);
      if (amount >= asking) {
        const deal = await settleOffer(offer, amount, {
          sellerName: club.name,
          buyerName: buyer?.name ?? "yeni kulübü",
          message: "Teklif kabul edildi.",
          now: s.now,
        });
        if (deal.ok) {
          moved(s, p, offer.fromClubId, deal.deal);
          sales++;
          tell(s, buyer, "Teklifin Kabul Edildi", `${p.name}, ${euroM(amount)} bedelle kadronda.`);
        } else s.offers = s.offers.filter((o) => o.id !== offer.id);
      } else if (amount >= asking * 0.65) {
        answer(s, offer, "countered", counterReason(p, squad, asking, buyerContext(club, buyer)), {
          counter: asking,
        });
        tell(s, buyer, "Karşı Teklif Geldi", `${club.name}, ${p.name} için ${euroM(asking)} istiyor.`);
      } else reject(refusalReason(p, squad, asking));
    }
  }
  return incoming.length;
}

function tell(s: LeagueState, club: Club | undefined, title: string, body: string) {
  if (club?.ownerUserId) s.news.push({ userId: club.ownerUserId, title, body });
}

/** Cevabı biriktirir ve bellekteki teklife işler. */
function answer(
  s: LeagueState,
  offer: TransferOffer,
  status: TransferOffer["status"],
  message: string,
  set: { amount?: number; counter?: number } = {},
) {
  const alive = status === "pending" || status === "countered";
  const expiresAt = alive ? new Date(s.now.getTime() + OFFER_TTL_MS) : offer.expiresAt;
  s.draft.answers.push({
    id: offer.id,
    was: offer.status,
    status,
    amount: set.amount ?? Number(offer.amountCents),
    counter: set.counter ?? null,
    message,
    expires_at: expiresAt.toISOString(),
    responded_at: status === "pending" ? null : s.now.toISOString(),
  });
  // Aynı turda ikinci kez cevaplanmasın.
  s.offers = s.offers.filter((o) => o.id !== offer.id);
}

/** Bir oyuncuya, başka kulübün elindeyken, en çok ne verilir. */
function directLimit(s: LeagueState, p: DBPlayer, fit: Fit, trait: AiTrait): number {
  const seller = s.clubs.get(p.clubId ?? "");
  const demand = isHuman(seller) ? demandFactor(s.soldToBots.get(p.clubId!) ?? 0) : 1;
  return capForRecentSigning(
    p,
    s.recent.get(p.id),
    Math.round(Number(p.marketValueCents) * walkAwayMultiplier(fit, trait, isHuman(seller)) * demand),
  );
}

/** Botun teklifine gelen karşı teklifler: öder, son rakamını söyler ya da çekilir. */
async function answerCounters(s: LeagueState, club: Club, trait: AiTrait): Promise<void> {
  const open = s.offers.filter((o) => o.fromClubId === club.id && o.status === "countered");
  for (const offer of open) {
    const player = s.players.get(offer.playerId);
    const seller = s.clubs.get(offer.toClubId);
    const squad = squadOf(s, club.id);
    const wanted = player && seller && player.clubId === seller.id ? fitFor(player, squad, trait) : null;
    const fit = wanted && hasRoomFor(squad, wanted) ? wanted : null;
    if (!fit || !player || !seller) {
      answer(s, offer, "withdrawn", `${club.name} bu transferden vazgeçti.`);
      continue;
    }
    const limit = Math.min(spendable(s, club, trait), directLimit(s, player, fit, trait));
    const counter = Number(offer.counterCents ?? 0);
    if (counter > 0 && counter <= limit) {
      // Rakamı satıcı kendisi söyledi: ikinci bir onay istenmez.
      const refusal = saleRefusal(squadOf(s, seller.id), player.id, "theirs");
      if (refusal) {
        answer(s, offer, "withdrawn", refusal);
        continue;
      }
      const deal = await settleOffer(offer, counter, {
        sellerName: seller.name,
        buyerName: club.name,
        message: `${club.name} istediğiniz ${euroM(counter)} rakamını kabul etti.`,
        now: s.now,
      });
      if (deal.ok) {
        moved(s, player, club.id, deal.deal);
        tell(s, seller, "Oyuncun Satıldı", `${player.name}, ${euroM(counter)} bedelle ${club.name} kulübüne gitti.`);
      } else s.offers = s.offers.filter((o) => o.id !== offer.id);
    } else if (limit >= Number(offer.amountCents) * 1.03 && counter <= limit * SERIOUS_COUNTER) {
      // Yalnız ulaşılabilir bir rakam daha iyi teklif getirir; yoksa €900M
      // istemek botun sınırını öğrenmenin bedava yolu olurdu.
      const last = Math.max(Number(offer.amountCents), tidyPrice(limit) > limit ? tidyPrice(limit) - 10_000_000 : tidyPrice(limit));
      answer(s, offer, "pending", `${club.name} teklifini ${euroM(last)} yaptı. Bu son rakamları.`, { amount: last });
      tell(s, seller, "Teklif Arttı", `${club.name}, ${player.name} için ${euroM(last)} öneriyor.`);
    } else {
      answer(s, offer, "withdrawn", `${club.name} için ${euroM(counter)} fazla, çekildiler.`);
      tell(s, seller, "Teklif Çekildi", `${club.name}, ${player.name} için ${euroM(counter)} vermiyor.`);
    }
  }
}

// ─── Satış ────────────────────────────────────────────────────

function putOnSale(
  s: LeagueState,
  p: DBPlayer,
  priceCents: number,
  hours: number,
  auctionMs?: number,
) {
  s.draft.listings.push({
    player_id: p.id,
    club_id: p.clubId!,
    price: tidyPrice(priceCents),
    expires_at: new Date(s.now.getTime() + hours * HOUR).toISOString(),
    bids_close_at: auctionMs ? new Date(s.now.getTime() + auctionMs).toISOString() : null,
  });
  p.status = "listed";
}

/** Fazla oyuncular: kulübe en az gerekenden başlayarak, makul fiyata. */
function listSurplus(s: LeagueState, club: Club, trait: AiTrait, rng: () => number): number {
  const squad = squadOf(s, club.id);
  const onSale = squad.filter((p) => isListed(s, p.id));
  const most = squad.length > MAX_SQUAD ? 5 : 3;
  const room = Math.min(most - onSale.length, squad.length - onSale.length - trait.minSquad);
  if (room <= 0) return 0;
  const staying = squad.filter((p) => !onSale.includes(p));
  const ranked = staying
    .filter((p) => {
      if (p.status !== "active" || p.loanOwnerClubId || s.recent.has(p.id) || isProspect(p, squad)) return false;
      const standing = standingOf(p, squad);
      return standing === "squad" || standing === "surplus";
    })
    .sort((a, b) => valueToClub(a, trait) - valueToClub(b, trait));
  let listed = 0;
  for (const p of ranked.slice(0, room)) {
    if (rng() > 0.5 || !isExpendable(p, staying)) continue;
    const keenness = 1.25 - trait.sellWillingness * 0.35;
    // Bir kez satılmadan bitmişse fiyatı pahalı bulunmuştur.
    putOnSale(s, p, Number(p.marketValueCents) * keenness * (s.unsold.has(p.id) ? 0.85 : 1), 48);
    staying.splice(staying.indexOf(p), 1);
    listed++;
  }
  return listed;
}

/**
 * Güçlü yerden satış: mevkide yeterince iyi oyuncusu olan kulüp yedeğin en
 * iyisini açık artırmaya çıkarır. Pazarda para biriktirmeye değer oyuncular
 * buradan gelir. Fiyat tabanı MIN_AI_ASKING_MULTIPLIER'dır: buradan alıp
 * doğrudan pazarlıkta satmak kâr bırakmamalı.
 */
function listQualitySurplus(s: LeagueState, club: Club, trait: AiTrait, rng: () => number): number {
  const squad = squadOf(s, club.id);
  if (squad.length <= trait.minSquad || rng() > 0.25 + trait.sellWillingness * 0.4) return 0;
  const staying = squad.filter((p) => !isListed(s, p.id));
  const pick = POSITIONS.flatMap((pos) => {
    const line = staying
      .filter((p) => p.position === pos && p.status === "active")
      .sort((a, b) => b.overall - a.overall);
    if (line.length <= POSITION_FLOOR[pos]) return [];
    const spare = line
      .slice(STARTERS[pos])
      .find((p) => !s.recent.has(p.id) && !p.loanOwnerClubId && !isProspect(p, squad));
    return spare && spare.overall >= 72 ? [spare] : [];
  }).sort((a, b) => b.overall - a.overall)[0];
  if (!pick || !isExpendable(pick, staying)) return 0;
  const premium = Math.max(MIN_AI_ASKING_MULTIPLIER, 1.6 - trait.sellWillingness * 0.2);
  putOnSale(s, pick, Number(pick.marketValueCents) * premium, 96, AUCTION_WINDOW_MS);
  return 1;
}

/**
 * Taşan kadrodan kimsenin almadığını bırakır. Değeri olan oyuncu önce satışa
 * konur; ilanı bir kez satılmadan bitmeden bedelsiz gitmez.
 */
function releaseSurplus(s: LeagueState, club: Club, trait: AiTrait): number {
  let released = 0;
  for (;;) {
    const squad = squadOf(s, club.id);
    if (squad.length <= MAX_SQUAD || released >= 2) return released;
    const crowded = (p: DBPlayer) =>
      Number(squad.filter((x) => x.position === p.position).length > POSITION_CAP[p.position]);
    const pick = squad
      .filter((p) => {
        const standing = standingOf(p, squad);
        return (
          p.status === "active" &&
          !p.loanOwnerClubId &&
          !s.recent.has(p.id) &&
          !isProspect(p, squad) &&
          isExpendable(p, squad) &&
          (standing === "squad" || standing === "surplus") &&
          (Number(p.marketValueCents) < WORTH_SELLING_CENTS || s.unsold.has(p.id))
        );
      })
      .sort((a, b) => crowded(b) - crowded(a) || valueToClub(a, trait) - valueToClub(b, trait))[0];
    if (!pick) return released;
    s.draft.departures.push({ playerId: pick.id, clubId: club.id });
    leave(s, pick);
    released++;
  }
}

// ─── Alış ─────────────────────────────────────────────────────

/**
 * Başka kulüplerin açık artırmalarına teklif verir, geçildiyse yükseltir. Teklif
 * bir satırdır, para artırma kapanınca el değiştirir (lib/jobs/bids.ts).
 */
function bidOnAuctions(s: LeagueState, club: Club, trait: AiTrait, rng: () => number): number {
  const squad = squadOf(s, club.id);
  const budget = spendable(s, club, trait);
  if (budget <= 0) return 0;
  const candidates = s.listings
    .flatMap((listing) => {
      if (!listing.bidsCloseAt || listing.bidsCloseAt <= s.now || listing.sellerClubId === club.id) return [];
      const player = s.players.get(listing.playerId);
      const fit = player ? fitFor(player, squad, trait) : null;
      return player && fit && hasRoomFor(squad, fit) ? [{ listing, player, fit }] : [];
    })
    .sort((a, b) => b.fit.score - a.fit.score);

  let placed = 0;
  // En iyisi çoğu zaman ulaşılmazdır; orada pes edilirse artırma satılmaz.
  for (const { listing, player, fit } of candidates.slice(0, 6)) {
    if (placed >= 2) break;
    const rows = s.bids.get(listing.id) ?? [];
    const mine = rows.find((b) => b.bidderClubId === club.id);
    const top = leader(rows);
    if (top && top === mine) continue;
    if (!mine && rng() > 0.6) continue;
    /*
      Satan insansa tavan listingCapCents: bot, botların istediğinden (1,35×)
      fazlasını insana öderse birinden alıp ötekine satmak bedava paradır.
      Botlar arasında para lig içinde kalır, açılış fiyatının üstüne çıkılır.
    */
    const sellerIsHuman = isHuman(s.clubs.get(listing.sellerClubId ?? ""));
    const ceiling = Math.min(
      budget,
      sellerIsHuman
        ? listingCapCents(player, s.recent.get(player.id), s.soldToBots.get(listing.sellerClubId!) ?? 0)
        : Math.round(
            Number(player.marketValueCents) *
              Math.min(1.6, Math.max(MIN_AI_ASKING_MULTIPLIER * 1.15, walkAwayMultiplier(fit, trait, false))),
          ),
    );
    const amount = top
      ? Math.max(
          nextBid(Number(top.amountCents)),
          tidyPrice(Number(top.amountCents) * (1.04 + trait.bidAggression * 0.03)),
        )
      : openingBid(Number(listing.priceCents));
    if (amount > ceiling) continue;
    if (mine) {
      s.draft.raisedBids.push({ id: mine.id, amount });
      Object.assign(mine, { amountCents: amount, createdAt: s.now });
    } else {
      s.draft.newBids.push({ listing_id: listing.id, club_id: club.id, amount });
      s.bids.set(listing.id, [
        ...rows,
        { id: "", listingId: listing.id, bidderClubId: club.id, amountCents: amount, createdAt: s.now } as Bid,
      ]);
    }
    if (top) {
      tell(
        s,
        s.clubs.get(top.bidderClubId),
        "Teklifin Geçildi",
        `${player.name} için yeni en yüksek teklif ${euroM(amount)}.`,
      );
    }
    placed++;
  }
  return placed;
}

/** Eksik kapatan ya da takımı güçlendiren boştaki oyuncular. */
async function signFreeAgents(s: LeagueState, club: Club, trait: AiTrait): Promise<number> {
  let budget = spendable(s, club, trait);
  const pool = unattached(s)
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 80);
  let signed = 0;
  while (signed < 2 && budget > 0) {
    // İlk imza ikincinin kapatacağı boşluğu kapatmış olabilir: yeniden bakılır.
    const squad = squadOf(s, club.id);
    const target = pool
      .flatMap((player) => {
        const fit = player.clubId ? null : fitFor(player, squad, trait);
        const fee = freeAgentFeeCents(Number(player.marketValueCents), player.overall);
        return fit && fee <= budget && hasRoomFor(squad, fit) ? [{ player, fee, fit }] : [];
      })
      .sort((a, b) => b.fit.score - a.fit.score)[0];
    if (!target) break;
    pool.splice(pool.indexOf(target.player), 1);
    const deal = await completeDeal({
      leagueId: s.league.id,
      playerId: target.player.id,
      sellerClubId: null,
      buyerClubId: club.id,
      priceCents: target.fee,
      kind: "free_agent_fee",
      feed: `${club.name} serbest oyuncu {oyuncu} ile anlaştı.`,
      now: s.now,
    });
    if (!deal.ok) continue;
    moved(s, target.player, club.id, deal);
    budget -= target.fee;
    signed++;
  }
  return signed;
}

/** Sabit fiyatlı ilanlardan alışveriş. */
async function buyFromMarket(s: LeagueState, club: Club, trait: AiTrait, rng: () => number): Promise<number> {
  let budget = spendable(s, club, trait);
  const passed = new Set<string>();
  let bought = 0;
  for (let look = 0; look < 6 && bought < 2 && budget > 0; look++) {
    const squad = squadOf(s, club.id);
    const pick = s.listings
      .flatMap((listing) => {
        // Açık artırma etiketinden satılmaz: öteki teklifler çiğnenmiş olur.
        if (listing.bidsCloseAt || passed.has(listing.id) || listing.sellerClubId === club.id) return [];
        const seller = s.clubs.get(listing.sellerClubId ?? "");
        // Bir insan kulübünden gecede en çok bir oyuncu alınır.
        if (isHuman(seller) && s.raided.has(seller!.id)) return [];
        const player = s.players.get(listing.playerId);
        const price = Number(listing.priceCents);
        if (!player || price > budget) return [];
        const sold = isHuman(seller) ? (s.soldToBots.get(seller!.id) ?? 0) : 0;
        if (price > listingCapCents(player, s.recent.get(player.id), sold)) return [];
        const fit = fitFor(player, squad, trait);
        return fit && hasRoomFor(squad, fit) ? [{ listing, player, fit, seller }] : [];
      })
      .sort((a, b) => b.fit.score - a.fit.score)[0];
    if (!pick) break;
    passed.add(pick.listing.id);
    if (rng() > 0.55) continue;
    const deal = await completeDeal({
      leagueId: s.league.id,
      playerId: pick.player.id,
      sellerClubId: pick.listing.sellerClubId,
      buyerClubId: club.id,
      listingId: pick.listing.id,
      feed: `${club.name}, {oyuncu} transferini bitirdi ({bedel}).`,
      now: s.now,
    });
    if (!deal.ok) continue;
    moved(s, pick.player, club.id, deal);
    tell(
      s,
      pick.seller,
      "Oyuncun Satıldı",
      `${pick.player.name}, ${euroM(deal.priceCents)} bedelle ${club.name} kulübüne gitti.`,
    );
    budget -= deal.priceCents;
    bought++;
  }
  return bought;
}

const LINE = { GK: "Kalemiz", DEF: "Savunmamız", MID: "Orta sahamız", FWD: "Forvet hattımız" };

/** Satılık olmayan bir oyuncu için kulübünün kapısını çalar. */
function sendOffers(s: LeagueState, club: Club, trait: AiTrait, rng: () => number): number {
  // Parası duran kulüp daha sık sorar.
  const flush = club.balanceCents / seasonBudgetCents(club.prestige, club.division);
  if (rng() > Math.min(0.9, 0.35 + Math.max(0, flush - 0.6) * 0.6)) return 0;
  const squad = squadOf(s, club.id);
  const budget = spendable(s, club, trait);
  if (budget < 10_000_000) return 0;
  const desk = new Map<string, number>();
  for (const o of [...s.offers, ...s.draft.newOffers]) {
    desk.set(o.toClubId, (desk.get(o.toClubId) ?? 0) + 1);
  }
  const shortlist = [...s.players.values()]
    .flatMap((p) => {
      const seller = s.clubs.get(p.clubId ?? "");
      if (!seller || seller.id === club.id || p.loanOwnerClubId) return [];
      // Uyuyan menajerin kulübüne sorulmaz: cevap verecek kimse yok.
      if (seller.ownerUserId && seller.aiManaged) return [];
      if (isListed(s, p.id) || s.recent.has(p.id) || s.approached.has(`${club.id}:${p.id}`)) return [];
      if ((desk.get(seller.id) ?? 0) >= MAX_APPROACHES_PER_CLUB) return [];
      const fit = fitFor(p, squad, trait);
      if (!fit || fit.kind === "depth" || !hasRoomFor(squad, fit)) return [];
      if (seller.division < club.division && refusesToDrop(p, squadOf(s, seller.id), seller, club)) return [];
      const value = Number(p.marketValueCents);
      const limit = directLimit(s, p, fit, trait);
      // Hiçbir bot 1,35 katının altına satmaz: oraya varamayan teklif boşunadır.
      const entry = isHuman(seller) ? value : value * MIN_AI_ASKING_MULTIPLIER;
      if (entry > budget || limit < Math.min(entry, value * 0.6)) return [];
      if (!isHuman(seller) && limit < entry) return [];
      return [{ p, fit, limit, seller }];
    })
    .sort((a, b) => b.fit.score - a.fit.score)
    .slice(0, 4);
  // Hep ilk isim değil: aynı boşluğu olan dört kulüp tek oyuncunun peşine düşerdi.
  const target = shortlist[Math.floor(rng() * rng() * shortlist.length)];
  if (!target) return 0;
  const { p, fit, limit, seller } = target;
  const opening = isHuman(seller) ? trait.bidAggression : Math.max(1.15, trait.bidAggression);
  const amount = tidyPrice(Math.min(budget, limit, Number(p.marketValueCents) * opening));
  s.draft.newOffers.push({
    leagueId: s.league.id,
    playerId: p.id,
    fromClubId: club.id,
    toClubId: seller.id,
    amountCents: amount,
    message:
      fit.kind === "prospect"
        ? `${p.name} geleceğimizin oyuncusu, takımı onun etrafında kurmak istiyoruz.`
        : `${LINE[p.position]} zayıf, ${p.name} hemen oynar.`,
    createdAt: s.now,
    expiresAt: new Date(s.now.getTime() + OFFER_TTL_MS),
  });
  s.approached.add(`${club.id}:${p.id}`);
  tell(s, seller, "Yeni Teklif", `${club.name}, ${p.name} için ${euroM(amount)} öneriyor.`);
  return 1;
}

// ─── Kulübün geri kalanı ──────────────────────────────────────

const canGrow = (p: DBPlayer) => p.age <= TRAINING_AGE && p.overall < p.potential;

/** Her mevkiden bir genç antrenmanda; işi biten yerini sıradakine bırakır. */
function trainYouth(s: LeagueState, club: Club): number {
  const squad = squadOf(s, club.id);
  let placed = 0;
  for (const pos of POSITIONS) {
    const line = squad.filter((p) => p.position === pos);
    const candidate = line
      .filter((p) => p.status === "active" && canGrow(p))
      .map((p) => ({ p, worth: growthChance(p) * Math.min(15, p.potential - p.overall) }))
      .sort((a, b) => b.worth - a.worth)[0]?.p;
    const inTraining = line.filter((p) => p.status === "training");
    if (!candidate || inTraining.some(canGrow)) continue;
    for (const done of inTraining) {
      s.draft.rest.push(done.id);
      done.status = "active";
    }
    s.draft.train.push({ id: candidate.id, trainingFocus: primaryAttr(candidate.role, candidate.position) });
    candidate.status = "training";
    placed++;
  }
  return placed;
}

function signSponsor(s: LeagueState, club: Club): number {
  if (club.activeSponsorJson) return 0;
  // Bir galibiyet primi, kazanan kulüpte maç başı ödemeden çok getirir.
  const winRate = 0.2 + club.prestige / 250;
  const income = (sp: (typeof SPONSORS)[number]) =>
    sp.weeks * (sp.payPerMatchCents + winRate * sp.bonusPerWinCents) + sp.seasonBonusCents;
  const pick = SPONSORS.filter((sp) => club.prestige >= sp.minPrestige).sort((a, b) => income(b) - income(a))[0];
  if (!pick) return 0;
  s.draft.sponsors.push({
    id: club.id,
    activeSponsorJson: JSON.stringify({
      id: pick.id,
      name: pick.name,
      payPerMatchCents: pick.payPerMatchCents,
      bonusPerWinCents: pick.bonusPerWinCents,
      seasonBonusCents: pick.seasonBonusCents,
      weeksLeft: pick.weeks,
    }),
  });
  return 1;
}

type StaffSlots = Partial<Record<"headCoach" | "physio" | "scout", { id: string }>>;

function parseStaff(raw: string | null): StaffSlots {
  try {
    return (raw && (JSON.parse(raw) as StaffSlots)) || {};
  } catch {
    return {};
  }
}

/** Personel ve tesis: rahat kasadan, oyuncu bütçesine dokunmadan. */
function invest(s: LeagueState, club: Club, rng: () => number): { hired: number; upgraded: number } {
  const staff = parseStaff(club.staffJson);
  const plan: Investment = {
    clubId: club.id,
    staffJson: club.staffJson,
    trainingLevel: club.trainingLevel,
    stadiumLevel: club.stadiumLevel,
    lines: [],
  };
  let cash = club.balanceCents;
  let hired = 0;
  let upgraded = 0;
  for (const role of ["physio", "headCoach", "scout"] as const) {
    if (rng() > 0.5) continue;
    const tier = STAFF.find((m) => m.id === staff[role]?.id)?.tier ?? 0;
    // Boş görev kasanın %8'ine kadar, dolu görevi yükseltmek dört katı kasa varken.
    const best = STAFF.filter(
      (m) => m.role === role && m.tier > tier && m.hireCostCents <= cash * (tier === 0 ? 0.08 : 0.25),
    ).sort((a, b) => b.tier - a.tier)[0];
    if (!best) continue;
    staff[role] = { id: best.id };
    cash -= best.hireCostCents;
    plan.lines.push({ kind: "staff", costCents: best.hireCostCents, note: best.name });
    hired++;
  }
  for (const field of ["trainingLevel", "stadiumLevel"] as const) {
    const level = plan[field];
    const cost = upgradeCostCents(level);
    if (cost === null || cash < cost * 3 || rng() > 0.3) continue;
    plan[field] = level + 1;
    cash -= cost;
    plan.lines.push({ kind: "facility", costCents: cost, note: `${FACILITY_NAME[field]}, Seviye ${level + 1}` });
    upgraded++;
  }
  if (plan.lines.length === 0) return { hired: 0, upgraded: 0 };
  plan.staffJson = JSON.stringify(staff);
  s.draft.investments.push(plan);
  club.balanceCents = cash;
  return { hired, upgraded };
}

function writeSheet(s: LeagueState, club: Club, trait: AiTrait, rng: () => number) {
  const fixture = s.next.get(club.id);
  const plan = fixture
    ? planForFixture({ clubId: club.id, fixture, squadOf: (id) => squadOf(s, id), now: s.now })
    : chooseGamePlan({ squad: squadOf(s, club.id), trait, rng, now: s.now });
  s.draft.sheets.push({
    id: club.id,
    formation: plan.formation,
    ...plan.dials,
    lineupJson: JSON.stringify(plan.lineup),
    // Yazılı değişiklik yok: motorun kendi kulübesi maçı izleyerek karar verir.
    subPlanJson: "[]",
  });
}

// ─── Yazma ────────────────────────────────────────────────────

/** Ayrılıklar imzalardan önce yazılır: havuz ve kadrolar doğru kalsın. */
async function flushDepartures(s: LeagueState) {
  await letGo(s.league.id, s.draft.departures, s.now);
  s.draft.departures = [];
}

async function flush(s: LeagueState) {
  const { draft, now } = s;
  const league = sql`${s.league.id}::uuid`;
  const at = sql`${now.toISOString()}::timestamptz`;
  await flushDepartures(s);

  if (draft.answers.length > 0) {
    await execRows(
      db,
      sql`UPDATE transfer_offers SET status = v.status, amount_cents = v.amount, counter_cents = v.counter,
          message = v.message, expires_at = v.expires_at, responded_at = v.responded_at
        FROM ${recordset(draft.answers, {
          id: "uuid",
          was: "offer_status",
          status: "offer_status",
          amount: "bigint",
          counter: "bigint",
          message: "text",
          expires_at: "timestamptz",
          responded_at: "timestamptz",
        })}
        WHERE transfer_offers.id = v.id AND transfer_offers.status = v.was`,
    );
  }
  if (draft.listings.length > 0) {
    // Oyuncu hâlâ kulübünde ve boştaysa listeye girer; ilan ve durum tek ifadede.
    await execRows(
      db,
      sql`WITH want AS MATERIALIZED (SELECT * FROM ${recordset(draft.listings, {
          player_id: "uuid",
          club_id: "uuid",
          price: "bigint",
          expires_at: "timestamptz",
          bids_close_at: "timestamptz",
        })}),
        mark AS (
          UPDATE players SET status = 'listed', training_focus = NULL FROM want
          WHERE players.id = want.player_id AND players.club_id = want.club_id AND players.status = 'active'
          RETURNING players.id
        )
        INSERT INTO transfer_listings (league_id, player_id, seller_club_id, is_bot_market, price_cents,
          original_price_cents, listed_at, last_decay_at, expires_at, bids_close_at)
        SELECT ${league}, want.player_id, want.club_id, false, want.price, want.price, ${at}, ${at},
          want.expires_at, want.bids_close_at
        FROM want JOIN mark ON mark.id = want.player_id
        ON CONFLICT DO NOTHING`,
    );
  }
  if (draft.raisedBids.length > 0) {
    await execRows(
      db,
      sql`UPDATE transfer_bids SET amount_cents = v.amount, created_at = ${at}
        FROM ${recordset(draft.raisedBids, { id: "uuid", amount: "bigint" })}
        WHERE transfer_bids.id = v.id AND transfer_bids.status = 'active' AND transfer_bids.amount_cents < v.amount`,
    );
  }
  if (draft.newBids.length > 0) {
    await execRows(
      db,
      sql`INSERT INTO transfer_bids (league_id, listing_id, bidder_club_id, amount_cents, created_at)
        SELECT ${league}, v.listing_id, v.club_id, v.amount, ${at}
        FROM ${recordset(draft.newBids, { listing_id: "uuid", club_id: "uuid", amount: "bigint" })}
        JOIN transfer_listings l ON l.id = v.listing_id AND l.status = 'active'
        ON CONFLICT DO NOTHING`,
    );
  }
  if (draft.newOffers.length > 0) {
    await db.insert(transferOffers).values(draft.newOffers).onConflictDoNothing();
  }
  if (draft.rest.length > 0) {
    await db
      .update(players)
      .set({ status: "active", trainingFocus: null })
      .where(and(inArray(players.id, draft.rest), eq(players.status, "training")));
  }
  await updateRows(
    db,
    players,
    draft.train.map((t) => ({ ...t, status: "training" as const })),
    ["trainingFocus", "status"],
    sql`${players.status} = 'active'`,
  );
  await updateRows(
    db,
    clubs,
    draft.sponsors,
    ["activeSponsorJson"],
    sql`${clubs.activeSponsorJson} IS NULL`,
  );
  await withRetry(() => investForClubs(db, s.league.id, draft.investments));
  await withRetry(() =>
    updateRows(
      db,
      clubs,
      draft.sheets,
      [
        "formation",
        "mentality",
        "pressing",
        "tempo",
        "defLine",
        "passingStyle",
        "width",
        "aggression",
        "lineupJson",
        "subPlanJson",
      ],
      // Bu arada menajeri dönmüş kulübün taktiğine dokunulmaz.
      sql`${clubs.aiManaged} AND ${clubs.ownerUserId} IS NULL`,
    ),
  );
  await Promise.all(s.news.map((n) => pushTransfer(n)));
}

// ─── Giriş ────────────────────────────────────────────────────

export type AiTickResult = {
  clubsManaged: number;
  listed: number;
  bidsPlaced: number;
  signed: number;
  bought: number;
  offersSent: number;
  offersHandled: number;
  emergency: number;
  emergencySales: number;
  released: number;
  trained: number;
  hired: number;
  upgraded: number;
  sponsored: number;
};

/** Günün başı: gün verilmediyse bugün bir kez çalışan kulüp yeniden çalışmaz. */
const startOfDay = (now: Date) => new Date(Math.floor(now.getTime() / DAY) * DAY);

async function runLeague(
  leagueId: string,
  opts: { force?: boolean; tick?: Tick },
  total: AiTickResult,
): Promise<void> {
  const now = opts.tick?.at ?? new Date();
  const before = opts.tick?.due ?? startOfDay(now);
  const claimed = await db
    .update(clubs)
    .set({ aiLastRunAt: now })
    .where(
      and(
        eq(clubs.leagueId, leagueId),
        eq(clubs.aiManaged, true),
        opts.force
          ? undefined
          : or(sql`${clubs.aiLastRunAt} IS NULL`, lt(clubs.aiLastRunAt, before)),
      ),
    )
    .returning();
  if (claimed.length === 0) return;
  const s = await loadState(leagueId, now);
  if (!s) return;

  const stamp = `${s.league.seasonNumber}:${s.league.weekNumber}:${Math.floor(now.getTime() / DAY)}`;
  const desk = claimed
    .map((c) => ({
      club: s.clubs.get(c.id)!,
      trait: traitForClub(c.id),
      rng: dailyRng(c.id, stamp),
      // Pazarda ilk seçim hakkı her gün başkasının.
      turn: dailyRng(c.id, `turn:${stamp}`)(),
    }))
    .sort((a, b) => a.turn - b.turn);
  // Menajeri birkaç gün girmeyen kulübe yalnız bakılır: kadrosuna, parasına ve
  // taktiğine dokunulmaz, gelen teklifler onu bekler.
  const bots = desk.filter((d) => !d.club.ownerUserId);

  for (const { club } of desk) total.emergency += await emergencyCover(s, club);
  for (const { club } of bots) {
    total.offersHandled += await respondToOffers(s, club);
    total.emergencySales += emergencySales(s, club);
  }
  if (s.open) {
    for (const d of bots) {
      await answerCounters(s, d.club, d.trait);
      total.listed += listSurplus(s, d.club, d.trait, d.rng);
      total.listed += listQualitySurplus(s, d.club, d.trait, d.rng);
      total.released += releaseSurplus(s, d.club, d.trait);
    }
    await flushDepartures(s);
    for (const d of bots) {
      total.bidsPlaced += bidOnAuctions(s, d.club, d.trait, d.rng);
      total.signed += await signFreeAgents(s, d.club, d.trait);
      total.bought += await buyFromMarket(s, d.club, d.trait, d.rng);
      total.offersSent += sendOffers(s, d.club, d.trait, d.rng);
    }
  }
  for (const d of bots) {
    total.trained += trainYouth(s, d.club);
    total.sponsored += signSponsor(s, d.club);
    const bought = invest(s, d.club, d.rng);
    total.hired += bought.hired;
    total.upgraded += bought.upgraded;
  }
  for (const d of bots) writeSheet(s, d.club, d.trait, d.rng);
  await flush(s);
  total.clubsManaged += desk.length;
}

/**
 * Menajeri olmayan bütün kulüpleri yönetir. `force` günde bir kez kuralını atlar
 * (testler), `tick` oyun gününü söyler (lib/jobs/tick.ts).
 */
export async function runAiManagers(
  opts: { leagueId?: string; force?: boolean; tick?: Tick } = {},
): Promise<AiTickResult> {
  await syncInactiveManagers(opts.leagueId ? { leagueId: opts.leagueId } : {});
  const total: AiTickResult = {
    clubsManaged: 0,
    listed: 0,
    bidsPlaced: 0,
    signed: 0,
    bought: 0,
    offersSent: 0,
    offersHandled: 0,
    emergency: 0,
    emergencySales: 0,
    released: 0,
    trained: 0,
    hired: 0,
    upgraded: 0,
    sponsored: 0,
  };
  const ids = opts.leagueId
    ? [opts.leagueId]
    : (await db.select({ id: leagues.id }).from(leagues)).map((l) => l.id);
  for (const id of ids) await runLeague(id, opts, total);

  // Cevapsız kalan karşı teklif de ölür.
  await db
    .update(transferOffers)
    .set({ status: "expired" })
    .where(
      and(
        inArray(transferOffers.status, ["pending", "countered"]),
        lt(transferOffers.expiresAt, opts.tick?.at ?? new Date()),
        opts.leagueId ? eq(transferOffers.leagueId, opts.leagueId) : undefined,
      ),
    );
  return total;
}

/**
 * Bot kulübe gelen teklifi beklemeden cevaplar: menajer rakamı yazdığı an masada
 * karşılığını görür. İnsan kulübünde bir şey yapmaz.
 */
export async function answerNow(leagueId: string, clubId: string): Promise<void> {
  const s = await loadState(leagueId, new Date());
  const club = s?.clubs.get(clubId);
  if (!s || !club || isHuman(club)) return;
  await respondToOffers(s, club);
  // Teklifi yapan ekrandadır, cevabı orada görür.
  s.news = [];
  await flush(s);
}
