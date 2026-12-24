/**
 * Maçın saati. Tek sayaç: saha, yazı, skor ve gol örtüsü hep ondan okunur.
 * Durunca hepsi aynı karede kalır, devam edince oradan sürer, hız değişince
 * hiçbiri sıçramaz.
 *
 * Kendiliğinden başlamaz: sayfayı bir istatistiğe bakmak için açan kişiye
 * istemediği bir gösteri izletilmez.
 */
import type { MatchReplayData } from "@/lib/queries/match";
import { Motion, TICK } from "./motion";
import { beatsOf, type Beat } from "./timeline";

const SPEEDS = [1, 2, 4] as const;
/** Yeri kayıtlı olmayan eski maçta saha yok: sonuçtan önce yalnız bir an beklenir. */
const SUSPENSE_MS = 900;

export type Scene = {
  begun: boolean;
  running: boolean;
  /** Maç bitti, sonuç ortada. */
  over: boolean;
  /** Bittikten sonra tek başına izlenen an. */
  alone: boolean;
  speed: (typeof SPEEDS)[number];
  /** Sahnedeki an ve neresinde: top yolda, karar bekleniyor, yazı ekranda. */
  at: number;
  phase: "flight" | "review" | "hold";
};

export class Playback {
  readonly beats: Beat[];
  /** Yeri kayıtlı olmayan maçta yok: saha uydurulmaz. */
  readonly motion: Motion | null;
  scene: Scene = { begun: false, running: false, over: false, alone: false, speed: 1, at: 0, phase: "hold" };
  /** Evrenin ne kadarı geçti ve ne sürüyor (ms, 1x). */
  since = 0;
  private length = 0;
  /** Henüz adıma dönmemiş süre: iki adımın arasında neredeyiz. */
  private debt = 0;
  private readonly watchers = new Set<() => void>();
  private readonly painters = new Set<() => void>();

  constructor(match: NonNullable<MatchReplayData>) {
    const { lineups } = match;
    this.beats = beatsOf(match);
    const placed = lineups && [...lineups.home.starters, ...lineups.away.starters].every((p) => p.x !== undefined);
    this.motion = placed ? new Motion(lineups, this.beats.map((b) => b.events)) : null;
  }

  /** İki adım arasındaki yer, 0-1. */
  get between() {
    return this.debt / TICK;
  }

  watch = (fn: () => void) => {
    this.watchers.add(fn);
    return () => void this.watchers.delete(fn);
  };
  onFrame = (paint: () => void) => {
    this.painters.add(paint);
    return () => void this.painters.delete(paint);
  };
  snapshot = () => this.scene;

  start = () => {
    this.motion?.reset(0);
    this.set({ begun: true, running: true, over: false, alone: false });
    this.land(0);
  };
  toggle = () => this.set({ running: !this.scene.running });
  pause = () => this.set({ running: false });
  faster = () => this.set({ speed: SPEEDS[(SPEEDS.indexOf(this.scene.speed) + 1) % SPEEDS.length] });
  finish = () => this.set({ begun: true, running: false, over: true, alone: false });
  /** Biten maçtan tek an: oynar ve kapanır. */
  replay = (at: number) => {
    this.motion?.reset(at);
    this.set({ running: true, alone: true });
    this.enter(at);
  };

  /** Ekranın bir karesi; `ms` gerçek süre. */
  frame(ms: number) {
    // Uzun bir takılma maçı ileri sarmasın.
    this.debt += Math.min(ms, 100) * this.scene.speed;
    while (this.debt >= TICK && this.scene.running) {
      this.debt -= TICK;
      this.tick();
    }
    this.painters.forEach((paint) => paint());
  }

  private tick() {
    this.motion?.step();
    this.since += TICK;
    if (this.since < this.length) return;
    const { at, phase, alone } = this.scene;
    const { review } = this.beats[at];
    if (phase === "flight" && review) {
      this.motion?.review();
      this.begin(at, "review", review.ms);
    } else if (phase !== "hold") this.land(at);
    else if (alone || at === this.beats.length - 1) this.finish();
    else this.enter(at + 1);
  }

  private enter(at: number) {
    const flight = this.motion ? this.motion.enter(at) : this.beats[at].events[0].xg !== undefined ? SUSPENSE_MS : 0;
    if (flight) this.begin(at, "flight", flight);
    else this.land(at);
  }

  private land(at: number) {
    const { hold } = this.beats[at];
    this.motion?.land(at, hold, this.scene.alone);
    this.begin(at, "hold", hold);
  }

  private begin(at: number, phase: Scene["phase"], length: number) {
    this.since = 0;
    this.length = length;
    this.set({ at, phase });
  }

  private set(change: Partial<Scene>) {
    this.scene = { ...this.scene, ...change };
    this.watchers.forEach((fn) => fn());
  }
}
