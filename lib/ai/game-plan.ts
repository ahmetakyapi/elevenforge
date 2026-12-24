/**
 * Bot menajerin maç planı: hangi diziliş, hangi on bir, hangi ayarlar.
 *
 * Kişilik tonu verir, maç uçları belirler: ayarlar o tondan en çok bir adım
 * uzaklaşır, hangi yöne gideceğini motorun kendi terazisi söyler. Kişiliğin
 * ayarları olduğu gibi oynandığında bot, hiç plan yapmayan menajerden sezonda
 * üç puan geride kalıyordu.
 *
 * Bot insandan fazlasını bilmez: rakibin kadrosuna bakar, kayıtlı taktiğine
 * bakmaz.
 */
import { expectedGoals, teamPower, type PowerPlayer } from "@/lib/engine/power";
import { refereeFor, seedFromId } from "@/lib/engine/referees";
import {
  assignSlots,
  familiarity,
  FORMATION_KEYS,
  FORMATIONS,
  slotRating,
} from "@/lib/formations";
import { autoLineup, isAvailable, type SavedLineup } from "@/lib/lineup";
import type { DBPlayer, Fixture } from "@/lib/schema";
import { clampDial, type TacticKey } from "@/lib/tactics";
import type { Formation } from "@/types";
import { dailyRng, traitForClub, type AiTrait } from "./profile";

type Dials = Record<TacticKey, number>;
export type GamePlan = { formation: Formation; dials: Dials; lineup: SavedLineup };

const KEYS: readonly TacticKey[] = [
  "mentality",
  "pressing",
  "tempo",
  "defLine",
  "passingStyle",
  "width",
  "aggression",
];
const NEUTRAL: Dials = {
  mentality: 2,
  pressing: 2,
  tempo: 2,
  defLine: 2,
  passingStyle: 2,
  width: 2,
  aggression: 2,
};

/** Kişiliğin sevdiği dizilişin toplam reytingdeki payı (on bir kişilik toplam). */
const PREFERENCE = 18;
/** Kişiliğin tonu ayara ne kadar geçer. */
const TONE = 0.35;
/** Tondan uzaklaşan her adımın bedeli, gol cinsinden. */
const STRAY = 0.02;

function seat(squad: DBPlayer[], formation: Formation, now: Date) {
  const slots = FORMATIONS[formation];
  const seats = assignSlots(squad.filter((p) => isAvailable(p, now)), slots, slotRating);
  return seats.flatMap((p, i) => (p ? [{ p, role: slots[i].r }] : []));
}

const total = (men: Array<{ p: DBPlayer; role: string }>) =>
  men.reduce((sum, m) => sum + slotRating(m.p, m.role), 0);

/** Kadronun en iyi oturduğu diziliş; sevilen diziliş yakın yarışı kazanır. */
export function bestFormation(
  squad: DBPlayer[],
  preferred: readonly string[] = [],
  now: Date = new Date(),
): Formation {
  return FORMATION_KEYS.map((f) => ({
    f,
    score:
      total(seat(squad, f, now)) +
      (preferred.includes(f) ? PREFERENCE - preferred.indexOf(f) * 3 : 0),
  })).reduce((a, b) => (b.score > a.score ? b : a)).f;
}

const onPitch = (squad: DBPlayer[], formation: Formation, now: Date): PowerPlayer[] =>
  seat(squad, formation, now).map(({ p, role }) => ({
    ...p,
    role,
    familiarity: familiarity(p, role),
  }));

export type NextMatch = { opponent: DBPlayer[]; isHome: boolean; refereeStrictness: number };

/** Ayarları tondan en çok bir adım oynatıp beklenen gol farkını büyütür. */
function refine(input: {
  base: Dials;
  squad: DBPlayer[];
  formation: Formation;
  next: NextMatch;
  now: Date;
}): Dials {
  const { base, squad, formation, next, now } = input;
  const theirShape = bestFormation(next.opponent, [], now);
  const mine = onPitch(squad, formation, now);
  const theirs = onPitch(next.opponent, theirShape, now);
  const [myLift, theirLift] = next.isHome ? [2.5, 0] : [0, 2.5];
  const theirTactics = { formation: theirShape, ...NEUTRAL };
  const them = { power: teamPower(theirs, theirTactics, theirLift), tactics: theirTactics };

  const worth = (dials: Dials): number => {
    const tactics = { formation, ...dials };
    const me = { power: teamPower(mine, tactics, myLift), tactics };
    const goals = next.isHome ? expectedGoals(me, them) : expectedGoals(them, me);
    return (
      (next.isHome ? goals.home - goals.away : goals.away - goals.home) -
      STRAY * KEYS.reduce((sum, k) => sum + Math.abs(dials[k] - base[k]), 0)
    );
  };

  const dials = { ...base };
  for (let pass = 0; pass < 2; pass++) {
    for (const key of KEYS) {
      // Sert hakemin önünde kimse sertliği ortanın üstüne çıkarmaz.
      const top = key === "aggression" && next.refereeStrictness >= 4 ? 2 : base[key] + 1;
      let best = { at: Math.min(dials[key], top), score: -Infinity };
      for (let at = clampDial(base[key] - 1); at <= clampDial(top); at++) {
        const score = worth({ ...dials, [key]: at });
        if (score > best.score + 0.004) best = { at, score };
      }
      dials[key] = best.at;
    }
  }
  return dials;
}

const TIRED = 78;
const MOST_YOUNGSTERS = 2;

/**
 * Yorgunu dinlendirir, rahat maçta gence yer açar. Bu olmadan aynı on bir bütün
 * sezon oynuyor, geleceğin yıldızı sezon boyu kulübede kalıyordu.
 */
function rotate(
  sheet: SavedLineup,
  squad: DBPlayer[],
  formation: Formation,
  comfortable: boolean,
): SavedLineup {
  const byId = new Map(squad.map((p) => [p.id, p]));
  const xi = [...sheet.xi];
  const bench = [...sheet.bench];
  let youngsters = 0;
  FORMATIONS[formation].forEach((slot, i) => {
    const starter = byId.get(xi[i]);
    if (!starter || slot.r === "GK") return;
    const rated = bench.flatMap((id, at) => {
      const p = byId.get(id);
      if (!p || p.position === "GK") return [];
      const young =
        comfortable && youngsters < MOST_YOUNGSTERS && p.age <= 21 && p.potential >= 80 && p.fitness >= TIRED;
      return [{ at, id, young, score: slotRating(p, slot.r) + (young ? 4 : 0) }];
    });
    const pick = rated.sort((a, b) => b.score - a.score)[0];
    const bar = slotRating(starter, slot.r) - (starter.fitness < TIRED ? 3 : 0);
    if (!pick || pick.score <= bar) return;
    if (pick.young) youngsters++;
    bench[pick.at] = xi[i];
    xi[i] = pick.id;
  });
  return { ...sheet, xi, bench };
}

export function chooseGamePlan(input: {
  squad: DBPlayer[];
  trait: AiTrait;
  rng: () => number;
  /** Sıradaki maç; yoksa kişiliğin kendi oyunu oynanır. */
  next?: NextMatch | null;
  now?: Date;
}): GamePlan {
  const { squad, trait, rng, next, now = new Date() } = input;
  const formation = bestFormation(squad, trait.preferredFormations, now);
  const base = Object.fromEntries(
    KEYS.map((k) => [k, Math.round(2 + (trait[k] - 2) * TONE)]),
  ) as Dials;
  const dials = next ? refine({ base, squad, formation, next, now }) : base;

  // Her hafta aynı fotoğraf olmasın: bir ayar bir adım oynar.
  const key = KEYS[Math.floor(rng() * KEYS.length)];
  dials[key] = clampDial(dials[key] + (rng() < 0.5 ? -1 : 1));

  const level = (men: Array<{ p: DBPlayer; role: string }>) => total(men) / Math.max(1, men.length);
  const lead = next
    ? level(seat(squad, formation, now)) -
      level(seat(next.opponent, bestFormation(next.opponent, [], now), now))
    : 0;
  return {
    formation,
    dials,
    lineup: rotate(
      autoLineup(squad, formation, now),
      squad,
      formation,
      lead >= (trait.id === "builder" ? 4 : 6),
    ),
  };
}

/**
 * Bot kulübün belli bir maça hazırladığı plan. Zar maçın kendisinden gelir:
 * casus raporu ile sahaya çıkan plan aynı olur.
 */
export function planForFixture(input: {
  clubId: string;
  fixture: Pick<Fixture, "id" | "rngSeed" | "homeClubId" | "awayClubId">;
  squadOf: (clubId: string) => DBPlayer[];
  now?: Date;
}): GamePlan {
  const { clubId, fixture, squadOf, now } = input;
  const isHome = fixture.homeClubId === clubId;
  return chooseGamePlan({
    squad: squadOf(clubId),
    trait: traitForClub(clubId),
    rng: dailyRng(clubId, `plan:${fixture.id}`),
    next: {
      opponent: squadOf(isHome ? fixture.awayClubId : fixture.homeClubId),
      isHome,
      refereeStrictness: refereeFor(fixture.rngSeed ?? seedFromId(fixture.id)).strictness,
    },
    now,
  });
}
