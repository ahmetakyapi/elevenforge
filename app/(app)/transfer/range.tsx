"use client";

import s from "./transfer.module.css";

type Base = { label: string; min: number; max: number; step?: number };

/** One-thumb slider in the app's own colours; the native one is a white pill. */
export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  display,
  fill = "start",
}: Base & {
  value: number;
  onChange: (n: number) => void;
  display: string;
  /** Which side of the thumb is "in": a maximum fills from the left, a minimum from the right. */
  fill?: "start" | "end";
}) {
  const at = `${((value - min) / (max - min)) * 100}%`;
  return (
    <label className={s.range}>
      <span>
        {label}
        <b>{display}</b>
      </span>
      <span
        className={s.track}
        style={{ ["--from" as string]: fill === "start" ? "0%" : at, ["--to" as string]: fill === "start" ? at : "100%" }}
      >
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={display}
          onChange={(e) => onChange(+e.target.value)}
        />
      </span>
    </label>
  );
}

/** Two thumbs on one track: an age band is one decision, not two sliders. */
export function BandField({
  label,
  min,
  max,
  from,
  to,
  onChange,
}: Base & { from: number; to: number; onChange: (from: number, to: number) => void }) {
  const pct = (n: number) => `${((n - min) / (max - min)) * 100}%`;
  return (
    <div className={s.range} role="group" aria-label={label}>
      <span>
        {label}
        <b>
          {from}-{to}
        </b>
      </span>
      <span className={s.track} data-band style={{ ["--from" as string]: pct(from), ["--to" as string]: pct(to) }}>
        <input
          type="range"
          min={min}
          max={max}
          value={from}
          aria-label="En küçük yaş"
          // Both thumbs at the right end would leave the lower one unreachable.
          style={{ zIndex: from > (min + max) / 2 ? 2 : 1 }}
          onChange={(e) => onChange(Math.min(+e.target.value, to), to)}
        />
        <input
          type="range"
          min={min}
          max={max}
          value={to}
          aria-label="En büyük yaş"
          style={{ zIndex: 1 }}
          onChange={(e) => onChange(from, Math.max(+e.target.value, from))}
        />
      </span>
    </div>
  );
}
