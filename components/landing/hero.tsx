"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { CrestMark, type KitClub } from "@/components/ui/crest";
import { Digits } from "./digits";
import { Stadium, type HeroEvent } from "./stadium";
import s from "./landing.module.css";

const START: HeroEvent = {
  minute: 34, home: 0, away: 0, kind: "play",
  text: "Kadıköy'de derbi. Tribünler ayakta.",
};

/** Sahne ile tabela aynı maçı anlatır: tuvalde gol olunca skor döner. */
export function Hero({ home, away }: { home: KitClub & { name: string }; away: KitClub & { name: string } }) {
  const [ev, setEv] = useState(START);
  const onEvent = useCallback((e: HeroEvent) => setEv(e), []);
  return (
    <section className={s.hero} data-theme="dark" id="ust">
      <Stadium className={s.stage} onEvent={onEvent} />
      <div className={s.heroShade} aria-hidden />
      <div className={s.heroCopy}>
        <h1 className={s.heroTitle}>
          <span>36 Kulüp.</span> <span>2 Lig.</span> <span>1 Efsane.</span>
        </h1>
        <p className={s.heroLead}>
          Arkadaşlarınla kur, kadronu diz, taktiği ver. Maçlar her gün
          seçtiğiniz saatte oynanır.
        </p>
        <div className={s.heroCta}>
          <Link href="/register" className={`btn btn-primary ${s.cta}`}>Ligini Kur</Link>
        </div>
      </div>
      <div className={s.board} data-kind={ev.kind} aria-hidden>
        <div className={s.boardTeam}>
          <CrestMark club={home} size={32} />
          <span>{home.name}</span>
        </div>
        <div className={s.boardScore}>
          <Digits value={ev.home} />
          <small>{ev.minute}&apos;</small>
          <Digits value={ev.away} />
        </div>
        <div className={`${s.boardTeam} ${s.boardAway}`}>
          <span>{away.name}</span>
          <CrestMark club={away} size={32} />
        </div>
      </div>
    </section>
  );
}
