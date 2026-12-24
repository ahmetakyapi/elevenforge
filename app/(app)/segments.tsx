"use client";

import { useRef, type KeyboardEvent } from "react";
import s from "./segments.module.css";

/** Aynı sayfanın görünümleri arasında geçiş; ok tuşlarıyla da gezilir. */
export function Segments<K extends string>({
  id,
  label,
  items,
  value,
  onChange,
}: {
  /** Panelin kimliği; sekmeler `${id}-${key}` olur. */
  id: string;
  label: string;
  items: Array<{ key: K; label: string; count?: number }>;
  value: K;
  onChange: (key: K) => void;
}) {
  const refs = useRef<Partial<Record<K, HTMLButtonElement | null>>>({});
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = items[(items.findIndex((t) => t.key === value) + step + items.length) % items.length].key;
    onChange(to);
    refs.current[to]?.focus();
  };
  return (
    <div className={s.track} role="tablist" aria-label={label} onKeyDown={onKey}>
      {items.map((t) => (
        <button
          key={t.key}
          ref={(el) => {
            refs.current[t.key] = el;
          }}
          type="button"
          role="tab"
          id={`${id}-${t.key}`}
          aria-selected={t.key === value}
          aria-controls={id}
          tabIndex={t.key === value ? 0 : -1}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {!!t.count && <span>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
