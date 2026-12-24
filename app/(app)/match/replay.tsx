"use client";

/**
 * Oynatmanın ekrana bağlanması: tek kare döngüsü, düğmeler, nabız ve anlatım.
 *
 * `prefers-reduced-motion` bütün düzeneği atlar ve raporu açık gösterir.
 */
import { memo, useEffect, useState, useSyncExternalStore } from "react";
import { RotateCcw } from "lucide-react";
import type { MatchEvent } from "@/lib/engine/match";
import type { MatchReplayData } from "@/lib/queries/match";
import { EventIcon, isRedCard } from "./event-icon";
import { Playback } from "./playback";
import { tidy } from "./timeline";
import s from "./match.module.css";

export type Replay = ReturnType<typeof useReplay>;

export function useReplay(match: NonNullable<MatchReplayData>) {
  const [playback] = useState(() => new Playback(match));
  const scene = useSyncExternalStore(playback.watch, playback.snapshot, playback.snapshot);
  const still = useSyncExternalStore(watchStill, wantsStill, () => false) || playback.beats.length === 0;
  const running = scene.running && !still;

  useEffect(() => {
    if (!running) return;
    let last = 0;
    const draw = (now: number) => {
      if (last) playback.frame(now - last);
      last = now;
      id = requestAnimationFrame(draw);
    };
    let id = requestAnimationFrame(draw);
    // Arkadaki sekmede gol kaçmasın.
    const onHide = () => document.hidden && playback.pause();
    document.addEventListener("visibilitychange", onHide);
    // İzlerken telefonun ekranı kararmasın; desteklemeyen tarayıcı sessizce geçer.
    const lock = navigator.wakeLock?.request("screen").catch(() => undefined);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", onHide);
      lock?.then((held) => held?.release());
    };
  }, [running, playback]);

  const { at, phase, alone, speed } = scene;
  const beat = playback.beats[at];
  const started = scene.begun || still;
  const done = scene.over || still;
  /** Sahada bir şey oynuyor: canlı maç ya da bittikten sonra tek an. */
  const live = started && !still && (!done || alone);
  /* Önce top sahada yol alır, sonra ne olduğu yazılır. Skor ve anlatım yazıyla
     gelir; yoksa golü toptan önce söyler. */
  const landed = phase === "hold";
  const told = live ? match.events.slice(0, landed ? beat.upTo : (playback.beats[at - 1]?.upTo ?? 0)) : match.events;
  const board = told.findLast((e) => e.scoreHome !== undefined);

  return {
    playback,
    /** Hareketi azaltan izleyici: oynatma yok, rapor açık. */
    still,
    running,
    speed,
    alone,
    started,
    done,
    live,
    beat,
    landed,
    /** Sahnede şimdiye kadar anlatılanlar. */
    told,
    /** Raporda görünenler; maç bitince hepsi. */
    visible: done ? match.events : told,
    /** Sahanın altındaki tek cümle: top yoldayken nasıl geldiği, durunca ne olduğu. */
    line: !live ? "" : landed ? beat.text : phase === "review" ? beat.review!.text : beat.lead,
    scoreHome: live ? (board?.scoreHome ?? 0) : match.homeScore,
    scoreAway: live ? (board?.scoreAway ?? 0) : match.awayScore,
  };
}

const STILL = "(prefers-reduced-motion: reduce)";
const wantsStill = () => window.matchMedia(STILL).matches;
function watchStill(fn: () => void) {
  const query = window.matchMedia(STILL);
  query.addEventListener("change", fn);
  return () => query.removeEventListener("change", fn);
}

/** Oynarken üç, bitince tek düğme; hepsi tabelanın altında aynı yerde. */
export function Transport({ replay }: { replay: Replay }) {
  const { playback, still, live, running, speed, alone } = replay;
  if (!live) {
    return still ? null : (
      <button type="button" className="btn btn-ghost" onClick={playback.start}>
        <RotateCcw size={16} strokeWidth={1.8} aria-hidden /> Baştan İzle
      </button>
    );
  }
  return (
    <>
      <button type="button" className={`btn ${s.playBtn}`} onClick={playback.toggle}>
        {running ? "Duraklat" : "Devam Et"}
      </button>
      <button type="button" className="btn btn-ghost" onClick={playback.faster} aria-label={`Oynatma hızı ${speed} kat, değiştir`}>
        {speed}× Hız
      </button>
      <button type="button" className="btn btn-ghost" onClick={playback.finish}>
        {alone ? "Kapat" : "Sonuca Git"}
      </button>
    </>
  );
}

/**
 * Maçın nabzı: 90 dakikalık çizgi. Ev sahibinin anları yukarı, deplasmanınki
 * aşağı uzar; boy, olayın kayıtlı ağırlığıdır. Uzatma başlamadan uzamaz, yoksa
 * maçın uzayacağını baştan söylerdi.
 */
export function Pulse({ told, clock }: { told: MatchEvent[]; clock: number }) {
  const length = told.some((e) => e.type === "half" && e.minute >= 90) ? 120 : 90;
  const at = (minute: number) => Math.min(minute, length) / length;
  return (
    <div className={s.pulse} role="img" aria-label={`Maçın nabzı, ${clock}. dakika`}>
      <div className={s.pulseTrack}>
        <span className={s.pulseDone} style={{ transform: `scaleX(${at(clock)})` }} />
        {told.map((e, i) =>
          e.side && e.type !== "spot" ? (
            <span
              key={i}
              className={s.beat}
              data-side={e.side}
              data-kind={e.type === "goal" ? "goal" : isRedCard(e) ? "red" : e.type === "card" ? "card" : undefined}
              style={{ left: `${at(e.minute) * 100}%`, ["--h" as string]: 0.28 + 0.24 * (e.weight ?? 0) }}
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
  spot: "Penaltı Atışı",
  end: "Maç Sonu",
};
/** Kupa maçının doksandan sonraki araları. */
const BREAK: Record<number, string> = { 90: "Uzatma", 105: "Uzatma Arası", 120: "Penaltılar" };

export function labelOf(e: MatchEvent): string {
  if (isRedCard(e)) return "Kırmızı Kart";
  return (e.type === "half" && BREAK[e.minute]) || LABEL[e.type];
}

/** En yeni olay üstte: canlı anlatımda göz hep aynı yere bakar. */
export function Feed({ visible, live }: { visible: MatchEvent[]; live: boolean }) {
  const rows = visible.map((e, i) => <FeedRow key={i} e={e} fresh={live && i === visible.length - 1} />);
  return <ol className={s.feed} aria-label="Maç anlatımı">{rows.reverse()}</ol>;
}

/** Hatırlanır: her anda elli satır yeniden çizilirse yavaş telefonda oyun takılıyor. */
const FeedRow = memo(function FeedRow({ e, fresh }: { e: MatchEvent; fresh: boolean }) {
  return (
    <li data-type={e.type} data-new={fresh || undefined}>
      <span>{e.minute}&apos;</span>
      <EventIcon e={e} size={18} />
      <p>
        <b>{labelOf(e)}</b>
        {tidy(e.text)}
      </p>
    </li>
  );
});
