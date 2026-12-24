/**
 * Dizilişler ve mevkiler: sahadaki on bir yer ve o yerde kim ne kadar eder.
 *
 * Tek kaynak. Taktik ekranı, kadro seçici, bot menajerler ve maç motoru aynı
 * dosyayı okur. Eskiden üç ayrı cevap vardı: ekran "bu oyuncu yerinde değil"
 * diyordu, seçici yalnız dört gruba (kaleci, defans, orta saha, forvet)
 * bakıyordu, motor ise yeri hiç görmüyordu. Stopere konan santrfor motorda
 * santrfor olarak kalıyor, takımın hücumunu ARTIRIYORDU; 4-2-3-1 oynayan bot
 * kanat forvetlerini yedekte bırakıp yerlerine orta saha diziyordu.
 *
 * Kayıtlı kadroda sıra anlam taşır: `xi[i]`, `FORMATIONS[f][i]` yerindedir.
 */
import { ROLE_ATTR_OFFSETS, ROLE_NEEDS, type AttrOffsets } from "@/lib/attributes";
import { hashId } from "@/lib/rng";
import type { Formation, Position } from "@/types";

/** x: soldan sağa, y: 0 rakip kale, 100 kendi kalemiz. */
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

/** Tanınmayan bir diziliş metni maçı bozmaz, en yaygın dizilişe düşer. */
export function slotsOf(formation: string): Slot[] {
  return FORMATIONS[formation as Formation] ?? FORMATIONS["4-3-3"];
}

/** Bir yere hangi oyuncu gruplarından adam yakışır. Kanatlar iki gruba açık. */
const SLOT_GROUPS: Record<string, readonly Position[]> = {
  GK: ["GK"],
  LB: ["DEF"], CB: ["DEF"], RB: ["DEF"],
  CDM: ["MID"], CM: ["MID"], AM: ["MID"], LM: ["MID", "FWD"], RM: ["MID", "FWD"],
  LW: ["FWD", "MID"], RW: ["FWD", "MID"],
  ST: ["FWD"], CF: ["FWD"],
};

/** İşi birbirine benzeyen mevkiler: kâğıtta yazmasa da oyuncu yadırgamaz. */
const KIN: Record<string, readonly string[]> = {
  LB: ["RB", "LM"], RB: ["LB", "RM"], CB: ["CDM"],
  CDM: ["CM", "CB"], CM: ["CDM", "AM"], AM: ["CM", "CF"],
  LM: ["LW", "RM", "LB"], RM: ["RW", "LM", "RB"],
  LW: ["RW", "LM"], RW: ["LW", "RM"],
  ST: ["CF"], CF: ["ST", "AM"],
};

export const isKin = (role: string, slotRole: string) => KIN[slotRole]?.includes(role) ?? false;

/** Mevkinin oyuncu grubu. */
export const ROLE_POSITION: Record<string, Position> = {
  GK: "GK",
  LB: "DEF", CB: "DEF", RB: "DEF",
  CDM: "MID", CM: "MID", AM: "MID", LM: "MID", RM: "MID",
  LW: "FWD", RW: "FWD", CF: "FWD", ST: "FWD",
};

/**
 * İkinci mevkiler ya çözülmüş dizidir (ekran) ya da veritabanındaki JSON metni.
 * Metin boşsa kimlik ve niteliklerden çıkarılır, bu yüzden ikisi de istenir:
 * onlarsız gelen satır motorda ve ekranda sessizce ayrı sonuç verirdi.
 */
type Resolved = { secondaryRoles: string[] };
type Stored = AttrOffsets & { id: string; secondaryRoles: string | null };
export type SlotPlayer = { role: string; position: Position } & (Resolved | Stored);

const isResolved = (p: Resolved | Stored): p is Resolved => Array.isArray(p.secondaryRoles);

/** Oyuncunun ana mevkisinden başka bildiği yerler. */
export function secondaryRolesOf(p: SlotPlayer): string[] {
  if (isResolved(p)) return p.secondaryRoles;
  if (p.secondaryRoles && p.secondaryRoles !== "[]") {
    try {
      const parsed: unknown = JSON.parse(p.secondaryRoles);
      if (Array.isArray(parsed)) return parsed.filter((role): role is string => typeof role === "string" && role !== p.role);
    } catch {
      /* okunamayan liste boş sayılır */
    }
  }
  return derivedRoles(p);
}

/** Kaydında ikinci mevkisi olmayan oyuncu nereye kayabilir; baştaki daha olağan. */
const NEIGHBOURS: Record<string, readonly string[]> = {
  CB: ["RB", "LB", "CDM"], LB: ["CB", "LM", "RB"], RB: ["CB", "RM", "LB"],
  CDM: ["CM", "CB"], CM: ["CDM", "AM"], AM: ["CM", "LW", "RW", "CF"],
  LM: ["LW", "LB", "RM"], RM: ["RW", "RB", "LM"],
  LW: ["LM", "RW", "ST"], RW: ["RM", "LW", "ST"],
  ST: ["CF", "LW", "RW"], CF: ["ST", "AM"],
};

const derived = new WeakMap<object, string[]>();

/**
 * Kimlikten ve niteliklerden çıkar, hiçbir yere yazılmaz: aynı oyuncu sahada,
 * ekranda ve botun gözünde aynı yerleri oynar. Dörtte biri tek mevkilik, beşte
 * biri iki yer daha bilir. Kimliğin payı niteliğinkinden büyük: antrenman yapan
 * oyuncunun bildiği yer değişmesin.
 */
function derivedRoles(p: Stored & { role: string }): string[] {
  const known = derived.get(p);
  if (known) return known;
  const luck = (key: string) => hashId(key) / 2 ** 32;
  const roll = luck(p.id);
  const roles = (NEIGHBOURS[p.role] ?? [])
    .map((role, i) => ({ role, pull: aptitude(p, role) + luck(p.id + role) * 28 - i * 3 }))
    .sort((a, b) => b.pull - a.pull)
    .slice(0, roll < 0.28 ? 0 : roll < 0.82 ? 1 : 2)
    .map(({ role }) => role);
  derived.set(p, roles);
  return roles;
}

/** 3 kendi yeri, 2 oynayabildiği yer, 1 aynı bölge, 0 yabancı. */
export function slotFit(p: SlotPlayer, slotRole: string): 0 | 1 | 2 | 3 {
  if (p.role === slotRole) return 3;
  if (secondaryRolesOf(p).includes(slotRole) || isKin(p.role, slotRole)) return 2;
  return SLOT_GROUPS[slotRole]?.includes(p.position) ? 1 : 0;
}

/**
 * Yabancı yerde oynamanın payı. Nitelikler zaten farkı taşır (stoperdeki
 * santrforun defansı düşüktür); bu katsayı yalnız alışkanlığın bedelidir.
 */
export function familiarity(p: SlotPlayer, slotRole: string): number {
  if (p.role === slotRole) return 1;
  if ((p.role === "GK") !== (slotRole === "GK")) return 0.6;
  if (secondaryRolesOf(p).includes(slotRole)) return 0.985;
  const fit = slotFit(p, slotRole);
  return fit === 2 ? 0.965 : fit === 1 ? 0.92 : 0.8;
}

export type RatedPlayer = SlotPlayer & AttrOffsets & { overall: number; fitness: number };

const KEYS = ["pace", "shooting", "passing", "defending", "physical", "goalkeeping"] as const;
const weigh = (a: AttrOffsets, w: AttrOffsets) => KEYS.reduce((sum, k) => sum + a[k] * w[k], 0);

/** Niteliklerin bu yerin işindeki toplamı, genel güçle aynı ölçekte. */
function aptitude(p: AttrOffsets, slotRole: string): number {
  const need = ROLE_NEEDS[slotRole] ?? ROLE_NEEDS.CM;
  return weigh(p, need) - weigh(ROLE_ATTR_OFFSETS[slotRole] ?? ROLE_ATTR_OFFSETS.CM, need);
}

/**
 * Bu oyuncu bu yerde kaç eder? Genel güçle aynı ölçekte: kendi yerindeki 80'lik
 * oyuncu yaklaşık 80 çıkar, stopere konan 80'lik santrfor 50'lerde kalır.
 */
export function slotRating(p: RatedPlayer, slotRole: string): number {
  const skill = aptitude(p, slotRole) * 0.7 + (p.overall - (slotFit(p, slotRole) ? 0 : 8)) * 0.3;
  return skill * familiarity(p, slotRole) * freshness(p.fitness);
}

/** Yorgun oyuncunun verimi: 82 kondisyona kadar tam, 50'de yaklaşık onda bir eksik. */
export function freshness(fitness: number): number {
  return 1 - Math.max(0, 82 - fitness) * 0.0032;
}

/**
 * Oyuncuları yerlere en iyi toplamı verecek biçimde dağıtır (Macar yöntemi).
 *
 * Sırayla "en iyisini al" demek yanlış sonuç veriyordu: iki yeri de
 * oynayabilen oyuncu ilk bakılan yere gidiyor, öbür yer yedeğe kalıyordu.
 * Dönen dizi `slots` ile hizalıdır; adam yetmezse o yer null kalır.
 */
export function assignSlots<T>(
  pool: readonly T[],
  slots: readonly Slot[],
  score: (p: T, role: string) => number,
): Array<T | null> {
  const n = slots.length;
  if (n === 0) return [];
  const m = Math.max(pool.length, n);
  const cost = (i: number, j: number) => (j < pool.length ? 200 - score(pool[j], slots[i].r) : 1000);
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const match = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    match[0] = i;
    let j0 = 0;
    const min = new Array<number>(m + 1).fill(Infinity);
    const used = new Array<boolean>(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = match[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < min[j]) {
          min[j] = cur;
          way[j] = j0;
        }
        if (min[j] < delta) {
          delta = min[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[match[j]] += delta;
          v[j] -= delta;
        } else min[j] -= delta;
      }
      j0 = j1;
    } while (match[j0] !== 0);
    do {
      const j1 = way[j0];
      match[j0] = match[j1];
      j0 = j1;
    } while (j0);
  }
  const out = new Array<T | null>(n).fill(null);
  for (let j = 1; j <= m; j++) if (match[j] > 0 && j <= pool.length) out[match[j] - 1] = pool[j - 1];
  return out;
}
