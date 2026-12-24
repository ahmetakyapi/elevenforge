"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { FORMATIONS, slotRating } from "@/lib/formations";
import { MAX_PLANNED_SUBS, plannedSeats, type SubCondition, type SubPlanItem } from "@/lib/sub-plan";
import { valueLine, type Draft, type TacticPlayer, type View } from "./sheet";
import s from "./tactic.module.css";

const CONDITIONS: Array<[SubCondition, string]> = [
  ["always", "Her Durumda"],
  ["behind", "Gerideysek"],
  ["ahead", "Öndeysek"],
];

/**
 * Maç içi değişiklikler. Her satır o gün gerçekten olacağı gösterir: çıkacak
 * oyuncu sakatsa yerinde oynayan, girecek olan kulübede değilse en uygun yedek.
 */
export function SubPlan({
  sheet: { formation, lineup, plan },
  view,
  squad,
  onChange,
}: {
  sheet: Draft;
  view: View;
  squad: TacticPlayer[];
  onChange: (plan: SubPlanItem[]) => void;
}) {
  const seats = plannedSeats(plan, view.slots, squad, formation, lineup);
  const set = (i: number, next: Partial<SubPlanItem>) => onChange(plan.map((x, n) => (n === i ? { ...x, ...next } : x)));
  const isKeeper = (p: TacticPlayer | null | undefined) => p?.position === "GK";

  return (
    <div className={s.plan}>
      <p>
        {plan.length === 0
          ? "Yedek kulübesi yorulanı kendisi değiştirir. Kesin istediğin bir değişiklik varsa dakikasıyla ekle."
          : "Dakikası gelince yapılır. Planda olmayanlara yedek kulübesi bakar."}
      </p>
      <ol>
        {plan.map((item, i) => {
          const out = view.slots[seats[i]] ?? null;
          const role = out && FORMATIONS[formation][seats[i]].r;
          const options = view.bench
            .filter((p) => isKeeper(p) === isKeeper(out) && !plan.some((x, n) => n !== i && x.inId === p.id))
            .sort((a, b) => (role ? slotRating(b, role) - slotRating(a, role) : 0));
          return (
            <li key={i}>
              <div className={s.planHead}>
                <MinuteInput value={item.minute} onChange={(minute) => set(i, { minute })} label={`${i + 1}. değişikliğin dakikası`} />
                <select
                  className="input"
                  aria-label={`${i + 1}. değişiklik ne zaman yapılsın`}
                  value={item.when}
                  onChange={(e) => set(i, { when: e.target.value as SubCondition })}
                >
                  {CONDITIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <button type="button" onClick={() => onChange(plan.filter((_, n) => n !== i))} aria-label={`${i + 1}. değişikliği sil`}>
                  <X size={18} strokeWidth={1.7} aria-hidden />
                </button>
              </div>
              <label>
                Çıkan
                <select
                  className="input"
                  aria-label={`${i + 1}. değişiklikte çıkan oyuncu`}
                  value={out?.id ?? ""}
                  onChange={(e) => {
                    const next = view.slots.find((p) => p?.id === e.target.value);
                    // Kalecinin yerine kaleci, saha oyuncusunun yerine saha oyuncusu girer.
                    const named = squad.find((p) => p.id === item.inId);
                    set(i, { outId: e.target.value, inId: named && isKeeper(named) === isKeeper(next) ? item.inId : "" });
                  }}
                >
                  {!out && <option value="">Oyuncu Seç</option>}
                  {view.slots.map((p, slot) =>
                    p && (slot === seats[i] || !seats.includes(slot)) ? (
                      <option key={p.id} value={p.id}>{valueLine(p, FORMATIONS[formation][slot].r)}</option>
                    ) : null,
                  )}
                </select>
              </label>
              {out && role ? (
                <label>
                  Giren
                  <select
                    className="input"
                    aria-label={`${i + 1}. değişiklikte giren oyuncu`}
                    value={options.some((p) => p.id === item.inId) ? item.inId : ""}
                    onChange={(e) => set(i, { inId: e.target.value })}
                  >
                    <option value="">En Uygun Yedek</option>
                    {options.map((p) => <option key={p.id} value={p.id}>{valueLine(p, role)}</option>)}
                  </select>
                </label>
              ) : (
                <p data-warn>Çıkan oyuncuyu seçmezsen bu satır kaydedilmez.</p>
              )}
            </li>
          );
        })}
      </ol>
      {plan.length < MAX_PLANNED_SUBS && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onChange([...plan, { minute: Math.min(85, 60 + plan.length * 10), outId: "", inId: "", when: "always" }])}
        >
          Değişiklik Ekle
        </button>
      )}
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
