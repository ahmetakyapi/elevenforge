"use client";

import { useState, type ReactNode } from "react";
import { Digits } from "./digits";
import s from "./landing.module.css";

export type DayStep = { time: string; title: string; text: string; panel: ReactNode };

/** Günün dört saati: birini seçince saat döner, o anın ekranı gelir. */
export function Day({ steps }: { steps: DayStep[] }) {
  const [on, setOn] = useState(steps.length - 1);
  const step = steps[on];
  return (
    <section id="gun" className={s.section} aria-labelledby="gun-baslik">
      <header className={s.head}>
        <h2 id="gun-baslik">Ligde Bir Gün</h2>
      </header>
      <div className={s.day}>
        <div>
          <div className={s.clock} aria-hidden>
            <Digits value={step.time} />
          </div>
          <div className={s.dayTicks} role="group" aria-label="Günün saatleri">
            {steps.map((x, i) => (
              <button key={x.time} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>
                <time>{x.time}</time> {x.title}
              </button>
            ))}
          </div>
        </div>
        <div className={s.dayPanel} key={on}>
          {step.panel}
          <p>{step.text}</p>
        </div>
      </div>
    </section>
  );
}
