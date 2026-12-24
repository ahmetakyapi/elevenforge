import "./load-env";
import { simulateMatch } from "../lib/engine/match";
import { DEFAULT_TACTICS, type Tactics } from "../lib/tactics";
import { attributesFor } from "../lib/attributes";
import type { DBPlayer } from "../lib/schema";
import { slotsOf } from "../lib/formations";

const POS: Record<string, DBPlayer["position"]> = {
  GK:"GK", CB:"DEF", LB:"DEF", RB:"DEF",
  CDM:"MID", CM:"MID", AM:"MID", LM:"MID", RM:"MID",
  LW:"FWD", RW:"FWD", ST:"FWD", CF:"FWD",
};

/**
 * A synthetic eleven of uniform quality, every man in his own slot.
 *
 * The roles come from the formation the engine itself plays, so the matrix
 * measures how two shapes meet and never whether the test squad happens to
 * fit one of them.
 */
function squad(ovr: number, formation: string): DBPlayer[] {
  const roles = slotsOf(formation).map((slot) => slot.r);
  return roles.map((role, i) => ({
    id: `${formation}-${ovr}-${i}`,
    role, position: POS[role], overall: ovr, potential: ovr,
    ...attributesFor(ovr, role, () => 0.5),
    morale: 3, fitness: 95, status: "active",
  }) as unknown as DBPlayer);
}

function run(
  homeOvr: number, awayOvr: number,
  homeF = "4-3-3", awayF = "4-3-3",
  homeT: Partial<Tactics> = {}, awayT: Partial<Tactics> = {},
  n = 4000, homeAdvantage = true,
) {
  let hw = 0, d = 0, aw = 0, hg = 0, ag = 0;
  for (let i = 0; i < n; i++) {
    const r = simulateMatch({
      homeClubId: "h", awayClubId: "a", homeClubName: "H", awayClubName: "A",
      homeSquad: squad(homeOvr, homeF), awaySquad: squad(awayOvr, awayF),
      homeTactics: { ...DEFAULT_TACTICS, ...homeT, formation: homeF },
      awayTactics: { ...DEFAULT_TACTICS, ...awayT, formation: awayF },
      homeStadiumLevel: homeAdvantage ? 3 : 1,
      seed: i * 7919 + 13,
    });
    hg += r.homeScore; ag += r.awayScore;
    if (r.homeScore > r.awayScore) hw++;
    else if (r.homeScore === r.awayScore) d++;
    else aw++;
  }
  const pct = (x: number) => ((x / n) * 100).toFixed(1);
  return { hw: pct(hw), d: pct(d), aw: pct(aw), hg: (hg / n).toFixed(2), ag: (ag / n).toFixed(2) };
}


/*
 * ─── Match-outcome calibration ──────────────────────────────────────────
 *
 * The other suites prove the game cannot be cheated. This one proves it is
 * worth playing: that who wins is decided by the squad, the shape and the
 * tactics, in roughly the proportions football decides them in.
 *
 * It exists because none of that was true and nothing would have said so.
 * Measured before this was written, on 4,000 simulations per cell:
 *
 *   - the entire formation matrix spanned 45.7% to 50.7% home wins. Picking a
 *     shape was worth less than a coin flip's worth of noise.
 *   - parking the bus versus going all-out moved the home win rate from 43.3%
 *     to 48.5%, and goals conceded from 0.90 to 0.82. Seven dials, one tenth
 *     of a goal between the extremes.
 *   - equal squads produced 2.24 goals a match and a 48/28/24 split.
 *
 * The root cause was that every unit score is a weighted MEAN, so committing
 * five players to midfield scored exactly the same as committing three. See
 * `zoneEdge` in lib/engine/power.ts.
 *
 * These bounds are deliberately WIDE. This is a balance test, not a snapshot:
 * it should survive tuning and fail on a regression that makes tactics stop
 * mattering, or makes one formation the answer, or turns the league into a
 * coin toss. Every threshold below is a statement about the game being
 * playable, not about a particular constant.
 */
let bad = 0;
const ok = (cond: boolean, msg: string) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else {
    console.error(`  ✗ ${msg}`);
    bad++;
  }
};
const between = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

const FORMS = ["4-3-3", "4-4-2", "3-5-2", "5-3-2", "4-2-3-1", "4-1-4-1"];

console.log("=== A league of equals still has a home advantage ===");
{
  const r = run(78, 78, "4-3-3", "4-3-3", {}, {}, 4000);
  const hw = Number(r.hw), d = Number(r.d), aw = Number(r.aw);
  const goals = Number(r.hg) + Number(r.ag);
  ok(between(hw, 36, 52), `home wins ${hw}% (real football ≈ 44%)`);
  ok(between(d, 18, 34), `draws ${d}% (≈ 26%)`);
  ok(between(aw, 22, 38), `away wins ${aw}% (≈ 30%)`);
  ok(between(goals, 2.1, 3.3), `${goals.toFixed(2)} goals a match (≈ 2.7)`);
}

console.log("\n=== The better squad wins more, and keeps winning more ===");
{
  const curve = [0, 3, 5, 8, 12].map((g) => ({
    gap: g,
    hw: Number(run(75 + g, 75, "4-3-3", "4-3-3", {}, {}, 3000).hw),
  }));
  console.log(
    "    " + curve.map((c) => `+${c.gap}:${c.hw}%`).join("  "),
  );
  ok(
    curve.every((c, i) => i === 0 || c.hw > curve[i - 1].hw),
    "win rate rises with every step of the rating gap",
  );
  const eight = curve.find((c) => c.gap === 8)!.hw;
  ok(
    between(eight, 58, 80),
    `an eight-point favourite wins ${eight}% — clearly favoured, not certain`,
  );
}

console.log("\n=== Tactics change the match, not just the label ===");
{
  const neutral = run(78, 78, "4-3-3", "4-3-3", {}, {}, 3000);
  const attack = run(78, 78, "4-3-3", "4-3-3",
    { mentality: 4, pressing: 4, tempo: 4, defLine: 4 }, {}, 3000);
  const bus = run(78, 78, "4-3-3", "4-3-3",
    { mentality: 0, pressing: 0, tempo: 1, defLine: 0, aggression: 3 }, {}, 3000);
  console.log(
    `    neutral ${neutral.hw}% (${neutral.hg}-${neutral.ag}) · ` +
      `attack ${attack.hw}% (${attack.hg}-${attack.ag}) · ` +
      `bus ${bus.hw}% (${bus.hg}-${bus.ag})`,
  );
  ok(
    Number(attack.hg) > Number(neutral.hg) &&
      Number(bus.hg) < Number(neutral.hg),
    `attacking scores more (${attack.hg} > ${neutral.hg}) and the bus scores less (${bus.hg})`,
  );
  ok(
    Number(bus.ag) < Number(neutral.ag),
    `and the bus concedes less (${bus.ag} < ${neutral.ag}) — the trade is real`,
  );
}

console.log("\n=== The right setup depends on who you are playing ===");
{
  /*
    This used to assert that all-out attack beat parking the bus by twelve
    points between equal sides, and it passed because every dial was simply
    better at 4 than at 0. That is the opposite of a decision. What has to be
    true instead: committing forward is how a favourite presses home his
    advantage, shutting up shop is how a weaker side steals a point, and
    between equals neither extreme is the answer.
  */
  const ATTACK = { mentality: 4, pressing: 4, tempo: 4, defLine: 4 };
  const BUS = { mentality: 0, pressing: 1, tempo: 1, defLine: 0, aggression: 3 };
  const points = (r: { hw: string; d: string }) => (Number(r.hw) * 3 + Number(r.d)) / 100;
  const at = (mine: number, theirs: number, t: Partial<Tactics>) =>
    points(run(mine, theirs, "4-3-3", "4-3-3", t, {}, 3000));
  const fav = { attack: at(84, 76, ATTACK), bus: at(84, 76, BUS) };
  const dog = { attack: at(74, 84, ATTACK), bus: at(74, 84, BUS) };
  const even = [ATTACK, BUS, { aggression: 4 }, { ...ATTACK, aggression: 4 }].map((t) => at(78, 78, t));
  const base = at(78, 78, {});
  ok(fav.attack - fav.bus >= 0.25, `the favourite should attack (${fav.attack.toFixed(2)} vs ${fav.bus.toFixed(2)} points)`);
  ok(dog.bus - dog.attack >= 0.15, `the underdog should sit deep (${dog.bus.toFixed(2)} vs ${dog.attack.toFixed(2)} points)`);
  ok(
    even.every((v) => v - base < 0.15),
    `between equals no extreme is a free upgrade (${base.toFixed(2)} neutral; ${even.map((v) => v.toFixed(2)).join(", ")})`,
  );
}

console.log("\n=== What happens on the pitch has consequences ===");
{
  const N = 4000;
  let reds = 0, redFor = 0, evenPoints = 0, ghosts = 0, twice = 0, unresolved = 0, ties = 0, pens = 0;
  let subbed = 0, badMinutes = 0;
  const h = squad(78, "4-3-3").concat(squad(74, "4-4-2")), a = squad(78, "4-3-3").map((p) => ({ ...p, id: `a-${p.id}` })).concat(squad(74, "4-4-2").map((p) => ({ ...p, id: `a-${p.id}` })));
  for (let i = 0; i < N; i++) {
    const r = simulateMatch({
      homeClubId: "h", awayClubId: "a", homeClubName: "H", awayClubName: "A",
      homeSquad: h, awaySquad: a, homeTactics: { ...DEFAULT_TACTICS, aggression: 4 }, awayTactics: DEFAULT_TACTICS,
      homeStadiumLevel: 2, seed: i * 104729 + 7, knockout: i % 4 === 0,
    });
    if (i % 4 === 0) {
      if (r.homeScore === r.awayScore) {
        ties++;
        if (!r.shootout || r.shootout.home === r.shootout.away) unresolved++;
        else pens++;
      }
    }
    const gone = new Map<string, number>();
    const booked = new Set<string>();
    for (const [n, e] of r.events.entries()) {
      const acting = [e.scorerId, e.assisterId, e.type === "card" ? e.cardPlayerId : undefined, e.type === "sub" ? undefined : e.playerId];
      if (acting.some((id) => id && (gone.get(id) ?? Infinity) < n)) ghosts++;
      if (e.type === "sub" && e.playerId) { gone.set(e.playerId, n); subbed++; }
      if (e.type === "injury" && e.playerId) gone.set(e.playerId, n + 1);
      if (e.type === "card" && e.cardPlayerId) {
        if (e.icon === "🟥") gone.set(e.cardPlayerId, n);
        else if (booked.has(e.cardPlayerId)) twice++;
        else booked.add(e.cardPlayerId);
      }
    }
    if (r.playerUpdates.some((u) => u.minutes < 0 || u.minutes > 120 || u.rating < 4 || u.rating > 10)) badMinutes++;
    const early = r.events.find((e) => e.icon === "🟥" && e.minute <= 60 && e.side === "home");
    if (early) { reds++; redFor += r.homeUpdate.points; } else evenPoints += r.homeUpdate.points;
  }
  const down = redFor / Math.max(1, reds), full = evenPoints / (N - reds);
  ok(reds > 60 && full - down > 0.3, `a red card before the hour costs ${(full - down).toFixed(2)} points (${reds} matches)`);
  ok(ghosts === 0, `nobody acts after leaving the pitch (${ghosts})`);
  ok(twice === 0, `a second yellow is always a red (${twice})`);
  ok(badMinutes === 0, "minutes and ratings stay in range");
  ok(subbed / N > 3, `${(subbed / N / 2).toFixed(1)} substitutions a side`);
  ok(ties > 0 && unresolved === 0, `every knock-out tie finds a winner (${pens} on penalties)`);

  const square = squad(80, "4-3-3");
  const swapped = square.map((p) => p.id);
  [swapped[1], swapped[9]] = [swapped[9], swapped[1]];
  [swapped[2], swapped[8]] = [swapped[8], swapped[2]];
  const play = (xi: string[], fitness: number) => {
    let pts = 0;
    for (let i = 0; i < 1500; i++) {
      pts += simulateMatch({
        homeClubId: "h", awayClubId: "a", homeClubName: "H", awayClubName: "A",
        homeSquad: square.map((p) => ({ ...p, fitness })), awaySquad: squad(78, "4-4-2"),
        homeTactics: DEFAULT_TACTICS, awayTactics: { ...DEFAULT_TACTICS, formation: "4-4-2" },
        homeLineup: { xi, bench: [], slotted: true }, seed: i * 7919 + 5,
      }).homeUpdate.points;
    }
    return pts / 1500;
  };
  const right = play(square.map((p) => p.id), 95), wrong = play(swapped, 95), tired = play(square.map((p) => p.id), 60);
  ok(right - wrong > 0.4, `strikers at the back cost ${(right - wrong).toFixed(2)} points a match`);
  ok(right - tired > 0.15, `a tired eleven costs ${(right - tired).toFixed(2)} points a match`);
}

console.log("\n=== Formation is a decision, and has no right answer ===");
{
  /*
    Net points a match, each pair played home and away over the same seeds.

    This used to compare home-win rates, 1,200 matches a cell, against a single
    4-3-3 mirror cell. One cell is good to about 1.4 points, so the verdict was
    decided by noise: it named 4-3-3 and 4-4-2 dominant while 4-1-4-1, measured
    properly, was the shape ahead of all five others.
  */
  const N = 900;
  const net: Record<string, Record<string, number>> = {};
  for (const f of FORMS) net[f] = {};
  const points = (r: ReturnType<typeof run>) => (3 * (Number(r.hw) - Number(r.aw))) / 100;
  for (const [i, x] of FORMS.entries()) {
    for (const y of FORMS.slice(i + 1)) {
      net[x][y] = (points(run(78, 78, x, y, {}, {}, N)) - points(run(78, 78, y, x, {}, {}, N))) / 2;
      net[y][x] = -net[x][y];
    }
  }
  const signed = (n: number) => (n >= 0 ? "+" : "") + n.toFixed(2);
  const mean = Object.fromEntries(
    FORMS.map((f) => [f, Object.values(net[f]).reduce((s, n) => s + n, 0) / (FORMS.length - 1)]),
  );
  for (const x of FORMS) {
    console.log(`    ${x.padEnd(8)}${FORMS.map((y) => (x === y ? "  ·  " : signed(net[x][y]))).join(" ")}  mean ${signed(mean[x])}`);
  }
  const worst = Math.max(...FORMS.map((f) => Math.abs(mean[f])));
  ok(worst < 0.1, `no shape is worth more than ${worst.toFixed(2)} points a match against the field`);
  const widest = Math.max(...FORMS.flatMap((x) => Object.values(net[x])));
  ok(widest > 0.05 && widest < 0.35, `the best match-up is worth ${widest.toFixed(2)} points: it matters, it does not decide`);
}

console.log(bad === 0 ? "\n✅ BALANCE CHECKS PASS" : `\n✗ ${bad} VIOLATIONS`);
process.exit(bad === 0 ? 0 : 1);
