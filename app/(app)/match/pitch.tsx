"use client";

/**
 * Maçın sahası: yirmi iki oyuncu ve top, yukarıdan.
 *
 * Kimin nerede olduğunu motion.ts hesaplar. Burası her karede yalnız transform
 * ve opacity yazar; React sahneyi kurar, oynarken noktalara karışmaz.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { luminance, type KitClub } from "@/components/ui/crest";
import { clamp, LENGTH, mix, WIDTH, type Point } from "./field";
import type { Motion } from "./motion";
import type { Playback } from "./playback";
import s from "./pitch.module.css";

const GRASS = "#2c5f43";
/** Çizgilerin dışında kalan pay (m): kaleye ve köşedeki oyuncuya yer. */
const EDGE = 3;
/** Sol yarının çizgileri gerçek ölçüde; sağ yarı aynası. */
const HALF = "M0 13.85h16.5v40.3H0M0 24.85h5.5v18.3H0M16.5 26.69a9.15 9.15 0 0 1 0 14.62M0 30.34h-1.6v7.32H0";
/** Ad etiketinin satır boyu; stilde de aynı. */
const LABEL_PX = 18;

export function MatchPitch({
  playback,
  motion,
  home,
  away,
  names,
  children,
}: {
  playback: Playback;
  motion: Motion;
  home: KitClub;
  away: KitClub;
  names: Record<string, string>;
  /** Sahanın üstünden geçen gol anı. */
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const men = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLElement>(null);

  useEffect(() => {
    const [pitch, label, disc] = [box.current!, name.current!, ball.current!];
    const dots = [...men.current!.children] as HTMLElement[];
    let [width, height, radius] = [0, 0, 0];
    /** Adı yazan oyuncu; yazının yarı eni; ad oyuncunun altında mı. */
    let star: string | null | undefined;
    let half = 0;
    let below = false;

    const paint = () => {
      const k = playback.between;
      const px = (p: Point & { was: Point }) => ((mix(p.was.x, p.x, k) + EDGE) / (LENGTH + 2 * EDGE)) * width;
      const py = (p: Point & { was: Point }) => ((mix(p.was.y, p.y, k) + EDGE) / (WIDTH + 2 * EDGE)) * height;
      const put = (el: HTMLElement, x: number, y: number, p: { a: number; was: { a: number } }, scale = 1) => {
        el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
        el.style.opacity = `${mix(p.was.a, p.a, k)}`;
      };
      motion.men.forEach((m, i) => put(dots[i], px(m), py(m), m));
      const b = motion.ball;
      // Havadaki top göze yaklaşır, büyür.
      put(disc, px(b), py(b), b, 1 + 0.09 * mix(b.was.z, b.z, k));

      const man = motion.men.find((m) => m.id && m.id === motion.focus && !m.coming);
      if (man?.id !== star) {
        star = man?.id;
        dots.forEach((el, i) => el.toggleAttribute("data-actor", motion.men[i] === man));
        label.textContent = surname(names[star ?? ""]);
        half = label.offsetWidth / 2;
      }
      if (!man) return void (label.style.opacity = "0");
      const gap = radius + 6;
      const y = py(man);
      // Üst kenarda ad oyuncunun altına iner; sınırda gidip gelmesin diye iki eşik.
      below = y < (below ? 60 : 44);
      put(label, clamp(px(man), half + 6, width - half - 6) - half, below ? y + gap : y - gap - LABEL_PX, man);
    };
    const fit = new ResizeObserver(() => {
      [width, height, radius] = [pitch.clientWidth, pitch.clientHeight, dots[0].offsetWidth / 2];
      half = label.offsetWidth / 2;
      paint();
    });
    fit.observe(pitch);
    const off = playback.onFrame(paint);
    return () => {
      fit.disconnect();
      off();
    };
  }, [playback, motion, names]);

  // Aynı renkli iki takım karışmasın: deplasman ikinci rengine geçer.
  const clash = distance(home.color, away.color) < 90;
  const [awayKit, awayRim] = clash ? [away.color2, away.color] : [away.color, away.color2];

  return (
    <div
      ref={box}
      className={s.pitch}
      style={
        {
          "--grass": GRASS,
          "--home-kit": home.color, "--home-rim": rimOf(home.color, home.color2),
          "--away-kit": awayKit, "--away-rim": rimOf(awayKit, awayRim),
        } as CSSProperties
      }
      aria-hidden
    >
      <svg className={s.lines} viewBox={`${-EDGE} ${-EDGE} ${LENGTH + 2 * EDGE} ${WIDTH + 2 * EDGE}`}>
        <rect width={LENGTH} height={WIDTH} />
        <path d="M52.5 0v68" />
        <circle cx="52.5" cy="34" r="9.15" />
        <path d={HALF} />
        <path d={HALF} transform="matrix(-1 0 0 1 105 0)" />
        <path className={s.spots} d="M11 34h0M52.5 34h0M94 34h0" />
      </svg>
      <div ref={men}>
        {motion.men.map((m, i) => (
          <span key={i} className={s.dot} data-side={m.team ? "away" : "home"} data-keeper={m.keeper || undefined} />
        ))}
      </div>
      <span ref={ball} className={s.ball} />
      <b ref={name} className={s.name} />
      <div className={s.over}>{children}</div>
    </div>
  );
}

const surname = (name = "") => name.split(" ").slice(-1)[0];

/** Çimle benzer parlaklıktaki kenar, gövde de parlak değilse noktayı kaybettirir: beyaz çizilir. */
const rimOf = (kit: string, rim: string) => (contrast(rim) < 1.8 && contrast(kit) < 3 ? "#ffffff" : rim);

/** Rengin çimden ayrılması. */
function contrast(color: string): number {
  const [a, b] = [luminance(color), luminance(GRASS)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function distance(a: string, b: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(...x.map((v, i) => v - y[i]));
}
