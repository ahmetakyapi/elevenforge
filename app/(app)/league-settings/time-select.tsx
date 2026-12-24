"use client";

import { useState } from "react";
import s from "./settings.module.css";

const pad = (v: string | undefined) => (v ?? "0").padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, h) => pad(String(h)));
const STEPS = Array.from({ length: 12 }, (_, m) => pad(String(m * 5)));

/**
 * 24 saatlik "HH:MM" seçimi. `<input type="time">` tarayıcının diline göre
 * "09:00 PM" yazıyordu; bu her cihazda 21:00 yazar.
 */
export function TimeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [hour, minute] = value.split(":").map(pad);
  // Kayıtlı dakika beşin katı değilse seçeneklerde o da durur.
  const [first] = useState(minute);
  const minutes = [...new Set([...STEPS, first])].sort();
  return (
    <div className={s.time}>
      <select value={hour} onChange={(e) => onChange(`${e.target.value}:${minute}`)} aria-label="Saat">
        {HOURS.map((h) => (
          <option key={h}>{h}</option>
        ))}
      </select>
      <i aria-hidden>:</i>
      <select value={minute} onChange={(e) => onChange(`${hour}:${e.target.value}`)} aria-label="Dakika">
        {minutes.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
    </div>
  );
}
