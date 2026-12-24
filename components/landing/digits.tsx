import type { CSSProperties } from "react";
import s from "./digits.module.css";

/** Değişen rakam kendi penceresinde yuvarlanır; ilk çizim durağan, JS yok. */
export function Digits({ value, className }: { value: string | number; className?: string }) {
  const chars = [...String(value)];
  return (
    <span className={`${s.row} ${className ?? ""}`}>
      <span className="sr-only">{value}</span>
      {chars.map((c, i) =>
        c >= "0" && c <= "9" ? (
          <span key={i} className={s.window} aria-hidden>
            <span className={s.ghost}>0</span>
            <span className={s.strip} style={{ "--d": c } as CSSProperties}>
              {"0123456789".split("").map((d) => <span key={d}>{d}</span>)}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden>{c}</span>
        ),
      )}
    </span>
  );
}
