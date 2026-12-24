"use client";

/**
 * Maçın sahası: yirmi iki oyuncu ve top, yukarıdan.
 *
 * Çizilen şey motorun kaydettiğidir: pasın çıktığı yer, şutun yeri, topun
 * gittiği yer (MatchEvent.path / end). Aradaki yerleşim dizilişten gelir;
 * takım topla birlikte ileri çıkar, geri döner. Oyundan atılan sahadan
 * silinir, giren oyuncu çıkanın yerini alır.
 *
 * Bütün hareket transform: oyuncular CSS geçişiyle, top WAAPI ile yürür.
 */
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { KitClub } from "@/components/ui/crest";
import type { MatchEvent } from "@/lib/engine/match";
import type { Lineup, LineupPlayer } from "@/lib/queries/match";
import { isRedCard } from "./event-icon";
import { moveMs, type Replay } from "./replay";
import s from "./pitch.module.css";

type Dot = { key: string; id: string | null; side: "home" | "away"; x: number; y: number; keeper: boolean };
type Point = { x: number; y: number };
type Sides = { home: Lineup; away: Lineup };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Kim hangi yerde: değişiklik, kırmızı kart ve sakatlık sırayla işlenir. */
function onPitch(list: LineupPlayer[], events: MatchEvent[]): Array<string | null> {
  const ids: Array<string | null> = list.map((p) => p.id);
  const put = (from: string | undefined, to: string | null) => {
    const i = from ? ids.indexOf(from) : -1;
    if (i >= 0) ids[i] = to;
  };
  events.forEach((e, n) => {
    if (e.type === "sub") put(e.playerId, e.inId ?? null);
    else if (e.type === "card" && isRedCard(e)) put(e.cardPlayerId, null);
    // Yerine giren varsa hemen arkasından gelen değişiklik onu koyar.
    else if (e.type === "injury" && events[n + 1] && events[n + 1].playerId !== e.playerId) put(e.playerId, null);
  });
  return ids;
}

export function MatchPitch({
  replay,
  lineups,
  home,
  away,
  names,
}: {
  replay: Replay;
  lineups: Sides;
  home: KitClub;
  away: KitClub;
  names: Record<string, string>;
}) {
  const { current, visible, speed, playing } = replay;
  const ball = useRef<HTMLSpanElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const rest = useRef<Point>({ x: 50, y: 50 });

  const path = current?.path ?? [];
  const last = path[path.length - 1];
  const focus = current?.end ?? last ?? null;
  const kickoff = !current || ["start", "half", "end"].includes(current.type);
  // Topun olduğu yer: konumu olmayan olayda (kart, değişiklik) orta saha.
  const at = last ?? { x: 50, y: 50 };

  const homeIds = useMemo(() => onPitch(lineups.home.starters, visible), [lineups, visible]);
  const awayIds = useMemo(() => onPitch(lineups.away.starters, visible), [lineups, visible]);

  const dots = (["home", "away"] as const).flatMap((side) =>
    lineups[side].starters.map((p, i): Dot => {
      const id = (side === "home" ? homeIds : awayIds)[i];
      const keeper = p.role === "GK";
      const touch = id ? path.find((t) => t.id === id) : undefined;
      // Diziliş kendi kalesinden rakip kaleye; saha soldan sağa, ev sahibi solda.
      const deep = 100 - (p.y ?? 50);
      const wide = p.x ?? 50;
      const push = keeper ? 0.08 : 0.36;
      const own = side === "home" ? deep : 100 - deep;
      const lane = side === "home" ? wide : 100 - wide;
      const base = kickoff
        ? { x: side === "home" ? 4 + deep * 0.52 : 96 - deep * 0.52, y: lane }
        : { x: own * 0.82 + 9 + (at.x - 50) * push, y: lane + (at.y - lane) * (keeper ? 0.06 : 0.16) };
      const spot = touch ?? base;
      return { key: `${side}${i}`, id, side, keeper, x: clamp(spot.x, 2, 98), y: clamp(spot.y, 4, 96) };
    }),
  );

  useEffect(() => {
    const el = ball.current;
    if (!el || !current) return;
    const go = (p: Point, offset?: number) => ({ translate: `${p.x}cqw ${p.y}cqh`, offset });
    const points: Point[] = [...(current.path ?? []), ...(current.end ? [current.end] : [])];
    if (points.length === 0) points.push({ x: 50, y: 50 });
    const duration = (moveMs(current) || 500) / speed;
    const steps = points.length;
    // Kaldığı yerden yeni atağın başına yuvarlanır, sonra adım adım ilerler.
    const run = el.animate(
      [go(rest.current, 0), ...points.map((p, i) => go(p, steps === 1 ? 1 : 0.14 + (0.86 * i) / (steps - 1)))],
      { duration, easing: "linear", fill: "forwards" },
    );
    rest.current = points[steps - 1];
    const drawn =
      steps > 1
        ? line.current?.animate(
            [{ strokeDashoffset: 1 }, { strokeDashoffset: 1, offset: 0.14 }, { strokeDashoffset: 0 }],
            { duration, fill: "both" },
          )
        : undefined;
    return () => {
      run.cancel();
      drawn?.cancel();
    };
    // Hız olay ortasında değişirse top baştan yürümesin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const actor = current?.scorerId ?? current?.cardPlayerId ?? current?.playerId;
  const track = [...path, ...(current?.end ? [current.end] : [])];
  // Aynı renkli iki takım karışmasın: deplasman ikinci rengine geçer.
  const clash = distance(home.color, away.color) < 90;

  return (
    <div
      className={s.pitch}
      data-paused={!playing || undefined}
      style={
        {
          "--home-kit": home.color, "--home-rim": home.color2,
          "--away-kit": clash ? away.color2 : away.color, "--away-rim": clash ? away.color : away.color2,
          "--pace": `${700 / speed}ms`,
        } as CSSProperties
      }
      aria-hidden
    >
      <svg viewBox="0 0 105 68" preserveAspectRatio="none">
        <g className={s.lines}>
          <rect x="1.5" y="1.5" width="102" height="65" rx="0.5" />
          <path d="M52.5 1.5v65" />
          <circle cx="52.5" cy="34" r="8.5" />
          <path d="M1.5 15.5h15v37h-15M103.5 15.5h-15v37h15M1.5 25.5h5.5v17H1.5M103.5 25.5H98v17h5.5" />
        </g>
        {track.length > 1 && (
          <polyline
            key={visible.length + (replay.latest === current ? 0 : 1)}
            ref={line}
            className={s.track}
            pathLength={1}
            points={track.map((p) => `${p.x * 1.05},${p.y * 0.68}`).join(" ")}
          />
        )}
      </svg>
      {dots.map((d) =>
        d.id ? (
          <span
            key={d.key}
            className={s.dot}
            data-side={d.side}
            data-keeper={d.keeper || undefined}
            data-actor={d.id === actor || undefined}
            style={{ translate: `${d.x}cqw ${d.y}cqh` }}
          >
            {d.id === actor && focus !== null && <b data-low={d.y < 20 || undefined} data-edge={d.x < 12 ? "start" : d.x > 88 ? "end" : undefined}>{surname(names[d.id])}</b>}
          </span>
        ) : null,
      )}
      <span ref={ball} className={s.ball} style={{ translate: "50cqw 50cqh" }} />
    </div>
  );
}

const surname = (name = "") => name.split(" ").slice(-1)[0];

function distance(a: string, b: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(...x.map((v, i) => v - y[i]));
}
