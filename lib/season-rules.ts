/**
 * Sezonun kuralları: kim çıkar, kim düşer, yönetim ne ister, saygınlık nasıl
 * değişir. Saf işlevler; sezon geçişi (lib/jobs/season.ts) yazar, ekranlar aynı
 * kuralı okur.
 */

/** Her sezon iki lig arasında yer değiştiren kulüp sayısı. */
export const PROMOTION_SLOTS = 3;

/** Yeni menajere yönetimin baştan duyduğu güven, 100 üzerinden. */
export const STARTING_CONFIDENCE = 60;

export type BoardGoal = "champion" | "promotion" | "top4" | "midtable" | "survive";

/**
 * `misses`: hedefin kaç sıra gerisinde kalmanın kaç güvene mal olduğu; hiçbiri
 * tutmazsa `worst`.
 */
const GOALS: Record<
  BoardGoal,
  { label: string; reward: number; misses: Array<[places: number, cost: number]>; worst: number }
> = {
  champion: { label: "Şampiyonluk", reward: 25, misses: [[2, 10], [7, 30]], worst: 50 },
  promotion: { label: "Süper Lig'e Çıkmak", reward: 20, misses: [[3, 10], [7, 25]], worst: 40 },
  top4: { label: "İlk 4", reward: 20, misses: [[3, 10], [8, 25]], worst: 40 },
  midtable: { label: "İlk 10", reward: 15, misses: [[3, 10]], worst: 25 },
  survive: { label: "Küme Düşmemek", reward: 20, misses: [], worst: 30 },
};

export const goalLabel = (goal: BoardGoal): string => GOALS[goal].label;

/** Hedefin tutması için gereken en kötü sıra. */
export function goalTarget(goal: BoardGoal, size: number): number {
  if (goal === "champion") return 1;
  if (goal === "promotion") return PROMOTION_SLOTS;
  if (goal === "top4") return 4;
  return goal === "midtable" ? 10 : size - PROMOTION_SLOTS;
}

/** Alt ligde saygınlığı en yüksek bu kadar kulüpten çıkması beklenir. */
const PROMOTION_FAVOURITES = 5;

/**
 * Yönetimin sezon başında istediği. Üst ligde saygınlığa bakar. Alt ligden
 * düşülmez, orada güçlü kulüpten yükselmesi, ötekilerden ilk on beklenir.
 */
export function goalFor(
  club: { prestige: number; division: number },
  divisionPrestige: number[],
): BoardGoal {
  if (club.division !== 1) {
    const stronger = divisionPrestige.filter((p) => p > club.prestige).length;
    return stronger < PROMOTION_FAVOURITES ? "promotion" : "midtable";
  }
  if (club.prestige >= 80) return "champion";
  if (club.prestige >= 65) return "top4";
  return club.prestige >= 45 ? "midtable" : "survive";
}

/** Sezon sonu sırasının yönetim güvenine etkisi. */
export function confidenceChange(goal: BoardGoal, rank: number, size: number): number {
  const { reward, misses, worst } = GOALS[goal];
  const behind = rank - goalTarget(goal, size);
  if (behind <= 0) return reward;
  return -(misses.find(([places]) => behind <= places)?.[1] ?? worst);
}

const clampPrestige = (n: number) => Math.max(10, Math.min(100, n));

/**
 * Sezon sonu saygınlığı. Yukarı da iner aşağı da: yalnız yükselirken bütün
 * kulüpler birkaç sezonda 100'e dayanıyor, herkesten şampiyonluk bekleniyordu.
 * Uçlardakiler ortaya doğru hafifçe çekilir.
 */
export function prestigeAfter(prestige: number, rank: number, size: number): number {
  const share = rank / size;
  const earned =
    rank === 1 ? 8 : rank === 2 ? 5 : share <= 0.25 ? 3 : share <= 0.625 ? 0 : share <= 0.8125 ? -3 : -6;
  const pull = prestige > 70 ? -1 : prestige < 35 ? 1 : 0;
  return clampPrestige(prestige + earned + pull);
}

/** Lig değiştirmenin saygınlığa etkisi: çıkan kazanır, düşen kaybeder. */
export const prestigeOnMove = (prestige: number, promoted: boolean): number =>
  clampPrestige(prestige + (promoted ? 8 : -8));

/** Puan sırasındaki iki tablodan kimin çıkıp kimin düştüğü. */
export function promotionPlan<T>(top: T[], second: T[]): { up: T[]; down: T[] } {
  // Tek ligli ya da yarım kurulmuş bir dünyada yer değiştirecek kimse yok.
  if (top.length <= PROMOTION_SLOTS || second.length < PROMOTION_SLOTS) return { up: [], down: [] };
  return { up: second.slice(0, PROMOTION_SLOTS), down: top.slice(-PROMOTION_SLOTS) };
}
