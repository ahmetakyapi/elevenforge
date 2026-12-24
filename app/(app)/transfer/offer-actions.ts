"use server";

import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { answerNow } from "@/lib/ai/manager";
import { db } from "@/lib/db";
import { pushTransfer } from "@/lib/push-dispatch";
import { clubs, players, transferListings, transferOffers } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { settleOffer, type DealFailure } from "@/lib/transfer-deal";
import {
  bandError,
  MOST_OFFERS,
  OFFER_TTL_MS,
  offerBand,
  saleRefusal,
} from "@/lib/transfer-rules";
import { transferWindow, windowClosedError } from "@/lib/transfer-window";
import { euroM } from "@/lib/utils";
import { euroAmountSchema, uuidSchema, validate, type ActionFailure } from "@/lib/validation";

const refuse = (error: string): ActionFailure => ({ ok: false, error });

/**
 * Satışta olmayan bir oyuncu için kulübüne teklif götürür.
 *
 * Bot kulüp hemen, insan kulüp kendi eliyle cevap verir. Para burada
 * alınmaz, teklif kabul edilince alınır: bekleyen teklif parayı bağlasaydı bir
 * rakip hiç satmayacağın oyuncu için kasanı üç gün kilitleyebilirdi.
 */
export async function sendTransferOffer(input: { playerId: string; amountEur: number }) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const parsed = validate(
    z.object({ playerId: uuidSchema, amountEur: euroAmountSchema }),
    input,
  );
  if (!parsed.ok) return parsed;

  const [target] = await db
    .select({ player: players, holder: clubs, auction: transferListings.bidsCloseAt, listed: transferListings.id })
    .from(players)
    .leftJoin(clubs, eq(clubs.id, players.clubId))
    .leftJoin(
      transferListings,
      and(eq(transferListings.playerId, players.id), eq(transferListings.status, "active")),
    )
    .where(and(eq(players.id, parsed.data.playerId), eq(players.leagueId, ctx.league.id)))
    .limit(1);
  if (!target) return refuse("Bu oyuncu ligimizde değil.");
  const { player, holder } = target;
  if (!holder) {
    return refuse("Bu oyuncu serbest. Serbest Oyuncular sayfasından imzalayabilirsin.");
  }
  if (holder.id === ctx.club.id) return refuse("Kendi oyuncun için teklif veremezsin.");
  // Satıştaysa fiyatı üstünde yazar, sorulacak bir şey yoktur.
  if (target.listed) {
    return refuse(
      target.auction
        ? "Bu oyuncu açık artırmada. Transfer sayfasından teklif ver."
        : "Bu oyuncu satışta. Transfer sayfasından satın alabilirsin.",
    );
  }

  const amountCents = Math.round(parsed.data.amountEur * 100);
  const allowed = offerBand(Number(player.marketValueCents), holder.ownerUserId !== null);
  if (amountCents < allowed.min || amountCents > allowed.max) {
    return refuse(bandError(allowed, "Teklif"));
  }
  // Ödeme günü yeniden bakılır; burada yalnız boş yere beklemeyi önler.
  if (ctx.club.balanceCents < amountCents) return refuse("Bütçen bu teklifi karşılamıyor.");

  const waiting = await db
    .select({ id: transferOffers.id })
    .from(transferOffers)
    .where(and(eq(transferOffers.fromClubId, ctx.club.id), eq(transferOffers.status, "pending")));
  if (waiting.length >= MOST_OFFERS) {
    return refuse(`Aynı anda en fazla ${MOST_OFFERS} açık teklifin olabilir.`);
  }

  // Aynı oyuncuya ikinci bekleyen teklifi veritabanındaki tekil dizin engeller.
  const sent = await db
    .insert(transferOffers)
    .values({
      leagueId: ctx.league.id,
      playerId: player.id,
      fromClubId: ctx.club.id,
      toClubId: holder.id,
      amountCents,
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
    })
    .onConflictDoNothing()
    .returning();
  if (sent.length === 0) return refuse("Bu oyuncu için zaten bekleyen bir teklifin var.");
  await pushTransfer({
    userId: holder.ownerUserId,
    title: "Transfer Teklifi Geldi",
    body: `${ctx.club.name}, ${player.name} için ${euroM(amountCents)} öneriyor.`,
  });
  return { ok: true as const, answer: await hearBack(sent[0].id, holder) };
}

/** Bot kulüp beklemeden cevaplar; insan kulübünde teklif masada kalır. */
async function hearBack(offerId: string, holder: { id: string; leagueId: string; ownerUserId: string | null }) {
  if (holder.ownerUserId === null) await answerNow(holder.leagueId, holder.id);
  const [now] = await db
    .select({
      status: transferOffers.status,
      message: transferOffers.message,
      counterCents: transferOffers.counterCents,
    })
    .from(transferOffers)
    .where(eq(transferOffers.id, offerId));
  revalidatePath("/transfer");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return now ?? null;
}

/** Karşı teklife kendi rakamınla cevap verirsin: teklif yeniden satıcının masasına gider. */
export async function reviseTransferOffer(input: { offerId: string; amountEur: number }) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const parsed = validate(z.object({ offerId: uuidSchema, amountEur: euroAmountSchema }), input);
  if (!parsed.ok) return parsed;
  const deal = await loadOffer(parsed.data.offerId);
  if (!deal || deal.offer.fromClubId !== ctx.club.id) return refuse("Teklif bulunamadı.");
  const { offer, player, seller: holder } = deal;
  const amountCents = Math.round(parsed.data.amountEur * 100);
  if (amountCents <= Number(offer.amountCents)) {
    return refuse(`Yeni teklifin ${euroM(Number(offer.amountCents))} üstünde olmalı.`);
  }
  const allowed = offerBand(Number(player.marketValueCents), holder.ownerUserId !== null);
  if (amountCents > allowed.max) return refuse(bandError(allowed, "Teklif"));
  if (ctx.club.balanceCents < amountCents) return refuse("Bütçen bu teklifi karşılamıyor.");
  const sent = await db
    .update(transferOffers)
    .set({
      status: "pending",
      amountCents,
      counterCents: null,
      message: null,
      respondedAt: null,
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
    })
    .where(and(eq(transferOffers.id, offer.id), eq(transferOffers.status, "countered")))
    .returning();
  if (sent.length === 0) return refuse("Bekleyen bir karşı teklif yok.");
  await pushTransfer({
    userId: holder.ownerUserId,
    title: "Teklif Arttı",
    body: `${ctx.club.name}, ${player.name} için ${euroM(amountCents)} öneriyor.`,
  });
  return { ok: true as const, answer: await hearBack(offer.id, holder) };
}

/** Söylediğin karşı fiyatı geri alırsın; gelen teklif yeniden masandadır. */
export async function retractCounterOffer(input: { offerId: string }) {
  const ctx = await requireLeagueContext();
  const parsed = validate(z.object({ offerId: uuidSchema }), input);
  if (!parsed.ok) return parsed;
  const taken = await db
    .update(transferOffers)
    .set({ status: "pending", counterCents: null, message: null, respondedAt: null })
    .where(
      and(
        eq(transferOffers.id, parsed.data.offerId),
        eq(transferOffers.toClubId, ctx.club.id),
        eq(transferOffers.status, "countered"),
      ),
    )
    .returning();
  if (taken.length === 0) return refuse("Bu karşı teklif geri alınamaz.");
  revalidatePath("/transfer");
  return { ok: true as const };
}

/** Gönderdiğin teklifi, sonuçlanmadıysa geri çeker. */
export async function withdrawTransferOffer(input: { offerId: string }) {
  const ctx = await requireLeagueContext();
  const parsed = validate(z.object({ offerId: uuidSchema }), input);
  if (!parsed.ok) return parsed;
  const updated = await db
    .update(transferOffers)
    .set({ status: "withdrawn", respondedAt: new Date() })
    .where(
      and(
        eq(transferOffers.id, parsed.data.offerId),
        eq(transferOffers.fromClubId, ctx.club.id),
        inArray(transferOffers.status, ["pending", "countered"]),
      ),
    )
    .returning();
  if (updated.length === 0) return refuse("Bu teklif geri çekilemez.");
  revalidatePath("/transfer");
  return { ok: true as const };
}

const seller = alias(clubs, "seller");
const buyer = alias(clubs, "buyer");

/** Teklif, oyuncusu ve iki kulübüyle birlikte. */
async function loadOffer(offerId: string) {
  const [row] = await db
    .select({ offer: transferOffers, player: players, seller, buyer })
    .from(transferOffers)
    .innerJoin(players, eq(players.id, transferOffers.playerId))
    .innerJoin(seller, eq(seller.id, transferOffers.toClubId))
    .innerJoin(buyer, eq(buyer.id, transferOffers.fromClubId))
    .where(eq(transferOffers.id, offerId))
    .limit(1);
  return row;
}

type Deal = NonNullable<Awaited<ReturnType<typeof loadOffer>>>;

/** Anlaşılan bedelle transferi bitirir; olmuyorsa nedenini tarafın diliyle söyler. */
async function close(
  { offer, seller: from, buyer: to }: Deal,
  amountCents: number,
  whose: "own" | "theirs",
  why: Record<DealFailure["reason"], string>,
) {
  const squad = await db
    .select({ id: players.id, position: players.position })
    .from(players)
    .where(eq(players.clubId, from.id));
  const held = saleRefusal(squad, offer.playerId, whose);
  if (held) return refuse(held);

  const settled = await settleOffer(offer, amountCents, {
    sellerName: from.name,
    buyerName: to.name,
  });
  if (!settled.ok) return refuse(why[settled.reason]);
  await pushTransfer(
    whose === "own"
      ? {
          userId: to.ownerUserId,
          title: "Teklifin Kabul Edildi",
          body: `${settled.playerName}, ${euroM(amountCents)} bedelle kadronda.`,
        }
      : {
          userId: from.ownerUserId,
          title: "Karşı Teklifin Kabul Edildi",
          body: `${settled.playerName}, ${euroM(amountCents)} bedelle ${to.name} kulübüne gitti.`,
        },
  );
  revalidatePath("/transfer");
  revalidatePath("/squad");
  revalidatePath("/dashboard");
  return { ok: true as const, playerName: settled.playerName };
}

/** Oyuncularından biri için gelen teklife cevap verir. */
export async function respondToTransferOffer(input: {
  offerId: string;
  action: "accept" | "reject" | "counter";
  counterEur?: number;
}) {
  const ctx = await requireLeagueContext();
  const parsed = validate(
    z.object({
      offerId: uuidSchema,
      action: z.enum(["accept", "reject", "counter"]),
      counterEur: euroAmountSchema.optional(),
    }),
    input,
  );
  if (!parsed.ok) return parsed;

  const deal = await loadOffer(parsed.data.offerId);
  if (!deal) return refuse("Teklif bulunamadı.");
  const { offer, player, buyer: suitor } = deal;
  if (offer.toClubId !== ctx.club.id) return refuse("Bu teklif sana yapılmadı.");
  if (offer.status !== "pending") return refuse("Bu teklif artık geçerli değil.");

  const answer = (set: Partial<typeof transferOffers.$inferInsert>) =>
    db
      .update(transferOffers)
      .set({ message: null, respondedAt: new Date(), ...set })
      .where(and(eq(transferOffers.id, offer.id), eq(transferOffers.status, "pending")))
      .returning();

  // Hayır demek her zaman serbesttir. Fiyat söylemek ve satmak ticarettir,
  // transfer dönemini bekler.
  if (parsed.data.action === "reject") {
    const [said] = await answer({ status: "rejected" });
    if (!said) return refuse("Bu teklif artık geçerli değil.");
    await pushTransfer({
      userId: suitor.ownerUserId,
      title: "Teklifin Reddedildi",
      body: `${ctx.club.name}, ${player.name} için teklifini geri çevirdi.`,
    });
    revalidatePath("/transfer");
    return { ok: true as const };
  }

  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  if (offer.expiresAt.getTime() <= Date.now()) return refuse("Bu teklifin süresi doldu.");

  if (parsed.data.action === "counter") {
    const counterCents = Math.round((parsed.data.counterEur ?? 0) * 100);
    if (counterCents <= Number(offer.amountCents)) {
      return refuse("Karşı teklif, gelen tekliften yüksek olmalı.");
    }
    const { max } = offerBand(Number(player.marketValueCents), suitor.ownerUserId !== null);
    if (counterCents > max) {
      return refuse(`${player.name} için en fazla ${euroM(max)} isteyebilirsin.`);
    }
    const [said] = await answer({
      status: "countered",
      counterCents,
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
    });
    if (!said) return refuse("Bu teklif artık geçerli değil.");
    await pushTransfer({
      userId: suitor.ownerUserId,
      title: "Karşı Teklif Geldi",
      body: `${ctx.club.name}, ${player.name} için ${euroM(counterCents)} istiyor.`,
    });
    revalidatePath("/transfer");
    return { ok: true as const };
  }

  return close(deal, Number(offer.amountCents), "own", {
    stale: "Bu teklif artık geçerli değil.",
    unpaid: "Teklifi yapan kulübün kasasında artık bu para yok.",
    gone: "Bu oyuncu artık kadronda değil.",
  });
}

/**
 * Karşı teklifi kabul eder. Rakamı satan kulüp kendisi söyledi, bu yüzden
 * transfer hemen biter; satıcıdan ikinci bir onay istenmez.
 */
export async function acceptCounterOffer(input: { offerId: string }) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const parsed = validate(z.object({ offerId: uuidSchema }), input);
  if (!parsed.ok) return parsed;

  const deal = await loadOffer(parsed.data.offerId);
  if (!deal) return refuse("Teklif bulunamadı.");
  const { offer } = deal;
  if (offer.fromClubId !== ctx.club.id) return refuse("Bu teklif senin değil.");
  if (offer.status !== "countered" || offer.counterCents === null) {
    return refuse("Bekleyen bir karşı teklif yok.");
  }
  if (offer.expiresAt.getTime() <= Date.now()) return refuse("Bu karşı teklifin süresi doldu.");
  return close(deal, Number(offer.counterCents), "theirs", {
    stale: "Bu teklif artık geçerli değil.",
    unpaid: "Bütçen bu rakamı karşılamıyor.",
    gone: "Bu oyuncu artık o kulüpte değil.",
  });
}
