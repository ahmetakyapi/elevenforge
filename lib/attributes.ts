/**
 * Per-role attribute generation, in one place.
 *
 * The offsets and the roll lived inside lib/actions/create-league.ts and were
 * not exported, so every other code path that creates a player had to either
 * copy them or skip attributes entirely. `claimScoutPlayer` skipped them: its
 * INSERT writes name, position, role, age, nationality, overall, potential,
 * value and wage — and nothing else. Every scouted player in the game
 * therefore landed on the schema defaults, pace/shooting/passing/defending/
 * physical 60 and goalkeeping 30, regardless of being an 82-rated striker.
 *
 * That is not cosmetic. lib/engine/match.ts scores a forward as
 * `shooting*0.55 + pace*0.20 + physical*0.10 + overall*0.15`, so a scouted
 * 82-rated striker played like a 60-rated one and the scouting fee bought a
 * player who underperformed his own rating forever.
 */

export type AttrOffsets = {
  pace: number;
  shooting: number;
  passing: number;
  defending: number;
  physical: number;
  goalkeeping: number;
};

/**
 * How far each attribute sits from `overall` for a given role.
 *
 * Keeps a striker's finishing above his tackling at equal `overall`, so the
 * match engine can read the right attribute per situation instead of treating
 * every player as a uniform block of skill.
 */
export const ROLE_ATTR_OFFSETS: Record<string, AttrOffsets> = {
  GK: { pace: -12, shooting: -45, passing: -5, defending: -15, physical: 0, goalkeeping: 18 },
  CB: { pace: -5, shooting: -22, passing: -6, defending: 12, physical: 8, goalkeeping: -40 },
  LB: { pace: 6, shooting: -16, passing: 1, defending: 4, physical: 0, goalkeeping: -40 },
  RB: { pace: 6, shooting: -16, passing: 1, defending: 4, physical: 0, goalkeeping: -40 },
  CDM: { pace: -3, shooting: -10, passing: 5, defending: 6, physical: 5, goalkeeping: -40 },
  CM: { pace: 0, shooting: -4, passing: 10, defending: -3, physical: 1, goalkeeping: -40 },
  AM: { pace: 3, shooting: 4, passing: 10, defending: -12, physical: -3, goalkeeping: -40 },
  LM: { pace: 7, shooting: -1, passing: 6, defending: -7, physical: -1, goalkeeping: -40 },
  RM: { pace: 7, shooting: -1, passing: 6, defending: -7, physical: -1, goalkeeping: -40 },
  LW: { pace: 11, shooting: 3, passing: 2, defending: -11, physical: -4, goalkeeping: -40 },
  RW: { pace: 11, shooting: 3, passing: 2, defending: -11, physical: -4, goalkeeping: -40 },
  ST: { pace: 6, shooting: 13, passing: -6, defending: -18, physical: 6, goalkeeping: -40 },
  CF: { pace: 4, shooting: 10, passing: -1, defending: -15, physical: 5, goalkeeping: -40 },
};

/** Clamped into [30, 99] so no roll produces an impossible attribute. */
export function rollAttr(
  base: number,
  offset: number,
  r: () => number,
): number {
  const noise = (r() - 0.5) * 8; // ±4
  return Math.max(30, Math.min(99, Math.round(base + offset + noise)));
}

/**
 * A full attribute set for a player of this rating and role.
 *
 * `r` defaults to Math.random because most callers are creating a one-off
 * player interactively; the league generator passes its own seeded RNG so a
 * league is reproducible from its seed.
 */
export function attributesFor(
  overall: number,
  role: string,
  r: () => number = Math.random,
): AttrOffsets {
  const o = ROLE_ATTR_OFFSETS[role] ?? ROLE_ATTR_OFFSETS.CM;
  return {
    pace: rollAttr(overall, o.pace, r),
    shooting: rollAttr(overall, o.shooting, r),
    passing: rollAttr(overall, o.passing, r),
    defending: rollAttr(overall, o.defending, r),
    physical: rollAttr(overall, o.physical, r),
    goalkeeping: rollAttr(overall, o.goalkeeping, r),
  };
}

/**
 * Which attribute a trainee is working on.
 *
 * Matches the player column names exactly, so a focus can be used as a key
 * into the row without a translation table that could drift.
 */
export const TRAINABLE = [
  "pace",
  "shooting",
  "passing",
  "defending",
  "physical",
  "goalkeeping",
] as const;
export type TrainableAttr = (typeof TRAINABLE)[number];

/** Turkish labels, in one place so the panel and the toasts agree. */
export const ATTR_LABEL: Record<TrainableAttr, string> = {
  pace: "Hız",
  shooting: "Şut",
  passing: "Pas",
  defending: "Defans",
  physical: "Fizik",
  goalkeeping: "Kalecilik",
};

/** Her mevkinin işi hangi niteliklerle yapılır (toplam 1). */
export const ROLE_NEEDS: Record<string, AttrOffsets> = {
  GK: { goalkeeping: 0.86, passing: 0.06, physical: 0.08, pace: 0, shooting: 0, defending: 0 },
  CB: { defending: 0.55, physical: 0.27, pace: 0.12, passing: 0.06, shooting: 0, goalkeeping: 0 },
  LB: { defending: 0.42, pace: 0.24, passing: 0.18, physical: 0.16, shooting: 0, goalkeeping: 0 },
  RB: { defending: 0.42, pace: 0.24, passing: 0.18, physical: 0.16, shooting: 0, goalkeeping: 0 },
  CDM: { defending: 0.36, passing: 0.32, physical: 0.24, pace: 0.08, shooting: 0, goalkeeping: 0 },
  CM: { passing: 0.5, physical: 0.2, defending: 0.12, pace: 0.1, shooting: 0.08, goalkeeping: 0 },
  AM: { passing: 0.46, shooting: 0.28, pace: 0.18, physical: 0.08, defending: 0, goalkeeping: 0 },
  LM: { passing: 0.36, pace: 0.3, shooting: 0.16, physical: 0.1, defending: 0.08, goalkeeping: 0 },
  RM: { passing: 0.36, pace: 0.3, shooting: 0.16, physical: 0.1, defending: 0.08, goalkeeping: 0 },
  LW: { pace: 0.34, shooting: 0.34, passing: 0.26, physical: 0.06, defending: 0, goalkeeping: 0 },
  RW: { pace: 0.34, shooting: 0.34, passing: 0.26, physical: 0.06, defending: 0, goalkeeping: 0 },
  CF: { shooting: 0.46, passing: 0.24, pace: 0.18, physical: 0.12, defending: 0, goalkeeping: 0 },
  ST: { shooting: 0.56, pace: 0.2, physical: 0.18, passing: 0.06, defending: 0, goalkeeping: 0 },
};
const POSITION_ROLE: Record<string, string> = { GK: "GK", DEF: "CB", MID: "CM", FWD: "ST" };
const needsOf = (role: string, position: string) => ROLE_NEEDS[role] ?? ROLE_NEEDS[POSITION_ROLE[position] ?? "CM"];

/** Bu mevkinin işini en çok taşıyan nitelik; antrenmanda seçim yoksa bu çalışılır. */
export function primaryAttr(role: string, position: string): TrainableAttr {
  const need = needsOf(role, position);
  return TRAINABLE.reduce((best, a) => (need[a] > need[best] ? a : best));
}

/**
 * Bu niteliği geliştirmek genel gücü ne kadar taşır? 1: her gelişim güce
 * yansır. 0: oyuncu değişir ama gücü ve değeri aynı kalır. Santrfor için şut 1,
 * hız üçte bir, defans 0.
 */
export function overallShare(role: string, position: string, attr: TrainableAttr): number {
  const need = needsOf(role, position);
  return need[attr] / need[primaryAttr(role, position)];
}
