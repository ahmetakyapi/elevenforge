/** Oyun dururken kim nerede durur: santra, penaltı, serbest vuruş, korner, seri penaltılar. */
import {
  clamp, depth, flank, foe, gap, HALFWAY, LENGTH, MIDDLE, WIDTH,
  type Man, type Point, type Team,
} from "./field";

type Places = Map<Man, Point>;

/** Hücum eden takımın gözünden yer: rakip kale çizgisinden metre, kale ortasından yana metre. */
const seen = (team: Team, out: number, off: number): Point => ({
  x: depth(team, LENGTH - out),
  y: flank(team, MIDDLE + off),
});
const players = (men: Man[], team: Team) => men.filter((m) => m.id && !m.leaving && m.team === team && !m.keeper);
const keeperOf = (men: Man[], team: Team) => men.find((m) => m.id && m.team === team && m.keeper);
/** Listeyi yerlere sırayla dağıtır; fazlası ya da eksiği sorun değil. */
const fill = (places: Places, men: Man[], spots: Point[]) =>
  men.forEach((m, i) => spots[i] && places.set(m, spots[i]));

export function kickoff(men: Man[], team: Team): Places {
  const places: Places = new Map();
  for (const m of men) {
    if (!m.id) continue;
    const y = MIDDLE + m.lane * 25;
    let x = m.keeper ? 3.5 : 11 + clamp(m.deep, 0, 1) * 37;
    // Rakip orta yuvarlağa girmez.
    if (m.team !== team) x = Math.min(x, HALFWAY - Math.sqrt(Math.max(0, 9.9 ** 2 - (y - MIDDLE) ** 2)));
    places.set(m, { x: depth(m.team, x), y: flank(m.team, y) });
  }
  const front = players(men, team).sort((a, b) => b.deep - a.deep);
  fill(places, front, [
    { x: depth(team, HALFWAY - 0.9), y: MIDDLE },
    { x: depth(team, HALFWAY - 2), y: flank(team, MIDDLE + 7.5) },
  ]);
  return places;
}

export function penalty(men: Man[], team: Team, taker: Man | undefined): Places {
  const places: Places = new Map();
  const attack = players(men, team).filter((m) => m !== taker).sort((a, b) => b.deep - a.deep);
  const defence = players(men, foe(team)).sort((a, b) => a.deep - b.deep);
  // Ceza sahasının ve yayın dışında iki takım yan yana.
  const ring: Man[] = [];
  for (let i = 0; i < 7; i++) ring.push(...[defence[i], i < 6 ? attack[i] : undefined].filter((m) => m !== undefined));
  ring.forEach((m, i) => {
    const off = -18 + (36 * i) / Math.max(1, ring.length - 1);
    const arc = 11 + Math.sqrt(Math.max(0, 10.4 ** 2 - off ** 2));
    places.set(m, seen(team, Math.max(17.8, arc) + (i % 2) * 2.8, off));
  });
  fill(places, attack.slice(6), [seen(team, 46, 10), seen(team, 44, -10), seen(team, 50, 0)]);
  fill(places, defence.slice(7), [seen(team, 34, 7), seen(team, 37, -7), seen(team, 41, 0)]);
  return keepers(places, men, team, 0.4, 0);
}

export function freeKick(men: Man[], team: Team, taker: Man | undefined, ball: Point): Places {
  const places: Places = new Map();
  const out = LENGTH - depth(team, ball.x);
  const off = flank(team, ball.y) - MIDDLE;
  const near = Math.sign(off) || 1;
  const defence = players(men, foe(team)).sort((a, b) => a.deep - b.deep);
  const attack = players(men, team).filter((m) => m !== taker).sort((a, b) => b.deep - a.deep);

  // Baraj 9,15 metrede, topla yakın direk arasında; uzaklaştıkça incelir.
  const size = out < 24 ? 4 : out < 30 ? 3 : 2;
  const wall = defence.filter((m) => m.role !== "CB").slice(1, 1 + size);
  const reach = Math.hypot(out, off - near * 2.4);
  const ux = out / reach;
  const uy = (off - near * 2.4) / reach;
  wall.forEach((m, i) => {
    const k = (i - (wall.length - 1) / 2) * 2.3;
    places.set(m, seen(team, out - ux * 9.4 - uy * k, off - uy * 9.4 + ux * k));
  });
  // Hat barajın açık yanında dizilir, hücumcular aralarında; biri ileride kontra bekler.
  const line = clamp(out - 7, 9, 15);
  const open = off - uy * 9.4 - near * (size * 1.15 + 3.4);
  const row = [0, 1, 2, 3].map((i) => open - near * i * 4.6);
  fill(places, defence.filter((m) => !wall.includes(m)), [
    ...row.map((w) => seen(team, line, w)), seen(team, 38, 0), seen(team, line, off + near * 7), seen(team, out + 6, -near * 12),
  ]);
  attack.forEach((m, i) =>
    places.set(m, i < 4 ? seen(team, line + 3.4, row[i] - near * 2.3) : seen(team, out + 8 + (i - 4) * 5, m.lane * 18)));
  // Kaleci barajın kapatmadığı tarafta.
  return keepers(places, men, team, 1.1, -near * 1.4);
}

/** `drop`: ortanın düşeceği yer. */
export function corner(men: Man[], team: Team, taker: Man | undefined, ball: Point, drop: Point, target?: Man): Places {
  const places: Places = new Map();
  const near = Math.sign(flank(team, ball.y) - MIDDLE);
  const head = (m: Man) => (m === target ? 2 : /^(CB|ST|CF)$/.test(m.role) ? 1 : 0);
  const attack = players(men, team).filter((m) => m !== taker).sort((a, b) => head(b) - head(a) || b.deep - a.deep);
  // Hücum ceza yayında bekler; topun düşeceği yere en yakın olan koşar. Savunma altı pas çizgisinde.
  const lanes = [8.2, 3.9, -0.4, -4.7, -9].map((w) => near * w);
  const runs = lanes.map((w) => seen(team, 14.4, w)).sort((a, b) => gap(a, drop) - gap(b, drop));
  fill(places, attack, [
    ...runs, seen(team, 22, near * 6), seen(team, 47, -9), seen(team, 49, 9), seen(team, 52, 0),
  ]);
  const defence = players(men, foe(team)).sort((a, b) => a.deep - b.deep);
  fill(places, defence, [
    ...lanes.map((w) => seen(team, 5.4, w)), seen(team, 1.3, near * 4.6), seen(team, 10.2, near * 1.8),
    seen(team, 10.2, -near * 2.6), seen(team, 18.6, near * 1.5), seen(team, 40, 0),
  ]);
  return keepers(places, men, team, 0.9, -near * 0.5);
}

/** Seri penaltılar hep aynı kaleye: iki takım orta çizgide, öteki kaleci kenarda. */
export function shootOut(men: Man[], team: Team, taker: Man | undefined): Places {
  const places: Places = new Map();
  for (const t of [0, 1] as const) {
    players(men, t).filter((m) => m !== taker).forEach((m, i) =>
      places.set(m, { x: HALFWAY + (i % 2 ? 1.6 : -1.6), y: MIDDLE + (t ? 1 : -1) * (4 + i * 2.8) }));
  }
  const [mine, theirs] = [keeperOf(men, team), keeperOf(men, foe(team))];
  if (theirs) places.set(theirs, { x: LENGTH - 0.4, y: MIDDLE });
  if (mine) places.set(mine, { x: LENGTH - 9, y: 10 });
  return places;
}

/** Savunan kaleci verilen yerde, hücum edenin kalecisi kendi yarısında. */
function keepers(places: Places, men: Man[], team: Team, out: number, off: number): Places {
  const [mine, theirs] = [keeperOf(men, team), keeperOf(men, foe(team))];
  if (theirs) places.set(theirs, seen(team, out, off));
  if (mine) places.set(mine, { x: depth(team, 14), y: MIDDLE });
  return places;
}

/** Vuracak adamın bekleme yeri: topun `back` metre gerisinde, kaleye göre. */
export function runUp(ball: Point, team: Team, back: number, goal: Point = { x: depth(team, LENGTH), y: MIDDLE }): Point {
  const k = back / (gap(ball, goal) || 1);
  return {
    x: clamp(ball.x - (goal.x - ball.x) * k, -1.2, LENGTH + 1.2),
    y: clamp(ball.y - (goal.y - ball.y) * k, -1.2, WIDTH + 1.2),
  };
}
