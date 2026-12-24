"use client";

import { useState, type CSSProperties } from "react";
import { Shirt } from "@/components/ui/crest";
import type { TacticStyle } from "@/lib/tactics";
import { useClub } from "./club-context";
import s from "./landing.module.css";

type Pt = [number, number];
/*
 * Aynı on bir oyuncu dizilişten dizilişe YÜRÜR; bu yüzden sıra her dizilişte
 * aynı oyuncuyu gösterir (0 kaleci … 9 santrfor). Koordinatlar oyunun taktik
 * tahtasıyla aynı: x ve y yüzde, kendi kalemiz altta.
 */
const SPOTS: Record<string, Pt[]> = {
  "4-3-3": [[50, 90], [16, 70], [37, 75], [63, 75], [84, 70], [28, 50], [50, 57], [72, 50], [19, 26], [50, 17], [81, 26]],
  "4-4-2": [[50, 90], [16, 70], [37, 75], [63, 75], [84, 70], [38, 53], [62, 53], [63, 19], [14, 47], [37, 19], [86, 47]],
  "5-3-2": [[50, 90], [10, 64], [29, 73], [71, 73], [90, 64], [26, 49], [50, 77], [50, 53], [37, 20], [63, 20], [74, 49]],
  "4-2-3-1": [[50, 90], [16, 70], [37, 75], [63, 75], [84, 70], [35, 57], [65, 57], [50, 38], [18, 34], [50, 16], [82, 34]],
  "4-1-4-1": [[50, 90], [16, 70], [37, 75], [63, 75], [84, 70], [37, 43], [50, 59], [63, 43], [13, 40], [50, 18], [87, 40]],
};

/** Sahayı hafif yatırır: uzak kenar daralır, oyuncu uzaklaştıkça küçülür. */
function tilt([x, y]: Pt): [number, number, number] {
  const k = 0.7 + 0.3 * (y / 100);
  const r = (n: number) => Math.round(n * 100) / 100;
  return [r(50 + (x - 50) * k), r(4 + 94 * (y / 100) ** 1.12), r(k)];
}
const p = (x: number, y: number) => {
  const [a, b] = tilt([x, y]);
  return `${a.toFixed(2)} ${b.toFixed(2)}`;
};
const quad = (x0: number, y0: number, x1: number, y1: number) =>
  `M${p(x0, y0)}L${p(x1, y0)}L${p(x1, y1)}L${p(x0, y1)}Z`;
const CIRCLE = Array.from({ length: 49 }, (_, i) => {
  const t = (i / 48) * Math.PI * 2;
  return `${i ? "L" : "M"}${p(50 + Math.cos(t) * 13, 50 + Math.sin(t) * 9)}`;
}).join("");

export function TacticBoard({ styles }: { styles: readonly TacticStyle[] }) {
  const { club } = useClub();
  const [on, setOn] = useState(0);
  const style = styles[on];
  const spots = SPOTS[style.formation] ?? SPOTS["4-3-3"];
  return (
    <section id="taktik" className={s.section} aria-labelledby="taktik-baslik">
      <header className={s.head}>
        <h2 id="taktik-baslik">Taktiğini Kur</h2>
        <p>
          Bir oyun anlayışı seç, rakibine göre ayarla. Maç motoru sahaya tam
          olarak bunu sürer.
        </p>
      </header>
      <div className={s.tactic}>
        <div className={s.pitch} data-theme="dark">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {Array.from({ length: 10 }, (_, i) => (
              <path key={i} d={quad(0, i * 10, 100, i * 10 + 10)} className={i % 2 ? s.grassA : s.grassB} />
            ))}
            <g className={s.chalk}>
              <path d={quad(0, 0, 100, 100)} />
              <path d={`M${p(0, 50)}L${p(100, 50)}`} />
              <path d={CIRCLE} />
              <path d={quad(21, 0, 79, 15)} />
              <path d={quad(36, 0, 64, 5.500)} />
              <path d={quad(21, 85, 79, 100)} />
              <path d={quad(36, 94.500, 64, 100)} />
            </g>
          </svg>
          <ul className={s.eleven} aria-label={`${club.name}, ${style.formation}`}>
            {club.xi.map(([name, num], i) => {
              const [x, y, k] = tilt(spots[i]);
              return (
                <li key={i} style={{ "--x": x, "--y": y, "--k": k, "--i": i } as CSSProperties}>
                  <Shirt club={club} number={num || i + 1} keeper={i === 0} size={54} />
                  <span>{name}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className={s.tacticSide}>
          <div className={s.styles} role="group" aria-label="Oyun anlayışı">
            {styles.map((t, i) => (
              <button key={t.id} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>
                <b>{t.label}</b>
                <span>{t.formation}</span>
                {i === on && <small>{t.blurb}</small>}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
