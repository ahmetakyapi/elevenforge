/**
 * The referees, and what each of them does to a match.
 *
 * `strictness` 1-5 sets how readily a foul becomes a card; `penalties` how
 * readily a challenge in the box becomes a spot kick. The two are separate on
 * purpose: a referee who lets play run and still points to the spot is a
 * different afternoon from one who books everybody.
 *
 * The appointment is derived from the fixture's own seed, so it is known
 * before kick-off and can be shown to both managers — playing at maximum
 * aggression in front of a strict referee is only a decision if you were told.
 */
export type Referee = { name: string; strictness: number; penalties: number };

export const REFEREES: readonly Referee[] = [
  { name: "Halil Umut Meler", strictness: 4, penalties: 1.1 },
  { name: "Cüneyt Çakır", strictness: 3, penalties: 1.0 },
  { name: "Mete Kalkavan", strictness: 4, penalties: 0.9 },
  { name: "Ali Şansalan", strictness: 2, penalties: 1.0 },
  { name: "Yaşar Kemal Uğurlu", strictness: 3, penalties: 1.2 },
  { name: "Atilla Karaoğlan", strictness: 5, penalties: 1.1 },
  { name: "Ozan Ergün", strictness: 2, penalties: 0.8 },
  { name: "Volkan Bayarslan", strictness: 3, penalties: 0.9 },
];

export const refereeFor = (seed: number): Referee => REFEREES[(seed >>> 0) % REFEREES.length];

/** One plain sentence for the pre-match screen. */
export function refereeNote(strictness: number): string {
  if (strictness >= 5) return "Kartını çok çabuk çıkarır";
  if (strictness === 4) return "Kartını çabuk çıkarır";
  if (strictness <= 2) return "Oyunu bırakır, az kart gösterir";
  return "Kartta orta yolu tutar";
}

/**
 * Stable 32-bit seed from a fixture id: same fixture, same match, however
 * many times it is run. Also what lets the referee be announced in advance.
 */
export function seedFromId(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
