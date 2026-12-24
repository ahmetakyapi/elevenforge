"use client";

import { CrestMark, Shirt } from "@/components/ui/crest";
import { useClub } from "./club-context";
import s from "./landing.module.css";

export function ClubWall() {
  const { clubs, club, pick } = useClub();
  const best = club.xi.slice(1).sort((a, b) => b[2] - a[2]).slice(0, 3);
  return (
    <section id="kulupler" className={`${s.section} ${s.clubs}`} aria-labelledby="kulupler-baslik">
      <header className={s.head}>
        <h2 id="kulupler-baslik">Kadrolar Hazır, Sıra Sende</h2>
        <p>
          Kulübünü seç, davet kodunu paylaş. Boş kalan kulüpleri bot menajerler
          yönetir.
        </p>
      </header>
      <div className={s.clubsGrid}>
        <div className={`glass ${s.locker}`}>
          <div key={club.id} className={s.lockerShirt}>
            <Shirt club={club} number={best[0][1] || 10} size={260} title={`${club.name} forması`} />
          </div>
          <div className={s.lockerInfo} aria-live="polite">
            <strong>{club.name}</strong>
            <span>{club.city}, {club.division === 1 ? "Süper Lig" : "1. Lig"}</span>
          </div>
          <dl className={s.lockerStars}>
            {best.map(([name, , ovr]) => (
              <div key={name}><dt>{name}</dt><dd>{ovr}</dd></div>
            ))}
          </dl>
        </div>
        <div className={s.wall}>
          {([1, 2] as const).map((d) => (
            <div key={d}>
              <h3>{d === 1 ? "Süper Lig" : "1. Lig"}</h3>
              <div className={s.wallGrid} role="group" aria-label={d === 1 ? "Süper Lig kulüpleri" : "1. Lig kulüpleri"}>
                {clubs.filter((c) => c.division === d).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={s.pick}
                    aria-pressed={c.id === club.id}
                    aria-label={c.name}
                    title={c.name}
                    onClick={() => pick(c.id)}
                  >
                    <CrestMark club={c} size={48} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
