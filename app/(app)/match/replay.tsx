"use client";

/**
 * Maçın oynatılması.
 *
 * Rapor ekranı bütün satırları tek seferde basıyordu: sonuç ilk cümleden önce
 * belliydi. Olaylar şimdi bir saatle gelir; saat önemli anlarda (ağırlık 3,
 * gol) uzun, önemsizlerde (ağırlık 0, korner) kısa bekler.
 *
 * KENDİLİĞİNDEN BAŞLAMAZ. Sayfayı bir istatistiğe bakmak için açan kişiye
 * istemediği bir animasyon izletmez. Başlayınca kontrol izleyende: duraklat,
 * hız, atla, baştan.
 *
 * `prefers-reduced-motion` bütün düzeneği atlar ve raporu açık gösterir.
 */
import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { MatchEvent } from "@/lib/engine/match";
import { EventIcon, isRedCard } from "./event-icon";
import s from "./match.module.css";

/** Bir olayda ne kadar beklenir, ağırlığına göre. */
export const HOLD_MS: Record<number, number> = { 0: 900, 1: 1250, 2: 1750, 3: 2800 };

/** Topun sahada dolaştığı süre: her pas bir adım, sonuncusu şut. */
export const moveMs = (e: MatchEvent | undefined) => (e?.end && e.path ? 420 + e.path.length * 480 : 0);
const SPEEDS = [1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];

export type Replay = ReturnType<typeof useReplay>;

export function useReplay(events: MatchEvent[]) {
  const reduced = usePrefersReducedMotion();
  const total = events.length;
  // 1'den başlar: başlama düdüğü, düğmeye basılır basılmaz ekrandadır.
  const [count, setCount] = useState(1);
  const [running, setRunning] = useState(false);
  const [begun, setBegun] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);

  const started = begun || reduced;
  const shown = reduced ? total : Math.min(count, total);
  /* Olay iki parçadır: önce top sahada yol alır, sonra ne olduğu yazılır.
     Skor ve anlatım ikinci parçada gelir; yoksa yazı golü toptan önce söyler. */
  const [landed, setLanded] = useState(true);
  const done = started && shown >= total && landed;
  const playing = running && !done;

  useEffect(() => {
    if (!playing) return;
    // Bekleme, EKRANDAKİ olayın ağırlığıdır: gol kutlaması bitmeden saat
    // ilerlemez. (Sıradaki olaya bakıyordu; golden önce uzun, gol anında kısa
    // bekliyordu.)
    const current = events[shown - 1];
    const hold = landed ? (HOLD_MS[current?.weight ?? 0] ?? 1000) : moveMs(current);
    const t = setTimeout(() => {
      if (!landed) return setLanded(true);
      setLanded(!moveMs(events[shown]));
      setCount((n) => Math.min(total, n + 1));
    }, hold / speed);
    return () => clearTimeout(t);
  }, [playing, shown, landed, speed, events, total]);

  const visible = useMemo(() => events.slice(0, landed || reduced ? shown : shown - 1), [events, shown, landed, reduced]);
  const latest = visible[visible.length - 1];
  /** Sahada şu an oynanan olay; henüz yazılmamış olabilir. */
  const current = events[shown - 1];

  return {
    reduced,
    started,
    playing,
    done,
    speed,
    visible,
    latest,
    current,
    clock: current?.minute ?? 0,
    scoreHome: lastScore(visible, "scoreHome"),
    scoreAway: lastScore(visible, "scoreAway"),
    start: () => {
      setBegun(true);
      setCount(1);
      setLanded(true);
      setRunning(true);
    },
    toggle: () => setRunning((v) => !v),
    faster: () => setSpeed((v) => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length]),
    next: () => {
      setLanded(!moveMs(events[shown]));
      setCount((n) => Math.min(total, n + 1));
    },
    finish: () => {
      setBegun(true);
      setRunning(false);
      setLanded(true);
      setCount(total);
    },
  };
}

function lastScore(events: MatchEvent[], key: "scoreHome" | "scoreAway"): number {
  for (let i = events.length - 1; i >= 0; i--) {
    const v = events[i][key];
    if (typeof v === "number") return v;
  }
  return 0;
}

/** Oynatırken üç, bitince tek düğme; hepsi tabelanın altında aynı yerde. */
export function Transport({ replay }: { replay: Replay }) {
  const { reduced, done, playing, speed } = replay;
  if (done) {
    return reduced ? null : (
      <button type="button" className="btn btn-ghost" onClick={replay.start}>
        <RotateCcw size={16} strokeWidth={1.8} aria-hidden /> Baştan İzle
      </button>
    );
  }
  return (
    <>
      <button type="button" className={`btn ${s.playBtn}`} onClick={replay.toggle}>
        {playing ? "Duraklat" : "Devam Et"}
      </button>
      <button type="button" className="btn btn-ghost" onClick={replay.faster} aria-label={`Oynatma hızı ${speed} kat, değiştir`}>
        {speed}× Hız
      </button>
      <button type="button" className="btn btn-ghost" onClick={replay.finish}>
        Sonuca Git
      </button>
    </>
  );
}

/**
 * Maçın nabzı: 90 dakikalık çizgi. Ev sahibinin anları yukarı, deplasmanınki
 * aşağı uzar; boy, olayın kayıtlı ağırlığıdır.
 */
export function Pulse({
  visible,
  clock,
  length = 90,
}: {
  visible: MatchEvent[];
  clock: number;
  length?: number;
}) {
  const at = (m: number) => `${(Math.min(m, length) / length) * 100}%`;
  return (
    <div className={s.pulse} role="img" aria-label={`Maçın nabzı, ${clock}. dakika`}>
      <div className={s.pulseTrack}>
        <span className={s.pulseDone} style={{ transform: `scaleX(${Math.min(clock, length) / length})` }} />
        {visible.map((e, i) =>
          e.side ? (
            <span
              key={i}
              className={s.beat}
              data-side={e.side}
              data-kind={e.type === "goal" ? "goal" : isRedCard(e) ? "red" : e.type === "card" ? "card" : undefined}
              style={{ left: at(e.minute), ["--h" as string]: 0.28 + 0.24 * (e.weight ?? 0) }}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}

const LABEL: Record<MatchEvent["type"], string> = {
  start: "Başlama Düdüğü",
  goal: "Gol",
  chance: "Pozisyon",
  save: "Kurtarış",
  miss: "Kaçan Fırsat",
  corner: "Korner",
  duel: "İkili Mücadele",
  card: "Sarı Kart",
  sub: "Değişiklik",
  var: "Gol İptal",
  injury: "Sakatlık",
  analysis: "Yorum",
  half: "Devre Arası",
  end: "Maç Sonu",
};

/** Eski maçların kaydındaki uzun tireler; yeni anlatımda yok. */
export const tidy = (text: string) => text.replace(/(\d)\s*—\s*(\d)/g, "$1-$2").replace(/\s+—\s+/g, ", ");

/** En yeni olay üstte: canlı anlatımda göz hep aynı yere bakar. */
export function Feed({ visible, live }: { visible: MatchEvent[]; live: boolean }) {
  const rows = visible.map((e, i) => ({ e, i })).reverse();
  return (
    <ol className={s.feed} aria-label="Maç anlatımı">
      {rows.map(({ e, i }) => (
        <li key={i} data-type={e.type} data-new={(live && i === visible.length - 1) || undefined}>
          <span>{e.minute}&apos;</span>
          <EventIcon e={e} size={18} />
          <p>
            <b>{isRedCard(e) ? "Kırmızı Kart" : LABEL[e.type]}</b>
            {tidy(e.text)}
          </p>
        </li>
      ))}
    </ol>
  );
}

function usePrefersReducedMotion(): boolean {
  // Sunucuda matchMedia yok; ilk çizim `false`, bağlanınca düzelir.
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
