/**
 * Match simulation engine.
 *
 * Deterministic when given a seed; otherwise uses Math.random. Takes two clubs
 * with their squads, team sheets and tactics, and plays the ninety minutes.
 *
 * ─── The match is played, not announced ─────────────────────────────────
 *
 * The previous engine drew the final score first and then wrote a story around
 * it. That is fast and calibrates easily, and it made most of what a manager
 * does on the day decorative: a red card cost nothing (the man sent off could
 * still score afterwards), a substitution changed a name in the feed and not
 * the football, an injured player finished the game, and a side a goal down
 * with ten minutes left played exactly as it had at kick-off.
 *
 * Now each minute is played in turn. Who is on the pitch, how tired they are,
 * how many of them are left and what the score is decide the next minute's
 * chances. Goals come out of shots, shots out of chances, and every number on
 * the stat panel is a count of things that happened rather than a second story
 * told alongside the first.
 *
 * The expected-goals arithmetic (attack against defence, the midfield edge,
 * the shape overloads) is the same model as before, from lib/engine/power.ts.
 * What changed is that it is re-read as the match changes.
 */
import type { DBPlayer } from "@/lib/schema";
import { familiarity, freshness, slotRating, slotsOf, type Slot } from "@/lib/formations";
import { EMPTY_LINEUP, isAvailable, resolveLineup, type SavedLineup } from "@/lib/lineup";
import { DEFAULT_TACTICS, type Tactics } from "@/lib/tactics";
import { createNarrator, type ShotOrigin, type ShotView } from "./commentary";
import { plannedSeats, type SubPlanItem } from "@/lib/sub-plan";
import { expectedGoals, teamPower, type TeamPower } from "./power";
import { refereeFor } from "./referees";

// ─── Types ────────────────────────────────────────────────────
export type MatchEventType =
  | "start"
  | "goal"
  | "chance"
  | "save"
  | "miss"
  | "corner"
  | "duel"
  | "card"
  | "sub"
  | "injury"
  | "var"
  | "analysis"
  | "half"
  /** Seri penaltılarda tek atış; skoru değil `tally` alanını değiştirir. */
  | "spot"
  | "end";

type SideKey = "home" | "away";

/**
 * A touch on the pitch. `x` runs from the home goal (0) to the away goal
 * (100), `y` from one touchline to the other, for both sides alike.
 */
export type Touch = { id: string; x: number; y: number };

export type MatchEvent = {
  minute: number;
  icon: string;
  type: MatchEventType;
  text: string;
  scorerId?: string;
  assisterId?: string;
  cardPlayerId?: string;
  /** The person the moment is about when he is none of the three above. */
  playerId?: string;
  /** Substitutions: who came on (`playerId` is the one who went off). */
  inId?: string;
  side?: SideKey;
  /**
   * How much this moment matters, 0-3. The replay reads it to decide how
   * long to hold on a line and whether to celebrate.
   */
  weight?: number;
  /** Running score after this event, so the replay can show a live scoreboard. */
  scoreHome?: number;
  scoreAway?: number;
  /** Shots only: chance quality and how it arrived. */
  xg?: number;
  origin?: ShotOrigin;
  /**
   * Topa kim nerede dokundu. Şutta paslar ve vuruş, kornerde bayraktaki
   * kullanan, kart, sakatlık ve ikili mücadelede oyuncunun o anki yeri.
   */
  path?: Touch[];
  /** Topun gittiği yer: şutta kale çizgisi ya da blok, kornerde ortanın düştüğü nokta. */
  end?: { x: number; y: number };
  /** Yalnız "spot": atış gol mü ve atıştan sonra seri kaç kaç. */
  scored?: boolean;
  tally?: { home: number; away: number };
};

export type MatchStats = {
  possessionHome: number;
  possessionAway: number;
  shotsHome: number;
  shotsAway: number;
  shotsOnHome: number;
  shotsOnAway: number;
  cornersHome: number;
  cornersAway: number;
  cardsHome: number;
  cardsAway: number;
  crowdEnergy: number;
  refereeName: string;
  refereeStrictness: number; // 1 (lenient) – 5 (strict)
  /** Expected goals: the summed quality of the chances, to one decimal. */
  xgHome: number;
  xgAway: number;
  /** Absent on matches played before the engine counted them. */
  foulsHome?: number;
  foulsAway?: number;
  /** Rating and minutes for everyone who played, by player id. */
  ratings?: Record<string, { r: number; m: number }>;
  motmId?: string;
  /** Yalnız kupa maçında: tur (0-4) ve penaltılara kaldıysa serinin sonucu. */
  cupRound?: number;
  shootout?: { home: number; away: number };
};

export type MatchSideUpdate = {
  clubId: string;
  goalsFor: number;
  goalsAgainst: number;
  result: "W" | "D" | "L";
  points: number;
};

export type PlayerUpdate = {
  playerId: string;
  rating: number;
  minutes: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  injuredMinutes?: number; // if > 0, injury
  /** Fitness burned: scaled by minutes played, tactics, stamina and age. */
  fitnessDrain?: number;
};

export type MatchResult = {
  homeScore: number;
  awayScore: number;
  events: MatchEvent[];
  stats: MatchStats;
  homeUpdate: MatchSideUpdate;
  awayUpdate: MatchSideUpdate;
  playerUpdates: PlayerUpdate[];
  /** Knock-out ties still level after extra time. */
  shootout?: { home: number; away: number };
};

/** Kept as an alias so existing call sites read naturally. */
export type TacticInput = Tactics;

export type SimInput = {
  homeClubId: string;
  awayClubId: string;
  homeClubName: string;
  awayClubName: string;
  homeSquad: DBPlayer[];
  awaySquad: DBPlayer[];
  homeTactics: TacticInput;
  awayTactics: TacticInput;
  homeCity?: string;
  awayCity?: string;
  // Stadium quality 1-5; bigger pitches/crowds amplify home advantage and
  // the in-game crowd-energy stat.
  homeStadiumLevel?: number;
  // Home prestige 0-100 (clubs.prestige). Scaled into the crowd energy stat.
  homePrestige?: number;
  // Physio tier 0-3 per side: fewer injuries, shorter lay-offs.
  homePhysioTier?: number;
  awayPhysioTier?: number;
  /**
   * The manager's planned changes. The bench looks after everyone the plan does
   * not name, with the substitutions the plan has not claimed.
   */
  homeSubPlan?: SubPlanItem[];
  awaySubPlan?: SubPlanItem[];
  // The managers' saved team sheets. Omitted → the engine auto-picks.
  homeLineup?: SavedLineup;
  awayLineup?: SavedLineup;
  /** A tie needs a winner: extra time, then penalties. */
  knockout?: boolean;
  seed?: number;
  /** Kick-off. Decides who has recovered; the clock on the wall if omitted. */
  now?: Date;
};

// ─── RNG ──────────────────────────────────────────────────────
/**
 * mulberry32. The linear congruential generator this replaces has visibly
 * correlated neighbours, which did not matter when a match drew forty numbers
 * and does now that it draws a thousand.
 */
function createRng(seed: number | undefined) {
  if (seed === undefined) return Math.random;
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// ─── Who does what ────────────────────────────────────────────
// By the slot a man is standing in, not the position on his papers.

/** Share of the side's shots. */
const SHOOTS: Record<string, number> = {
  GK: 0, CB: 0.5, LB: 0.8, RB: 0.8, CDM: 1.2, CM: 2.4, LM: 3.4, RM: 3.4,
  AM: 4.6, LW: 5.4, RW: 5.4, CF: 8, ST: 8.5,
};
/** At corners the big men come up. */
const HEADS: Record<string, number> = {
  GK: 0, CB: 6, LB: 0.8, RB: 0.8, CDM: 2.4, CM: 1.8, LM: 1, RM: 1, AM: 1.4, LW: 1.4, RW: 1.4, CF: 5, ST: 7,
};
/** Share of the side's final balls, open play and crosses. */
const CREATES: Record<string, number> = {
  GK: 0.1, CB: 0.5, LB: 1.6, RB: 1.6, CDM: 1.6, CM: 3, LM: 3, RM: 3, AM: 4.6, LW: 3.6, RW: 3.6, CF: 2.6, ST: 1.8,
};
const CROSSES: Record<string, number> = {
  GK: 0, CB: 0.05, LB: 3, RB: 3, CDM: 0.2, CM: 0.4, LM: 4, RM: 4, AM: 0.6, LW: 4, RW: 4, CF: 0.2, ST: 0.1,
};
const LAUNCHES: Record<string, number> = {
  GK: 3, CB: 4, LB: 1.5, RB: 1.5, CDM: 2.5, CM: 1.5, LM: 0.5, RM: 0.5, AM: 0.4, LW: 0.2, RW: 0.2, CF: 0.6, ST: 0.6,
};
/** Who commits the fouls. */
const FOULS: Record<string, number> = {
  GK: 0.1, CB: 2.6, LB: 2.2, RB: 2.2, CDM: 3.2, CM: 2.2, LM: 1.3, RM: 1.3, AM: 1.2, LW: 1, RW: 1, CF: 1.2, ST: 1.4,
};

/** Average chance quality by how the move arrived. */
const QUALITY: Record<Exclude<ShotOrigin, "penalty">, number> = {
  open: 0.1, counter: 0.17, corner: 0.085, cross: 0.1, solo: 0.11, long: 0.11, freekick: 0.06,
};
const PENALTY_XG = 0.77;
/** Şuttan doğmayan kornerlerin dakika başına olasılığı; geniş oynayan daha çok kazanır. */
const CORNER_RATE = { base: 0.0055, width: 0.0045 };
/** Paslı oyunda ve kontrada topu kendi taşıyıp vuranların payı. */
const UNASSISTED = 0.23;

// ─── Sahanın ölçüleri ─────────────────────────────────────────
// Kayıt yüzdeyle tutulur, mesafeler 105x68 metrelik sahaya göre hesaplanır.
type Point = { x: number; y: number };
const metres = (a: Point, b: Point) => Math.hypot((a.x - b.x) * 1.05, (a.y - b.y) * 0.68);
/** Kayıt onda bir hassasiyette: çizilen yer ile anlatılan yer aynı sayıdan okunur. */
const tenth = (v: number) => Math.round(v * 10) / 10;
/** Rakip kalenin ortasından `d` metre uzakta, eksenden `a` radyan açıda. */
const fromGoal = (d: number, a: number): Point => ({
  x: tenth(100 - (d * Math.cos(a)) / 1.05),
  y: tenth(50 + (d * Math.sin(a)) / 0.68),
});
const outsideBox = (p: Point) => (100 - p.x) * 1.05 > 16.5 || Math.abs(p.y - 50) * 0.68 > 20.16;
const GOAL: Point = { x: 100, y: 50 };
/** Direklerin yanal yeri (7,32 m'lik kale). */
const POSTS = [44.6, 55.4] as const;

/**
 * What goes wrong, how often, and for how long. One day is one match day, so
 * these are matches missed; a torn ligament is most of a season.
 */
const INJURIES: ReadonlyArray<{ name: string; days: [number, number]; w: number }> = [
  { name: "darbe", days: [1, 2], w: 4 },
  { name: "adale zorlanması", days: [2, 5], w: 5 },
  { name: "kasık ağrısı", days: [2, 4], w: 2 },
  { name: "ayak bileği burkulması", days: [3, 7], w: 3 },
  { name: "arka adale yırtığı", days: [8, 15], w: 1.2 },
  { name: "diz bağı yaralanması", days: [18, 32], w: 0.3 },
];

const MAX_SUBS = 5;
/** Minutes at which the bench looks at who is flagging, give or take a few. */
const BENCH_LOOKS = [56, 64, 72, 79];

// ─── State ────────────────────────────────────────────────────
type OnPitch = { p: DBPlayer; slot: number; role: string; since: number; fam: number; booked: boolean };

type Log = {
  p: DBPlayer;
  role: string;
  minutes: number;
  rating: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  injuredDays: number;
};

type Side = {
  key: SideKey;
  name: string;
  slots: Slot[];
  tactics: Tactics;
  on: Array<OnPitch | null>;
  bench: DBPlayer[];
  subsLeft: number;
  /** Planned changes still to come, each with the slot it empties. */
  plan: Array<SubPlanItem & { slot: number }>;
  /** Every slot the plan names, done or not: the bench leaves these men alone. */
  planned: Set<number>;
  looks: number[];
  physio: number;
  boost: number;
  power: TeamPower;
  goals: number;
  shots: number;
  onTarget: number;
  corners: number;
  fouls: number;
  cards: number;
  xg: number;
  /** Ordinary misses already narrated, so the feed stays readable. */
  quiet: number;
  /** Expected goals and shots per minute as things stand. */
  rate: { xg: number; shots: number };
  log: Map<string, Log>;
};

/** Fitness a player burns over a full ninety, given his side's tactics. */
function drainPer90(p: DBPlayer, fatigue: number): number {
  const engine = (p.physical - 70) * 0.05;
  const age = p.age >= 32 ? 1.6 : p.age <= 21 ? -0.4 : 0;
  return Math.max(5, 9.5 + fatigue - engine + age) * (p.position === "GK" ? 0.55 : 1);
}

/** Fill in any dial a caller left out, so the engine always sees seven. */
function normalizeTactics(t: Partial<Tactics> | undefined): Tactics {
  return { ...DEFAULT_TACTICS, ...(t ?? {}) };
}

// ─── Simulate ─────────────────────────────────────────────────
export function simulateMatch(input: SimInput): MatchResult {
  const rng = createRng(input.seed);
  const narrate = createNarrator(rng);
  const referee = refereeFor(input.seed ?? 0);
  const strict = referee.strictness;

  // Stadium boost: base 2.5 + 0.5 per level above 1 (so L5 = +4.5 home).
  const stadiumLevel = clamp(input.homeStadiumLevel ?? 1, 1, 5);
  const homeBoost = 2.5 + (stadiumLevel - 1) * 0.5;
  const derby = Boolean(input.homeCity) && input.homeCity === input.awayCity;

  // Strict refs nudge both sides one tick down on the aggression dials.
  const refShift = strict >= 4 ? -0.4 : strict <= 2 ? 0.3 : 0;

  const pick = <T>(items: readonly T[], weight: (t: T) => number): T | undefined => {
    const w = items.map((t) => Math.max(0, weight(t)));
    const total = w.reduce((a, b) => a + b, 0);
    if (total <= 0) return undefined;
    let r = rng() * total;
    for (let i = 0; i < items.length; i++) {
      r -= w[i];
      if (r < 0) return items[i];
    }
    return items[items.length - 1];
  };

  const makeSide = (key: SideKey): Side => {
    const isHome = key === "home";
    const squad = isHome ? input.homeSquad : input.awaySquad;
    const own = normalizeTactics(isHome ? input.homeTactics : input.awayTactics);
    const saved = (isHome ? input.homeLineup : input.awayLineup) ?? EMPTY_LINEUP;
    const sheet = resolveLineup(squad, own.formation, saved, input.now);
    const slots = slotsOf(own.formation);
    const log = new Map<string, Log>();
    const on = sheet.slots.map((p, slot) => {
      if (!p) return null;
      const role = slots[slot].r;
      log.set(p.id, blank(p, role));
      return { p, slot, role, since: 0, fam: familiarity(p, role), booked: false };
    });
    const plan = (isHome ? input.homeSubPlan : input.awaySubPlan) ?? [];
    const seats = plannedSeats(plan, sheet.slots, squad, own.formation, saved);
    return {
      key,
      name: isHome ? input.homeClubName : input.awayClubName,
      slots,
      tactics: {
        ...own,
        mentality: own.mentality + refShift,
        pressing: own.pressing + refShift,
        aggression: own.aggression + refShift,
      },
      on,
      bench: sheet.bench,
      subsLeft: MAX_SUBS,
      plan: plan.map((item, i) => ({ ...item, slot: seats[i] })),
      planned: new Set(seats),
      looks: BENCH_LOOKS.map((m) => m + Math.floor(rng() * 7)),
      physio: (isHome ? input.homePhysioTier : input.awayPhysioTier) ?? 0,
      boost: isHome ? homeBoost : 0,
      power: teamPower([], own, 0),
      goals: 0, shots: 0, onTarget: 0, corners: 0, fouls: 0, cards: 0, xg: 0, quiet: 0,
      rate: { xg: 0, shots: 0 },
      log,
    };
  };

  function blank(p: DBPlayer, role: string): Log {
    return { p, role, minutes: 0, rating: 0, goals: 0, assists: 0, yellow: 0, red: 0, injuredDays: 0 };
  }

  const home = makeSide("home");
  const away = makeSide("away");
  const other = (s: Side) => (s === home ? away : home);
  const pitch = (s: Side) => s.on.filter((o): o is OnPitch => o !== null);
  const rate = (s: Side, id: string, delta: number) => {
    const l = s.log.get(id);
    if (l) l.rating += delta;
  };

  const fitnessNow = (s: Side, o: OnPitch, minute: number) =>
    Math.max(35, o.p.fitness - (drainPer90(o.p, s.power.fatigue) * 1.5 * (minute - o.since)) / 90);

  /**
   * What the score does to a plan. A side behind late on commits men forward
   * and leaves space; a side ahead sits on it. Small, and symmetrical.
   */
  const urgency = (s: Side, minute: number): Tactics => {
    const diff = s.goals - other(s).goals;
    if (diff === 0 || minute < 60) return s.tactics;
    const late = minute >= 76 ? 1 : 0.5;
    return diff < 0
      ? { ...s.tactics, mentality: s.tactics.mentality + late, tempo: s.tactics.tempo + late * 0.6 }
      : { ...s.tactics, mentality: s.tactics.mentality - late * 0.7 };
  };

  let possessionSum = 0;
  let possessionTicks = 0;
  let possession = 50;

  /** Re-price both sides against each other from who is on the pitch NOW. */
  const reprice = (minute: number) => {
    for (const s of [home, away]) {
      s.power = teamPower(
        pitch(s).map((o) => ({
          position: o.p.position,
          role: o.role,
          familiarity: o.fam,
          pace: o.p.pace,
          shooting: o.p.shooting,
          passing: o.p.passing,
          defending: o.p.defending,
          physical: o.p.physical,
          goalkeeping: o.p.goalkeeping,
          overall: o.p.overall,
          morale: o.p.morale,
          fitness: fitnessNow(s, o, minute),
        })),
        urgency(s, minute),
        s.boost,
      );
    }
    const { midGap, ...even } = expectedGoals(home, away, derby);
    for (const s of [home, away]) {
      // Eksik kalan çıkamaz: güç kaybı tek başına gol hızını beşte bir düşürüyordu, gerçekte üçte bir.
      const xg = even[s.key] * Math.pow(0.84, 11 - pitch(s).length);
      s.rate = { xg: xg / 90, shots: (Math.max(4.5, xg * 3.4 + 5) * s.power.shotVolume) / 90 };
    }
    const pull = home.power.possessionPull - away.power.possessionPull;
    possession = clamp(50 + midGap * 1.1 + pull * 0.5, 26, 74);
  };

  // ─── The feed ──────────────────────────────────────────────
  const events: MatchEvent[] = [];
  const emit = (e: Omit<MatchEvent, "scoreHome" | "scoreAway">) => {
    events.push({ ...e, scoreHome: home.goals, scoreAway: away.goals });
  };

  /** From a side's own view (it attacks towards x = 100) to pitch coordinates. */
  const at = (s: Side, x: number, y: number) => {
    const onRecord = (v: number) => tenth(clamp(s.key === "home" ? v : 100 - v, 0, 100));
    return { x: onRecord(x), y: onRecord(y) };
  };
  const touch = (s: Side, id: string, x: number, y: number): Touch => ({ id, ...at(s, x, y) });
  /** Top `x` derinliğindeyken takım bloğunda bu yerin durduğu nokta. */
  const post = (s: Side, o: OnPitch, x: number): Point => {
    const slot = s.slots[o.slot];
    return { x: clamp(4 + 0.6 * x, 12, 51) + ((74 - slot.y) / 54) * 39, y: slot.x };
  };
  /** Dokunuş oyuncunun kendi şeridine yakın olur: sol bek sağ kanattan pas vermez. */
  const lane = (s: Side, o: OnPitch, y: number) => 0.65 * s.slots[o.slot].x + 0.35 * y;
  /** Topa en uygun adam: mevkisinin işi ve o noktaya yakınlığı. */
  const pickNear = (s: Side, men: OnPitch[], p: Point, weight: (o: OnPitch) => number) =>
    pick(men, (o) => weight(o) * Math.exp(-metres(post(s, o, p.x), p) / 14));
  /** Oyuncunun o anki yeri: bloktaki yerinin on metre çevresi. */
  const whereabouts = (s: Side, o: OnPitch) => {
    const p = post(s, o, 25 + rng() * 45);
    return at(
      s,
      o.role === "GK" ? 3 + rng() * 9 : clamp(p.x + (rng() - 0.5) * 19, 6, 94),
      clamp(p.y + (rng() - 0.5) * 29, 4, 96),
    );
  };
  const flank = (s: Side, o: OnPitch | undefined) => {
    const x = o ? s.slots[o.slot].x : 50;
    return x < 42 ? 0 : x > 58 ? 1 : rng() < 0.5 ? 0 : 1;
  };

  // ─── Shots ─────────────────────────────────────────────────
  const rollOrigin = (s: Side): Exclude<ShotOrigin, "penalty" | "freekick"> => {
    const t = s.tactics;
    const table: Array<["open" | "counter" | "corner" | "cross" | "solo" | "long", number]> = [
      ["cross", 0.1 + t.width * 0.05],
      ["long", 0.04 + t.passingStyle * 0.045],
      ["counter", 0.06 + (4 - t.mentality) * 0.022 + (4 - t.defLine) * 0.018],
      ["corner", 0.15],
      ["solo", 0.1],
      ["open", 0.3],
    ];
    return (pick(table, ([, w]) => w) ?? table[5])[0];
  };

  /** Kaleye 19-29 metre ve kale çizgisine en az 17,5: hep ceza sahasının dışında. */
  const freeKickSpot = (): Point => {
    const d = 19 + rng() * 10;
    return fromGoal(d, (rng() + rng() - 1) * Math.acos(17.5 / d));
  };

  /** `from`: serbest vuruşun yeri; öteki şutlarda yer, pozisyonun kalitesinden çıkar. */
  const shoot = (s: Side, minute: number, origin: ShotOrigin, from?: Point) => {
    const foe = other(s);
    const men = pitch(s);
    const outfield = men.filter((o) => o.role !== "GK");
    if (outfield.length === 0) return;
    const keeper = pitch(foe).find((o) => o.role === "GK");

    const skill = (o: OnPitch) => o.p.shooting * o.fam;
    const dead = origin === "penalty" || origin === "freekick";
    const shooter = dead
      ? outfield.reduce((a, b) =>
          (origin === "penalty" ? skill(b) > skill(a) : skill(b) + b.p.passing > skill(a) + a.p.passing) ? b : a)
      : pick(outfield, (o) => ((origin === "corner" ? HEADS : SHOOTS)[o.role] ?? 1) * Math.pow(skill(o) / 70, 2));
    if (!shooter) return;

    // Quality: the move's own average, scaled so that a side's shots add up to
    // the expected goals its football deserves.
    const kick = origin === "freekick" ? (from ?? freeKickSpot()) : undefined;
    let xg: number;
    if (origin === "penalty") xg = PENALTY_XG;
    else {
      const fair = s.rate.xg / Math.max(0.001, s.rate.shots);
      // Ortalaması hepsinde 1. Akan oyunda şutların %42'si uzaktan ve ucuz.
      const luck = kick
        ? 0.35 + 0.13 * (29 - metres(kick, GOAL))
        : origin === "open" || origin === "solo" || origin === "long"
          ? rng() < 0.42 ? 0.22 + rng() * 0.3 : 0.92 + rng() * 1.07
          : 0.35 + rng() * 1.3;
      xg = clamp(QUALITY[origin] * luck * (fair / 0.112), 0.015, 0.62);
    }
    // The finisher against the men who usually shoot for this side; how good
    // the side is as a whole, and the keeper's share, are already in the rate.
    const usual = outfield.reduce((sum, o) => sum + (SHOOTS[o.role] ?? 1) * skill(o), 0) /
      Math.max(0.1, outfield.reduce((sum, o) => sum + (SHOOTS[o.role] ?? 1), 0));
    const finish = 1 + clamp((skill(shooter) - usual) / 80, -0.3, 0.3);
    const stop = keeper ? clamp((keeper.p.goalkeeping * keeper.fam - 82) / 260, -0.08, 0.08) : -0.6;
    const chance = clamp(xg * finish - (origin === "penalty" ? stop : 0), 0.01, 0.94);

    s.shots++;
    s.xg += xg;
    // Kornerden gelen şut sahada kornerle başlar: sayılmazsa istatistik yalan söyler.
    if (origin === "corner") s.corners++;

    const spot = kick ?? shotSpot(s, shooter, origin, xg);
    const { path, passer } = buildUp(s, shooter, origin, spot);

    const base = {
      minute, side: s.key, xg: Number(xg.toFixed(2)), origin, path,
      playerId: shooter.p.id,
    };
    const big = xg >= 0.2;
    const view: ShotView = {
      outside: outsideBox(spot),
      close: metres(spot, GOAL) < 9,
      big,
      again: events.some((e) => e.xg !== undefined && (e.scorerId ?? e.playerId) === shooter.p.id),
    };
    const player = shooter.p.name;

    // ── In ──
    if (rng() < chance) {
      // Ofsayt pastan doğar: pası olmayan golde VAR'a gidilmez.
      if (passer && origin !== "corner" && rng() < 0.045) {
        emit({
          ...base, icon: "🚫", type: "var", weight: 2,
          end: at(s, 100, 46 + rng() * 8),
          text: narrate.offside({ player }),
        });
        s.shots--;
        s.xg -= xg;
        return;
      }
      s.goals++;
      s.onTarget++;
      const l = s.log.get(shooter.p.id);
      if (l) l.goals++;
      rate(s, shooter.p.id, origin === "penalty" ? 0.7 : 1);
      if (passer) {
        const a = s.log.get(passer.p.id);
        if (a) a.assists++;
        rate(s, passer.p.id, 0.6);
      }
      if (keeper) rate(foe, keeper.p.id, -0.34 + xg * 0.3);
      for (const o of pitch(foe)) if (/^(CB|LB|RB)$/.test(o.role)) rate(foe, o.p.id, -0.16);
      const state =
        s.goals === 1 && foe.goals === 0 ? "opened"
          : s.goals === foe.goals ? "equalised"
            : s.goals === foe.goals + 1 ? "ahead"
              : s.goals > foe.goals ? "extended" : "consolation";
      const into = 45.5 + rng() * 9;
      emit({
        ...base, icon: "⚽", type: "goal", weight: 3,
        playerId: undefined, scorerId: shooter.p.id, assisterId: passer?.p.id,
        end: at(s, 100, into),
        text: narrate.goal({
          ...view, scorer: player, assister: passer?.p.name, fromKeeper: passer?.role === "GK",
          central: Math.abs(into - 50) < 1.3, minute,
          scoringClubName: s.name, concedingClubName: foe.name,
          runningHome: home.goals, runningAway: away.goals, derby, origin, state,
        }),
      });
      reprice(minute);
      return;
    }

    // ── Not in ──
    const r = rng();
    const oneSide = rng() < 0.5 ? 0 : 1;
    if (origin === "penalty") {
      const saved = r < 0.72 && keeper;
      const hitPost = !saved && rng() < 0.3;
      if (saved) {
        s.onTarget++;
        rate(foe, keeper.p.id, 1);
      }
      rate(s, shooter.p.id, -0.7);
      emit({
        ...base, icon: saved ? "🧤" : "↗", type: saved ? "save" : "miss", weight: 3,
        end: saved ? at(s, 98, 50 + (oneSide ? 1 : -1) * (2 + rng() * 2.5))
          : at(s, 100, hitPost ? POSTS[oneSide] : oneSide ? 59 : 41),
        text: saved
          ? narrate.penaltySaved({ player, keeper: keeper.p.name })
          : narrate.penaltyMissed({ player, post: hitPost }),
      });
      return;
    }
    if (r < 0.29 && keeper) {
      s.onTarget++;
      rate(s, shooter.p.id, 0.08);
      rate(foe, keeper.p.id, 0.04 + xg * 0.8);
      emit({
        ...base, icon: "🧤", type: "save", weight: big ? 2 : 1,
        end: at(s, 98, 46 + rng() * 8),
        text: narrate.save({ ...view, player, keeper: keeper.p.name }),
      });
      if (rng() < 0.35) corner(s, minute, spot.y);
      return;
    }
    if (r < 0.32) {
      emit({
        ...base, icon: "↗", type: "miss", weight: 2, end: at(s, 100, POSTS[oneSide]),
        text: narrate.woodwork({ player }),
      });
      return;
    }
    rate(s, shooter.p.id, big ? -0.14 : -0.02);
    const blocked = r < 0.56;
    // Ordinary misses are counted always and narrated a handful of times: a
    // feed with fourteen "wide of the post" lines is noise, not drama.
    if (big || s.quiet < 5) {
      if (!big) s.quiet++;
      if (blocked) {
        // Savunmacı şutun önünde, kaleye doğru üç metre ileride.
        const k = 3.2 / metres(spot, GOAL);
        emit({
          ...base, icon: "↗", type: "chance", weight: big ? 2 : 1,
          end: at(s, spot.x + (100 - spot.x) * k, spot.y + (50 - spot.y) * k),
          text: narrate.blocked({ ...view, player, clubName: s.name }),
        });
      } else {
        const wide = 1 + rng() * 9;
        emit({
          ...base, icon: "↗", type: "miss", weight: big ? 2 : 1,
          end: at(s, 100, POSTS[oneSide] + (oneSide ? wide : -wide)),
          text: narrate.miss({ ...view, player, narrow: wide < 3.5 }),
        });
      }
    }
    if (blocked && rng() < 0.4) corner(s, minute, spot.y);
  };

  /** Pahalı pozisyon kaleye yakın çizilir; uzaklık kalitenin tersine gider. */
  function shotSpot(s: Side, shooter: OnPitch, origin: ShotOrigin, xg: number): Point {
    if (origin === "penalty") return { x: 89.5, y: 50 };
    if (origin === "corner") return { x: 92 + rng() * 3, y: 42 + rng() * 16 };
    const d = clamp(4.6 * Math.pow(0.4 / xg, 0.74) * (0.9 + rng() * 0.2), 4, origin === "cross" ? 14 : 30);
    const a = (rng() + rng() - 1) * (d < 16 ? 1.01 : 0.73);
    // Kanattaki adam çoğu zaman kendi tarafından vurur.
    const own = Math.sign(s.slots[shooter.slot].x - 50);
    return fromGoal(d, own && Math.sign(a) !== own && rng() < 0.6 ? -a : a);
  }

  /** Topun şuta kadar yolu ve son pası veren. Duran topta yalnız vuruş vardır. */
  function buildUp(s: Side, shooter: OnPitch, origin: ShotOrigin, spot: Point): { path: Touch[]; passer?: OnPitch } {
    const shot = touch(s, shooter.p.id, spot.x, spot.y);
    if (origin === "penalty" || origin === "freekick") return { path: [shot] };
    const mates = pitch(s).filter((o) => o.role !== "GK" && o !== shooter);
    const passing = (o: OnPitch) => Math.pow(o.p.passing / 70, 2);
    let passer: OnPitch | undefined;
    let ball: Point = spot;
    if (origin === "corner") {
      passer = pick(mates, (o) => (CREATES[o.role] ?? 1) * passing(o));
      ball = { x: 100, y: rng() < 0.5 ? 0 : 100 };
    } else if (origin === "cross") {
      passer = pick(mates, (o) => (CROSSES[o.role] ?? 1) * passing(o));
      const wide = 4 + rng() * 10;
      ball = { x: 86 + rng() * 9, y: flank(s, passer) ? 100 - wide : wide };
    } else if (origin === "long") {
      passer = pick(pitch(s).filter((o) => o !== shooter), (o) => (LAUNCHES[o.role] ?? 1) * passing(o));
      if (passer) {
        ball = { x: passer.role === "GK" ? 5 + rng() * 8 : 18 + rng() * 14, y: lane(s, passer, 20 + rng() * 60) };
      }
    } else if (origin !== "solo" && rng() >= UNASSISTED) {
      ball = origin === "counter"
        ? { x: 50 + rng() * 14, y: 22 + rng() * 56 }
        : { x: spot.x - 10 - rng() * 10, y: clamp(spot.y + (rng() - 0.5) * 50, 8, 92) };
      passer = pickNear(s, mates, ball, (o) => (CREATES[o.role] ?? 1) * passing(o));
      if (passer) ball.y = lane(s, passer, ball.y);
    }
    if (!passer) {
      // Pas yok: topu kendisi taşır.
      const run = origin === "solo" ? 22 + rng() * 12 : 8 + rng() * 8;
      const y = clamp(lane(s, shooter, spot.y + (rng() - 0.5) * 40), spot.y - 22, spot.y + 22);
      return { path: [touch(s, shooter.p.id, spot.x - run, clamp(y, 4, 96)), shot] };
    }
    const path = [touch(s, passer.p.id, ball.x, ball.y), shot];
    if (origin === "corner") return { path, passer };
    if (origin === "long") {
      // Havadan en çok 48 metre: gerisini topu indiren taşır.
      const k = 48 / metres(ball, spot);
      if (k < 0.9) {
        path.splice(1, 0, touch(s, shooter.p.id, ball.x + (spot.x - ball.x) * k, ball.y + (spot.y - ball.y) * k));
      }
      return { path, passer };
    }
    const deep = { x: ball.x - 12 - rng() * 10, y: clamp(ball.y + (rng() - 0.5) * 40, 10, 90) };
    const starter = pickNear(s, mates.filter((o) => o !== passer), deep, (o) => LAUNCHES[o.role] ?? 1);
    if (starter) path.unshift(touch(s, starter.p.id, deep.x, lane(s, starter, deep.y)));
    return { path, passer };
  }

  /**
   * Her korner sayılır, üçte biri anlatılır. `y` topun çıktığı yan: kurtarışın
   * ya da blokun devamıdır, o yüzden canlı oynatımda da görünür.
   */
  function corner(s: Side, minute: number, y?: number) {
    s.corners++;
    if (rng() >= 0.3) return;
    const taker = pick(
      pitch(s).filter((o) => o.role !== "GK"),
      (o) => (CREATES[o.role] ?? 1) * Math.pow(o.p.passing / 70, 2),
    );
    if (!taker) return;
    emit({
      minute, icon: "🚩", type: "corner", weight: y === undefined ? 0 : 1, side: s.key,
      playerId: taker.p.id,
      path: [touch(s, taker.p.id, 100, (y ?? rng() * 100) < 50 ? 0 : 100)],
      end: at(s, 91 + rng() * 5, 40 + rng() * 20),
      text: narrate.corner({ taker: taker.p.name, clubName: s.name, again: s.corners > 1 }),
    });
  }

  // ─── Changes ───────────────────────────────────────────────
  const swap = (s: Side, out: OnPitch, inP: DBPlayer, minute: number) => {
    leave(s, out, minute);
    s.subsLeft--;
    s.bench = s.bench.filter((p) => p.id !== inP.id);
    s.on[out.slot] = { p: inP, slot: out.slot, role: out.role, since: minute, fam: familiarity(inP, out.role), booked: false };
    s.log.set(inP.id, blank(inP, out.role));
    emit({
      minute, icon: "🔄", type: "sub", weight: 1, side: s.key,
      playerId: out.p.id, inId: inP.id,
      text: `${out.p.name} çıktı, ${inP.name} oyuna girdi.`,
    });
  };
  /** Off the pitch, for whatever reason: bank his minutes. */
  const leave = (s: Side, o: OnPitch, minute: number) => {
    const l = s.log.get(o.p.id);
    if (l) l.minutes += minute - o.since;
    s.on[o.slot] = null;
  };
  /** Never bring back someone who has already played, or cannot. */
  const fresh = (s: Side, p: DBPlayer) => isAvailable(p, input.now) && !s.log.has(p.id);
  const cover = (s: Side, role: string, kept: readonly SubPlanItem[] = []): DBPlayer | undefined => {
    const options = s.bench.filter((p) => fresh(s, p) && !kept.some((item) => item.inId === p.id));
    return options.reduce<DBPlayer | undefined>(
      (best, p) => (!best || slotRating(p, role) > slotRating(best, role) ? p : best),
      undefined,
    );
  };

  /** Planın çıkaracağı oyuncu; o yere maç içinde biri girdiyse değişiklik yapılmış sayılır. */
  const plannedOut = (s: Side, item: Side["plan"][number]): OnPitch | null => {
    const out = s.on[item.slot] ?? null;
    return out?.since === 0 ? out : null;
  };
  /** Sırası gelmemiş değişiklikler: hakları ve adamları kulübeye harcatılmaz. */
  const waiting = (s: Side) => s.plan.filter((item) => plannedOut(s, item));

  const plannedChanges = (s: Side, minute: number): boolean => {
    let changed = false;
    for (const item of s.plan.filter((x) => x.minute === minute)) {
      s.plan = s.plan.filter((x) => x !== item);
      const out = plannedOut(s, item);
      const lead = s.goals - other(s).goals;
      const holds = item.when === "behind" ? lead < 0 : item.when === "ahead" ? lead > 0 : true;
      if (!out || !holds || s.subsLeft === 0) continue;
      // Adı yazan kulübede değilse o yerin en iyi yedeği girer; kaleciyle saha
      // oyuncusu ancak menajer adını yazdıysa yer değiştirir.
      const named = s.bench.find((p) => p.id === item.inId && fresh(s, p));
      const inP = named ?? cover(s, out.role, waiting(s));
      if (!inP || (!named && (inP.position === "GK") !== (out.role === "GK"))) continue;
      swap(s, out, inP, minute);
      changed = true;
    }
    return changed;
  };

  /** Outside the plan: whoever is flagging most comes off for the best man available. */
  const benchChanges = (s: Side, minute: number): boolean => {
    const kept = waiting(s);
    let changed = false;
    for (let n = 0; n < (minute < 60 ? 1 : 2) && s.subsLeft - kept.length > 1; n++) {
      let best: { out: OnPitch; inP: DBPlayer; gain: number } | null = null;
      for (const o of pitch(s)) {
        if (o.role === "GK" || o.since > 0 || s.planned.has(o.slot)) continue;
        const inP = cover(s, o.role, kept);
        if (!inP || inP.position === "GK") continue;
        const tired = freshness(fitnessNow(s, o, minute)) / freshness(o.p.fitness);
        const now = slotRating(o.p, o.role) * tired - (o.booked ? 2.5 : 0);
        const gain = slotRating(inP, o.role) - now;
        if (!best || gain > best.gain) best = { out: o, inP, gain };
      }
      if (!best || best.gain < -2.5) break;
      swap(s, best.out, best.inP, minute);
      changed = true;
    }
    return changed;
  };

  // ─── Fouls, cards, penalties ───────────────────────────────
  const foul = (s: Side, minute: number): boolean => {
    const foe = other(s);
    const men = pitch(s);
    const o = pick(men, (m) =>
      (FOULS[m.role] ?? 1) *
      (1 + clamp((78 - m.p.defending * m.fam) / 90, -0.2, 0.5)) *
      (m.booked ? 0.55 : 1) *
      (2 - freshness(fitnessNow(s, m, minute))));
    if (!o) return false;
    s.fouls++;
    let changed = false;

    const box = o.role !== "GK" && rng() < 0.012 * referee.penalties * clamp(foe.rate.xg * 60, 0.5, 1.8);
    const kick = !box && rng() < 0.05 ? freeKickSpot() : undefined;
    const heat = Math.sqrt(s.power.cardRisk);
    const red = rng() < 0.0011 * strict * heat;
    const yellow = !red && rng() < (0.05 + 0.044 * strict) * heat * (o.booked ? 0.55 : 1) * (box ? 1.6 : 1);
    if (red || yellow) {
      const off = red || o.booked;
      const l = s.log.get(o.p.id);
      s.cards++;
      if (l) {
        if (off) l.red = 1;
        else l.yellow = 1;
      }
      rate(s, o.p.id, off ? -1.4 : -0.25);
      emit({
        minute, icon: off ? "🟥" : "🟨", type: "card", weight: off ? 2 : 1, side: s.key,
        cardPlayerId: o.p.id,
        // Faul nerede yapıldıysa vuruş oradan: penaltıda ceza sahası, tehlikeli serbest vuruşta topun yeri.
        path: [{
          id: o.p.id,
          ...(box ? at(foe, 86 + rng() * 9, 28 + rng() * 44) : kick ? at(foe, kick.x, kick.y) : whereabouts(s, o)),
        }],
        text: narrate.card({
          player: o.p.name, kind: red ? "red" : off ? "second" : "yellow", foul: box || kick !== undefined,
        }),
      });
      if (off) {
        leave(s, o, minute);
        changed = true;
        // Without a keeper the match is over: somebody else makes way.
        if (o.role === "GK") {
          const inP = s.bench.find((p) => p.position === "GK" && fresh(s, p));
          const makesWay = pitch(s).reduce<OnPitch | null>(
            (a, b) => (!a || (SHOOTS[b.role] ?? 0) > (SHOOTS[a.role] ?? 0) ? b : a), null);
          if (inP && makesWay && s.subsLeft > 0) {
            swap(s, makesWay, inP, minute);
            const moved = s.on[makesWay.slot];
            s.on[makesWay.slot] = null;
            if (moved) s.on[o.slot] = { ...moved, slot: o.slot, role: "GK", fam: familiarity(inP, "GK") };
          }
        }
      } else o.booked = true;
    }
    if (box) {
      if (changed) reprice(minute);
      shoot(foe, minute, "penalty");
    } else if (kick) shoot(foe, minute, "freekick", kick);
    return changed;
  };

  const injury = (s: Side, minute: number): boolean => {
    const o = pick(pitch(s), (m) =>
      (m.role === "GK" ? 0.25 : 1) *
      (1 + Math.max(0, 84 - fitnessNow(s, m, minute)) / 22) *
      (m.p.age >= 31 ? 1.35 : 1));
    if (!o) return false;
    const kind = pick(INJURIES, (i) => i.w) ?? INJURIES[0];
    const [lo, hi] = kind.days;
    const days = Math.max(1, Math.round((lo + rng() * (hi - lo)) / (1 + s.physio * 0.25)));
    const l = s.log.get(o.p.id);
    if (l) l.injuredDays = days;
    emit({
      minute, icon: "🩹", type: "injury", weight: 2, side: s.key, playerId: o.p.id,
      path: [{ id: o.p.id, ...whereabouts(s, o) }],
      text: narrate.injury({ player: o.p.name, name: kind.name, days }),
    });
    const inP = s.subsLeft > 0 ? cover(s, o.role) : undefined;
    if (inP) swap(s, o, inP, minute);
    else leave(s, o, minute);
    return true;
  };

  // ─── Ninety minutes ────────────────────────────────────────
  reprice(0);
  emit({
    minute: 0, icon: "🎬", type: "start", weight: 1,
    text: narrate.kickoff({
      homeClubName: home.name, awayClubName: away.name,
      referee: referee.name, strictness: strict, derby,
      crowd: 50 + (stadiumLevel - 1) * 6 + ((input.homePrestige ?? 50) - 50) * 0.15,
    }),
  });

  const play = (from: number, to: number, pace: number, commentAt: number[]) => {
    for (let minute = from; minute <= to; minute++) {
      if (minute % 10 === 0) reprice(minute);
      possessionSum += possession;
      possessionTicks++;
      const first = rng() < 0.5 ? home : away;
      for (const s of [first, other(first)]) {
        let changed = plannedChanges(s, minute);
        if (s.looks.includes(minute)) changed = benchChanges(s, minute) || changed;

        // Tired legs hurt themselves; how hard you go in decides how often.
        const men = pitch(s);
        const legs = men.reduce((sum, o) => sum + Math.max(0, 82 - o.p.fitness), 0) / Math.max(1, men.length);
        if (rng() < (0.105 / 90) * s.power.injuryRisk * (1 - s.physio * 0.18) * (1 + legs / 18)) {
          changed = injury(s, minute) || changed;
        }
        if (rng() < 0.12 * Math.pow(s.power.cardRisk, 0.6)) changed = foul(s, minute) || changed;
        if (changed) reprice(minute);

        // Teams open up as the match goes on.
        if (rng() < s.rate.shots * pace * (0.86 + (minute / 90) * 0.28)) shoot(s, minute, rollOrigin(s));
        if (rng() < CORNER_RATE.base + s.tactics.width * CORNER_RATE.width) corner(s, minute);
      }
      if (rng() < 0.03) {
        const s = rng() * 100 < possession ? home : away;
        const o = pick(pitch(s), (m) => (m.role === "GK" ? 0 : (FOULS[m.role] ?? 1)));
        if (o) {
          emit({
            minute, icon: "⚔", type: "duel", weight: 0, side: s.key, playerId: o.p.id,
            path: [touch(s, o.p.id, 38 + rng() * 26, lane(s, o, 15 + rng() * 70))],
            text: narrate.duel({ player: o.p.name }),
          });
          rate(s, o.p.id, 0.1);
        }
      }
      if (commentAt.includes(minute)) {
        // Said about the match so far, not about the numbers on paper.
        const gap = home.xg - away.xg + (possession - 50) / 25;
        emit({
          minute, icon: "🧠", type: "analysis", weight: 0,
          text: narrate.analysis({
            mood: Math.abs(gap) >= 0.9 ? "dominant" : (home.xg + away.xg) / minute > 0.034 ? "open" : "tight",
            clubName: gap >= 0 ? home.name : away.name,
          }),
        });
      }
    }
  };

  const board = () => ({
    homeClubName: home.name, awayClubName: away.name, home: home.goals, away: away.goals,
  });

  play(1, 45, 1, [18 + Math.floor(rng() * 20)]);
  emit({
    minute: 45, icon: "⏸", type: "half", weight: 1,
    text: narrate.halfTime({ ...board(), shotsHome: home.shots, shotsAway: away.shots }),
  });
  play(46, 90, 1, [54 + Math.floor(rng() * 20)]);

  let length = 90;
  let shootout: MatchResult["shootout"];
  if (input.knockout && home.goals === away.goals) {
    const pause = (minute: 90 | 105 | 120) =>
      emit({ minute, icon: "⏸", type: "half", weight: 1, text: narrate.extraTime(minute, board()) });
    length = 120;
    home.subsLeft++;
    away.subsLeft++;
    pause(90);
    play(91, 105, 0.85, []);
    pause(105);
    play(106, 120, 0.85, []);
    if (home.goals === away.goals) {
      pause(120);
      shootout = penalties();
    }
  }

  /** Bütün atışlar aynı kaleye (x = 100): seri penaltılarda kale değişmez. */
  function penalties(): { home: number; away: number } {
    const order = (s: Side) =>
      pitch(s).filter((o) => o.role !== "GK").sort((a, b) => b.p.shooting - a.p.shooting);
    const takers = { home: order(home), away: order(away) };
    const tally = { home: 0, away: 0 };
    const kick = (s: Side, n: number) => {
      const list = takers[s.key];
      const taker = list[n % Math.max(1, list.length)];
      const keeper = pitch(other(s)).find((o) => o.role === "GK");
      if (!taker) return;
      const p = 0.76 + (taker.p.shooting - 75) * 0.004 - ((keeper?.p.goalkeeping ?? 40) - 82) * 0.004;
      const scored = rng() < clamp(p, 0.45, 0.93);
      const saved = !scored && keeper !== undefined && rng() < 0.7;
      if (scored) tally[s.key]++;
      const aim = (rng() < 0.5 ? -1 : 1) * (scored || saved ? 2 + rng() * 2.5 : 8 + rng() * 3);
      emit({
        minute: 120, icon: scored ? "⚽" : saved ? "🧤" : "↗", type: "spot", weight: 1, side: s.key,
        scorerId: taker.p.id, scored, tally: { ...tally },
        path: [{ id: taker.p.id, x: 89.5, y: 50 }],
        end: { x: saved ? 98 : 100, y: tenth(50 + aim) },
        text: narrate.spot({
          player: taker.p.name, keeper: keeper?.p.name ?? "",
          result: scored ? "scored" : saved ? "saved" : "missed",
        }),
      });
    };
    for (let n = 0; n < 5; n++) {
      for (const s of [home, away]) {
        kick(s, n);
        const left = { home: 5 - n - 1, away: s === home ? 5 - n : 5 - n - 1 };
        if (tally.home > tally.away + left.away || tally.away > tally.home + left.home) return tally;
      }
    }
    for (let n = 5; n < 60; n++) {
      kick(home, n);
      kick(away, n);
      if (tally.home !== tally.away) return tally;
    }
    tally[rng() < 0.5 ? "home" : "away"]++;
    return tally;
  }

  emit({ minute: length, icon: "🏁", type: "end", weight: 2, text: narrate.fullTime({ ...board(), shootout }) });

  // ─── Reckoning ─────────────────────────────────────────────
  for (const s of [home, away]) {
    for (const o of pitch(s)) {
      const l = s.log.get(o.p.id);
      if (l) l.minutes += length - o.since;
    }
  }

  const playerUpdates: PlayerUpdate[] = [];
  const ratings: NonNullable<MatchStats["ratings"]> = {};
  let motm: { id: string; r: number } | null = null;
  for (const s of [home, away]) {
    const foe = other(s);
    const foeMen = [...foe.log.values()];
    const level = foeMen.reduce((sum, l) => sum + l.p.overall, 0) / Math.max(1, foeMen.length);
    const outcome = Math.sign(s.goals - foe.goals);
    for (const l of s.log.values()) {
      const share = clamp(l.minutes / 90, 0.1, 1);
      const back = l.role === "GK" ? 0.4 : /^(CB|LB|RB)$/.test(l.role) ? 0.45 : l.role === "CDM" ? 0.2 : 0;
      const quality = clamp((slotRating(l.p, l.role) - level) / 28, -0.5, 0.5);
      const raw =
        6.5 +
        l.rating +
        (quality + outcome * 0.22 + (rng() + rng() - 1) * 0.55 + (foe.goals === 0 ? back : 0)) * share;
      const r = Number(clamp(raw, 4, 9.9).toFixed(1));
      ratings[l.p.id] = { r, m: l.minutes };
      if (!motm || r + (outcome > 0 ? 0.15 : 0) > motm.r) motm = { id: l.p.id, r: r + (outcome > 0 ? 0.15 : 0) };
      playerUpdates.push({
        playerId: l.p.id,
        rating: r,
        minutes: l.minutes,
        goals: l.goals,
        assists: l.assists,
        yellow: l.yellow,
        red: l.red,
        injuredMinutes: l.injuredDays > 0 ? l.injuredDays * 24 * 60 : undefined,
        fitnessDrain: Math.round((drainPer90(l.p, s.power.fatigue) * l.minutes) / 90),
      });
    }
  }

  const possessionHome = Math.round(possessionSum / Math.max(1, possessionTicks));
  const stats: MatchStats = {
    possessionHome,
    possessionAway: 100 - possessionHome,
    shotsHome: home.shots,
    shotsAway: away.shots,
    shotsOnHome: home.onTarget,
    shotsOnAway: away.onTarget,
    cornersHome: home.corners,
    cornersAway: away.corners,
    cardsHome: home.cards,
    cardsAway: away.cards,
    foulsHome: home.fouls,
    foulsAway: away.fouls,
    crowdEnergy: Math.round(
      Math.min(
        100,
        50 + (stadiumLevel - 1) * 6 + ((input.homePrestige ?? 50) - 50) * 0.15 + rng() * 25 +
          (home.goals > away.goals ? 8 : 0) + (derby ? 10 : 0),
      ),
    ),
    refereeName: referee.name,
    refereeStrictness: strict,
    xgHome: Number(home.xg.toFixed(1)),
    xgAway: Number(away.xg.toFixed(1)),
    ratings,
    motmId: motm?.id,
  };

  const update = (s: Side, clubId: string): MatchSideUpdate => {
    const foe = other(s);
    const result = s.goals > foe.goals ? "W" : s.goals < foe.goals ? "L" : "D";
    return {
      clubId,
      goalsFor: s.goals,
      goalsAgainst: foe.goals,
      result,
      points: result === "W" ? 3 : result === "D" ? 1 : 0,
    };
  };

  return {
    homeScore: home.goals,
    awayScore: away.goals,
    events,
    stats,
    homeUpdate: update(home, input.homeClubId),
    awayUpdate: update(away, input.awayClubId),
    playerUpdates,
    shootout,
  };
}

/** Re-exported so the tactic screen can render the same numbers the engine uses. */
export type { TeamPower };
export { teamPower };
