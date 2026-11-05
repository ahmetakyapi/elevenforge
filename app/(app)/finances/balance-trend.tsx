import { fmtEUR } from "@/lib/utils";
import type { FinanceEntry } from "@/lib/queries/finances";

/**
 * Kasa seyri: son hareketlerin her birinden sonraki bakiye, eskiden yeniye.
 * Veri defterin kendisi — tahmin ya da ara değer yok; iki noktadan azsa
 * çizilmez. Sunucuda çizilir. Dolgu düz (veri yüzeyi degrade taşımaz);
 * çizgi yüklemede soldan açılır (craft.css § 16). Erişilebilir özet
 * `aria-label`da: ilk ve son bakiye.
 */
export function BalanceTrend({ entries }: { entries: FinanceEntry[] }) {
  const pts = [...entries].reverse().map((e) => e.balanceAfterEur);
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const W = 600;
  const H = 120;
  const pad = 10;
  const xy = pts.map((v, i) => [
    (i / (pts.length - 1)) * W,
    pad + (1 - (v - min) / span) * (H - pad * 2),
  ]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${W} ${H} L0 ${H} Z`;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const up = last >= first;
  const tone = up ? "var(--emerald)" : "var(--danger)";
  const [lx, ly] = xy[xy.length - 1];

  return (
    <section
      className="glass balance-trend"
      style={{ ["--tone" as string]: tone }}
      aria-label={`Kasa seyri: ${fmtEUR(first)} → ${fmtEUR(last)}`}
    >
      <div className="balance-trend-head">
        <span className="t-label">Kasa Seyri</span>
        <span className="t-caption">Son {pts.length} hareket</span>
        <span className="t-mono balance-trend-delta">
          {up ? "+" : "−"}
          {fmtEUR(Math.abs(last - first))}
        </span>
      </div>
      <div className="balance-trend-plot" aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <path className="bt-area" d={area} />
          <path className="bt-line" d={line} />
        </svg>
        <span
          className="bt-dot"
          style={{ left: `${(lx / W) * 100}%`, top: `${(ly / H) * 100}%` }}
        />
        <span className="bt-axis t-mono" style={{ top: 0 }}>{fmtEUR(max)}</span>
        <span className="bt-axis t-mono" style={{ bottom: 0 }}>{fmtEUR(min)}</span>
      </div>
    </section>
  );
}
