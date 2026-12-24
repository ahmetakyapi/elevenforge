/**
 * Kadro çözümü: bugün sahaya kimin çıktığına ve kulübede kimin oturduğuna karar
 * veren tek yer. Maç motoru, bot menajer ve taktik ekranı bunu çağırır; ekranın
 * gösterdiği on bir ile sahaya çıkan on bir bu yüzden aynıdır.
 *
 *   1. Menajerin kayıtlı on biri. Sıra yer demektir: `xi[i]`, dizilişin i.
 *      yerinde oynar.
 *   2. Bugün oynayamayan (sakat, cezalı, satılmış) çıkar.
 *   3. Boş yerlere O YERDE en iyi olan geçer, hepsi birden dağıtılarak.
 *   4. Kalanlardan dokuz kişilik kulübe kurulur.
 *
 * 3. adım yarım bırakılmış kulübü oynatır; bot da kadrosunu böyle kurar.
 */
import { assignSlots, slotRating, slotsOf, type RatedPlayer } from "@/lib/formations";
import type { DBPlayer } from "@/lib/schema";

/** `clubs.lineup_json`. Sonradan eklenen alanlar olmadan yazılmış kayıt da okunur. */
export type SavedLineup = {
  /** Yer sırasıyla kimlikler; "" boş yer. */
  xi: string[];
  bench: string[];
  /** Sıranın sahadaki yer olduğunu söyler (bkz. parseLineup). */
  slotted?: boolean;
  /** Sıranın ait olduğu diziliş. */
  f?: string;
  /** Yedekleri menajer seçti; yoksa kulübe her maç yeniden kurulur. */
  benchPicked?: boolean;
  /** Değişiklik planında girecek olanlar: kendiliğinden kurulan kulübede yerleri hazır. */
  planned?: string[];
};

export const EMPTY_LINEUP: SavedLineup = { xi: [], bench: [] };

export const BENCH_SIZE = 9;

/**
 * Bozuk kayıt maç gününü durdurmaz.
 *
 * Boş metin boş yerdir, arkadakiler yerinde kalır. `slotted` olmayan ilk
 * kayıtlar on biri hat hat (kaleci, defans, …) yazardı; onlar "sol bek stoperde
 * oynuyor" diye okunmaz, sahaya yeniden dağıtılır.
 */
export function parseLineup(raw: string | null | undefined): SavedLineup {
  if (!raw) return EMPTY_LINEUP;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedLineup>;
    const seen = new Set<string>();
    const list = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    // Aynı oyuncu iki forma giyemez.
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
    return {
      xi: slotted ? xi : xi.filter(Boolean),
      bench: bench.slice(0, 12),
      slotted,
      f: typeof parsed?.f === "string" ? parsed.f : undefined,
      benchPicked: parsed?.benchPicked === true,
      planned: list(parsed?.planned),
    };
  } catch {
    return EMPTY_LINEUP;
  }
}

/** Kayıttaki sıra bu dizilişin yerleriyle bire bir mi? */
export const isSeated = (saved: SavedLineup, formation: string) =>
  saved.slotted === true && (saved.f === undefined || saved.f === formation);

/** Bugün oynayabilir mi? `status` tek başına yetmez: ceza borcu ya da süren sakatlık da tutar. */
export function isAvailable(
  p: Pick<DBPlayer, "status" | "suspensionMatchesLeft" | "injuryUntil">,
  now: Date = new Date(),
): boolean {
  if (p.status === "injured") return false;
  if (p.status === "suspended") return false;
  if (p.suspensionMatchesLeft > 0) return false;
  if (p.injuryUntil && p.injuryUntil.getTime() > now.getTime()) return false;
  return true;
}

export type LineupPlayer = RatedPlayer &
  Pick<DBPlayer, "id" | "status" | "suspensionMatchesLeft" | "injuryUntil">;

export type ResolvedLineup<P> = {
  /** Dizilişin yerleriyle hizalı; oynayacak kimse kalmadıysa null. */
  slots: Array<P | null>;
  starters: P[];
  bench: P[];
};

/**
 * Bir kulübün o günkü on biri ve kulübesi.
 *
 * `squad` yalnız o kulübün oyuncularıdır. Oyuncu uydurulmaz: on bir kişi
 * çıkaramayan kulüp eksik oynar, bedelini motor keser.
 */
export function resolveLineup<P extends LineupPlayer>(
  squad: P[],
  formation: string,
  saved: SavedLineup,
  now: Date = new Date(),
): ResolvedLineup<P> {
  const shape = slotsOf(formation);
  // Veritabanının sırası her güncellemede değişir: eşitlikte ekran ile motor aynı adamı seçsin.
  const available = squad.filter((p) => isAvailable(p, now)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const byId = new Map(available.map((p) => [p.id, p]));

  const named = shape.map((_, i) => byId.get(saved.xi[i] ?? "") ?? null);
  // Başka dizilişin sırası bu sahaya yazılamaz: aynı adamlar yeniden dağıtılır.
  const slots: Array<P | null> =
    saved.xi.length === 0 || isSeated(saved, formation)
      ? named
      : assignSlots(named.filter((p) => p !== null), shape, slotRating);
  const used = new Set(slots.flatMap((p) => (p ? [p.id] : [])));

  // Boş yerler birlikte doldurulur: ikisini de oynayabilen, daha çok gereken yere
  // gider. Menajerin kendi seçtiği yedeğe küçük bir pay düşer, açıkça iyi olanın
  // önüne geçirmez.
  const open = shape.map((slot, i) => ({ slot, i })).filter(({ i }) => !slots[i]);
  if (open.length > 0) {
    const favoured = new Set(saved.benchPicked ? saved.bench : []);
    assignSlots(
      available.filter((p) => !used.has(p.id)),
      open.map((o) => o.slot),
      (p, role) => slotRating(p, role) + (favoured.has(p.id) ? 2 : 0),
    ).forEach((p, k) => {
      if (!p) return;
      slots[open[k].i] = p;
      used.add(p.id);
    });
  }

  const rest = available.filter((p) => !used.has(p.id));
  const wanted = new Set(saved.benchPicked ? saved.bench : saved.planned);
  const bench = fillBench(
    rest.filter((p) => wanted.has(p.id)).slice(0, BENCH_SIZE),
    rest,
    shape.map((slot) => slot.r),
  );
  return { slots, starters: slots.filter((p) => p !== null), bench };
}

/**
 * Kulübeyi dokuza tamamlar: önce kaleci, sonra her adımda on bir yerin yedeğini
 * en çok iyileştiren oyuncu. Yalnız genel güce bakınca 36 kulübün 23'ünde sol
 * bekin doğal yedeği kalmıyordu.
 */
function fillBench<P extends LineupPlayer>(chosen: P[], rest: P[], roles: string[]): P[] {
  const bench = [...chosen];
  const cover = roles.map((role) => Math.max(0, ...bench.map((p) => slotRating(p, role))));
  let pool = rest
    .filter((p) => !bench.includes(p))
    .map((p) => ({ p, at: roles.map((role) => slotRating(p, role)) }));
  const gain = (c: (typeof pool)[number]) =>
    c.at.reduce((sum, rating, i) => sum + Math.max(0, rating - cover[i]), c.p.overall * 0.01);
  const seat = (options: typeof pool) => {
    if (bench.length >= BENCH_SIZE || options.length === 0) return;
    const best = options.reduce((a, b) => (gain(b) > gain(a) ? b : a));
    bench.push(best.p);
    best.at.forEach((rating, i) => {
      cover[i] = Math.max(cover[i], rating);
    });
    pool = pool.filter((c) => c !== best);
  };
  if (!bench.some((p) => p.position === "GK")) seat(pool.filter(({ p }) => p.position === "GK"));
  while (bench.length < BENCH_SIZE && pool.length > 0) seat(pool);
  return bench.sort((a, b) => b.overall - a.overall);
}

/** Baştan kurulan kadro: bot menajerin kaydı ve ekrandaki "En İyi On Biri Diz". */
export function autoLineup<P extends LineupPlayer>(squad: P[], formation: string, now?: Date): SavedLineup {
  const { slots, bench } = resolveLineup(squad, formation, EMPTY_LINEUP, now);
  return {
    xi: slots.map((p) => p?.id ?? ""),
    bench: bench.map((p) => p.id),
    slotted: true,
    f: formation,
  };
}
