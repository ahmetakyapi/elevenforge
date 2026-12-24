"use server";

/**
 * Açık artırmaya teklif verme, yükseltme ve çekme.
 *
 * Burada para alınmaz. Teklif bir satırdır; para bir kez, artırma kapanınca el
 * değiştirir (lib/jobs/bids.ts). Bütçe kontrolü bu yüzden öğüttür: teklifini
 * verip parasını başka yere harcayan kulüp, sırasını bir sonraki teklife bırakır.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { pushTransfer } from "@/lib/push-dispatch";
import { clubs, players, transferBids, transferListings } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { LEADER_LOCK_MS, listingBand, nextBid, openingBid } from "@/lib/transfer-rules";
import { transferWindow, windowClosedError } from "@/lib/transfer-window";
import { euroM } from "@/lib/utils";
import { euroAmountSchema, uuidSchema, validate, type ActionFailure } from "@/lib/validation";

const refuse = (error: string): ActionFailure => ({ ok: false, error });

const amount = (bid: { amountCents: number }) => Number(bid.amountCents);

export async function placeBid(input: { listingId: string; amountEur: number }) {
  const ctx = await requireLeagueContext();
  const market = transferWindow(ctx.league);
  if (!market.open) return windowClosedError(market);
  const parsed = validate(z.object({ listingId: uuidSchema, amountEur: euroAmountSchema }), input);
  if (!parsed.ok) return parsed;
  const amountCents = Math.round(parsed.data.amountEur * 100);

  const [row] = await db
    .select({ listing: transferListings, value: players.marketValueCents, name: players.name })
    .from(transferListings)
    .innerJoin(players, eq(players.id, transferListings.playerId))
    .where(
      and(
        eq(transferListings.id, parsed.data.listingId),
        eq(transferListings.leagueId, ctx.league.id),
        eq(transferListings.status, "active"),
      ),
    );
  if (!row) return refuse("Bu ilan artık aktif değil.");
  const { listing } = row;
  if (listing.bidsCloseAt === null) {
    return refuse("Bu ilan sabit fiyatlı. Doğrudan satın alabilirsin.");
  }
  if (listing.bidsCloseAt.getTime() <= Date.now()) return refuse("Teklif süresi doldu.");
  if (listing.sellerClubId === ctx.club.id) return refuse("Kendi oyuncuna teklif veremezsin.");
  if (amountCents < openingBid(Number(listing.priceCents))) {
    return refuse(
      `Açılış fiyatı ${euroM(Number(listing.priceCents))}. Altında teklif veremezsin.`,
    );
  }
  // İlanı sınırlayan aralık teklifi de sınırlar: ödeyemeyeceği bir rakamla
  // rakibinin önünü kesip sonra vazgeçmek kimseye açık olmasın.
  const ceiling = listingBand(Number(row.value)).max;
  if (amountCents > ceiling) {
    return refuse(`Bu oyuncu için en fazla ${euroM(ceiling)} teklif verebilirsin.`);
  }
  if (ctx.club.balanceCents < amountCents) return refuse("Bütçen bu teklifi karşılamıyor.");

  const bids = await db
    .select()
    .from(transferBids)
    .where(
      and(
        eq(transferBids.listingId, listing.id),
        inArray(transferBids.status, ["active", "withdrawn"]),
      ),
    )
    .orderBy(desc(transferBids.amountCents));
  const top = bids.find((b) => b.status === "active");
  // Tavana ulaşan artırmada aynı rakam da kabul edilir: önce veren öndedir,
  // ikinci teklif sırada bekler. Yoksa tavanı ilk yazan herkesi dışarıda bırakıyordu.
  const joinsAtCeiling =
    top && amount(top) >= ceiling && amountCents === ceiling && top.bidderClubId !== ctx.club.id;
  const least = top ? Math.min(ceiling, nextBid(amount(top))) : 0;
  if (top && amountCents < least && !joinsAtCeiling) {
    return refuse(`En yüksek teklif ${euroM(amount(top))}. En az ${euroM(least)} vermelisin.`);
  }
  const pulled = bids.find((b) => b.status === "withdrawn" && b.bidderClubId === ctx.club.id);
  if (pulled && amountCents < amount(pulled)) {
    return refuse(
      `Geri çektiğin teklif ${euroM(amount(pulled))} idi. Yeni teklifin ondan düşük olamaz.`,
    );
  }

  // Kulübün ilan başına tek canlı teklifi olur (kısmi tekil dizin): yükseltmek
  // güncellemedir. Sıra yeni rakamın verildiği andan başlar.
  const mine = and(
    eq(transferBids.listingId, listing.id),
    eq(transferBids.bidderClubId, ctx.club.id),
    eq(transferBids.status, "active"),
  );
  const placed = { amountCents, createdAt: new Date() };
  const raised = await db.update(transferBids).set(placed).where(mine).returning();
  if (raised.length === 0) {
    const entered = await db
      .insert(transferBids)
      .values({
        leagueId: ctx.league.id,
        listingId: listing.id,
        bidderClubId: ctx.club.id,
        ...placed,
      })
      .onConflictDoNothing()
      .returning();
    if (entered.length === 0) return refuse("Teklif kaydedilemedi, tekrar dene.");
  }

  if (top && top.bidderClubId !== ctx.club.id && amountCents > amount(top)) {
    const [passed] = await db
      .select({ owner: clubs.ownerUserId })
      .from(clubs)
      .where(eq(clubs.id, top.bidderClubId));
    await pushTransfer({
      userId: passed?.owner,
      title: "Teklifin Geçildi",
      body: `${row.name} için yeni en yüksek teklif ${euroM(amountCents)}.`,
    });
  }
  revalidatePath("/transfer");
  return { ok: true as const, raised: raised.length > 0 };
}

export async function withdrawBid(listingId: string) {
  const ctx = await requireLeagueContext();
  const id = validate(uuidSchema, listingId);
  if (!id.ok) return id;

  const [[listing], bids] = await Promise.all([
    db.select().from(transferListings).where(eq(transferListings.id, id.data)),
    db
      .select()
      .from(transferBids)
      .where(and(eq(transferBids.listingId, id.data), eq(transferBids.status, "active")))
      .orderBy(desc(transferBids.amountCents), transferBids.createdAt),
  ]);
  const mine = bids.find((b) => b.bidderClubId === ctx.club.id);
  if (!listing || !mine) return refuse("Geri çekilecek teklifin yok.");
  // Son gün çekilen lider rakiplerini kaçırıp açılış fiyatına yeniden giriyordu.
  const closesIn = (listing.bidsCloseAt?.getTime() ?? Infinity) - Date.now();
  if (bids[0].id === mine.id && closesIn < LEADER_LOCK_MS) {
    return refuse("En yüksek teklif senin. Son 24 saatte geri çekemezsin.");
  }

  const pulled = await db
    .update(transferBids)
    .set({ status: "withdrawn" })
    .where(and(eq(transferBids.id, mine.id), eq(transferBids.status, "active")))
    .returning();
  if (pulled.length === 0) return refuse("Geri çekilecek teklifin yok.");
  revalidatePath("/transfer");
  return { ok: true as const };
}
