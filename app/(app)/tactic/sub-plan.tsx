"use client";

import { X } from "lucide-react";
import { useState } from "react";
import type { Player } from "@/types";
import s from "./tactic.module.css";

export type Sub = { minute: number; outId: string; inId: string };
const blank = (i: number): Sub => ({ minute: 60 + i * 10, outId: "", inId: "" });
export const threeSubs = (initial: Sub[]) => [0, 1, 2].map((i) => initial[i] ?? blank(i));
export const filledSubs = (subs: Sub[]) => subs.filter((x) => x.outId && x.inId);

/**
 * Maç içi değişiklikler: üç hak, her biri çıkan, giren ve dakika. Motor o
 * dakika gelince kendisi yapar; çıkan oyuncu sonrasında gol atamaz.
 */
export function SubPlan({
  squad,
  starterIds,
  subs,
  onChange,
}: {
  squad: Player[];
  starterIds: Array<string | null>;
  subs: Sub[];
  onChange: (subs: Sub[]) => void;
}) {
  const set = (i: number, next: Partial<Sub>) => onChange(subs.map((x, n) => (n === i ? { ...x, ...next } : x)));
  const half = subs.some((x) => !!x.outId !== !!x.inId);

  const inXi = new Set(starterIds);
  const list = squad.filter((p): p is Player & { id: string } => typeof p.id === "string");
  const xi = { label: "İlk 11", list: list.filter((p) => inXi.has(p.id)) };
  const rest = { label: "Yedekler", list: list.filter((p) => !inXi.has(p.id)) };

  return (
    <div className={s.plan}>
      <p data-warn={half || undefined}>
        {half ? "Yarım kalan değişiklik kaydedilmez, hem çıkanı hem gireni seç." : "Dakika gelince yapılır. Plan yazmazsan yedek kulübesi yorulanı kendisi değiştirir."}
      </p>
      <ol>
        {subs.map((sub, i) => (
          <li key={i}>
            <div className={s.planHead}>
              <MinuteInput value={sub.minute} onChange={(minute) => set(i, { minute })} label={`${i + 1}. değişikliğin dakikası`} />
              {(sub.outId || sub.inId) && (
                <button type="button" onClick={() => set(i, blank(i))} aria-label={`${i + 1}. değişikliği temizle`}>
                  <X size={18} strokeWidth={1.7} aria-hidden />
                </button>
              )}
            </div>
            <PlayerSelect value={sub.outId} label="Çıkan Oyuncu" groups={[xi, rest]} onChange={(outId) => set(i, { outId })} />
            <PlayerSelect value={sub.inId} label="Giren Oyuncu" groups={[rest, xi]} onChange={(inId) => set(i, { inId })} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Yazarken serbest, çıkınca 1-90'a oturur (silince 60'a atlıyordu). */
function MinuteInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className={s.minute}>
      <input
        inputMode="numeric"
        aria-label={label}
        value={draft ?? value}
        maxLength={2}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const raw = e.target.value.replace(/\D/g, "");
          setDraft(raw);
          const n = Number(raw);
          if (n >= 1 && n <= 90) onChange(n);
        }}
        onBlur={() => {
          const n = Number(draft);
          if (draft && n > 90) onChange(90);
          setDraft(null);
        }}
      />
      dakika
    </span>
  );
}

function PlayerSelect({
  value,
  label,
  groups,
  onChange,
}: {
  value: string;
  label: string;
  groups: Array<{ label: string; list: Array<Player & { id: string }> }>;
  onChange: (id: string) => void;
}) {
  return (
    <select className="input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}</option>
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.n}, {p.ovr}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
