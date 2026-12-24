/**
 * Bot menajerin maç planı: hangi diziliş, hangi on bir, hangi ayarlar.
 *
 * Eskiden diziliş, kişiliğin sevdiği iki seçenekten zarla gelir, ayarlar da
 * rastgele oynatılırdı; bot ne kendi kadrosuna ne rakibe bakıyordu. Kanadı
 * olmayan takım 4-3-3 oynuyor, son sıradaki takım lidere hücumla çıkıyordu.
 *
 * Kişilik hâlâ belirleyici: başlangıç noktası odur, plan ondan bir iki adım
 * uzaklaşır. Bot insandan fazlasını bilmez; rakibin kadrosuna bakar, kayıtlı
 * taktiğine bakmaz.
 */
import { assignSlots, FORMATION_KEYS, FORMATIONS, slotRating } from "@/lib/formations";
import { autoLineup, isAvailable, type SavedLineup } from "@/lib/lineup";
import type { DBPlayer } from "@/lib/schema";
import { clampDial, type TacticKey } from "@/lib/tactics";
import type { Formation } from "@/types";
import type { AiTrait } from "./profile";

export type GamePlan = { formation: Formation; dials: Record<TacticKey, number>; lineup: SavedLineup };

/** Kişiliğin sevdiği dizilişin toplam reytingdeki payı (on bir kişilik toplam). */
const PREFERENCE = 18;

const mean = (list: number[], fallback: number) =>
  list.length ? list.reduce((a, b) => a + b, 0) / list.length : fallback;

/** Bir on biri rakip gözüyle özetler. */
function read(squad: DBPlayer[], formation: Formation) {
  const slots = FORMATIONS[formation];
  const seats = assignSlots(squad.filter((p) => isAvailable(p)), slots, slotRating);
  const men = seats.flatMap((p, i) => (p ? [{ p, role: slots[i].r }] : []));
  const of = (re: RegExp) => men.filter((m) => re.test(m.role));
  return {
    total: men.reduce((sum, m) => sum + slotRating(m.p, m.role), 0),
    level: mean(men.map((m) => slotRating(m.p, m.role)), 50),
    fitness: mean(men.map((m) => m.p.fitness), 90),
    forwardPace: mean(of(/^(ST|CF|LW|RW)$/).map((m) => m.p.pace), 70),
    backPace: mean(of(/^(CB|LB|RB)$/).map((m) => m.p.pace), 65),
    middle: mean(of(/^(CDM|CM|AM)$/).map((m) => m.p.passing), 70),
    wings: mean(of(/^(LB|RB|LM|RM|LW|RW)$/).map((m) => slotRating(m.p, m.role)), 50),
    centre: mean(of(/^(CM|AM|ST|CF)$/).map((m) => slotRating(m.p, m.role)), 50),
  };
}

/** Kadronun en iyi oturduğu diziliş; sevilen diziliş yakın yarışı kazanır. */
export function bestFormation(squad: DBPlayer[], preferred: readonly string[] = []): Formation {
  return FORMATION_KEYS.map((f) => ({
    f,
    score: read(squad, f).total + (preferred.includes(f) ? PREFERENCE - preferred.indexOf(f) * 3 : 0),
  })).reduce((a, b) => (b.score > a.score ? b : a)).f;
}

export function chooseGamePlan(input: {
  squad: DBPlayer[];
  trait: AiTrait;
  rng: () => number;
  /** Sıradaki maç; yoksa kişiliğin kendi oyunu oynanır. */
  next?: { opponent: DBPlayer[]; isHome: boolean; refereeStrictness: number } | null;
}): GamePlan {
  const { squad, trait, rng, next } = input;
  const formation = bestFormation(squad, trait.preferredFormations);
  /*
    Kişilik tonu verir, uçları maç belirler. Ayarlar olduğu gibi alınınca
    botların ortalaması nötrün epey üstünde kalıyor, her maç açık oyuna
    dönüyordu: gerçek kadrolarla maç başına 3,5 gol.
  */
  const tone = (n: number) => Math.round(2 + (n - 2) * 0.6);
  const dials: Record<TacticKey, number> = {
    mentality: tone(trait.mentality),
    pressing: tone(trait.pressing),
    tempo: tone(trait.tempo),
    defLine: tone(trait.defLine),
    passingStyle: tone(trait.passingStyle),
    width: tone(trait.width),
    aggression: tone(trait.aggression),
  };
  const shift = (key: TacticKey, by: number) => {
    dials[key] += by;
  };

  const mine = read(squad, formation);
  if (mine.fitness < 76) shift("pressing", -1);
  if (mine.wings - mine.centre > 3) shift("width", 1);
  if (mine.centre - mine.wings > 5) shift("width", -1);

  if (next) {
    const them = read(next.opponent, bestFormation(next.opponent));
    const edge = mine.level - them.level + (next.isHome ? 1.5 : -1.5);
    // Güçlü takım oyunu açar, zayıf takım kapatır (gerekçe: engine/power.ts).
    if (edge >= 4) {
      shift("mentality", 1);
      shift("tempo", 1);
    } else if (edge <= -4) {
      shift("mentality", edge <= -8 ? -2 : -1);
      shift("tempo", -1);
      shift("defLine", -1);
    }
    if (them.forwardPace - mine.backPace > 12) shift("defLine", -1);
    else if (them.forwardPace - mine.backPace < 4) shift("defLine", 1);
    if (them.middle - mine.middle > 5) shift("passingStyle", 1);
    if (next.refereeStrictness >= 4) shift("aggression", -1);
  }

  // Her hafta aynı fotoğraf olmasın: bir ayar bir adım oynar.
  const keys = Object.keys(dials) as TacticKey[];
  shift(keys[Math.floor(rng() * keys.length)], rng() < 0.5 ? -1 : 1);

  for (const k of keys) dials[k] = clampDial(dials[k]);
  return { formation, dials, lineup: autoLineup(squad, formation) };
}
