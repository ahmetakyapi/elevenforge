"use client";

import { useEffect, useState } from "react";
import s from "./next-match.module.css";

/**
 * Başlama düdüğüne geri sayım. İlk değer sunucudan gelir: rakamlar ilk
 * boyamada yerindedir, hidrasyonda kutu zıplamaz. Bir günden uzunsa gün,
 * saat, dakika; son gün saat, dakika, saniye.
 */
export function KickoffCountdown({
  kickoffMs,
  initialSeconds,
}: {
  kickoffMs: number;
  initialSeconds: number;
}) {
  const [left, setLeft] = useState(initialSeconds);
  useEffect(() => {
    const id = setInterval(
      () => setLeft(Math.max(0, Math.floor((kickoffMs - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(id);
  }, [kickoffMs]);

  if (left <= 0) return <p className={s.soon}>Maç Birazdan Oynanıyor</p>;

  const d = Math.floor(left / 86400);
  const h = Math.floor((left % 86400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  const parts: Array<[number, string]> =
    d > 0
      ? [[d, "gün"], [h, "saat"], [m, "dk"]]
      : [[h, "saat"], [m, "dk"], [left % 60, "sn"]];

  return (
    <div className={s.clock} role="timer" aria-label={`Maça ${parts.map(([v, u]) => `${v} ${u}`).join(" ")}`}>
      {parts.map(([v, unit]) => (
        <span key={unit} aria-hidden>
          <b>{v}</b>
          {unit}
        </span>
      ))}
    </div>
  );
}
