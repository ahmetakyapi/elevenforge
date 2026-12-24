/**
 * What a player is worth to a particular club.
 *
 * Market value answers "what is he worth"; these answer the questions a
 * manager actually asks: would he start for us, are we short there, can we do
 * without him, and what would it take to make us sell. Pure functions over
 * rows that are already loaded, so the bot tick, the offer desk and the tests
 * all reach the same verdict.
 */
import {
  MAX_AI_DIRECT_MULTIPLIER,
  MAX_AI_PRICE_MULTIPLIER,
  MIN_AI_ASKING_MULTIPLIER,
  RECENT_SIGNING_DAYS,
  seasonBudgetCents,
} from "@/lib/economy";
import type { DBPlayer } from "@/lib/schema";
import { traitForClub, type AiTrait } from "./profile";
import { euroM } from "@/lib/utils";

type Pos = DBPlayer["position"];
export const POSITIONS: readonly Pos[] = ["GK", "DEF", "MID", "FWD"];

/** Shirts every formation in the game hands out, whatever the shape. */
export const STARTERS: Record<Pos, number> = { GK: 1, DEF: 4, MID: 3, FWD: 3 };
/** Bodies a club wants per position before it calls itself covered. */
export const DEPTH_TARGET: Record<Pos, number> = { GK: 2, DEF: 7, MID: 6, FWD: 6 };
/** More than this in one position is hoarding: nobody buys a fourth keeper. */
export const POSITION_CAP: Record<Pos, number> = { GK: 3, DEF: 10, MID: 10, FWD: 7 };
/**
 * The minimum a club keeps in each position, whatever else it does. Without it
 * a bot sells its last goalkeeper (a backup rates low, so he looks like
 * deadwood) and fields an outfielder in goal for the rest of the season.
 */
export const POSITION_FLOOR: Record<Pos, number> = { GK: 2, DEF: 5, MID: 4, FWD: 4 };

function byStrength(squad: DBPlayer[], pos: Pos, exceptId?: string): DBPlayer[] {
  return squad
    .filter((p) => p.position === pos && p.id !== exceptId)
    .sort((a, b) => b.overall - a.overall);
}

/** Can this player be sold without breaching the positional floor? */
export function isExpendable(p: DBPlayer, squad: DBPlayer[]): boolean {
  return byStrength(squad, p.position).length > POSITION_FLOOR[p.position];
}

export type Standing = "star" | "starter" | "squad" | "surplus";

/** Where a player stands in his own club's pecking order. */
export function standingOf(p: DBPlayer, squad: DBPlayer[]): Standing {
  const rank = byStrength(squad, p.position).findIndex((s) => s.id === p.id);
  if (rank < 0) return "surplus";
  if (rank < STARTERS[p.position]) {
    const better = squad.filter((s) => s.overall > p.overall).length;
    return better < 3 ? "star" : "starter";
  }
  return rank < DEPTH_TARGET[p.position] ? "squad" : "surplus";
}

/** Bugün yedek, yarın as: tavanı takımın son asını geçen genç. Artık sayılmaz. */
export function isProspect(p: DBPlayer, squad: DBPlayer[]): boolean {
  if (p.age > 21) return false;
  const last = byStrength(squad, p.position, p.id)[STARTERS[p.position] - 1];
  return !last || p.potential >= last.overall + 3;
}

export type Fit = {
  kind: "starter" | "depth" | "prospect";
  /** Rating points gained over the man he would replace. */
  gain: number;
  /** Ranking between targets; only comparable within one club. */
  score: number;
};

/**
 * Would this club want him, and as what? Null when it has no use for him.
 *
 * The old test was "better than our squad average minus two", which is true of
 * a sixth striker at a club with one fit left back. It bought names, not a
 * team.
 */
export function fitFor(
  p: DBPlayer,
  squad: DBPlayer[],
  trait: AiTrait,
): Fit | null {
  const own = byStrength(squad, p.position, p.id);
  if (own.length >= POSITION_CAP[p.position]) return null;
  // A player far above the whole dressing room does not come: he has better
  // offers than being the only good player at a club near the bottom.
  const best = squad.reduce((m, s) => Math.max(m, s.overall), 0);
  if (squad.length > 0 && p.overall > best + 6) return null;

  const starters = own.slice(0, STARTERS[p.position]);
  const lastStarter = starters[STARTERS[p.position] - 1];
  // An ageing line is worth renewing before it collapses.
  const ageing = starters.filter((s) => s.age >= 31).length;
  const renewal = p.age <= 27 ? Math.min(2, ageing) : 0;
  const gain = lastStarter ? p.overall - lastStarter.overall : 12;

  const taste =
    (p.age <= 22 ? trait.youthBias * 5 : p.age >= 31 ? -6 : 0) +
    Math.max(0, p.potential - p.overall) * 0.3 * (0.5 + trait.youthBias);

  if (gain + renewal >= 2) {
    return { kind: "starter", gain, score: 10 + (gain + renewal) * 2 + taste };
  }
  const missing = DEPTH_TARGET[p.position] - own.length;
  if (missing > 0 && (!lastStarter || p.overall >= lastStarter.overall - 7)) {
    return { kind: "depth", gain, score: 6 + missing * 3 + gain + taste };
  }
  if (
    trait.youthBias >= 0.6 &&
    p.age <= 21 &&
    lastStarter &&
    p.potential >= lastStarter.overall + 3 &&
    p.overall >= lastStarter.overall - 9
  ) {
    return { kind: "prospect", gain, score: 5 + taste };
  }
  return null;
}

/** How the selling club sees the buyer. */
export type BuyerContext = "rival" | "smaller" | "neutral" | "lower";

/**
 * Two clubs of the same size in the same division fight over the same places,
 * so strengthening one is a cost of its own. A clearly smaller club has to
 * persuade the player as well as his employer.
 */
export function buyerContext(
  seller: { division: number; prestige: number },
  buyer: { division: number; prestige: number } | undefined,
): BuyerContext {
  if (!buyer) return "neutral";
  if (buyer.division > seller.division) return "lower";
  if (
    seller.division === buyer.division &&
    Math.abs(seller.prestige - buyer.prestige) <= 8
  ) {
    return "rival";
  }
  return seller.prestige - buyer.prestige >= 15 ? "smaller" : "neutral";
}

/**
 * What the club asks for a player who is not on the market, as a multiple of
 * his value. Never below MIN_AI_ASKING_MULTIPLIER: see the note there.
 */
export function askingMultiplier(
  p: DBPlayer,
  squad: DBPlayer[],
  trait: AiTrait,
  context: BuyerContext,
): number {
  const standing = standingOf(p, squad);
  const base = isProspect(p, squad)
    ? 1.6
    : { star: 1.65, starter: 1.5, squad: 1.35, surplus: 1.35 }[standing];
  const mood = (0.5 - trait.sellWillingness) * 0.2;
  const asked = Math.max(MIN_AI_ASKING_MULTIPLIER, base + mood);
  if (context === "rival") return asked * 1.1;
  // Stepping down costs extra, but only for a man with a place to lose.
  if ((context === "smaller" || context === "lower") && (standing === "star" || standing === "starter")) {
    return asked * 1.15;
  }
  return asked;
}

/** Kasası dolu kulüp asını ucuza bırakmaz. */
const RICH = 1.2;

type Dealer = { id: string; division: number; prestige: number; balanceCents: number };

/** Kulübün bu alıcıdan isteyeceği rakam, ekranda yazıldığı adıma yuvarlanmış. */
export function askingPriceCents(
  p: DBPlayer,
  squad: DBPlayer[],
  seller: Dealer,
  buyer: { division: number; prestige: number } | undefined,
): number {
  const standing = standingOf(p, squad);
  const plays = standing === "star" || standing === "starter";
  const rich =
    plays &&
    Number(seller.balanceCents) > seasonBudgetCents(seller.prestige, seller.division) * RICH;
  return tidyUp(
    Number(p.marketValueCents) *
      askingMultiplier(p, squad, traitForClub(seller.id), buyerContext(seller, buyer)) *
      (rich ? 1.25 : 1),
  );
}

const tidyUp = (cents: number) => Math.ceil(cents / 10_000_000) * 10_000_000;

/** Üst ligde oynayan as, alt lige inmez; yaşı ilerleyen için bu kural kalkar. */
export function refusesToDrop(
  p: DBPlayer,
  squad: DBPlayer[],
  seller: { division: number },
  buyer: { division: number } | undefined,
): boolean {
  if (!buyer || buyer.division <= seller.division || p.age >= 32) return false;
  const standing = standingOf(p, squad);
  return standing === "star" || standing === "starter";
}

/**
 * The furthest a bot goes in a direct negotiation, as a multiple of value.
 *
 * Between bots the ceiling is higher, because the money never leaves their
 * economy and a bot seller asks at least 1.35×. Against a human it stops at
 * MAX_AI_DIRECT_MULTIPLIER.
 */
export function walkAwayMultiplier(
  fit: Fit,
  trait: AiTrait,
  sellerIsHuman: boolean,
): number {
  const base =
    fit.kind === "starter"
      ? 1.4 + Math.min(8, Math.max(0, fit.gain)) * 0.05
      : fit.kind === "prospect"
        ? 1.35
        : 1.2;
  const reach = base + (trait.bidAggression - 1) * 0.4;
  return Math.min(sellerIsHuman ? MAX_AI_DIRECT_MULTIPLIER : 1.9, reach);
}

/** A signing made in the last couple of weeks: who has him and what he cost. */
export type RecentMove = { clubId: string; priceCents: number };

export function recentSince(now: Date): Date {
  return new Date(now.getTime() - RECENT_SIGNING_DAYS * 24 * 3600 * 1000);
}

/**
 * The most a bot pays the club that currently owns `p`, in cents.
 *
 * For a fresh signing the answer is what that club paid. Everyone in the
 * league saw the fee; without this a manager could sign a free agent at 40%
 * of his value in the morning and sell him to a bot at 115% in the afternoon.
 */
export function capForRecentSigning(
  p: DBPlayer,
  recent: RecentMove | undefined,
  capCents: number,
): number {
  if (!recent || recent.clubId !== p.clubId) return capCents;
  return Math.min(capCents, recent.priceCents);
}

/**
 * Botlara üst üste satan kulübün malı ucuzlar. Doymayan pazarda tek yol her
 * gün satmaktı: bir sezonda €251M gelir. `sold`, kulübün son iki haftada botlara
 * sattığı oyuncu sayısı.
 */
export const demandFactor = (sold: number) => Math.max(0.5, 1 - 0.08 * sold);

/** Ceiling for a fixed-price listing or an auction a human opened. */
export function listingCapCents(p: DBPlayer, recent?: RecentMove, sold = 0): number {
  return capForRecentSigning(
    p,
    recent,
    Math.round(Number(p.marketValueCents) * MAX_AI_PRICE_MULTIPLIER * demandFactor(sold)),
  );
}

/**
 * Why the club said no, in the words a manager would use. Written into
 * `transfer_offers.message`, which the offer desk already prints.
 */
export function refusalReason(
  p: DBPlayer,
  squad: DBPlayer[],
  askingCents: number,
): string {
  switch (standingOf(p, squad)) {
    case "star":
      return `${p.name} takımın en önemli oyuncularından. ${euroM(askingCents)} altında masaya oturmayız.`;
    case "starter":
      return `${p.name} ilk on birimizde oynuyor, bu rakama bırakmayız.`;
    default:
      return `Teklif ${p.name} için düşük, bu rakama satmayız.`;
  }
}

export function counterReason(
  p: DBPlayer,
  squad: DBPlayer[],
  askingCents: number,
  context: BuyerContext,
): string {
  const price = euroM(askingCents);
  if (context === "rival") return `Doğrudan rakibimizsiniz, ${p.name} için ${price} istiyoruz.`;
  const standing = standingOf(p, squad);
  const plays = standing === "star" || standing === "starter";
  if ((context === "smaller" || context === "lower") && plays) {
    return `${p.name} daha küçük bir kulübe gitmeye sıcak bakmıyor. ${price} olursa konuşuruz.`;
  }
  return plays
    ? `${p.name} as oyuncumuz, yerini doldurmak için ${price} istiyoruz.`
    : `${p.name} için ${price} istiyoruz.`;
}
