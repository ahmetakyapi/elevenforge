"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireLeagueContext } from "@/lib/session";
import { db } from "@/lib/db";
import { sendScout } from "@/lib/jobs/scout";
import { pushTransfer } from "@/lib/push-dispatch";
import { clubs, players, transferListings } from "@/lib/schema";
import { closeListings, completeDeal } from "@/lib/transfer-deal";
import {
  bandError,
  listingBand,
  LISTING_TTL_MS,
  MOST_LISTINGS,
  saleRefusal,
} from "@/lib/transfer-rules";
import { transferWindow, windowClosedError } from "@/lib/transfer-window";
import { euroM } from "@/lib/utils";
import { euroAmountSchema, uuidSchema, validate, type ActionFailure } from "@/lib/validation";
import type { Position } from "@/types";

/*
  Almak, listeye koymak ve teklif vermek transfer dönemini bekler. Geri çekmek
  beklemez: kapalı dönem, istemediğin bir anlaşmada tutsak kalmak değildir.
*/

const refuse = (error: string): ActionFailure => ({ ok: false, error });

export async function buyListing(listingId: string) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const id = validate(uuidSchema, listingId);
  if (!id.ok) return id;

  const [row] = await db
    .select({
      listing: transferListings,
      holder: players.clubId,
      sellerOwner: clubs.ownerUserId,
    })
    .from(transferListings)
    .innerJoin(players, eq(players.id, transferListings.playerId))
    .leftJoin(clubs, eq(clubs.id, transferListings.sellerClubId))
    .where(eq(transferListings.id, id.data))
    .limit(1);
  if (!row || row.listing.status !== "active") return refuse("Oyuncu listede değil.");
  const { listing } = row;
  if (listing.leagueId !== ctx.league.id) return refuse("Bu ilan başka bir ligde.");
  if (listing.sellerClubId === ctx.club.id) return refuse("Kendi oyuncunu alamazsın.");
  if (row.holder === ctx.club.id) return refuse("Bu oyuncu zaten sende.");
  if (listing.bidsCloseAt !== null) {
    return refuse("Bu oyuncu açık artırmada. Satın almak için teklif ver.");
  }

  const deal = await completeDeal({
    leagueId: ctx.league.id,
    playerId: listing.playerId,
    sellerClubId: listing.sellerClubId,
    buyerClubId: ctx.club.id,
    listingId: listing.id,
    feed: `${ctx.club.name}, {oyuncu} transferini bitirdi ({bedel}).`,
  });
  if (!deal.ok) {
    if (deal.reason === "unpaid") return refuse("Bütçe yetersiz.");
    if (deal.reason === "stale") return refuse("Bu oyuncu az önce başkası tarafından alındı.");
    await closeListings(db, sql`transfer_listings.id = ${listing.id}::uuid`, "expired");
    return refuse("Bu oyuncu artık satıcının kadrosunda değil, ilan iptal edildi.");
  }
  await pushTransfer({
    userId: row.sellerOwner,
    title: "Oyuncun Satıldı",
    body: `${deal.playerName}, ${euroM(deal.priceCents)} bedelle ${ctx.club.name} kulübüne gitti.`,
  });

  revalidatePath("/transfer");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const, playerName: deal.playerName };
}

const listInputSchema = z.object({
  playerId: uuidSchema,
  priceEur: euroAmountSchema,
});

export async function listPlayer(input: { playerId: string; priceEur: number }) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const parsed = validate(listInputSchema, input);
  if (!parsed.ok) return parsed;

  const refused = await db.transaction(async (tx) => {
    // Kulüp satırı kilitli: aynı anda basılan iki düğme sınırları birlikte geçemez.
    await tx
      .select({ id: clubs.id })
      .from(clubs)
      .where(eq(clubs.id, ctx.club.id))
      .for("update");
    const squad = await tx.select().from(players).where(eq(players.clubId, ctx.club.id));
    const onSale = await tx
      .select({ playerId: transferListings.playerId })
      .from(transferListings)
      .where(
        and(eq(transferListings.sellerClubId, ctx.club.id), eq(transferListings.status, "active")),
      );

    const player = squad.find((p) => p.id === parsed.data.playerId);
    if (!player) return "Oyuncu sende değil.";
    const promised = new Set(onSale.map((l) => l.playerId));
    if (promised.has(player.id)) return "Bu oyuncu zaten transfer listesinde.";
    if (promised.size >= MOST_LISTINGS) {
      return `Aynı anda en fazla ${MOST_LISTINGS} oyuncu satışta olabilir.`;
    }
    const held = saleRefusal(squad, player.id, "own", promised);
    if (held) return held;

    const allowed = listingBand(Number(player.marketValueCents));
    const priceCents = Math.round(parsed.data.priceEur * 100);
    if (priceCents < allowed.min || priceCents > allowed.max) {
      return bandError(allowed, "Fiyat");
    }

    const now = new Date();
    await tx.insert(transferListings).values({
      leagueId: ctx.league.id,
      playerId: player.id,
      sellerClubId: ctx.club.id,
      isBotMarket: false,
      priceCents,
      originalPriceCents: priceCents,
      listedAt: now,
      lastDecayAt: now,
      expiresAt: new Date(now.getTime() + LISTING_TTL_MS),
    });
    await tx.update(players).set({ status: "listed" }).where(eq(players.id, player.id));
    return null;
  });
  if (refused) return refuse(refused);

  revalidatePath("/transfer");
  revalidatePath("/squad");
  return { ok: true as const };
}

export async function removeListing(listingId: string) {
  const ctx = await requireLeagueContext();
  const id = validate(uuidSchema, listingId);
  if (!id.ok) return id;
  const closed = await closeListings(
    db,
    sql`transfer_listings.id = ${id.data}::uuid AND transfer_listings.seller_club_id = ${ctx.club.id}::uuid`,
    "withdrawn",
  );
  if (closed.listings === 0) return refuse("Bu ilan artık aktif değil.");
  revalidatePath("/transfer");
  revalidatePath("/squad");
  return { ok: true as const };
}

const scoutInputSchema = z.object({
  targetNationality: z.string().trim().min(1).max(40),
  targetPosition: z.enum(["GK", "DEF", "MID", "FWD", "ANY"]),
  ageMin: z.number().int().min(15).max(45),
  ageMax: z.number().int().min(15).max(45),
});

export async function sendScoutAction(input: {
  targetNationality: string;
  targetPosition: Position | "ANY";
  ageMin: number;
  ageMax: number;
}) {
  const ctx = await requireLeagueContext();
  const parsed = validate(scoutInputSchema, input);
  if (!parsed.ok) return parsed;
  if (parsed.data.ageMin > parsed.data.ageMax) return refuse("Yaş aralığı geçersiz.");

  const sent = await sendScout({
    leagueId: ctx.league.id,
    clubId: ctx.club.id,
    ...parsed.data,
  });
  if (sent.ok) revalidatePath("/transfer");
  return sent;
}
