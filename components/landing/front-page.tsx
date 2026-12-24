"use client";

import { CrestMark, Shirt } from "@/components/ui/crest";
import { useClub } from "./club-context";
import s from "./landing.module.css";

/** Baskı: sayfanın her iki temasında da kâğıt kâğıttır. */
export function FrontPage() {
  const { clubs, club } = useClub();
  const peers = clubs.filter((c) => c.division === club.division && c.id !== club.id);
  const rival = peers[2];
  const scorer = club.xi[9][0];
  return (
    <section id="gazete" className={`${s.section} ${s.press}`} aria-labelledby="gazete-baslik">
      <div className={s.paperWrap}>
        <article className={s.paper} aria-label="Örnek ön sayfa">
          <div className={s.masthead}><b>ElevenForge <i>Spor</i></b><span>12. Hafta</span></div>
          <h3 lang="tr">{club.name.toLocaleUpperCase("tr-TR")} FARK ATTI</h3>
          <div className={s.paperGrid}>
            <div className={s.photo} key={club.id}>
              <Shirt club={club} number={club.xi[9][1] || 9} size={190} />
              <div className={s.paperScore}>
                <CrestMark club={club} size={34} /><b>3 – 0</b><CrestMark club={rival} size={34} />
              </div>
            </div>
            <p>
              {club.name}, {rival.name} karşısında ilk yarıda bulduğu iki
              golle rahatladı. {scorer} hem attı hem attırdı; haftanın on
              birine takımdan üç isim girdi.
            </p>
          </div>
        </article>
      </div>
      <div className={s.pressCopy}>
        <h2 id="gazete-baslik">Ertesi Gün Manşettesin</h2>
        <p>
          Her haftanın ardından ligin kendi gazetesi basılır. Kötü oynadıysan o
          da yazar.
        </p>
      </div>
    </section>
  );
}
