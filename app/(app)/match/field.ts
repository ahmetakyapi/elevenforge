/** Sahanın ölçüleri ve üstündeki oyuncular; metre, x ev sahibinin kale çizgisinden. */
export const LENGTH = 105;
export const WIDTH = 68;
export const HALFWAY = LENGTH / 2;
export const MIDDLE = WIDTH / 2;

export type Point = { x: number; y: number };
/** 0 ev sahibi, 1 deplasman. */
export type Team = 0 | 1;

export type Man = Point & {
  readonly team: Team;
  readonly keeper: boolean;
  /** Bu yerde oynayan; atılınca ya da yerine kimse girmeyince boş kalır. */
  id: string | null;
  role: string;
  /** Bloktaki yeri: 0 stoper, 1 santrfor; -1 sol, 1 sağ çizgi. */
  deep: number;
  lane: number;
  vx: number;
  vy: number;
  /** Kendi görünürlüğü ve kesmeyle çarpılmışı; ekran `a`yı çizer. */
  own: number;
  a: number;
  /** Bir önceki adım: ekran ikisinin arasını çizer. */
  was: Point & { a: number };
  /** Bu adımda gitmek istediği yer ve hız tavanı (m/sn). */
  to: Point & { cap: number };
  /** Atılan kenara yürüyüp solar. */
  leaving: boolean;
  /** Çıkan solunca kenarda belirip koşacak oyuncu. */
  coming: { id: string; t: number; n: number } | null;
};

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** `a`dan `b`ye doğru `d` metre. */
export const toward = (a: Point, b: Point, d: number): Point => {
  const k = d / (gap(a, b) || 1);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
};
export const foe = (team: Team): Team => (team ? 0 : 1);
/** Kendi kalesinden uzaklık ve kendi solundan yan; tersi de aynı işlem. */
export const depth = (team: Team, x: number) => (team ? LENGTH - x : x);
export const flank = (team: Team, y: number) => (team ? WIDTH - y : y);
/** Motorun yüzdesinden metreye. */
export const metres = (p: Point): Point => ({ x: (p.x * LENGTH) / 100, y: (p.y * WIDTH) / 100 });

export const nearest = (men: Man[], p: Point) =>
  men.reduce<Man | undefined>((best, m) => (!best || gap(m, p) < gap(best, p) ? m : best), undefined);
export const isWide = (m: Man) => /^[LR][MW]$/.test(m.role);
export const isBack = (m: Man) => /^(CB|LB|RB)$/.test(m.role);
