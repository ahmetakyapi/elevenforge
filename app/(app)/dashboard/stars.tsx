import { Star } from "lucide-react";
import s from "./decisions.module.css";

/** Üç yıldız üzerinden kademe. */
export function Stars({ tier }: { tier: number }) {
  return (
    <span className={s.stars} role="img" aria-label={`3 yıldızdan ${tier}`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} size={14} strokeWidth={1.8} data-on={n <= tier || undefined} fill={n <= tier ? "currentColor" : "none"} />
      ))}
    </span>
  );
}
