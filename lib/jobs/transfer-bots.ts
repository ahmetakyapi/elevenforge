/**
 * Pazarın nabzı, lig lig: eskiyen değerleri eğriye oturtur, fiyatı düşen ilanda
 * bekleyen otomatik alımları tamamlar, boşalan rafı doldurur.
 *
 * Botların oyuncu alması burada değildir: o bir karardır, lib/ai/manager.ts
 * verir.
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Exec } from "@/lib/db-batch";
import {
  MARKET_TARGET_LISTINGS,
  MAX_FREE_AGENT_SHARE,
  MAX_NEW_PER_TICK,
  marketAge,
  marketTier,
  seasonProgress,
} from "@/lib/market-quality";
import { freshName, generatePlayer } from "@/lib/player-gen";
import { pushTransfer } from "@/lib/push-dispatch";
import { clubs, leagues, players, transferListings, type League } from "@/lib/schema";
import { completeDeal } from "@/lib/transfer-deal";
import { transferWindow } from "@/lib/transfer-window";
import { euroM } from "@/lib/utils";
import type { Position } from "@/types";
import { repriceDriftedPlayers } from "./reprice";

/** Bu reytingden sonrası satılmasa da stoktur, artık değil. */
const RELIST_FROM = 72;
/** Yenilenen rafın en çok bu kadarı eldeki iyi serbest oyunculardan gelir. */
const MAX_KNOWN_SHARE = 0.7;
const LISTING_HOURS = 30;
const POSITIONS: readonly Position[] = ["GK", "DEF", "MID", "FWD"];

export async function runTransferBots(
  opts: { leagueId?: string; now?: Date } = {},
): Promise<{ purchased: number; created: number; repriced: number }> {
  const now = opts.now ?? new Date();
  const out = { purchased: 0, created: 0, repriced: 0 };
  const rows = await db
    .select()
    .from(leagues)
    .where(opts.leagueId ? eq(leagues.id, opts.leagueId) : undefined);
  for (const league of rows) {
    // Değerler dönem kapalıyken de güncellenir: kadro ekranı yıl boyu gösterir.
    out.repriced += await repriceDriftedPlayers(league.id);
    if (!transferWindow(league).open) continue;
    out.purchased += await settleAutoBuys(league.id, now);
    out.created += await restockShelf(db, league, now);
  }
  return out;
}

function readCeilings(raw: string): Array<{ clubId: string; maxCents: number }> {
  try {
    const list = JSON.parse(raw) as Array<{ clubId: string; maxCents: number }>;
    return Array.isArray(list)
      ? list.filter((b) => typeof b?.clubId === "string" && Number.isFinite(b.maxCents))
      : [];
  } catch {
    return [];
  }
}

/**
 * Fiyatı bekleyen kulübün sınırına inen ilanları sonuçlandırır. En yüksek sınırı
 * koyan önce denenir; parası kalmamışsa sıradaki kulüp alır. Açık artırma burada
 * satılmaz: onu teklifler belirler.
 */
async function settleAutoBuys(leagueId: string, now: Date): Promise<number> {
  const watched = await db
    .select()
    .from(transferListings)
    .where(
      and(
        eq(transferListings.leagueId, leagueId),
        eq(transferListings.status, "active"),
        sql`${transferListings.bidsCloseAt} IS NULL AND ${transferListings.autoBidsJson} NOT IN ('', '[]')`,
      ),
    );
  const ready = watched.flatMap((listing) => {
    const buyers = readCeilings(listing.autoBidsJson)
      .filter((b) => b.maxCents >= Number(listing.priceCents) && b.clubId !== listing.sellerClubId)
      .sort((a, b) => b.maxCents - a.maxCents);
    return buyers.length > 0 ? [{ listing, buyers }] : [];
  });
  if (ready.length === 0) return 0;

  const clubById = new Map(
    (
      await db
        .select({ id: clubs.id, name: clubs.name, owner: clubs.ownerUserId })
        .from(clubs)
        .where(eq(clubs.leagueId, leagueId))
    ).map((c) => [c.id, c]),
  );
  let bought = 0;
  for (const { listing, buyers } of ready) {
    for (const { clubId } of buyers) {
      const buyer = clubById.get(clubId);
      if (!buyer) continue;
      const deal = await completeDeal({
        leagueId,
        playerId: listing.playerId,
        sellerClubId: listing.sellerClubId,
        buyerClubId: buyer.id,
        listingId: listing.id,
        feed: `${buyer.name}, {oyuncu} transferini bitirdi ({bedel}).`,
        now,
      });
      if (!deal.ok && deal.reason === "unpaid") continue;
      if (!deal.ok) break;
      bought++;
      const fee = euroM(deal.priceCents);
      await Promise.all([
        pushTransfer({
          userId: buyer.owner,
          title: "Otomatik Alım Tamamlandı",
          body: `${deal.playerName} ${fee} bedelle kadronda.`,
        }),
        pushTransfer({
          userId: clubById.get(listing.sellerClubId ?? "")?.owner,
          title: "Oyuncun Satıldı",
          body: `${deal.playerName}, ${fee} bedelle ${buyer.name} kulübüne gitti.`,
        }),
      ]);
      break;
    }
  }
  return bought;
}

function shuffled<T>(list: T[]): T[] {
  return list
    .map((item) => ({ item, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/**
 * Rafı hedef sayıya tamamlar.
 *
 * Önce boştaki iyi oyuncular, sınırsız: ilanı satılmadan biten bir yıldız havuzda
 * beklerken yerini yeni bir yabancı alıyordu. Kalan boşluğun en çok yarısını
 * öteki boştakiler doldurur, gerisi yeni isimdir. Yeni gelenin seviyesi sezon
 * ilerledikçe yükselir (lib/market-quality.ts), para biriktirmenin bir anlamı
 * olsun diye.
 */
export async function restockShelf(
  exec: Exec,
  league: League,
  now: Date,
  mostNew = MAX_NEW_PER_TICK,
): Promise<number> {
  const [listed, squadRows] = await Promise.all([
    exec
      .select({ playerId: transferListings.playerId, seller: transferListings.sellerClubId })
      .from(transferListings)
      .where(and(eq(transferListings.leagueId, league.id), eq(transferListings.status, "active"))),
    exec
      .select({
        id: players.id,
        name: players.name,
        clubId: players.clubId,
        position: players.position,
        overall: players.overall,
        value: players.marketValueCents,
      })
      .from(players)
      .where(eq(players.leagueId, league.id)),
  ]);
  const gap = MARKET_TARGET_LISTINGS - listed.filter((l) => !l.seller).length;
  if (gap <= 0) return 0;

  const onShelf = new Set(listed.map((l) => l.playerId));
  const free = shuffled(squadRows.filter((p) => !p.clubId && !onShelf.has(p.id)));
  // İyi serbest oyuncu öncelikli, ama raf yalnız tanıdık isimlerle dolmaz.
  const strong = free
    .filter((p) => p.overall >= RELIST_FROM)
    .slice(0, Math.ceil(gap * MAX_KNOWN_SHARE));
  const others = free
    .filter((p) => p.overall < RELIST_FROM)
    .slice(0, Math.ceil((gap - strong.length) * MAX_FREE_AGENT_SHARE));
  const stock = [...strong, ...others].map((p) => ({ id: p.id, value: Number(p.value) }));

  // Raf hangi mevkide zayıfsa yeni gelen oradan olur: pazarda her zaman bir
  // kaleci ve bir forvet bulunsun.
  const count = new Map<Position, number>(POSITIONS.map((pos) => [pos, 0]));
  const chosen = new Set(stock.map((p) => p.id));
  for (const p of squadRows) {
    if (onShelf.has(p.id) || chosen.has(p.id)) {
      count.set(p.position, (count.get(p.position) ?? 0) + 1);
    }
  }
  const taken = new Set(squadRows.map((p) => p.name));
  const fresh = Array.from({ length: Math.min(mostNew, gap - stock.length) }, () => {
    const { name, nat } = freshName(taken);
    const position = [...POSITIONS].sort((x, y) => count.get(x)! - count.get(y)!)[0];
    count.set(position, count.get(position)! + 1);
    return generatePlayer({
      name,
      nationality: nat,
      position,
      age: marketAge(),
      quality: marketTier(seasonProgress(league)),
    });
  });
  if (fresh.length > 0) {
    const born = await exec
      .insert(players)
      .values(
        fresh.map(({ secondaryRoles, ...p }) => ({
          ...p,
          leagueId: league.id,
          clubId: null,
          secondaryRoles: JSON.stringify(secondaryRoles),
        })),
      )
      .returning();
    stock.push(...born.map((p) => ({ id: p.id, value: Number(p.marketValueCents) })));
  }
  if (stock.length === 0) return 0;

  const placed = await exec
    .insert(transferListings)
    .values(
      stock.map(({ id, value }) => {
        const priceCents = Math.round(value * (0.95 + Math.random() * 0.35));
        return {
          leagueId: league.id,
          playerId: id,
          sellerClubId: null,
          isBotMarket: true,
          priceCents,
          originalPriceCents: priceCents,
          listedAt: now,
          lastDecayAt: now,
          expiresAt: new Date(now.getTime() + LISTING_HOURS * 3600 * 1000),
        };
      }),
    )
    // Aynı oyuncu bu arada raftaysa ikinci ilan açılmaz.
    .onConflictDoNothing()
    .returning();
  return placed.length;
}
