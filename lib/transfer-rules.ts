/**
 * Pazarlığın sınırları: kadro ne kadar daralabilir, fiyat ne kadar oynayabilir.
 * Transfer düğmeleri, teklif masası ve yapay zekâ menajerleri cevabı buradan alır.
 */
import { MAX_LISTING_MULTIPLIER, MIN_LISTING_MULTIPLIER } from "@/lib/economy";
import type { DBPlayer } from "@/lib/schema";
import { euroM } from "@/lib/utils";

/** Bir kulüp satarak bundan aşağı inemez: ilk on bir ve üç yedek. */
export const SMALLEST_SQUAD = 14;
export const MOST_LISTINGS = 5;
export const MOST_OFFERS = 5;
export const LISTING_TTL_MS = 30 * 3600 * 1000;
export const OFFER_TTL_MS = 3 * 24 * 3600 * 1000;
const FRIENDLY_FLOOR = 0.8;

/** Ekranda görünen en küçük fiyat adımı, €0,1M. */
const STEP_CENTS = 10_000_000;

/**
 * Oyuncunun değerine göre izin verilen fiyat aralığı, kuruş. Sınırlar ekranda
 * yazıldığı adıma yuvarlanır: "en çok €0,6M" diyen oyun 0,6'yı geri çevirmez.
 */
const band = (valueCents: number, low: number, high: number) => ({
  min: Math.floor((valueCents * low) / STEP_CENTS) * STEP_CENTS,
  max: Math.ceil((valueCents * high) / STEP_CENTS) * STEP_CENTS,
});

export const listingBand = (valueCents: number) =>
  band(valueCents, MIN_LISTING_MULTIPLIER, MAX_LISTING_MULTIPLIER);

/**
 * İki insan kulübü arasında aralık dardır: iki hesabı olan biri birinin kasasını
 * ya da yıldızını ötekine aktaramaz. Bota giden teklifte üst sınır yalnız yazım
 * hatasını yakalar, çünkü bot asını değerinin iki katına kadar isteyebilir.
 */
export const offerBand = (valueCents: number, betweenHumans: boolean) =>
  betweenHumans
    ? band(valueCents, FRIENDLY_FLOOR, MAX_LISTING_MULTIPLIER)
    : band(valueCents, 0.5, 3);

/** "€4,0M ile €9,0M arasında": sınır dışı bir fiyatın cevabı. */
export function bandError({ min, max }: { min: number; max: number }, what: string): string {
  return `${what} ${euroM(min)} ile ${euroM(max)} arasında olmalı.`;
}

type Squad = Array<Pick<DBPlayer, "id" | "position">>;

/**
 * Kulüp bu oyuncuyu neden bırakamaz? Bırakabiliyorsa null.
 *
 * `promised`, zaten satılıkta duranlardır: hepsi bir gecede gidebilir, bu yüzden
 * gitmiş sayılırlar.
 */
export function saleRefusal(
  squad: Squad,
  playerId: string,
  whose: "own" | "theirs",
  promised: ReadonlySet<string> = new Set(),
): string | null {
  const staying = squad.filter((p) => p.id !== playerId && !promised.has(p.id));
  if (staying.length < SMALLEST_SQUAD) {
    return whose === "own"
      ? `Kadron ${SMALLEST_SQUAD} oyuncunun altına inemez. Önce takviye yap.`
      : "Kadroları çok daraldı, artık satmıyorlar.";
  }
  const player = squad.find((p) => p.id === playerId);
  if (player?.position === "GK" && !staying.some((p) => p.position === "GK")) {
    return whose === "own"
      ? "Bu senin son kalecin. Önce yeni bir kaleci al."
      : "Son kalecileri kaldı, artık satmıyorlar.";
  }
  return null;
}

/** Botların yazdığı fiyat da ekrandaki adıma oturur: €5,23M diye ilan olmaz. */
export const tidyPrice = (cents: number) =>
  Math.max(1, Math.round(cents / STEP_CENTS)) * STEP_CENTS;

/** Açık artırmada kabul edilen en düşük teklif: açılış fiyatının ekranda görüneni. */
export const openingBid = (priceCents: number) =>
  Math.floor(priceCents / STEP_CENTS) * STEP_CENTS;

/** Öndeki teklifi geçmek için gereken en az rakam: %5, en az bir adım. */
export const nextBid = (topCents: number) =>
  Math.ceil(Math.max(topCents * 1.05, topCents + STEP_CENTS) / STEP_CENTS) * STEP_CENTS;

/** Kapanışa bu kadar kala lider teklifini çekemez. */
export const LEADER_LOCK_MS = 24 * 3600 * 1000;
