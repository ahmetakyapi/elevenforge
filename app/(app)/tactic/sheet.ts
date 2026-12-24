/**
 * Taktik ekranının hesabı. Kimin nerede oynadığını ve orada kaç ettiğini maç
 * motorunun işlevleri söyler; burada ayrı bir kural yoktur.
 */
import { assignSlots, FORMATIONS, slotRating } from "@/lib/formations";
import { isSeated, parseLineup, resolveLineup, type LineupPlayer, type ResolvedLineup, type SavedLineup } from "@/lib/lineup";
import type { DBPlayer } from "@/lib/schema";
import { parseSubPlan, plannedSeats, type SubPlanItem } from "@/lib/sub-plan";
import { TACTIC_KEYS, TACTIC_STYLES, tacticsFrom, type TacticKey } from "@/lib/tactics";
import type { Formation } from "@/types";

export type TacticPlayer = LineupPlayer &
  Pick<DBPlayer, "name" | "jerseyNumber" | "morale"> & {
    secondaryRoles: string[];
    /** Ne zaman döner: "3 gün", "1 maç". Yalnız oynayamayanda dolu. */
    outFor?: string;
  };

type Dials = Record<TacticKey, number>;
export type View = ResolvedLineup<TacticPlayer>;

/** Üzerinde çalışılan taktik. */
export type Draft = {
  formation: Formation;
  dials: Dials;
  lineup: SavedLineup;
  plan: SubPlanItem[];
};

/** Taktiğin `clubs` satırındaki hâli; sekmede bekleyen taslak da böyle saklanır. */
type TacticRow = Dials & { formation: string; lineupJson: string; subPlanJson: string };

const setupOf = (row: Parameters<typeof tacticsFrom>[0]) => {
  const { formation, ...dials } = tacticsFrom(row);
  return { formation: formation in FORMATIONS ? (formation as Formation) : "4-3-3", dials } as const;
};

export const draftOf = (row: TacticRow): Draft => ({
  ...setupOf(row),
  lineup: parseLineup(row.lineupJson),
  plan: parseSubPlan(row.subPlanJson),
});

export const rowOf = ({ formation, dials, lineup, plan }: Draft): TacticRow => ({
  formation,
  ...dials,
  lineupJson: JSON.stringify({ ...lineup, planned: plan.map((item) => item.inId).filter(Boolean) }),
  subPlanJson: JSON.stringify(plan),
});

/** Sekmede bekleyen taslak; okunamıyorsa yok sayılır. */
export function readDraft(raw: string | null): Draft | null {
  try {
    return raw ? draftOf(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
export const writeDraft = (draft: Draft) => JSON.stringify(rowOf(draft));

/**
 * Taslağın bugünkü sahası ve kaydedilecek hâli. Sakat ya da cezalı oyuncunun
 * yeri onundur, dönünce yine oynar; satılanın yerini orada görünen alır.
 */
export function settle({ formation, dials, lineup, plan }: Draft, squad: TacticPlayer[], now: Date): { view: View; sheet: Draft } {
  const view = resolveLineup(squad, formation, lineup, now);
  const ours = new Set(squad.map((p) => p.id));
  const seated = isSeated(lineup, formation);
  const seats = plannedSeats(plan, view.slots, squad, formation, lineup);
  return {
    view,
    sheet: {
      formation,
      dials,
      lineup: {
        xi: view.slots.map((p, i) => (seated && ours.has(lineup.xi[i]) ? lineup.xi[i] : (p?.id ?? ""))),
        bench: lineup.benchPicked ? lineup.bench : [],
        slotted: true,
        f: formation,
        benchPicked: lineup.benchPicked,
      },
      plan: plan.map((item, i) => ({
        ...item,
        outId: ours.has(item.outId) ? item.outId : (view.slots[seats[i]]?.id ?? ""),
        inId: ours.has(item.inId) ? item.inId : "",
      })),
    },
  };
}

/** Sahadaki bir yer (dizilişteki sırası) ya da kulübedeki, evdeki oyuncu (kimliği). */
export type Spot = number | string;

/** İki yerin adamları değişir: saha, maç kadrosu ve evde kalanlar arasında. */
export function swap(sheet: Draft, view: View, a: Spot, b: Spot): Draft {
  if (typeof a === "string" && typeof b === "number") return swap(sheet, view, b, a);
  const { lineup, plan } = sheet;
  const manAt = (spot: Spot) => (typeof spot === "number" ? (view.slots[spot]?.id ?? "") : spot);
  const [x, y] = [manAt(a), manAt(b)];
  const xi = [...lineup.xi];
  if (typeof a === "number") xi[a] = y;
  if (typeof b === "number") xi[b] = x;
  const benchPicked = lineup.benchPicked || typeof a === "string";
  const turned = view.bench.map(({ id }) => (id === x ? y : id === y ? x : id));
  // Sahadan çıkanın planlı değişikliği yerine geçene kalır.
  const left = typeof a === "number" && typeof b === "string" ? [x, lineup.xi[a]].filter(Boolean) : [];
  return {
    ...sheet,
    lineup: { ...lineup, xi, benchPicked, bench: benchPicked ? turned.filter(Boolean) : [] },
    plan: plan.map((item) => (left.includes(item.outId) ? { ...item, outId: y } : item)),
  };
}

/** Aynı adamlar, başka diziliş: herkes en çok işe yaradığı yere. */
export function reseat(sheet: Draft, squad: TacticPlayer[], formation: Formation): Draft {
  const men = squad.filter((p) => sheet.lineup.xi.includes(p.id));
  const xi = assignSlots(men, FORMATIONS[formation], slotRating).map((p) => p?.id ?? "");
  return { ...sheet, formation, lineup: { ...sheet.lineup, xi, f: formation } };
}

/** Oyuncunun o yerde, bugünkü kondisyonuyla değeri. */
export const ratingAt = (p: TacticPlayer, role: string) => Math.max(1, Math.round(slotRating(p, role)));

export const styleOf = ({ formation, dials }: Pick<Draft, "formation" | "dials">) =>
  TACTIC_STYLES.find((st) => st.formation === formation && TACTIC_KEYS.every((k) => st.dials[k] === dials[k]));

const AT_ROLE: Record<string, string> = {
  GK: "kalede", CB: "stoperde", LB: "sol bekte", RB: "sağ bekte",
  CDM: "ön liberoda", CM: "orta sahada", AM: "on numarada",
  LM: "sol orta sahada", RM: "sağ orta sahada", LW: "sol kanatta", RW: "sağ kanatta",
  CF: "ikinci forvette", ST: "santrforda",
};

/** "Romelu Lukaku, santrforda 77" */
export const valueLine = (p: TacticPlayer, role: string) => `${p.name}, ${AT_ROLE[role]} ${ratingAt(p, role)}`;

/** Yanıtsız kalan eylem: bağlantı kopmuş, oturum düşmüş ya da yeni sürüm çıkmıştır. Taslak yenilemeye dayanır. */
export const unanswered = () => ({
  ok: false as const,
  error: navigator.onLine
    ? "Sayfayı yenileyip yeniden dene. Değişikliklerin duruyor."
    : "İnternet bağlantın yok. Değişikliklerin duruyor.",
});

/** Kayıt yuvaları. Ad ve on bir sonradan eklendi, eski kayıtta yoktur. */
export const PRESET_SLOTS = ["A", "B", "C", "D", "E", "F", "G"] as const;
export type Preset = Pick<Draft, "formation" | "dials"> & { name?: string; xi?: string[] };

export function parsePresets(raw: string): Array<Preset | null> {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    /* okunamayan liste boştur */
  }
  return PRESET_SLOTS.map((_, i) => {
    const item = Array.isArray(list) ? list[i] : null;
    if (!item) return null;
    const { xi } = parseLineup(JSON.stringify({ xi: item.xi, slotted: true }));
    return {
      ...setupOf(item),
      name: typeof item.name === "string" ? item.name : undefined,
      xi: xi.some(Boolean) ? xi : undefined,
    };
  });
}

export const writePresets = (presets: Array<Preset | null>) =>
  JSON.stringify(presets.map((p) => p && { formation: p.formation, ...p.dials, name: p.name, xi: p.xi }));

/** Kaydı ekrana getirir. On biri olmayan eski kayıtta eldeki adamlar yeniden dağıtılır. */
export function openPreset(sheet: Draft, squad: TacticPlayer[], { formation, dials, xi }: Preset): Draft {
  const next = { ...sheet, dials };
  return xi ? { ...next, formation, lineup: { ...sheet.lineup, xi, f: formation } } : reseat(next, squad, formation);
}
