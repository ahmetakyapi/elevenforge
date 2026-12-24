import { assignSlots, FORMATIONS, slotFit, slotRating, type RatedPlayer } from "@/lib/formations";
import type { Formation, Player } from "@/types";

export { FORMATION_KEYS, FORMATIONS } from "@/lib/formations";

/** Ekrandaki oyuncuyu maç motorunun okuduğu biçime çevirir. */
export function rated(p: Player): RatedPlayer {
  return {
    role: p.role,
    position: p.pos,
    secondaryRoles: p.secondaryRoles,
    overall: p.ovr,
    pace: p.pace ?? p.ovr,
    shooting: p.shooting ?? p.ovr,
    passing: p.passing ?? p.ovr,
    defending: p.defending ?? p.ovr,
    physical: p.physical ?? p.ovr,
    goalkeeping: p.goalkeeping ?? (p.pos === "GK" ? p.ovr : 30),
    fitness: p.fit ?? 90,
  };
}

/** 3 kendi yeri, 2 oynayabildiği yer, 1 aynı bölge, 0 yabancı. */
export const slotScore = (p: Player, role: string) => slotFit({ role: p.role, position: p.pos, secondaryRoles: p.secondaryRoles }, role);

/** Bu oyuncu bu yerde kaç eder (motorun hesabı). */
export const ratingAt = (p: Player, role: string) => Math.max(1, Math.round(slotRating(rated(p), role)));

const canPlay = (p: Player) => p.status !== "injured" && p.status !== "suspended";
const idOf = (p: Player) => p.id ?? p.n;

/** Eldeki kadrodan bu dizilişe en iyi on bir; sıra dizilişin yer sırasıdır. */
export function assignStarters(squad: Player[], formation: Formation): Array<Player | null> {
  return assignSlots(squad.filter(canPlay), FORMATIONS[formation], (p, role) => slotRating(rated(p), role));
}

/** Kayıtlı on bir kendi yerlerinde; satılan ya da eksilenin yerine en uygunu. */
export function startersFromSaved(squad: Player[], formation: Formation, savedXi: string[]): Array<Player | null> {
  if (!savedXi.some(Boolean)) return assignStarters(squad, formation);
  const slots = FORMATIONS[formation];
  const byId = new Map(squad.map((p) => [idOf(p), p]));
  const out = slots.map((_, i) => byId.get(savedXi[i] ?? "") ?? null);
  const used = new Set(out.flatMap((p) => (p ? [idOf(p)] : [])));
  const open = slots.map((slot, i) => ({ slot, i })).filter(({ i }) => !out[i]);
  assignSlots(
    squad.filter((p) => canPlay(p) && !used.has(idOf(p))),
    open.map((o) => o.slot),
    (p, role) => slotRating(rated(p), role),
  ).forEach((p, k) => {
    out[open[k].i] = p;
  });
  return out;
}
