"use client";

import { useState, type CSSProperties } from "react";
import { Target } from "lucide-react";
import type { BoardGoal } from "@/lib/jobs/board";
import { Dialog } from "./dialog";
import { TaskRow } from "./task-row";
import s from "./decisions.module.css";

/** lib/jobs/board.ts, sezon sonu değerlendirmesindeki başarı sınırları. */
const TARGET_RANK: Record<BoardGoal, number> = { champion: 1, top4: 4, midtable: 10, survive: 13 };

/**
 * Yönetim hedefi: ligin her sırası bir basamak, hedef bölge yeşil, sen beyaz.
 * Altında güven; sıfırlanırsa menajer kovulur (season.ts).
 */
export function BoardBanner({
  goal,
  label,
  confidence,
  rank,
  size,
}: {
  goal: BoardGoal;
  label: string;
  confidence: number;
  rank: number;
  size: number;
}) {
  const [open, setOpen] = useState(false);
  const target = TARGET_RANK[goal];
  const gap = rank - target;
  const [tone, word] =
    confidence >= 60
      ? ["var(--emerald)", "Sağlam"]
      : confidence >= 30
        ? ["var(--warn)", "Tetikte"]
        : ["var(--danger)", "Risk Altında"];
  const standing = gap > 0 ? `hedefin ${gap} sıra gerisindesin` : "hedeftesin";
  return (
    <>
      <TaskRow
        Icon={Target}
        title="Yönetim Hedefi"
        note={gap > 0 ? `${label}, ${gap} sıra geridesin` : `${label}, hedeftesin`}
        waiting={confidence < 30}
        onOpen={() => setOpen(true)}
      />
      {open && (
        <Dialog
          title={label}
          sub={`Yönetim bu sezon bunu istiyor. ${rank}. sıradasın, ${standing}.`}
          onClose={() => setOpen(false)}
        >
          <div style={{ "--tone": tone } as CSSProperties}>
            <div className={s.ladder} role="img" aria-label={`${size} kulüp içinde ${rank}. sıradasın, hedef ilk ${target}`}>
              {Array.from({ length: size }, (_, i) => (
                <span
                  key={i}
                  data-target={i < target || undefined}
                  data-me={i + 1 === rank ? `${rank}.` : undefined}
                />
              ))}
            </div>
            <div className={s.meterRow}>
              <span>Yönetimin güveni: {word}</span>
              <b>{confidence}/100</b>
            </div>
            <div
              className={s.meter}
              role="meter"
              aria-label="Yönetimin güveni"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={confidence}
            >
              <span style={{ width: `${confidence}%` }} />
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
