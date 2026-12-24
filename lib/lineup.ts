/**
 * Line-up resolution — the single place that decides who actually starts.
 *
 * The engine used to re-pick the best eleven by `overall` on every match, so
 * the squad screen was decorative. The rule now is:
 *
 *   1. Start from the manager's saved XI. Order carries meaning: `xi[i]` plays
 *      in slot `i` of the formation, exactly as the tactic screen draws it.
 *   2. Drop anyone unavailable on the day (injured, banned, sold).
 *   3. Fill the empty slots with whoever is best IN THAT SLOT, leaning on the
 *      manager's bench order.
 *
 * Step 3 keeps a half-abandoned club playable, and it is also what the AI
 * manager uses to field a sensible team for a club with no human.
 */
import { assignSlots, slotRating, slotsOf } from "@/lib/formations";
import type { DBPlayer } from "@/lib/schema";

/** `slotted` marks a sheet whose order is the pitch order (see parseLineup). */
export type SavedLineup = { xi: string[]; bench: string[]; slotted?: boolean };

export const EMPTY_LINEUP: SavedLineup = { xi: [], bench: [] };

/**
 * Tolerant parse — a malformed column must never break match day.
 *
 * An empty string holds an empty shirt open, so the players after it keep
 * their slots. Sheets written before `slotted` existed list the eleven by
 * line (keeper, defenders, …), not by slot: those are re-seated on the pitch
 * rather than read as "the left-back stands at centre-half".
 */
export function parseLineup(raw: string | null | undefined): SavedLineup {
  if (!raw) return EMPTY_LINEUP;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedLineup>;
    const seen = new Set<string>();
    const list = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    // De-duplicate: the same player must not occupy two shirts.
    const xi = list(parsed?.xi).slice(0, 11).map((idValue) => {
      if (idValue === "" || seen.has(idValue)) return "";
      seen.add(idValue);
      return idValue;
    });
    const bench = list(parsed?.bench).filter((idValue) => {
      if (!idValue || seen.has(idValue)) return false;
      seen.add(idValue);
      return true;
    });
    const slotted = parsed?.slotted === true;
    return { xi: slotted ? xi : xi.filter(Boolean), bench: bench.slice(0, 12), slotted };
  } catch {
    return EMPTY_LINEUP;
  }
}

/**
 * Can this player take the field right now?
 *
 * `status` alone was not enough: a player could carry
 * `suspensionMatchesLeft > 0` or a future `injuryUntil` while still showing
 * as "active", and the old check let him start.
 */
export function isAvailable(p: DBPlayer, now: Date = new Date()): boolean {
  if (p.status === "injured") return false;
  if (p.status === "suspended") return false;
  if (p.suspensionMatchesLeft > 0) return false;
  if (p.injuryUntil && p.injuryUntil.getTime() > now.getTime()) return false;
  return true;
}

export type ResolvedLineup = {
  /** Aligned with the formation's slots; null when nobody is left to field. */
  slots: Array<DBPlayer | null>;
  starters: DBPlayer[];
  bench: DBPlayer[];
  /** True when we had to deviate from the manager's sheet. */
  autoFilled: boolean;
};

/**
 * Resolve the eleven for one club.
 *
 * `squad` should already be scoped to the club. Players are never invented:
 * if a club genuinely has fewer than 11 available bodies it fields what it
 * has, and the engine applies the resulting penalty.
 */
export function resolveLineup(
  squad: DBPlayer[],
  formation: string,
  saved: SavedLineup,
  now: Date = new Date(),
): ResolvedLineup {
  const shape = slotsOf(formation);
  const available = squad.filter((p) => isAvailable(p, now));
  const byId = new Map(available.map((p) => [p.id, p]));

  // 1. The manager's XI, minus anyone who cannot play today.
  const seats = shape.map((_, i) => byId.get(saved.xi[i] ?? "") ?? null);
  const slots: Array<DBPlayer | null> =
    saved.slotted || saved.xi.length === 0
      ? seats
      : assignSlots(seats.filter((p) => p !== null), shape, slotRating);
  const used = new Set(slots.flatMap((p) => (p ? [p.id] : [])));
  const autoFilled = used.size < 11;

  // 2. Fill what is empty, all gaps at once, so a player who can cover two of
  //    them goes where he is needed more. The manager's bench gets a nudge:
  //    he picked those men, but not over somebody clearly better.
  const open = shape.map((slot, i) => ({ slot, i })).filter(({ i }) => !slots[i]);
  if (open.length > 0) {
    const benched = new Set(saved.bench);
    const filled = assignSlots(
      available.filter((p) => !used.has(p.id)),
      open.map((o) => o.slot),
      (p, role) => slotRating(p, role) + (benched.has(p.id) ? 2 : 0),
    );
    filled.forEach((p, k) => {
      if (!p) return;
      slots[open[k].i] = p;
      used.add(p.id);
    });
  }

  const order = (p: DBPlayer) => {
    const i = saved.bench.indexOf(p.id);
    return i === -1 ? Infinity : i;
  };
  const rest = available
    .filter((p) => !used.has(p.id))
    .sort((a, b) => (order(a) === order(b) ? b.overall - a.overall : order(a) - order(b)));
  const bench = rest.slice(0, 9);
  // A bench without a keeper leaves a sent-off or injured one irreplaceable.
  const keeper = rest.find((p) => p.position === "GK");
  if (keeper && !bench.includes(keeper)) bench[bench.length - 1] = keeper;

  return { slots, starters: slots.filter((p) => p !== null), bench, autoFilled };
}

/**
 * Auto-pick a whole team sheet from scratch — used to seed a club's saved
 * line-up (bots at league creation, and humans so their first match is not
 * played by an empty sheet).
 */
export function autoLineup(squad: DBPlayer[], formation: string): SavedLineup {
  const resolved = resolveLineup(squad, formation, EMPTY_LINEUP);
  return {
    xi: resolved.slots.map((p) => p?.id ?? ""),
    bench: resolved.bench.map((p) => p.id),
    slotted: true,
  };
}
