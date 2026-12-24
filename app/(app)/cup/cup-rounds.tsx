"use client";

import { useState, type ReactNode } from "react";
import { Segments } from "../segments";
import s from "./cup.module.css";

/**
 * Telefonda kupa: ağaç 390 piksele sığmaz, yana kaydırınca da turun kendisi
 * kaybolur. Bunun yerine her tur bir sekme; açılışta oynanan tur seçili.
 */
export function CupRounds({
  rounds,
  initial,
}: {
  rounds: Array<{ label: string; content: ReactNode }>;
  initial: number;
}) {
  const [active, setActive] = useState(String(initial));
  return (
    <>
      <Segments
        id="cup-round"
        label="Kupa Turları"
        items={rounds.map((r, i) => ({ key: String(i), label: r.label }))}
        value={active}
        onChange={setActive}
      />
      <div id="cup-round" role="tabpanel" aria-labelledby={`cup-round-${active}`} className={s.round}>
        {rounds[Number(active)].content}
      </div>
    </>
  );
}
