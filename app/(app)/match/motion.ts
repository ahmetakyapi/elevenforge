/**
 * Sahanın hareketi: yirmi iki oyuncu ve top, adım adım.
 *
 * Saf hesap: React yok, DOM yok, rastgelelik yok; aynı maç her izleyişte aynı
 * oynar. Motorun kaydettiği dokunuşlar ve topun gittiği yer birebir çizilir,
 * arası yerleşimdir: blok topla kayar, en yakın adam basar, kaleci açıyı
 * kapatır, pas bekleyen ofsaytta durmaz. İki an arasında oyun sürer; sıradaki
 * ana koşarak yetişilemiyorsa saha kısa bir solmayla kesilir, kimse sahayı
 * baştan başa uçmaz.
 */
import type { MatchEvent } from "@/lib/engine/match";
import type { Lineup, MatchTactics } from "@/lib/queries/match";
import { isRedCard } from "./event-icon";
import {
  clamp, depth, flank, foe, gap, HALFWAY, isBack, isWide, LENGTH, metres, MIDDLE, mix, nearest, toward, WIDTH,
  type Man, type Point, type Team,
} from "./field";
import * as setPiece from "./set-pieces";

/** Modelin adımı (ms). Kare hızından ve oynatma hızından bağımsız. */
export const TICK = 20;

/** Bir oyuncunun sözü: `t` anında orada. */
type Stop = Point & { t: number };
/** Topun bir ayağı. Varış ya kayıtlı noktadır (`at`) ya da oyuncunun o anki ayağı. */
type Leg = {
  /** still: ayak altında bekler; place: solup yeni yerinde belirir. */
  kind: "still" | "pass" | "carry" | "shot" | "place";
  from: number;
  to: number;
  man?: Man;
  at?: Point;
  /** Havadan gidenin en yüksek yeri (m). */
  lift?: number;
  start?: Point;
};
type Shot = { from: number; to: number; start: Point; end: Point; team: Team; reach: number; read: number };
type Plan = {
  i: number;
  /** Sonucun belli olduğu an. */
  until: number;
  /** Topla ilk buluşma. */
  first: Stop & { man?: Man };
  stops: Map<Man, Stop[]>;
  /** Koşuyu tutan savunmacı → tuttuğu. */
  guards: Map<Man, Man>;
  /** İptal edilen golde savunma hattı pas çıkana kadar bu derinliğin gerisine inmez. */
  trap: { t: number; depth: number } | null;
  legs: Leg[];
  shot: Shot | null;
};
type Located = MatchEvent & { path: NonNullable<MatchEvent["path"]> };

/** Hızlar ekran saniyesiyle (m/sn): oyun gerçeğin yaklaşık 2,4 katı hızla akar. */
const PASS = 27;
const LOFT = 34;
const CARRY = 18;
const SHOT = 45;
const BALL_TOP = 52;
const RUN = 21;
/** Zorlanmadan yetişilen hız: kesmeden sürüp sürmeyeceğine bununla karar verilir. */
const JOG = 12;
/** Bundan uzağa pas havadan gider (m). */
const LONG = 30;
/** Topla buluşup yeniden vurana kadar geçen süre; havadan gelene ilk dokunuşta vurulur. */
const TOUCH = 120;
const FIRST_TIME = 40;

const FADE_OUT = 120;
const FADE_IN = 180;
/** Yeni an ile topun ilk hareketi arası: kesmeden sonra sahneyi okuma payı. */
const LEAD = { open: 720, onBall: 460, joined: 400, foul: 900, corner: 1300, freekick: 1300, penalty: 2400, spot: 1600 };
const RUN_UP = 640;

const isFoul = (e: MatchEvent) => e.type === "card" || e.type === "injury";
const isDead = (e: MatchEvent) =>
  e.type === "corner" || e.type === "spot" || ["corner", "freekick", "penalty"].includes(e.origin ?? "");
const opensOnBall = (e: Located) => !isFoul(e) && e.path.length > 2;
const teamOf = (e: MatchEvent): Team => (e.side === "away" ? 1 : 0);
export const onTick = (ms: number) => Math.ceil(ms / TICK) * TICK;
const passMs = (d: number) => onTick(clamp((d / PASS) * 1000, 380, 1050));
const dialsOf = ({ tactics }: Lineup): MatchTactics => ({
  mentality: 2, pressing: 2, tempo: 2, defLine: 2, passing: 2, width: 2, aggression: 2, ...tactics,
});

/** Eksik kalan takımın dizilişi: önce savunma dolar, ileride bir kişi kalır. */
const SHORT: Record<number, Array<{ deep: number; roles: string[] }>> = {
  9: [{ deep: 0, roles: ["LB", "CB", "CB", "RB"] }, { deep: 0.42, roles: ["LM", "CM", "CM", "RM"] }, { deep: 0.95, roles: ["ST"] }],
  8: [{ deep: 0, roles: ["LB", "CB", "CB", "RB"] }, { deep: 0.4, roles: ["CM", "CDM", "CM"] }, { deep: 0.92, roles: ["ST"] }],
  7: [{ deep: 0, roles: ["LB", "CB", "CB", "RB"] }, { deep: 0.4, roles: ["CDM", "CDM"] }, { deep: 0.9, roles: ["ST"] }],
};

export class Motion {
  readonly men: Man[];
  readonly ball = { x: HALFWAY, y: MIDDLE, z: 0, own: 1, a: 1, was: { x: HALFWAY, y: MIDDLE, z: 0, a: 1 } };
  /** Adı yazılan oyuncu: topla buluşan; yazı gelince olayın kahramanı. */
  focus: string | undefined;

  private readonly sheet: Array<Pick<Man, "id" | "role" | "deep" | "lane">>;
  private readonly dials: [MatchTactics, MatchTactics];
  private readonly spareKeepers: Set<string>;
  private t = 0;
  private i = 0;
  private cutAt = -FADE_OUT - FADE_IN;
  private agenda: Array<{ t: number; run: () => void }> = [];

  private legs: Leg[] = [];
  private owner: Man | undefined;
  private poss: Team = 0;
  /** Oyun durdu: top beklerken kimse pas aramaz, herkes yürür. */
  private live = false;
  private ready = 0;
  /** Bloğun baktığı top: gerçek topun yumuşatılmışı, takım topu arkadan kovalamaz. */
  private look: Point = { x: HALFWAY, y: MIDDLE };
  /** Basanın gittiği yer: pas yoldaysa alacak adam. */
  private hunt: Point = { x: HALFWAY, y: MIDDLE };

  private plan: Plan | null = null;
  private stops = new Map<Man, Stop[]>();
  private guards = new Map<Man, Man>();
  private marks = new Map<Man, Man>();
  private fixed = new Map<Man, Point>();
  private shot: Shot | null = null;
  private presser: [Man | undefined, Man | undefined] = [undefined, undefined];
  private trap: Plan["trap"] = null;

  constructor(lineups: { home: Lineup; away: Lineup }, private readonly beats: MatchEvent[][]) {
    const sides = [lineups.home, lineups.away];
    this.dials = [dialsOf(lineups.home), dialsOf(lineups.away)];
    this.spareKeepers = new Set(sides.flatMap((l) => l.bench.filter((p) => p.role === "GK").map((p) => p.id)));
    this.sheet = sides.flatMap((l) =>
      l.starters.map((p) => ({
        id: p.id,
        role: p.role,
        deep: clamp((74 - (p.y ?? 50)) / 54, -0.08, 1.05),
        lane: ((p.x ?? 50) - 50) / 36,
      })));
    this.men = this.sheet.map((p, k) => ({
      ...p,
      team: k < lineups.home.starters.length ? 0 : 1,
      keeper: p.role === "GK",
      x: 0, y: 0, vx: 0, vy: 0, own: 1, a: 1, was: { x: 0, y: 0, a: 1 },
      to: { x: 0, y: 0, cap: 0 }, leaving: false, coming: null,
    }));
    this.reset(0);
  }

  /** `i`. andan hemen öncesi: o ana kadarki değişiklikler ve kartlar işlenmiş kadro. */
  reset(i: number) {
    this.men.forEach((m, k) => Object.assign(m, this.sheet[k], { leaving: false, coming: null }));
    this.beats.slice(0, i).forEach((beat, k) => beat.forEach((e, n) => this.register(e, k, n)));
    this.clear();
    this.kickoff(0);
    this.cutAt = this.t - FADE_OUT;
  }

  /** An sahaya gelir. Sonucun belli olmasına kaç ms varsa onu döner. */
  enter(i: number): number {
    this.i = i;
    if (this.plan?.i === i && this.plan.first.t > this.t) return this.plan.until - this.t;
    const e = this.locate(this.beats[i][0]);
    if (!e) return 0;
    const at = this.t + (isFoul(e) ? LEAD.foul
      : e.type === "spot" ? LEAD.spot
        : isDead(e) ? LEAD[(e.origin ?? "corner") as "corner"]
          : opensOnBall(e) ? LEAD.onBall : LEAD.open);
    this.cut(() => this.open(i, e, at));
    return this.draw(i, e, at).until - this.t;
  }

  /** Top ağda, karar bekleniyor (iptal edilen gol). */
  review() {
    this.celebrate(this.beats[this.i][0]);
  }

  /** Sonuç yazıldı ve `hold` ms ekranda kalacak: oyun kendi hızında sürer. */
  land(i: number, hold: number, alone = false) {
    const beat = this.beats[i];
    const [e] = beat;
    const next = this.beats[i + 1]?.[0];
    const { t } = this;
    beat.forEach((x, n) => this.register(x, i, n, true));
    this.focus = e.scorerId ?? e.cardPlayerId ?? e.inId ?? e.playerId;
    this.plan = null;
    if (e.type === "start") return this.restart(0, t + 900);
    if (e.type === "end") {
      this.live = false;
      return;
    }
    if (e.type === "half") {
      const team: Team = e.minute === 45 || e.minute === 105 ? 1 : 0;
      this.cut(() => this.kickoff(team));
      if (next?.type !== "spot") this.restart(team, t + hold - 700);
      return;
    }
    if (e.type === "goal") {
      this.release();
      this.celebrate(e);
      if (alone) return;
      // Kulüp rengi sahayı örtünce altında santra kurulur; golü yiyen başlar.
      const team = foe(teamOf(e));
      this.agenda = [{ t: t + 1000, run: () => this.kickoff(team) }];
      return this.restart(team, t + hold - 800);
    }
    if (e.type === "spot") {
      this.shot = null;
      this.stops.clear();
      if (next?.type === "spot" && !alone) this.nextKicker(i + 1, next as Located, t + hold + LEAD.spot);
      return;
    }
    if (isFoul(e)) {
      this.release();
      this.live = false;
      this.poss = e.type === "card" ? foe(teamOf(e)) : teamOf(e);
      const taker = nearest(this.outfield(this.poss), this.ball);
      this.owner = taker;
      // Sarı kartta oyun hemen sürer; kırmızıda ve sakatlıkta oyuncu çıkana kadar beklenir.
      const back = t + (e.weight === 1 ? 900 : Math.min(1800, hold - 400));
      this.ready = back + 300;
      if (taker) this.stops.set(taker, [{ ...toward(this.ball, taker, 0.9), t: back }]);
      this.agenda.push({ t: back, run: () => { this.live = true; } });
    } else if (e.end) {
      this.release();
      this.outcome(e, next);
    }
    if (!alone) this.plan = this.join(i, t + hold + LEAD.joined);
  }

  /** Bir adım: herkes ve top TICK ms ilerler. */
  step() {
    this.t += TICK;
    const { ball, t } = this;
    for (const m of this.men) Object.assign(m.was, { x: m.x, y: m.y, a: m.a });
    Object.assign(ball.was, { x: ball.x, y: ball.y, z: ball.z, a: ball.a });

    const due = this.agenda.filter((a) => a.t <= t);
    this.agenda = this.agenda.filter((a) => a.t > t);
    due.forEach((a) => a.run());

    this.circulate();
    this.roll();
    this.shape(0);
    this.shape(1);
    if (t % 160 === 0) this.assign(foe(this.poss));
    for (const m of this.men) this.steer(m);
    this.spread();
    // İtişme de koşuyu hızlandırmaz.
    const most = (RUN * TICK) / 1000;
    for (const m of this.men) if (gap(m.was, m) > most) Object.assign(m, toward(m.was, m, most));

    const dark = t - this.cutAt;
    const light = dark < FADE_OUT ? 1 - dark / FADE_OUT : clamp((dark - FADE_OUT) / FADE_IN, 0, 1);
    for (const m of this.men) m.a = m.own * light;
    ball.a = ball.own * light;
  }

  // ── Kadro ──────────────────────────────────────────────────
  private outfield = (team: Team) => this.men.filter((m) => m.id && !m.leaving && !m.keeper && m.team === team);
  private keeper = (team: Team) => this.men.find((m) => m.id && !m.leaving && m.keeper && m.team === team);
  private find = (id: string | undefined) => (id ? this.men.find((m) => m.id === id && !m.leaving && !m.coming) : undefined);

  /** Değişiklik, kırmızı kart ve yerine kimse girmeyen sakatlık. `show`: sahada görünerek. */
  private register(e: MatchEvent, i: number, n: number, show = false) {
    const out = this.find(e.cardPlayerId ?? e.playerId);
    if (!out) return;
    if (e.type === "sub" && e.inId) {
      // Kaleci atılınca oyuna giren kaleci kaleye geçer, çıkanın yeri boş kalır.
      const goal = this.spareKeepers.has(e.inId) && this.men.find((m) => m.team === out.team && m.keeper && (!m.id || m.leaving));
      if (goal) this.remove(out, show);
      const slot = goal || out;
      if (show) slot.coming = { id: e.inId, t: this.t + (goal ? 0 : 280), n };
      else Object.assign(slot, { id: e.inId, leaving: false });
    } else if (isRedCard(e)) {
      this.remove(out, show);
    } else if (e.type === "injury" && !this.beats[i + 1]?.some((x) => x.type === "sub" && x.playerId === e.playerId)) {
      this.remove(out, show);
    }
  }

  private remove(m: Man, show: boolean) {
    if (show) m.leaving = true;
    else m.id = null;
    // Kalanlar boşluğu kapatır.
    const men = this.outfield(m.team).sort((a, b) => a.deep - b.deep);
    let from = 0;
    SHORT[men.length]?.forEach(({ deep, roles }) => {
      const line = men.slice(from, (from += roles.length)).sort((a, b) => a.lane - b.lane);
      const wide = roles.length === 4 ? 0.9 : 0.55;
      line.forEach((p, k) => Object.assign(p, {
        role: roles[k],
        deep: deep + (roles.length === 4 && k % 3 === 0 ? 0.07 : 0),
        lane: roles.length > 1 ? wide * ((2 * k) / (roles.length - 1) - 1) : 0,
      }));
    });
  }

  // ── Sahneler ───────────────────────────────────────────────
  private cut(build: () => void) {
    this.cutAt = this.t;
    this.plan = null;
    this.agenda = [{ t: this.t + FADE_OUT, run: () => { this.clear(); build(); } }];
  }

  /** Söz verilmiş koşular ve dizilişler biter, herkes bloğuna döner. */
  private release() {
    this.stops.clear();
    this.guards.clear();
    this.marks.clear();
    this.fixed.clear();
    this.shot = null;
    this.trap = null;
  }

  private clear() {
    this.release();
    for (const m of this.men) {
      if (m.coming) m.id = m.coming.id;
      else if (m.leaving) m.id = null;
      Object.assign(m, { leaving: false, coming: null, own: m.id ? 1 : 0 });
    }
    this.legs = [];
    this.owner = undefined;
    this.focus = undefined;
    this.live = true;
    Object.assign(this.ball, { z: 0, own: 1 });
  }

  /** Kesmenin karanlığında: herkes gideceği yerde belirir. */
  private settle() {
    this.look = { x: this.ball.x, y: this.ball.y };
    this.shape(0);
    this.shape(1);
    for (const m of this.men) this.put(m, this.fixed.get(m) ?? m.to);
  }
  private put(m: Man, p: Point) {
    Object.assign(m, { x: p.x, y: p.y, vx: 0, vy: 0, was: { x: p.x, y: p.y, a: 0 } });
  }

  private kickoff(team: Team) {
    this.release();
    Object.assign(this.ball, { x: HALFWAY, y: MIDDLE, z: 0, own: 1 });
    this.legs = [];
    this.owner = undefined;
    this.focus = undefined;
    this.poss = team;
    this.live = false;
    this.fixed = setPiece.kickoff(this.men, team);
    this.settle();
  }

  /** `at` anında başlama vuruşu: top geriye oynanır. */
  private restart(team: Team, at: number) {
    this.agenda.push({
      t: at,
      run: () => {
        this.fixed.clear();
        this.live = true;
        const back = this.outfield(team).filter((m) => m.deep > 0.2 && m.deep < 0.7);
        this.give(nearest(back, this.ball) ?? this.outfield(team)[0]);
      },
    });
  }

  /** Kesmeden sonra sahne: iki takım topun yerine göre dizili, atağa katılanlar yolda. */
  private open(i: number, e: Located, at: number) {
    const [first] = e.path;
    const spot = metres(first);
    const taker = this.find(first.id);
    const team = this.attackers(e);
    this.poss = team;
    if (isDead(e)) {
      Object.assign(this.ball, spot);
      const last = e.path[e.path.length - 1];
      this.fixed = e.type === "spot" ? setPiece.shootOut(this.men, team, taker)
        : e.origin === "penalty" ? setPiece.penalty(this.men, team, taker)
          : e.origin === "freekick" ? setPiece.freeKick(this.men, team, taker, spot)
            : setPiece.corner(this.men, team, taker, spot, metres(e.type === "corner" ? e.end! : last), this.find(last.id));
      this.settle();
      const plan = this.draw(i, e, at);
      if (taker) {
        const [mark] = plan.stops.get(taker)!;
        this.put(taker, mark);
        this.fixed.set(taker, mark);
        this.focus = taker.id ?? undefined;
      }
      this.agenda.push({
        t: at,
        run: () => {
          if (taker) this.fixed.delete(taker);
          this.surge(team);
        },
      });
      return this.adopt(plan, [{ kind: "still", from: this.t, to: at, at: spot }, ...plan.legs]);
    }
    // Uzun atakta sahne ilk dokunuşla açılır; kısa atakta top bir pas geriden gelir ki göz yetişsin.
    const held = opensOnBall(e);
    const from = held ? spot : {
      x: depth(team, clamp(depth(team, spot.x) - 12 - this.chance(1) * 5, 7, 82)),
      y: clamp(spot.y + (this.chance(2) - 0.5) * 20, 6, WIDTH - 6),
    };
    Object.assign(this.ball, from);
    // Kontrada rakip ileride yakalanır, sonra geri koşar.
    if (e.origin === "counter") this.poss = foe(team);
    this.settle();
    this.poss = team;
    const plan = this.draw(i, e, at);
    for (const [m, [stop]] of plan.stops) {
      const can = (JOG * 0.9 * (stop.t - this.t)) / 1000;
      if (gap(m, stop) > can) this.put(m, toward(stop, m, can));
    }
    const { first: meet } = plan;
    const passer = held ? taker : nearest(this.outfield(team).filter((m) => !plan.stops.has(m)), from);
    if (passer) this.put(passer, toward(from, spot, -0.9));
    this.focus = meet.man?.id ?? undefined;
    const pass = meet.t - passMs(gap(from, meet));
    this.adopt(plan, [
      { kind: "still", from: this.t, to: held ? meet.t : pass, at: from },
      ...(held ? [] : [{ kind: "pass", from: pass, to: meet.t, man: meet.man, at: meet } as Leg]),
      ...plan.legs,
    ]);
  }

  /** Duran top kullanılınca ceza yayındakiler kaleye koşar; baraj ve çizgidekiler yerinde kalır. */
  private surge(team: Team) {
    for (const [m, p] of this.fixed) {
      const out = LENGTH - depth(team, p.x);
      if (m.keeper || out > 28 || gap(p, this.ball) < 10) continue;
      const step = clamp((out - 9) * 0.6, 0, 4);
      this.fixed.set(m, { x: depth(team, LENGTH - out + step), y: p.y });
    }
  }

  private adopt(plan: Plan, legs?: Leg[]) {
    this.plan = plan;
    this.stops = plan.stops;
    this.guards = plan.guards;
    this.trap = plan.trap;
    this.shot = plan.shot;
    if (legs) this.legs = legs;
  }

  /** Sıradaki an kesmeden gelebiliyorsa planı şimdiden yürürlüğe girer. */
  private join(i: number, at: number): Plan | null {
    const [prev] = this.beats[i];
    const e = this.beats[i + 1] && this.locate(this.beats[i + 1][0]);
    if (!e || isDead(e) || e.minute - prev.minute > 2) return null;
    const plan = this.draw(i + 1, e, at);
    const { man, t } = plan.first;
    // Yeni giren daha kenarda: atakta o da varsa sahne kesilir.
    if (!man || !e.path.every((p) => this.find(p.id))) return null;
    const turnover = (this.owner?.team ?? this.poss) === man.team ? 0 : 700;
    const free = Math.max(this.ready, this.t) + turnover;
    if (gap(this.ball, plan.first) > (17 * (t - free)) / 1000) return null;
    for (const [m, [stop]] of plan.stops) if (gap(m, stop) > (JOG * (stop.t - this.t)) / 1000) return null;
    this.adopt(plan);
    return plan;
  }

  /** Seri penaltıda sıradaki atıcı, önceki atışın yazısı ekrandayken yürür. */
  private nextKicker(i: number, e: Located, at: number) {
    const taker = this.find(e.path[0].id);
    const spot = metres(e.path[0]);
    this.fixed = setPiece.shootOut(this.men, teamOf(e), taker);
    const plan = this.draw(i, e, at);
    if (taker) this.fixed.set(taker, plan.stops.get(taker)![0]);
    this.adopt(plan, [
      { kind: "still", from: this.t, to: this.t + 700, at: { x: this.ball.x, y: this.ball.y } },
      { kind: "place", from: this.t + 700, to: this.t + 1000, at: spot },
      { kind: "still", from: this.t + 1000, to: at, at: spot },
      ...plan.legs,
    ]);
  }

  /** Eski kayıtta kartın ve sakatlığın yeri yok: oyuncu neredeyse orada olur. */
  private locate(e: MatchEvent): Located | null {
    if (e.path?.length) return e as Located;
    const man = isFoul(e) ? this.find(e.cardPlayerId ?? e.playerId) : undefined;
    return man?.id ? { ...e, path: [{ id: man.id, x: (man.x / LENGTH) * 100, y: (man.y / WIDTH) * 100 }] } : null;
  }

  private attackers = (e: MatchEvent): Team => (e.type === "card" ? foe(teamOf(e)) : teamOf(e));

  /**
   * `at` anında topla başlayan anın saatleri: topun ayakları, koşular ve
   * koşuyu tutanlar. Süreler yalnız kayda bağlıdır, yerler o anki sahaya.
   */
  private draw(i: number, e: Located, at: number): Plan {
    const team = this.attackers(e);
    const touches = e.path.map((p) => ({ id: p.id, man: this.find(p.id), ...metres(p) }));
    const [first] = touches;
    const stops = new Map<Man, Stop[]>();
    const keep = (m: Man | undefined, ...list: Stop[]) => {
      if (m) stops.set(m, [...(stops.get(m) ?? []), ...list]);
    };
    const plan: Plan = { i, until: at, first: { ...first, t: at }, stops, guards: new Map(), trap: null, legs: [], shot: null };

    if (isFoul(e)) {
      const rival = nearest(this.outfield(foe(teamOf(e))), first);
      const [hurt, other] = e.type === "card" ? [rival, first.man] : [first.man, rival];
      plan.first = { x: first.x, y: first.y, man: hurt, t: at - 240 };
      keep(hurt, plan.first, { ...plan.first, t: at + 400 });
      if (other) keep(other, { ...toward(first, other, 1.6), t: at });
      plan.legs = [{ kind: "still", from: at - 240, to: at, man: hurt, at: first }];
      return plan;
    }

    const end = metres(e.end!);
    const goal = { x: end.x > HALFWAY ? LENGTH : 0, y: MIDDLE };
    const tempo = 1 - (this.dials[team].tempo - 2) * 0.07;
    const shooter = touches[touches.length - 1];
    /** Vuruşa hazır duruş: topun bir adım gerisinde. */
    const behind = (p: Point, target: Point) => toward(p, target, -0.9);
    if (isDead(e)) {
      const target = e.origin === "corner" || e.type === "corner" ? end : goal;
      const back = e.type === "corner" || e.origin === "corner" ? 2.4 : 4.4;
      keep(first.man, { ...setPiece.runUp(first, team, back, target), t: at - RUN_UP }, { ...behind(first, target), t: at });
    } else {
      const ready = behind(first, touches[1] ?? end);
      keep(first.man, { ...ready, t: at }, { ...ready, t: at + TOUCH });
    }

    let t = isDead(e) ? at : at + TOUCH;
    if (!isDead(e)) plan.legs.push({ kind: "still", from: at, to: t, man: first.man, at: first });
    const rivals = this.outfield(foe(team));
    touches.forEach((p, k) => {
      const next = touches[k + 1];
      if (!next && e.type !== "corner") {
        const ms = onTick(clamp((gap(p, end) / SHOT) * 1000, 200, 600));
        plan.legs.push({ kind: "shot", from: t, to: t + ms, at: end, lift: e.origin === "freekick" ? 2.4 : 0 });
        plan.shot = { from: t, to: t + ms, start: p, end, team, ...readOf(e) };
        t += ms;
        return;
      }
      const goes = next ?? end;
      const man = next ? next.man : nearest(rivals, end);
      const d = gap(p, goes);
      const carried = next?.id === p.id;
      const high = !carried && (!next || d > LONG || e.origin === "corner"
        || (next.id === shooter.id && ["cross", "long"].includes(e.origin ?? "")));
      const ms = onTick(carried
        ? Math.max(420, (d / Math.min(CARRY / tempo, RUN - 1)) * 1000)
        : clamp((d / (high ? LOFT : PASS)) * 1000, high ? 560 : 380, high ? 1500 : 1050) * tempo);
      const touch = high && k === touches.length - 2 ? FIRST_TIME : TOUCH;
      plan.legs.push({ kind: carried ? "carry" : "pass", from: t, to: t + ms, man, at: goes, lift: high ? clamp(d / 6, 2, 7) : 0 });
      const ready = behind(goes, touches[k + 2] ?? (next ? end : p));
      if (carried || !man) keep(man, { ...ready, t: t + ms });
      else {
        // Pas çıkana kadar koşunun başında bekler; pasla birlikte arkaya sarkar.
        const wait = toward(ready, man, Math.min(gap(man, ready), (0.68 * RUN * ms) / 1000));
        keep(man, { ...wait, t }, { ...ready, t: t + ms });
        if (e.type === "var" && touches.slice(k + 1).every((p) => p.id === next?.id)) {
          // Gerçekten ofsayt olan pasta hat geride kalır, koşan arkada yakalanır.
          plan.trap = { t: t + 100, depth: LENGTH - depth(team, wait.x) + 1.4 };
        } else if (next && !isDead(e)) this.guard(plan, rivals, man, wait, t);
      }
      t += ms;
      if (!next) return;
      plan.legs.push({ kind: "still", from: t, to: t + touch, man, at: goes });
      t += touch;
      keep(man, { ...ready, t });
    });
    if (e.type === "chance" && plan.shot) {
      // Şutu kesen, topun durduğu yerdedir.
      const { from, to } = plan.shot;
      const wall = [...plan.guards].find(([, m]) => m === shooter.man)?.[0] ?? nearest(rivals.filter((m) => !stops.has(m)), end);
      keep(wall, { ...end, t: from }, { ...end, t: to });
    }
    plan.until = t;
    return plan;
  }

  /**
   * Koşuyu en yakın savunmacı tutar ve pas çıkana kadar kale tarafında kalır:
   * bekleyen oyuncu böylece hiç ofsaytta görünmez.
   */
  private guard(plan: Plan, rivals: Man[], runner: Man, wait: Point, t: number) {
    const team = runner.team;
    const spot = { x: depth(team, Math.min(depth(team, wait.x) + 1.4, LENGTH - 2)), y: mix(wait.y, MIDDLE, 0.08) };
    const cost = (m: Man) => gap(m, spot) + (isBack(m) ? 0 : 5);
    const free = rivals.filter((m) => !plan.guards.has(m));
    if (!free.length) return;
    const man = free.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    plan.guards.set(man, runner);
    plan.stops.set(man, [{ ...spot, t: t + 100 }]);
  }

  // ── Sonuçlar ───────────────────────────────────────────────
  /** Gol: top ağa gömülür, golcü köşeye koşar. */
  private celebrate(e: MatchEvent) {
    const { ball, t } = this;
    this.legs = [{ kind: "shot", from: t, to: t + 60, at: { x: ball.x + (ball.x > HALFWAY ? 1.1 : -1.1), y: ball.y } }];
    this.owner = undefined;
    this.live = false;
    this.shot = null;
    const hero = this.find(e.scorerId ?? e.playerId);
    if (!hero) return;
    const corner = { x: depth(hero.team, LENGTH - 6), y: hero.y < MIDDLE ? 6 : WIDTH - 6 };
    this.stops.set(hero, [{ ...toward(hero, corner, Math.min(13, gap(hero, corner))), t: t + 1100 }]);
    const mates = this.outfield(hero.team).filter((m) => m !== hero).sort((a, b) => gap(a, hero) - gap(b, hero));
    mates.slice(0, 4).forEach((m, k) => this.stops.set(m, [{ ...toward(corner, m, 5 + k * 2), t: t + 1300 + k * 120 }]));
  }

  /** Golsüz biten atak: top kalecide, savunmada, dışarıda ya da kornere gidiyor. */
  private outcome(e: MatchEvent, next: MatchEvent | undefined) {
    const { ball, t } = this;
    const team = teamOf(e);
    const keeper = this.keeper(foe(team));
    const line = ball.x > HALFWAY ? LENGTH : 0;
    const out = Math.sign(line - HALFWAY);
    this.legs = [];
    this.poss = foe(team);
    if (e.type === "corner") {
      // Savunma kafayla uzaklaştırır: top ilerideki adama gider.
      return this.give(this.outfield(foe(team)).reduce((a, b) => (b.deep > a.deep ? b : a)));
    }
    if (next?.type === "corner" && next.side === e.side && next.minute === e.minute) {
      const flag = next.path && next.path[0].y > 50 ? 1 : -1;
      const over = { x: line + out * 1.6, y: MIDDLE + flag * clamp(Math.abs(ball.y - MIDDLE), 6, 16) };
      this.legs = [{ kind: "pass", from: t, to: t + passMs(gap(ball, over)), at: over }];
      this.owner = undefined;
      return;
    }
    const post = e.type === "miss" && Math.abs(ball.y - MIDDLE) < 4;
    if (e.type === "save") {
      this.owner = keeper;
      this.ready = t + 640;
    } else if (e.type === "chance" || post) {
      this.give(nearest(this.outfield(foe(team)), post ? { x: line - out * 9, y: ball.y } : ball));
    } else {
      // Dışarı ya da iptal edilen gol: kaleci topu altı pasa koyar.
      const kick = { x: line - out * 5.5, y: MIDDLE + (ball.y < MIDDLE ? -5 : 5) };
      this.legs = [
        { kind: "shot", from: t, to: t + 80, at: { x: line + out * 1.8, y: ball.y } },
        { kind: "place", from: t + 200, to: t + 480, at: kick, man: keeper },
      ];
      if (keeper) this.stops.set(keeper, [{ ...toward(kick, { x: line, y: MIDDLE }, 0.9), t: t + 700 }]);
      this.ready = t + 900;
    }
  }

  // ── Topla oyun ─────────────────────────────────────────────
  /** Rastgele görünen ama her izleyişte aynı seçim. */
  private chance(k: number) {
    let h = Math.imul(this.i + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  }

  private give(man: Man | undefined) {
    if (!man) return;
    const d = gap(man, this.ball);
    const ms = passMs(d);
    this.legs = [{ kind: "pass", from: this.t, to: this.t + ms, man, lift: d > LONG ? clamp(d / 6, 2, 7) : 0 }];
    this.poss = man.team;
    this.ready = this.t + ms + 240;
  }

  /** Topu tutanın kararı: sıradaki atağın ilk adamına yetişecek pas, vakit varsa araya bir arkadaş. */
  private circulate() {
    const o = this.owner;
    if (!o || !this.live || this.legs.length || this.t < this.ready) return;
    const { plan, t } = this;
    const meet = plan?.first;
    if (meet?.man && meet.man.team !== o.team) {
      // Top el değiştirir: ayaktan kapılır, kalecininki uzun atılır ve karşılanır.
      return this.give(nearest(this.outfield(meet.man.team), o.keeper ? { x: depth(o.team, 42), y: o.y } : this.ball));
    }
    if (plan && meet && o === meet.man) {
      this.legs = [{ kind: "carry", from: t, to: meet.t, man: o, at: meet }, ...plan.legs];
      return;
    }
    const { passing } = this.dials[o.team];
    const want = o.keeper ? 18 + 8 * passing : 9 + 2.5 * passing;
    const options = this.outfield(o.team)
      .filter((m) => m !== o)
      .map((m) => {
        const d = gap(m, o);
        const fits = !meet || t + passMs(d) + 240 + passMs(gap(m, meet)) <= meet.t;
        const onward = meet ? 0.8 * gap(m, meet) : 1.4 * Math.abs(m.x - o.x);
        return { m, cost: d < 5 || !fits ? Infinity : Math.abs(d - want) + onward };
      })
      .filter((c) => c.cost < Infinity)
      .sort((a, b) => a.cost - b.cost)
      .slice(0, meet ? 1 : 3);
    if (options.length) return this.give(options[Math.floor(this.chance(t) * options.length)].m);
    if (plan && meet && meet.t - t <= passMs(gap(this.ball, meet))) {
      this.poss = o.team;
      this.legs = [{ kind: "pass", from: t, to: meet.t, man: meet.man, at: meet }, ...plan.legs];
    }
  }

  private roll() {
    const { ball: b, t, look } = this;
    const from = { x: b.x, y: b.y };
    while (this.legs[0]?.to <= t) {
      const leg = this.legs.shift()!;
      const at = leg.at ?? leg.man;
      if (at && leg.kind !== "still") Object.assign(b, { x: at.x, y: at.y });
      this.owner = leg.man;
      Object.assign(b, { z: 0, own: 1 });
    }
    const leg = this.legs[0]?.from <= t ? this.legs[0] : undefined;
    let aim: Point = b;
    if (!leg) {
      if (this.live) this.dribble();
    } else if (leg.kind !== "still") {
      if (!leg.start) {
        leg.start = from;
        if (leg.man && leg.at) this.focus = leg.man.id ?? undefined;
      }
      const q = (t - leg.from) / (leg.to - leg.from);
      const left = (leg.to - t) / 1000;
      aim = leg.at ?? (leg.man ? { x: leg.man.x + leg.man.vx * left * 0.8, y: leg.man.y + leg.man.vy * left * 0.8 } : b);
      if (leg.kind === "place") {
        b.own = Math.abs(1 - 2 * q);
        if (q >= 0.5) Object.assign(b, { x: aim.x, y: aim.y });
      } else {
        const k = leg.kind === "pass" && !leg.lift ? 1 - (1 - q) ** 1.4 : q;
        b.x = mix(leg.start.x, aim.x, k);
        b.y = mix(leg.start.y, aim.y, k);
        b.z = 4 * q * (1 - q) * (leg.lift ?? 0);
      }
    }
    // Top da ışınlanmaz.
    const d = gap(from, b);
    const top = (BALL_TOP * TICK) / 1000;
    if (d > top && leg?.kind !== "place") Object.assign(b, toward(from, b, top));
    this.hunt = leg?.kind === "pass" ? aim : b;
    // Takım oyunu okur: topun yarı yolda olacağı yere kayar.
    const ahead = leg?.kind === "pass" || leg?.kind === "carry" ? 0.6 : 0;
    const soft = 1 - Math.exp(-TICK / 450);
    look.x += (mix(b.x, aim.x, ahead) - look.x) * soft;
    look.y += (mix(b.y, aim.y, ahead) - look.y) * soft;
  }

  /** Top sahibinin ayağında, gittiği yönde bir adım önünde. */
  private dribble() {
    const o = this.owner;
    if (!o) return;
    const v = Math.hypot(o.vx, o.vy);
    const reach = o.keeper ? 0.6 : 1;
    const ux = v > 2 ? o.vx / v : o.team ? -1 : 1;
    const uy = v > 2 ? o.vy / v : 0.2;
    const soft = 1 - Math.exp(-TICK / 45);
    this.ball.x += (o.x + ux * reach - this.ball.x) * soft;
    this.ball.y += (o.y + uy * reach - this.ball.y) * soft;
  }

  // ── Yerleşim ───────────────────────────────────────────────
  /** Rakibin sondan ikinci adamı; topun ve orta çizginin gerisine düşmez. */
  private offside(team: Team) {
    let last = 0;
    let second = 0;
    for (const m of this.men) {
      if (!m.id || m.leaving || m.team === team) continue;
      const u = depth(team, m.x);
      if (u > last) [second, last] = [last, u];
      else if (u > second) second = u;
    }
    return Math.max(second, depth(team, this.ball.x), HALFWAY);
  }

  private aim(m: Man, u: number, w: number, cap: number) {
    m.to.x = depth(m.team, clamp(u, 1, LENGTH - 2));
    m.to.y = flank(m.team, clamp(w, 2, WIDTH - 2));
    m.to.cap = cap;
  }
  private pull(m: Man, u: number, w: number, k: number, cap: number) {
    m.to.x = mix(m.to.x, depth(m.team, u), k);
    m.to.y = mix(m.to.y, flank(m.team, w), k);
    m.to.cap = Math.max(m.to.cap, cap);
  }

  /** Takımın bloğu: hattın yüksekliği, boyu, eni ve kişisel görevler. */
  private shape(team: Team) {
    const { shot, t, look } = this;
    const d = this.dials[team];
    const attacking = this.poss === team;
    // Atak olgunlaştıkça iki blok da topa değil, biteceği yere göre dizilir; kontrada savunma geç kalır.
    const read = shot ? clamp(1.15 - (shot.from - t) / 2400, 0, 1) * (attacking ? 0.5 : shot.read) : 0;
    const bu = depth(team, mix(look.x, shot?.start.x ?? 0, read));
    const bw = flank(team, mix(look.y, shot?.start.y ?? 0, read));
    const high = d.defLine - 2;
    const line = attacking
      ? clamp(3 + 0.6 * bu + 2.5 * high + 1.5 * (d.mentality - 2), 12, 53 + 2 * high)
      : clamp(3 + 0.56 * bu + 2.5 * high, 6.5, 44 + 3 * high);
    const size = attacking
      ? clamp(30 + 0.16 * bu, 32, 45)
      : clamp(24 + 0.12 * bu, 26, 36) - (bu > 45 ? 2 : 1) * (d.pressing - 2);
    const middle = mix(MIDDLE, bw, attacking ? 0.22 : 0.5);
    const half = attacking ? 25 + 3 * (d.width - 2) : 18 + 0.8 * (d.width - 2);
    const limit = this.offside(team) - 0.8;
    const hold = this.trap && t < this.trap.t ? this.trap.depth : 0;
    const crossing = bu > 62 && Math.abs(bw - MIDDLE) > 14;

    for (const m of this.men) {
      if (!m.id || m.leaving || m.team !== team) continue;
      if (m.keeper) {
        // Top ile kale ortası arasındaki doğrunun üstünde: yaklaştıkça açıyı kapatır.
        const out = clamp(0.9 + 0.085 * bu + (bu > 50 ? 0.8 * high : 0), 0.9, shot && !attacking ? 2.4 : 13);
        const k = clamp(out / Math.max(1, bu), 0, 0.6);
        this.aim(m, out, MIDDLE + clamp((bw - MIDDLE) * k, -4.5, 4.5), 14);
        continue;
      }
      let u = line + m.deep * size;
      let w = middle + m.lane * half * (attacking && isWide(m) ? 1.18 : 1);
      if (!attacking) u = Math.max(u, hold);
      else {
        const near = (bw - MIDDLE) * m.lane > 0;
        if (/^[LR]B$/.test(m.role) && near && bu > 45) u += 7 + 4 * (d.mentality - 2); // bindirme
        if (crossing && !near && isWide(m)) { // ters kanat arka direğe
          w = MIDDLE + Math.sign(m.lane) * 7;
          u += 4;
        }
        if (bu > 62 && m.deep > 0.9) u = Math.max(u, limit);
        u = Math.min(u, Math.max(limit, line));
      }
      this.aim(m, u, w, attacking ? 10.5 : bu < 48 ? 16 : 11);
    }
    if (!this.live) return;
    if (attacking) this.support(team, bu, bw, limit);
    else this.defend(team);
  }

  /** Topu tutana iki pas seçeneği. */
  private support(team: Team, bu: number, bw: number, limit: number) {
    this.outfield(team)
      .filter((m) => m !== this.owner && !this.stops.has(m) && m.role !== "CB")
      .sort((a, b) => gap(a, this.ball) - gap(b, this.ball))
      .slice(0, 2)
      .forEach((m, i) =>
        this.pull(m, Math.min(bu + 6.4, Math.max(limit, bu)), clamp(bw + (i ? 9 : -9), 3, WIDTH - 3), 0.4, 12));
  }

  /** En yakın adam basar, ikincisi kademeye girer, gerisi adam tutar. */
  private defend(team: Team) {
    const { hunt } = this;
    const d = this.dials[team];
    const men = this.outfield(team);
    const best = nearest(men, hunt);
    if (!best) return;
    const old = this.presser[team];
    // Başkası ancak iki metre daha yakınsa basan değişir; yoksa ikisi arasında titrer.
    const first = old && men.includes(old) && gap(old, hunt) < gap(best, hunt) + 2 ? old : best;
    this.presser[team] = first;
    const bu = depth(team, hunt.x);
    const bw = flank(team, hunt.y);
    const r = Math.hypot(bu, bw - MIDDLE) || 1;
    /** Topun `m` metre kale tarafı. */
    const goalSide = (m: number): [number, number] => [bu - (bu / r) * m, bw - ((bw - MIDDLE) / r) * m];
    const hot = bu <= 42 + 14 * d.pressing;
    this.pull(first, ...goalSide(hot ? 4 - 0.6 * d.pressing - 0.2 * (d.aggression - 2) : 11), hot ? 1 : 0.35, hot ? 10 + 2.6 * d.pressing : 9);
    if (hot) {
      const second = nearest(men.filter((m) => m !== first), hunt);
      const [u, w] = goalSide(9.4 - 1.2 * d.pressing);
      if (second) this.pull(second, u, w + (w > MIDDLE ? -2.4 : 2.4), 0.3 + 0.12 * d.pressing, 10 + 2 * d.pressing);
    }
    for (const [m, man] of this.marks) {
      if (m === first || !man.id) continue;
      const u = depth(team, man.x);
      const w = flank(team, man.y);
      const far = Math.hypot(u, w - MIDDLE) || 1;
      const k = this.guards.has(m) ? 1 : u < 19 ? 0.85 : 0.5;
      this.pull(m, u - (u / far) * 2.4, w - ((w - MIDDLE) / far) * 2.4, k, 14);
    }
  }

  /** Kalenin yakınındaki her rakibe en yakın boş savunmacı. */
  private assign(team: Team) {
    this.marks = new Map(this.guards);
    if (depth(team, this.look.x) > 42) return;
    const free = new Set(this.outfield(team).filter((m) => m !== this.presser[team] && !this.marks.has(m)));
    const taken = new Set(this.marks.values());
    this.outfield(foe(team))
      .filter((m) => !taken.has(m) && depth(team, m.x) < 34)
      .sort((a, b) => depth(team, a.x) - depth(team, b.x))
      .forEach((rival) => {
        const man = nearest([...free], rival);
        if (!man || gap(man, rival) > 11) return;
        free.delete(man);
        this.marks.set(man, rival);
      });
  }

  // ── Koşu ───────────────────────────────────────────────────
  private steer(m: Man) {
    const { t, shot } = this;
    const dt = TICK / 1000;
    if (m.coming) {
      // Çıkan olduğu yerde solar, giren orta çizgide kenarda belirip koşar.
      m.own = Math.max(0, m.own - dt / 0.26);
      if (t < m.coming.t) return;
      this.put(m, { x: HALFWAY + (m.team ? 1 : -1) * (2 + m.coming.n * 3), y: WIDTH + 1.2 });
      Object.assign(m, { id: m.coming.id, coming: null, leaving: false, own: 0 });
    }
    if (!m.id) return;
    m.own = m.leaving ? Math.max(0, m.own - dt / 1.6) : Math.min(1, m.own + dt / 0.2);
    if (m.leaving && m.own === 0) {
      m.leaving = false;
      m.id = null;
      return;
    }

    const place = this.fixed.get(m);
    let { x, y, cap } = m.to;
    let need = 0;
    let breath = m.keeper ? 0.4 : 0.75;
    if (place) [x, y, cap, breath] = [place.x, place.y, 15, 0.5];
    else if (!this.live) cap *= 0.55;
    if (m.leaving) [x, y, cap] = [m.x, m.y < MIDDLE ? -1 : WIDTH + 1, 6];

    const stop = this.stops.get(m)?.find((s) => s.t > t);
    if (stop) {
      const left = (stop.t - t) / 1000;
      const pace = gap(m, stop) / left;
      // Vakti gelene kadar bloğunda oynar, sonra tam zamanında orada olur.
      if (place || left < 0.6 || pace > 5) [x, y, need, cap, breath] = [stop.x, stop.y, pace, RUN, 0];
    }
    if (shot && m.keeper && m.team !== shot.team && t >= shot.from) {
      // Kaleci topa gider: kurtarışta yetişir, golde yetişemez, penaltı golünde ters köşede kalır.
      x = shot.end.x > HALFWAY ? LENGTH - 0.8 : 0.8;
      y = shot.reach < 0 ? WIDTH - shot.end.y : shot.end.y;
      if (shot.reach === 1) x = shot.end.x;
      need = (Math.hypot(x - m.x, y - m.y) * Math.abs(shot.reach)) / Math.max(TICK, shot.to - t) * 1000;
      cap = RUN;
      breath = 0;
    }
    // Nefes: kimse taş gibi durmaz.
    const phase = (m.team * 11 + m.lane * 5 + m.deep * 9) * 2.4;
    x += Math.sin(t / 900 + phase) * breath;
    y += Math.cos(t / 1130 + phase * 1.7) * breath;

    const d = Math.hypot(x - m.x, y - m.y);
    const v = Math.min(cap, need || d * 2);
    const k = d > 0.02 ? v / d : 0;
    const ax = (x - m.x) * k - m.vx;
    const ay = (y - m.y) * k - m.vy;
    const a = Math.hypot(ax, ay);
    const most = (need ? 110 : 36) * dt;
    const q = a > most ? most / a : 1;
    m.vx += ax * q;
    m.vy += ay * q;
    m.x = clamp(m.x + m.vx * dt, -1.5, LENGTH + 1.5);
    m.y = clamp(m.y + m.vy * dt, -1.5, WIDTH + 1.5);
  }

  /** Noktalar üst üste binmez: 2,7 metreden yakın ikisi birbirini iter. */
  private spread() {
    const on = this.men.filter((m) => m.id && !m.coming && !m.leaving);
    const loose = (m: Man) => (this.fixed.has(m) ? 0 : this.stops.has(m) || m.keeper ? 0.05 : 0.5);
    for (let i = 0; i < on.length; i++) {
      for (let j = i + 1; j < on.length; j++) {
        const [p, r] = [on[i], on[j]];
        if (Math.abs(r.x - p.x) > 2.7 || Math.abs(r.y - p.y) > 2.7) continue;
        const d = gap(p, r) || 0.01;
        const sum = loose(p) + loose(r);
        if (d >= 2.7 || !sum) continue;
        // Diziliş çözülünce üst üste kalanlar fırlamasın: itme en çok 7 m/sn.
        const k = Math.min((2.7 - d) * 0.28, 0.14) / d / sum;
        const [dx, dy] = [(r.x - p.x) * k, (r.y - p.y) * k];
        p.x -= dx * loose(p);
        p.y -= dy * loose(p);
        r.x += dx * loose(r);
        r.y += dy * loose(r);
      }
    }
  }
}

/** Kalecinin şuta ne kadar yetiştiği (eksi: ters köşe) ve savunmanın atağı ne kadar erken okuduğu. */
function readOf(e: MatchEvent): { reach: number; read: number } {
  const kick = e.origin === "penalty" || e.type === "spot";
  const saved = e.type === "save" || (e.type === "spot" && !e.scored && e.end!.x < 100);
  const scored = e.type === "goal" || e.scored;
  return {
    reach: saved ? 1 : scored ? (kick ? -0.8 : 0.5) : 0.7,
    read: e.origin === "counter" ? 0.6 : 0.95,
  };
}
