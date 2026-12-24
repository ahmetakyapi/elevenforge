import type { CSSProperties } from "react";
import type { FinanceEntry } from "@/lib/queries/finances";
import { money } from "./money";
import s from "./finances.module.css";

/**
 * Kasa seyri: her hareketten sonraki bakiye, eskiden yeniye. Veri defterin
 * kendisi; iki noktadan azsa çizilmez.
 */
export function BalanceTrend({ entries }: { entries: FinanceEntry[] }) {
  const pts = [...entries].reverse().map((e) => e.balanceAfterEur);
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * 100, (1 - (v - min) / span) * 100]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
  const last = pts[pts.length - 1];
  const tone = last >= pts[0] ? "var(--emerald)" : "var(--danger)";

  return (
    <figure
      className={s.trend}
      style={{ "--tone": tone } as CSSProperties}
      role="img"
      aria-label={`Kasa seyri: ${money(pts[0])} tutarından ${money(last)} tutarına`}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path className={s.fill} d={`${line} L100 104 L0 104 Z`} />
        <path className={s.line} d={line} />
      </svg>
      <span className={s.dot} style={{ top: `${xy[xy.length - 1][1]}%` }} aria-hidden />
    </figure>
  );
}
