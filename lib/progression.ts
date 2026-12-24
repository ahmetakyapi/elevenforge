/**
 * Oyuncu nasıl gelişir, nasıl yaşlanır, ne zaman bırakır.
 *
 * Sezon içinde iki yol var: antrenman yeri (kulüpte dört tane) ve maçta oynamak.
 * Yazın herkes bir yaş alır. Üçü de aynı eğriden okur, ekranlar da öyle: panel
 * başka bir hesap yaparsa menajer yanlış sayıya göre karar verir.
 *
 * Güç arttıkça gelişim yavaşlar. `potential` gerçek bir tavandır: onu aşmak
 * mümkün ama yirmi kat pahalı. Beş sezonluk ölçümde Süper Lig'in ilk on biri
 * 75,1'den 75,4'e çıkıyor, lig şişmiyor.
 */
import { overallShare, TRAINABLE, type TrainableAttr } from "@/lib/attributes";
import { hashId } from "@/lib/rng";
import type { DBPlayer } from "@/lib/schema";

/** Bir günün çarpansız gelişim olasılığı. */
const BASE_CHANCE = 0.12;

/** En güçlü etken yaş: on yedisindeki, otuz birindekinden yedi kat hızlı gelişir. */
export function ageFactor(age: number): number {
  if (age <= 18) return 1.4;
  if (age <= 21) return 1.25;
  if (age <= 24) return 1.0;
  if (age <= 27) return 0.68;
  if (age <= 30) return 0.4;
  if (age <= 33) return 0.19;
  return 0.07;
}

/** 55'te tam hız, 99'da onda biri: kariyerin son beş puanı ilk yirmisinden pahalı. */
export function ratingFactor(overall: number): number {
  return Math.max(0.1, 1 - Math.max(0, overall - 55) / 50);
}

export function headroomFactor(overall: number, potential: number): number {
  return overall < potential ? 1 : 0.05;
}

/** Antrenman tesisi, 1-5. */
export function facilityFactor(trainingLevel: number): number {
  return 0.85 + Math.max(1, Math.min(5, trainingLevel)) * 0.09;
}

/** Baş antrenör, 0-3 yıldız. */
export function coachFactor(tier: number): number {
  return 1 + Math.max(0, Math.min(3, tier)) * 0.16;
}

export type ProgressionContext = { trainingLevel: number; coachTier: number };

const NEUTRAL_CONTEXT: ProgressionContext = { trainingLevel: 1, coachTier: 0 };

type Trainee = Pick<DBPlayer, "age" | "overall" | "potential" | "morale" | "fitness">;

/** Bir günlük antrenmanın oyuncuyu bir puan ilerletme olasılığı. */
export function growthChance(p: Trainee, ctx: ProgressionContext = NEUTRAL_CONTEXT): number {
  const morale = 0.85 + (p.morale - 3) * 0.06;
  // Bitkin oyuncu gelişmez, toparlanır.
  const fitness = p.fitness >= 80 ? 1 : p.fitness >= 60 ? 0.8 : 0.55;
  const chance =
    BASE_CHANCE *
    ageFactor(p.age) *
    ratingFactor(p.overall) *
    headroomFactor(p.overall, p.potential) *
    facilityFactor(ctx.trainingLevel) *
    coachFactor(ctx.coachTier) *
    morale *
    fitness;
  return Math.min(0.85, chance);
}

/**
 * Antrenmanda kalırsa sezon sonunda beklenen güç. `share` çalıştığı özelliğin
 * güce payıdır (overallShare). Lig haftası bir gündür, günde bir zar atılır.
 */
export function seasonEndOverall(
  p: Trainee,
  ctx: ProgressionContext,
  weeksLeft: number,
  share: number,
): number {
  let overall = p.overall;
  for (let week = 0; week < weeksLeft; week++) {
    overall += growthChance({ ...p, overall }, ctx) * share;
  }
  return Math.min(99, overall);
}

/** Maç deneyimi bu yaşa kadar oyuncuyu büyütür. */
export const EXPERIENCE_AGE = 25;

/** Oynadığı maçın genç oyuncuyu bir puan ilerletme olasılığı. */
export function matchGrowthChance(p: Trainee, minutes: number, rating: number): number {
  if (p.age > EXPERIENCE_AGE || p.overall >= p.potential) return 0;
  const form = rating >= 7.2 ? 1.25 : rating < 6 ? 0.7 : 1;
  return growthChance(p) * 0.4 * Math.min(1, minutes / 90) * form;
}

/**
 * Dostluk maçı: ligde süre bulamayan oyuncuya oyun. Yorar; bu yüzden dinç
 * oyuncuyla oynanır ve aynı oyuncu art arda oynatılamaz.
 */
export const FRIENDLY_COST_CENTS = 15_000_000; // €150K
export const FRIENDLY_DAILY_CAP = 3;
export const FRIENDLY_MIN_FITNESS = 80;
export const FRIENDLY_DRAIN = 8;

export function friendlyGrowthChance(p: Trainee, ctx: ProgressionContext = NEUTRAL_CONTEXT): number {
  return growthChance(p, ctx) * 0.6;
}

/** Süresi bilinmeyen eski sezonlar için ölçü: son beş maçında puanı var mı? */
export function playedRecently(lastRatings: string): boolean {
  try {
    const list: unknown = JSON.parse(lastRatings);
    return Array.isArray(list) && list.length >= 5;
  } catch {
    return false;
  }
}

/** Kaleciler koşanlardan bu kadar yıl geç yaşlanır. */
const KEEPER_YEARS = 4;

/**
 * Bir yazın oyuncuya ettiği. `age` dolduracağı yaş, `played` geçen sezon oynadığı
 * sürenin payıdır (0-1).
 *
 * Genç, tavanıyla arasındaki farkın bir kısmını kapatır; oynayan daha çoğunu.
 * Otuzundan sonra önce bacaklar gider, güç arkasından gelir. Değişim özelliklere
 * de yazılır: maç gücü değil özellikleri okur.
 */
export function summerChange(
  p: Pick<DBPlayer, "age" | "overall" | "potential" | "role" | "position">,
  played: number,
  r: () => number = Math.random,
): { overall: number; attrs: Partial<Record<TrainableAttr, number>> } {
  const whole = (n: number) => Math.floor(n) + (r() < n - Math.floor(n) ? 1 : 0);

  if (p.age <= 26) {
    const gap = Math.max(0, p.potential - p.overall);
    const share = p.age <= 20 ? 0.2 : p.age <= 23 ? 0.15 : 0.08;
    const up = Math.min(4, whole(gap * share * (0.4 + 0.9 * played)));
    // Mevkisinin istediği özellikler birlikte yükselir, ötekiler yerinde kalır.
    return {
      overall: up,
      attrs: Object.fromEntries(
        TRAINABLE.map((k) => [k, whole(up * Math.min(1, overallShare(p.role, p.position, k) * 1.4))]),
      ),
    };
  }
  const years = p.age - (p.position === "GK" ? KEEPER_YEARS : 0);
  if (years < 30) return { overall: 0, attrs: {} };

  const odds = years >= 34 ? 1 : years >= 32 ? 0.7 : 0.3;
  const down = r() < odds ? (years >= 34 && r() < 0.4 ? 2 : 1) : 0;
  const legs = years >= 34 ? 2.2 : years >= 32 ? 1.4 : 0.7;
  return {
    overall: -down,
    attrs: {
      pace: -(down + whole(legs)),
      physical: -(down + whole(legs * 0.6)),
      shooting: -down,
      defending: -down,
      goalkeeping: -down,
      // En son giden futbol aklıdır.
      passing: -(down > 1 ? 1 : 0),
    },
  };
}

/** Bu yaştan sonra güç artık yükselmez; potansiyel güçle aynı kabul edilir. */
export const DECLINE_AGE = 30;

type Veteran = Pick<DBPlayer, "id" | "age" | "position" | "overall">;

/** Dolduracağı yaşa göre futbolu bırakma olasılığı: 34'te sekizde bir, 39'da kesin. */
export function retirementOdds(p: Omit<Veteran, "id">): number {
  const years = p.age - (p.position === "GK" ? 2 : 0);
  if (years >= 39) return 1;
  const odds = [0.12, 0.24, 0.38, 0.55, 0.75][years - 34] ?? 0;
  return p.overall >= 78 ? odds * 0.6 : odds;
}

/**
 * Bu sezonun sonunda bırakacak mı? Zar oyuncuya ve sezona bağlıdır: menajer
 * kararı sezon içinde öğrenir, yazın kadrosundan habersiz oyuncu eksilmez.
 */
export function willRetire(p: Veteran, seasonNumber: number): boolean {
  const odds = retirementOdds({ ...p, age: p.age + 1 });
  return odds > 0 && hashId(`${p.id}:${seasonNumber}`) / 4294967296 < odds;
}
