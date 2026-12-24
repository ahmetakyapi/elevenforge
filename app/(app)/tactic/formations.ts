import type { Formation, Player, Position } from "@/types";

// ─── Formations with role tags per slot ─────────────────────────
export type Slot = { x: number; y: number; r: string };

export const FORMATIONS: Record<Formation, Slot[]> = {
  "4-3-3": [
    { x: 50, y: 88, r: "GK" },
    { x: 18, y: 70, r: "LB" },
    { x: 38, y: 74, r: "CB" },
    { x: 62, y: 74, r: "CB" },
    { x: 82, y: 70, r: "RB" },
    { x: 30, y: 50, r: "CM" },
    { x: 50, y: 55, r: "CDM" },
    { x: 70, y: 50, r: "CM" },
    { x: 22, y: 28, r: "LW" },
    { x: 50, y: 20, r: "ST" },
    { x: 78, y: 28, r: "RW" },
  ],
  "4-4-2": [
    { x: 50, y: 88, r: "GK" },
    { x: 18, y: 70, r: "LB" },
    { x: 38, y: 74, r: "CB" },
    { x: 62, y: 74, r: "CB" },
    { x: 82, y: 70, r: "RB" },
    { x: 18, y: 50, r: "LM" },
    { x: 38, y: 54, r: "CM" },
    { x: 62, y: 54, r: "CM" },
    { x: 82, y: 50, r: "RM" },
    { x: 38, y: 22, r: "ST" },
    { x: 62, y: 22, r: "ST" },
  ],
  "3-5-2": [
    { x: 50, y: 88, r: "GK" },
    { x: 28, y: 72, r: "CB" },
    { x: 50, y: 76, r: "CB" },
    { x: 72, y: 72, r: "CB" },
    { x: 14, y: 54, r: "LM" },
    { x: 34, y: 56, r: "CM" },
    { x: 50, y: 60, r: "CDM" },
    { x: 66, y: 56, r: "CM" },
    { x: 86, y: 54, r: "RM" },
    { x: 38, y: 22, r: "ST" },
    { x: 62, y: 22, r: "ST" },
  ],
  "5-3-2": [
    { x: 50, y: 88, r: "GK" },
    { x: 12, y: 66, r: "LB" },
    { x: 30, y: 74, r: "CB" },
    { x: 50, y: 78, r: "CB" },
    { x: 70, y: 74, r: "CB" },
    { x: 88, y: 66, r: "RB" },
    { x: 30, y: 50, r: "CM" },
    { x: 50, y: 54, r: "CDM" },
    { x: 70, y: 50, r: "CM" },
    { x: 38, y: 22, r: "ST" },
    { x: 62, y: 22, r: "ST" },
  ],
  "4-2-3-1": [
    { x: 50, y: 88, r: "GK" },
    { x: 18, y: 70, r: "LB" },
    { x: 38, y: 74, r: "CB" },
    { x: 62, y: 74, r: "CB" },
    { x: 82, y: 70, r: "RB" },
    { x: 36, y: 58, r: "CDM" },
    { x: 64, y: 58, r: "CDM" },
    { x: 22, y: 38, r: "LW" },
    { x: 50, y: 40, r: "AM" },
    { x: 78, y: 38, r: "RW" },
    { x: 50, y: 18, r: "ST" },
  ],
  "4-1-4-1": [
    { x: 50, y: 88, r: "GK" },
    { x: 18, y: 70, r: "LB" },
    { x: 38, y: 74, r: "CB" },
    { x: 62, y: 74, r: "CB" },
    { x: 82, y: 70, r: "RB" },
    { x: 50, y: 58, r: "CDM" },
    { x: 16, y: 42, r: "LM" },
    { x: 38, y: 44, r: "CM" },
    { x: 62, y: 44, r: "CM" },
    { x: 84, y: 42, r: "RM" },
    { x: 50, y: 20, r: "ST" },
  ],
};

export const FORMATION_KEYS: Formation[] = ["4-3-3", "4-4-2", "4-2-3-1", "4-1-4-1", "3-5-2", "5-3-2"];

// ─── Role → position group ──────────────────────────────────────
const ROLE_POS: Record<string, Position> = {
  GK: "GK",
  LB: "DEF", CB: "DEF", RB: "DEF",
  CDM: "MID", CM: "MID", AM: "MID", LM: "MID", RM: "MID",
  LW: "MID", RW: "MID",
  ST: "FWD", CF: "FWD",
};

// Compatibility score: 3=perfect role, 2=secondary, 1=same position group, 0=poor
export function slotScore(player: Player, slotRole: string): number {
  if (player.role === slotRole) return 3;
  if (player.secondaryRoles?.includes(slotRole)) return 2;
  const slotPos = ROLE_POS[slotRole];
  if (slotPos && player.pos === slotPos) return 1;
  return 0;
}

// Greedy assignment: for each slot (in order GK→DEF→MID→FWD priority) pick
// the best-fitting available player.
export function assignStarters(
  squad: Player[],
  formation: Formation,
): Array<Player | null> {
  const available = squad.filter(
    (p) => p.status !== "injured" && p.status !== "suspended",
  );
  const slots = FORMATIONS[formation];
  const out: Array<Player | null> = Array(slots.length).fill(null);
  const used = new Set<string>();

  // Prefer to fill perfect-match slots first (GK, CBs), then fall back.
  const order = slots
    .map((s, i) => ({ slot: s, i }))
    .sort((a, b) => {
      // Priority: GK > DEF > MID > FWD (so CBs lock in before CMs roam)
      const rank = (r: string) => {
        if (r === "GK") return 0;
        if (ROLE_POS[r] === "DEF") return 1;
        if (ROLE_POS[r] === "MID") return 2;
        return 3;
      };
      return rank(a.slot.r) - rank(b.slot.r);
    });

  for (const { slot, i } of order) {
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of available) {
      const keyId = p.id ?? p.n;
      if (used.has(keyId)) continue;
      const score = slotScore(p, slot.r) * 100 + p.ovr;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      out[i] = best;
      used.add(best.id ?? best.n);
    }
  }
  return out;
}

/**
 * Seed the pitch from the manager's saved XI, in their order, then fill any
 * remaining slots with the best available fit. A saved sheet can go stale
 * (players sold, injured), so it is a starting point rather than gospel.
 */
export function startersFromSaved(
  squad: Player[],
  formation: Formation,
  savedXi: string[],
): Array<Player | null> {
  const slots = FORMATIONS[formation];
  if (savedXi.length === 0) return assignStarters(squad, formation);

  const byId = new Map(squad.map((p) => [p.id ?? p.n, p]));
  const out: Array<Player | null> = Array(slots.length).fill(null);
  const used = new Set<string>();

  savedXi.slice(0, slots.length).forEach((playerId, i) => {
    const p = byId.get(playerId);
    if (!p || used.has(playerId)) return;
    out[i] = p;
    used.add(playerId);
  });

  // Fill the gaps by slot fit from whoever is left.
  const available = squad.filter(
    (p) =>
      p.status !== "injured" &&
      p.status !== "suspended" &&
      !used.has(p.id ?? p.n),
  );
  for (let i = 0; i < out.length; i++) {
    if (out[i]) continue;
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of available) {
      const keyId = p.id ?? p.n;
      if (used.has(keyId)) continue;
      const score = slotScore(p, slots[i].r) * 100 + p.ovr;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      out[i] = best;
      used.add(best.id ?? best.n);
    }
  }
  return out;
}
