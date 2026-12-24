"use client";

import { useEffect, useRef } from "react";

/**
 * Kahramanın arkasındaki gece maçı.
 *
 * Kütüphanesiz 2B tuval: saha ölçüsü metre (105 × 68), kamera tek bir
 * perspektif izdüşümü. Değişmeyen her şey (gökyüzü, tribün, çim, çizgiler)
 * bir kez ayrı bir tuvale çizilir; her karede yalnız oyuncular, top ve birkaç
 * flaş çizilir. Dar ekranda sahne pencereden geniştir ve görüntü topu izler
 * (mercek kaydırma: iki boyutlu öteleme, perspektif bozulmaz).
 *
 * Ekrandan çıkınca ya da sekme gizlenince durur. Hareket azaltmada tek kare
 * çizilir ve hiçbir olay yollanmaz.
 */
export type HeroEvent = {
  minute: number;
  home: number;
  away: number;
  kind: "play" | "shot" | "goal" | "kickoff";
  text: string;
};

type Pt = [number, number];
type Touch = { p: number; at: Pt; text?: string };
type Play = { side: 0 | 1; minute: number; touches: Touch[]; goal: Pt; shot: string; text: string };

// 4-3-3, soldan sağa hücum (metre).
const SHAPE: Pt[] = [
  [5, 34], [22, 10], [18, 25], [18, 43], [22, 58],
  [40, 20], [34, 34], [40, 48], [56, 11], [60, 34], [56, 57],
];
const mirror = ([x, y]: Pt): Pt => [105 - x, 68 - y];

const PLAYS: Play[] = [
  {
    side: 0, minute: 38, goal: [105.8, 31],
    touches: [
      { p: 3, at: [24, 44], text: "Fenerbahçe geriden sabırlı kuruyor." },
      { p: 6, at: [43, 34] },
      { p: 10, at: [68, 56], text: "Top sağ kanatta, savunma kayıyor." },
      { p: 9, at: [84, 38] },
      { p: 5, at: [88, 25], text: "Guendouzi arkadan geldi, önü boş." },
    ],
    shot: "Vurdu!", text: "Guendouzi köşeye bıraktı. Fenerbahçe önde.",
  },
  {
    side: 1, minute: 52, goal: [-0.8, 37],
    touches: [
      { p: 6, at: [66, 32], text: "Galatasaray topu kapıp hızlı çıktı." },
      { p: 8, at: [40, 55] },
      { p: 7, at: [27, 45], text: "Savunma geriye koşuyor." },
      { p: 9, at: [14, 33] },
    ],
    shot: "Ceza sahasında, dönüp vurdu!", text: "Osimhen eşitledi. Derbi yeniden başlıyor.",
  },
  {
    side: 0, minute: 74, goal: [105.8, 36.500],
    touches: [
      { p: 1, at: [34, 9], text: "Son çeyrek saat, tempo yükseldi." },
      { p: 8, at: [62, 9] },
      { p: 7, at: [70, 28], text: "Orta sahada bire bir, geçti." },
      { p: 10, at: [90, 54] },
      { p: 9, at: [95, 33], text: "Orta içeri, ikinci direkte adam var!" },
    ],
    shot: "Kafa vuruşu!", text: "Talisca! Fenerbahçe derbide yine önde.",
  },
];

const KITS = [
  { body: "#ffdf1b", trim: "#0a2a66", shorts: "#0a2a66", gk: "#3ddc97" },
  { body: "#c8102e", trim: "#ffb81c", shorts: "#ffb81c", gk: "#d7dbe6" },
];

const CAM_Y = -44;
const CAM_Z = 42;
const FY = 0.87;
const FZ = -0.494;

export function Stadium({
  onEvent,
  className,
}: {
  onEvent?: (e: HeroEvent) => void;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const emit = useRef(onEvent);
  useEffect(() => {
    emit.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0, H = 0, dpr = 1, f = 0, cy = 0, sceneW = 0, pan = 0;
    let still: HTMLCanvasElement | null = null;
    let seats: Pt[] = [];

    const project = (x: number, y: number, z = 0): [number, number, number] => {
      const ry = y - CAM_Y;
      const rz = z - CAM_Z;
      const depth = ry * FY + rz * FZ;
      const up = -ry * FZ + rz * FY;
      const s = f / depth;
      return [sceneW / 2 + (x - 52.5) * s, cy - up * s, s];
    };

    const paintStill = () => {
      still = document.createElement("canvas");
      still.width = Math.ceil(sceneW * dpr);
      still.height = Math.ceil(H * dpr);
      const c = still.getContext("2d")!;
      c.scale(dpr, dpr);
      seats = [];
      const poly = (pts: Array<[number, number, number?]>, fill: string | CanvasGradient) => {
        c.beginPath();
        pts.forEach(([x, y, z], i) => {
          const [a, b] = project(x, y, z ?? 0);
          if (i) c.lineTo(a, b);
          else c.moveTo(a, b);
        });
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      };
      // Gökyüzü
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#050814");
      sky.addColorStop(0.55, "#0a1330");
      sky.addColorStop(1, "#060a14");
      c.fillStyle = sky;
      c.fillRect(0, 0, sceneW, H);

      // Tribünler: tohumlu rastgele, her boyutta aynı kalabalık.
      let seed = 11;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      poly([[-40, 74, 0], [145, 74, 0], [145, 108, 30], [-40, 108, 30]], "#0a1022");
      poly([[-9, -20, 0], [-9, 74, 0], [-44, 74, 28], [-44, -20, 28]], "#0b1226");
      poly([[114, -20, 0], [114, 74, 0], [149, 74, 28], [149, -20, 28]], "#0b1226");
      const crowd = (x: number, y: number, z: number, side: number, lit: number) => {
        const [a, b, s] = project(x, y, z);
        if (a < -4 || a > sceneW + 4 || b < 0) return;
        const r = rnd();
        const pal = side === 0
          ? ["#f3cf25", "#e8c81f", "#21407f", "#16305f", "#c9cfdd"]
          : ["#b3122c", "#c81a34", "#e9a21c", "#7d1023", "#c9cfdd"];
        c.globalAlpha = (0.3 + rnd() * 0.6) * lit;
        c.fillStyle = r > 0.72 ? "#39415a" : pal[Math.floor((r / 0.72) * pal.length)];
        c.fillRect(a, b, Math.max(1.6, s * 0.42), Math.max(1.8, s * 0.56));
        if (r < 0.05) seats.push([a, b]);
      };
      for (let row = 0; row < 30; row++) {
        if (row === 12 || row === 13) continue; // locaların koridoru
        const k = row / 29;
        for (let x = -40; x < 145; x += 0.86) {
          const aisle = Math.abs(((x + 40) % 18.5) - 9.25) > 8.6;
          if (!aisle && rnd() > 0.1) crowd(x + rnd() * 0.4, 75 + k * 32, 1.6 + k * 28, x > 74 ? 1 : 0, 1 - k * 0.5);
        }
        for (let y = -8; y < 74; y += 0.95) {
          if (rnd() > 0.14) crowd(-10 - k * 33, y, 1.6 + k * 26, 0, 0.85 - k * 0.45);
          if (rnd() > 0.14) crowd(115 + k * 33, y, 1.6 + k * 26, 1, 0.85 - k * 0.45);
        }
      }
      c.globalAlpha = 1;
      // Loca şeridi: sıcak, kesintili ışık
      for (let x = -40; x < 145; x += 5.2) {
        poly([[x, 88.500, 13.6], [x + 4.4, 88.500, 13.6], [x + 4.4, 88.500, 15.2], [x, 88.500, 15.2]], `rgba(255,214,150,${0.12 + rnd() * 0.16})`);
      }

      // Çim
      poly([[-9, -14], [114, -14], [114, 74], [-9, 74]], "#0d3a26");
      for (let i = 0; i < 14; i++) {
        const x = i * 7.5;
        poly([[x, 0], [x + 7.5, 0], [x + 7.5, 68], [x, 68]], i % 2 ? "#17653e" : "#1b7547");
      }
      // Projektörün sahada bıraktığı parlaklık
      const [gx, gy] = project(52.5, 30);
      const pool = c.createRadialGradient(gx, gy, 0, gx, gy, sceneW * 0.42);
      pool.addColorStop(0, "rgba(214,255,226,.2)");
      pool.addColorStop(1, "rgba(214,255,226,0)");
      c.save();
      c.beginPath();
      [[0, 0], [105, 0], [105, 68], [0, 68]].forEach(([x, y], i) => {
        const [a, b] = project(x, y);
        if (i) c.lineTo(a, b);
        else c.moveTo(a, b);
      });
      c.clip();
      c.fillStyle = pool;
      c.fillRect(0, 0, sceneW, H);
      c.restore();

      // Çizgiler
      c.strokeStyle = "rgba(255,255,255,.72)";
      c.lineJoin = "round";
      const line = (pts: Pt[], close = false, w = 0.14) => {
        c.beginPath();
        let sc = 1;
        pts.forEach(([x, y], i) => {
          const [a, b, s] = project(x, y);
          sc = s;
          if (i) c.lineTo(a, b);
          else c.moveTo(a, b);
        });
        if (close) c.closePath();
        c.lineWidth = Math.max(1, sc * w);
        c.stroke();
      };
      const arc = (x: number, y: number, r: number, a0: number, a1: number) => {
        const pts: Pt[] = [];
        for (let i = 0; i <= 40; i++) {
          const t = a0 + ((a1 - a0) * i) / 40;
          pts.push([x + Math.cos(t) * r, y + Math.sin(t) * r]);
        }
        line(pts);
      };
      line([[0, 0], [105, 0], [105, 68], [0, 68]], true);
      line([[52.5, 0], [52.5, 68]]);
      arc(52.5, 34, 9.15, 0, Math.PI * 2);
      for (const m of [0, 1]) {
        const X = (x: number) => (m ? 105 - x : x);
        line([[X(0), 13.8], [X(16.5), 13.8], [X(16.5), 54.2], [X(0), 54.2]]);
        line([[X(0), 24.8], [X(5.5), 24.8], [X(5.5), 43.2], [X(0), 43.2]]);
        if (m) arc(94, 34, 9.15, Math.PI - 0.925, Math.PI + 0.925);
        else arc(11, 34, 9.15, -0.925, 0.925);
        // Kale ve file
        const g = m ? 105 : 0;
        const back = m ? 107.4 : -2.4;
        c.save();
        c.strokeStyle = "rgba(255,255,255,.2)";
        c.lineWidth = 0.8;
        for (let i = 0; i <= 12; i++) {
          const y = 30.34 + (7.32 * i) / 12;
          c.beginPath();
          c.moveTo(...(project(g, y, 2.44).slice(0, 2) as Pt));
          c.lineTo(...(project(back, y, 1.7).slice(0, 2) as Pt));
          c.lineTo(...(project(back, y, 0).slice(0, 2) as Pt));
          c.stroke();
        }
        for (const z of [0, 0.6, 1.2, 1.7]) {
          c.beginPath();
          c.moveTo(...(project(back, 30.34, z).slice(0, 2) as Pt));
          c.lineTo(...(project(back, 37.66, z).slice(0, 2) as Pt));
          c.stroke();
        }
        c.restore();
        c.save();
        c.strokeStyle = "#fff";
        c.lineWidth = Math.max(2, project(g, 34)[2] * 0.16);
        c.beginPath();
        c.moveTo(...(project(g, 30.34).slice(0, 2) as Pt));
        c.lineTo(...(project(g, 30.34, 2.44).slice(0, 2) as Pt));
        c.lineTo(...(project(g, 37.66, 2.44).slice(0, 2) as Pt));
        c.lineTo(...(project(g, 37.66).slice(0, 2) as Pt));
        c.stroke();
        c.restore();
      }
      // Reklam panoları: uzak kenarda marka renkleri
      for (let i = 0; i < 9; i++) {
        const x = i * 11.9 - 1;
        poly([[x, 71.5, 0], [x + 11.4, 71.5, 0], [x + 11.4, 71.5, 1.3], [x, 71.5, 1.3]], i % 3 === 0 ? "#4f52d9" : i % 3 === 1 ? "#101a38" : "#0f8f66");
      }
      // Projektörler; dar ekranda yazının arkasına denk geliyor, çizilmez.
      for (const [x, y] of (W < 700 ? [] : [[-16, 104], [121, 104]]) as Pt[]) {
        const [a, b, s] = project(x, y, 34);
        const glow = c.createRadialGradient(a, b, 0, a, b, sceneW * 0.24);
        glow.addColorStop(0, "rgba(214,228,255,.5)");
        glow.addColorStop(0.16, "rgba(170,196,255,.16)");
        glow.addColorStop(1, "rgba(170,196,255,0)");
        c.fillStyle = glow;
        c.fillRect(0, 0, sceneW, H);
        c.fillStyle = "#f4f8ff";
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 3; j++) c.fillRect(a + (i - 2) * s * 1.1, b + (j - 1.5) * s * 0.9, s * 0.72, s * 0.5);
      }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      W = r.width;
      H = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, W < 700 ? 2 : 1.6);
      f = Math.max(W * 0.62, H * 0.86);
      sceneW = Math.max(W, (f * 118) / 59);
      cy = H - Math.max(96, H * 0.12) - f * 0.25;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      paintStill();
    };

    // ── Oyun ────────────────────────────────────────────────────
    const home = SHAPE.map((p) => ({ x: p[0], y: p[1], vx: 0, vy: 0, run: Math.random() * 6 }));
    const away = SHAPE.map(mirror).map((p) => ({ x: p[0], y: p[1], vx: 0, vy: 0, run: Math.random() * 6 }));
    const teams = [home, away];
    const ball = { x: 24, y: 44, z: 0 };
    let play = 0, touch = 0, phase: "hold" | "pass" | "shot" | "party" | "reset" = "hold", t = 0;
    let from: Pt = [24, 44], dur = 0.8, score = [0, 0], cheer = 0;
    const say = (kind: HeroEvent["kind"], text: string) => {
      const p = PLAYS[play];
      emit.current?.({ minute: p.minute - (kind === "goal" ? 0 : Math.max(0, p.touches.length - touch)), home: score[0], away: score[1], kind, text });
    };

    const step = (dt: number) => {
      t += dt;
      cheer = Math.max(0, cheer - dt * 0.3);
      const pl = PLAYS[play];
      const cur = pl.touches[touch];
      const dir = pl.side === 0 ? 1 : -1;
      if (phase === "hold") {
        const c = teams[pl.side][cur.p];
        ball.x += (c.x + dir * 0.9 - ball.x) * Math.min(1, dt * 14);
        ball.y += (c.y - 0.3 - ball.y) * Math.min(1, dt * 14);
        ball.z = 0;
        if (t > dur) {
          from = [ball.x, ball.y];
          t = 0;
          if (touch < pl.touches.length - 1) {
            touch++;
            phase = "pass";
            const to = pl.touches[touch].at;
            dur = Math.max(0.55, Math.hypot(to[0] - from[0], to[1] - from[1]) / 27);
          } else {
            phase = "shot";
            dur = Math.max(0.42, Math.abs(pl.goal[0] - from[0]) / 30);
            say("shot", pl.shot);
          }
        }
      } else if (phase === "pass" || phase === "shot") {
        const to = phase === "pass" ? cur.at : pl.goal;
        const k = Math.min(1, t / dur);
        const e = phase === "pass" ? 1 - (1 - k) * (1 - k) * 0.6 - (1 - k) * 0.4 : k;
        ball.x = from[0] + (to[0] - from[0]) * e;
        ball.y = from[1] + (to[1] - from[1]) * e;
        const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
        ball.z = phase === "pass" ? Math.sin(k * Math.PI) * Math.max(0, d - 20) * 0.22 : 0.2 + k * 1.3;
        if (k >= 1) {
          t = 0;
          if (phase === "pass") {
            phase = "hold";
            dur = touch === pl.touches.length - 1 ? 0.35 : 0.65;
            if (cur.text) say("play", cur.text);
          } else {
            phase = "party";
            score[pl.side]++;
            cheer = 1;
            say("goal", pl.text);
          }
        }
      } else if (phase === "party") {
        ball.z = Math.max(0, ball.z - dt * 5);
        if (t > 4.6) {
          phase = "reset";
          t = 0;
          play = (play + 1) % PLAYS.length;
          touch = 0;
          if (play === 0) score = [0, 0];
          say("kickoff", play === 0 ? "Kadıköy'de derbi başlıyor." : "Santra yapıldı, oyun sürüyor.");
        }
      } else if (t > 2.4) {
        phase = "hold";
        t = 0;
        dur = 0.5;
        if (PLAYS[play].touches[0].text) say("play", PLAYS[play].touches[0].text!);
      }
      if (phase === "reset") {
        const s = PLAYS[play].touches[0].at;
        ball.x += (s[0] - ball.x) * Math.min(1, dt * 3);
        ball.y += (s[1] - ball.y) * Math.min(1, dt * 3);
      }

      teams.forEach((team, side) => {
        team.forEach((p, i) => {
          const base = side ? mirror(SHAPE[i]) : SHAPE[i];
          const pull = i === 0 ? 0.05 : 0.46;
          let tx = base[0] + (ball.x - 52.5) * pull;
          let ty = base[1] + (ball.y - 34) * (i === 0 ? 0.08 : 0.26);
          const attack = PLAYS[play];
          if (phase !== "party" && attack.side === side) {
            const mine = attack.touches.findIndex((x, n) => x.p === i && n >= touch && n <= touch + 1);
            if (mine >= 0) [tx, ty] = attack.touches[mine].at;
          }
          if (phase === "party" && attack.side === side && i > 0) {
            // Gol sevinci: en yakındaki köşeye koşu
            tx = (side ? 7 : 98) + Math.cos(i * 2.1) * 3.2;
            ty = 12 + Math.sin(i * 2.1) * 3;
          }
          if (attack.side !== side && i > 0 && phase !== "party") {
            const dx = ball.x - p.x, dy = ball.y - p.y;
            if (Math.hypot(dx, dy) < 11) {
              tx = p.x + dx * 0.6 + (side ? 1.6 : -1.6);
              ty = p.y + dy * 0.6;
            }
          }
          const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
          const v = Math.min(d * 1.7, phase === "party" ? 8 : 10.5);
          const nx = d > 0.05 ? (dx / d) * v : 0, ny = d > 0.05 ? (dy / d) * v : 0;
          p.vx += (nx - p.vx) * Math.min(1, dt * 5);
          p.vy += (ny - p.vy) * Math.min(1, dt * 5);
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.run += Math.hypot(p.vx, p.vy) * dt * 1.5;
        });
      });
    };

    const draw = (time: number) => {
      if (!still) return;
      const [bx, by, bs] = project(ball.x, ball.y, ball.z);
      const room = Math.max(0, sceneW - W);
      const want = Math.min(room, Math.max(0, room / 2 + (bx - sceneW / 2) * (W < 700 ? 0.95 : 0.35)));
      pan += (want - pan) * 0.045;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(still, pan * dpr, 0, W * dpr, H * dpr, 0, 0, W, H);
      ctx.translate(-pan, 0);

      // Tribün flaşları; golde çoğalır.
      ctx.fillStyle = "#fff";
      const n = seats.length;
      const lit = Math.round(6 + cheer * 90);
      for (let i = 0; i < lit && n; i++) {
        const slot = Math.floor(time / 260 + i * 0.37);
        const s = seats[(slot * 7919 + i * 104729) % n];
        const k = (time / 260 + i * 0.37) % 1;
        ctx.globalAlpha = Math.max(0, 1 - k * 2.2);
        ctx.fillRect(s[0] - 1, s[1] - 1, 2.6, 2.6);
      }
      ctx.globalAlpha = 1;

      const all = teams.flatMap((team, side) => team.map((p, i) => ({ p, side, i }))).sort((a, b) => b.p.y - a.p.y);
      let ballDrawn = false;
      const drawBall = () => {
        ballDrawn = true;
        const [sx, sy, ss] = project(ball.x, ball.y);
        ctx.fillStyle = "rgba(0,0,0,.4)";
        ctx.beginPath();
        ctx.ellipse(sx, sy, ss * 0.42, ss * 0.2, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(bx, by - bs * 0.32, Math.max(2.4, bs * 0.34), 0, 7);
        ctx.fill();
      };
      for (const { p, side, i } of all) {
        if (!ballDrawn && ball.y > p.y) drawBall();
        const [x, y, s0] = project(p.x, p.y);
        const s = s0 * 1.72; // televizyon açısında okunur boy
        const kit = KITS[side];
        const speed = Math.hypot(p.vx, p.vy);
        const swing = Math.sin(p.run * 2.4) * Math.min(1, speed / 4) * 0.42;
        // İki projektörden iki gölge
        ctx.strokeStyle = "rgba(0,12,6,.3)";
        ctx.lineWidth = s * 0.34;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + s * 0.95, y + s * 0.34);
        ctx.moveTo(x, y);
        ctx.lineTo(x - s * 0.95, y + s * 0.34);
        ctx.stroke();
        // Bacaklar
        ctx.lineWidth = s * 0.2;
        ctx.strokeStyle = "#d7a680";
        ctx.beginPath();
        ctx.moveTo(x - s * 0.1, y - s * 0.8);
        ctx.lineTo(x - s * 0.1 + swing * s, y);
        ctx.moveTo(x + s * 0.1, y - s * 0.8);
        ctx.lineTo(x + s * 0.1 - swing * s, y);
        ctx.stroke();
        ctx.fillStyle = i === 0 ? "#111a2c" : kit.shorts;
        ctx.fillRect(x - s * 0.24, y - s * 0.98, s * 0.48, s * 0.34);
        // Gövde ve kollar
        ctx.strokeStyle = i === 0 ? kit.gk : kit.trim;
        ctx.lineWidth = s * 0.16;
        ctx.beginPath();
        ctx.moveTo(x - s * 0.26, y - s * 1.44);
        ctx.lineTo(x - s * 0.36 - swing * s * 0.5, y - s * 1);
        ctx.moveTo(x + s * 0.26, y - s * 1.44);
        ctx.lineTo(x + s * 0.36 - swing * s * 0.5, y - s * 1);
        ctx.stroke();
        ctx.fillStyle = i === 0 ? kit.gk : kit.body;
        ctx.beginPath();
        ctx.roundRect(x - s * 0.28, y - s * 1.54, s * 0.56, s * 0.64, s * 0.12);
        ctx.fill();
        if (i > 0) {
          ctx.fillStyle = kit.trim;
          ctx.fillRect(x - s * 0.06, y - s * 1.5, s * 0.12, s * 0.58);
        }
        ctx.fillStyle = "#d7a680";
        ctx.beginPath();
        ctx.arc(x, y - s * 1.74, s * 0.19, 0, 7);
        ctx.fill();
        ctx.fillStyle = "#1c130d";
        ctx.beginPath();
        ctx.arc(x, y - s * 1.79, s * 0.19, Math.PI, 0);
        ctx.fill();
      }
      if (!ballDrawn) drawBall();
    };

    resize();
    pan = Math.max(0, sceneW - W) / 2;
    let raf = 0, last = 0, visible = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      step(dt);
      draw(now);
    };
    const start = () => {
      if (raf || reduced || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    // Açılışta oyuncular zaten oyunda olsun.
    for (let i = 0; i < 40; i++) step(0.03);
    draw(0);
    start();

    const io = new IntersectionObserver((es) => {
      visible = es[es.length - 1].isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    let rt = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(rt);
      // Telefonda adres çubuğu açılıp kapanınca sahne baştan çizilmesin.
      const r = canvas.getBoundingClientRect();
      if (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 90) return;
      rt = window.setTimeout(() => {
        resize();
        draw(0);
      }, 120);
    });
    ro.observe(canvas);
    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      window.clearTimeout(rt);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden />;
}
