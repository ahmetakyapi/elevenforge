import { slotsOf } from "@/lib/formations";
import { isSeated, type SavedLineup } from "@/lib/lineup";

/** Değişikliğin yapılacağı durum; sonradan eklendi, eski kayıt her durumda sayılır. */
export const SUB_CONDITIONS = ["always", "behind", "ahead"] as const;
export type SubCondition = (typeof SUB_CONDITIONS)[number];

/** Maçtan önce yazılan değişiklik. `inId` boşsa o yerin en uygun yedeği girer. */
export type SubPlanItem = { minute: number; outId: string; inId: string; when: SubCondition };

/** Maçtaki değişiklik hakkı kadar. */
export const MAX_PLANNED_SUBS = 5;

/** Bozuk kayıt maçı durdurmaz: okunamayan plan boş plandır. */
export function parseSubPlan(json: string | null | undefined): SubPlanItem[] {
  try {
    const arr: unknown = JSON.parse(json ?? "[]");
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (s): s is SubPlanItem =>
          typeof s?.minute === "number" && typeof s.outId === "string" && typeof s.inId === "string",
      )
      .slice(0, MAX_PLANNED_SUBS)
      .map(({ minute, outId, inId, when }) => ({
        minute,
        outId,
        inId,
        when: SUB_CONDITIONS.includes(when) ? when : "always",
      }));
  } catch {
    return [];
  }
}

/**
 * Her değişikliğin boşaltacağı yer, bulunamazsa -1. Plan günler önce yazılır:
 * çıkacak oyuncu o gün başlamadıysa kayıttaki yerinde, orası da yoksa kendi
 * mevkisinde oynayan çıkar. Ekran da motor da bunu okur.
 */
export function plannedSeats(
  plan: readonly SubPlanItem[],
  slots: ReadonlyArray<{ id: string } | null>,
  squad: ReadonlyArray<{ id: string; role: string }>,
  formation: string,
  saved: SavedLineup,
): number[] {
  const shape = slotsOf(formation);
  const taken = new Set<number>();
  return plan.map(({ outId }) => {
    if (!outId) return -1;
    const role = squad.find((p) => p.id === outId)?.role;
    const seat = [
      slots.findIndex((p) => p?.id === outId),
      isSeated(saved, formation) ? saved.xi.indexOf(outId) : -1,
      shape.findIndex((slot, i) => slot.r === role && !taken.has(i)),
    ].find((i) => i >= 0 && !taken.has(i));
    if (seat === undefined) return -1;
    taken.add(seat);
    return seat;
  });
}
