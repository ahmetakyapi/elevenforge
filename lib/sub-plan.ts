/** Menajerin maçtan önce yazdığı değişiklikler: dakika, çıkan, giren. */
export type SubPlanItem = { minute: number; outId: string; inId: string };

/** Ekranda üç satır var; motor da üçünden fazlasını okumaz. */
export const MAX_PLANNED_SUBS = 3;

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
      .slice(0, MAX_PLANNED_SUBS);
  } catch {
    return [];
  }
}
