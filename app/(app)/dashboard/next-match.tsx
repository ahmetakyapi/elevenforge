import type { ReactNode } from "react";
import Link from "next/link";
import { Shirt, type KitClub } from "@/components/ui/crest";
import type { DashboardData } from "@/lib/queries/dashboard";
import { refereeNote } from "@/lib/engine/referees";
import { formatInZone } from "@/lib/match-time";
import { KickoffCountdown } from "./kickoff-countdown";
import s from "./next-match.module.css";

/** Sıradaki maç: kim, ne zaman, ne yapmalıyım. */
export function NextMatch({ data: d, timeZone, actions }: { data: DashboardData; timeZone: string; actions: ReactNode }) {
  const f = d.nextFixture;
  if (!f) {
    const mine: KitClub = { color: d.myClub.color, color2: d.myClub.color2, short: d.myClub.shortName };
    return (
      <section className={`glass ${s.card}`}>
        <div className={s.idle}>
          <Shirt club={mine} size={110} />
          <h2>Bu Sezon Maç Kalmadı</h2>
          <p>Yeni sezonun fikstürü çekilince ilk maçın burada görünür.</p>
          <div className={s.actions}>{actions}</div>
        </div>
      </section>
    );
  }
  const side = (id: string, name: string, where: string) => {
    const rank = d.standings.findIndex((r) => r.clubId === id) + 1;
    return (
      <Link href={`/club/${id}`} className={s.side}>
        <Shirt club={d.crestLookup[id]} size={200} className={s.shirt} />
        <b>{name}</b>
        <span>{rank > 0 ? `${where}, ${rank}. sırada` : where}</span>
      </Link>
    );
  };
  return (
    <section className={`glass ${s.card}`} aria-label="Sıradaki maç">
      {side(f.homeClubId, f.homeClubName, "Ev sahibi")}
      <div className={s.middle}>
        <p className={s.date}>
          {formatInZone(f.scheduledAtMs, timeZone, { day: "numeric", month: "long", weekday: "long" })}
          {", "}
          {formatInZone(f.scheduledAtMs, timeZone, { hour: "2-digit", minute: "2-digit" })}
        </p>
        <KickoffCountdown kickoffMs={f.scheduledAtMs} initialSeconds={f.secondsLeft} />
        <p className={s.venue}>{f.isDerby ? `Şehir derbisi, ${f.venue}` : f.venue}</p>
        <p className={s.venue}>Hakem {f.referee.name}, {refereeNote(f.referee.strictness).toLocaleLowerCase("tr")}</p>
        <div className={s.actions}>{actions}</div>
      </div>
      {side(f.awayClubId, f.awayClubName, "Deplasman")}
    </section>
  );
}
