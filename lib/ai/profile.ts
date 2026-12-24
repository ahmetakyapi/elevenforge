import { hashId, makeRng } from "@/lib/rng";

/**
 * AI manager personalities.
 *
 * Every club without a human at the wheel gets one of these, derived
 * deterministically from its id so the same club always behaves the same way
 * across restarts. The point is that rival clubs should feel like *people*:
 * one hoards money and plays it safe, another overspends on strikers, a
 * third only ever signs 21-year-olds. Identical bots are what made the league
 * feel like scenery instead of opposition.
 */
export type AiTrait = {
  id: string;
  label: string;
  /** Kulüp sayfasında menajerin adından sonra okunan tek cümle. */
  blurb: string;
  /** Share of the budget the club is willing to commit to one signing. */
  splurge: number;
  /** How far above market value it will bid (1.0 = never overpays). */
  bidAggression: number;
  /** Preference for players under 23 when choosing between targets. */
  youthBias: number;
  /** Minimum squad size it tries to maintain before selling anyone. */
  minSquad: number;
  /** How readily it accepts an incoming offer (higher = easier to buy from). */
  sellWillingness: number;
  /** Tactical leaning: index into the formation pool. */
  preferredFormations: string[];
  mentality: number;
  pressing: number;
  tempo: number;
  /**
   * The four dials from lib/tactics.ts, per personality.
   *
   * Without these every bot in the league played neutral on all four while
   * humans could push them to the extremes — so the dials were a one-sided
   * advantage rather than a shared language. A gegenpress side should defend
   * high and press; a bus should sit deep and go long.
   */
  defLine: number;
  passingStyle: number;
  width: number;
  aggression: number;
};

export const AI_TRAITS: AiTrait[] = [
  {
    id: "builder",
    label: "Genç Kurucu",
    blurb: "Genç oyuncuya yer açar, sabırla takım kurar.",
    splurge: 0.35,
    bidAggression: 1.15,
    youthBias: 0.9,
    minSquad: 20,
    sellWillingness: 0.55,
    preferredFormations: ["4-3-3", "4-2-3-1"],
    mentality: 3,
    pressing: 3,
    tempo: 3,
    defLine: 3,
    passingStyle: 1,
    width: 2,
    aggression: 1,
  },
  {
    id: "spender",
    label: "Müsrif Patron",
    blurb: "İstediği oyuncu için değerinin üstünde öder.",
    splurge: 0.6,
    bidAggression: 1.35,
    youthBias: 0.3,
    minSquad: 19,
    sellWillingness: 0.3,
    preferredFormations: ["4-2-3-1", "4-3-3"],
    mentality: 4,
    pressing: 4,
    tempo: 3,
    defLine: 3,
    passingStyle: 1,
    width: 3,
    aggression: 2,
  },
  {
    id: "pragmatist",
    label: "Pragmatist",
    blurb: "Süse kaçmaz, sonuca bakar.",
    splurge: 0.3,
    bidAggression: 1.05,
    youthBias: 0.5,
    minSquad: 21,
    sellWillingness: 0.6,
    preferredFormations: ["4-4-2", "4-1-4-1"],
    mentality: 2,
    pressing: 2,
    tempo: 2,
    defLine: 2,
    passingStyle: 2,
    width: 2,
    aggression: 2,
  },
  {
    id: "fortress",
    label: "Kale Bekçisi",
    blurb: "Önce savunmayı kurar, kontra bekler.",
    splurge: 0.25,
    bidAggression: 1.0,
    youthBias: 0.4,
    minSquad: 22,
    sellWillingness: 0.7,
    preferredFormations: ["5-3-2", "4-1-4-1"],
    mentality: 1,
    pressing: 2,
    tempo: 1,
    defLine: 0,
    passingStyle: 3,
    width: 1,
    aggression: 3,
  },
  {
    id: "gambler",
    label: "Kumarbaz",
    blurb: "Genç oyuncuya değerinin üstünde öder, hep hücum oynar.",
    splurge: 0.75,
    bidAggression: 1.45,
    youthBias: 0.7,
    minSquad: 18,
    sellWillingness: 0.45,
    preferredFormations: ["3-5-2", "4-3-3"],
    mentality: 4,
    pressing: 4,
    tempo: 4,
    defLine: 4,
    passingStyle: 2,
    width: 4,
    aggression: 3,
  },
  {
    id: "accountant",
    label: "Kâhya",
    blurb: "Kasayı kapalı tutar, pahalıya satar.",
    splurge: 0.15,
    bidAggression: 0.95,
    youthBias: 0.6,
    minSquad: 23,
    sellWillingness: 0.85,
    preferredFormations: ["4-4-2", "5-3-2"],
    mentality: 2,
    pressing: 1,
    tempo: 2,
    defLine: 2,
    passingStyle: 2,
    width: 2,
    aggression: 1,
  },
];

export function traitForClub(clubId: string): AiTrait {
  return AI_TRAITS[hashId(clubId) % AI_TRAITS.length];
}

/** Aynı kulüp, aynı gün: yeniden çalışan görev aynı kararları verir. */
export function dailyRng(clubId: string, stamp: string): () => number {
  return makeRng(hashId(`${clubId}:${stamp}`));
}
