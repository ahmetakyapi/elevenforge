import Link from "next/link";
import { SectionTitle } from "@/components/layout/section-title";
import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { CrestMark } from "@/components/ui/crest";
import { requireLeagueContext } from "@/lib/session";
import { loadStandings } from "@/lib/queries/dashboard";
import { PROMOTION_SLOTS } from "@/lib/season-rules";
import s from "./standings.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Puan Durumu" };

const PRIZE_SLOTS = 4;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

const RESULT = { W: "galibiyet", D: "beraberlik", L: "mağlubiyet" } as const;

export default async function StandingsPage() {
  const ctx = await requireLeagueContext();
  const rows = await loadStandings(ctx);

  // Bands are derived from the division, never fixed: the top flight pays its
  // first four, the second tier promotes PROMOTION_SLOTS, and the drop zone is
  // the bottom PROMOTION_SLOTS of whatever size the table is.
  const isTopFlight = ctx.club.division === 1;
  const divisionName = isTopFlight ? "Süper Lig" : "1. Lig";
  const upTo = isTopFlight ? PRIZE_SLOTS : PROMOTION_SLOTS;
  const downFrom = isTopFlight ? rows.length - PROMOTION_SLOTS + 1 : Infinity;
  const started = rows.some((r) => r.p > 0);

  // Tek cümle: neredeyim ve bir üst hedefe ne kadar var.
  const at = rows.findIndex((r) => r.isMe);
  const line = isTopFlight ? "ödül sırasının" : "yükselme hattının";
  const chaser = rows[upTo];
  const mine =
    at < 0 || !started
      ? `${divisionName}, sezon ${ctx.league.seasonNumber}`
      : at < upTo
        ? `${at + 1}. sıradasın${chaser ? `, ${line} ${rows[at].pts - chaser.pts} puan içindesin` : ""}`
        : `${at + 1}. sıradasın, ${line} ${rows[upTo - 1].pts - rows[at].pts} puan gerisindesin`;

  return (
    <div className="page">
      <LiveRefresh intervalMs={45000} />
      <SectionTitle sub={mine} />

      <div className={`glass ${s.table}`}>
        <table>
          <caption className="sr-only">{divisionName} puan durumu</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Sıra</span>
              </th>
              <th scope="col" className={s.team}>
                Takım
              </th>
              <th scope="col"><abbr title="Oynanan">O</abbr></th>
              <th scope="col" className={s.wide}><abbr title="Galibiyet">G</abbr></th>
              <th scope="col" className={s.wide}><abbr title="Beraberlik">B</abbr></th>
              <th scope="col" className={s.wide}><abbr title="Mağlubiyet">M</abbr></th>
              <th scope="col"><abbr title="Averaj">Av</abbr></th>
              <th scope="col" className={`${s.wide} ${s.form}`}>Son 5</th>
              <th scope="col"><abbr title="Puan">P</abbr></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const rank = i + 1;
              return (
                <tr
                  key={row.clubId}
                  data-me={row.isMe || undefined}
                  data-zone={rank <= upTo ? "up" : rank >= downFrom ? "down" : undefined}
                >
                  <td className={s.rank}>{rank}</td>
                  <td className={s.team}>
                    <Link href={`/club/${row.clubId}`}>
                      <CrestMark size={28} club={{ color: row.color, color2: row.color2, short: row.shortName }} />
                      <span>{row.name}</span>
                    </Link>
                  </td>
                  <td>{row.p}</td>
                  <td className={s.wide}>{row.w}</td>
                  <td className={s.wide}>{row.d}</td>
                  <td className={s.wide}>{row.l}</td>
                  <td>{signed(row.gf - row.ga)}</td>
                  <td className={`${s.wide} ${s.form}`}>
                    <span role="img" aria-label={[...row.form].reverse().map((r) => RESULT[r]).join(", ")}>
                      {[...row.form].reverse().map((r, j) => (
                        <i key={j} data-r={r} />
                      ))}
                    </span>
                  </td>
                  <td className={s.pts}>{row.pts}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className={s.legend}>
        <span data-zone="up">{isTopFlight ? `İlk ${PRIZE_SLOTS} sezon sonu ödül alır` : `İlk ${PROMOTION_SLOTS} Süper Lig'e çıkar`}</span>
        {isTopFlight && <span data-zone="down">Son {PROMOTION_SLOTS} küme düşer</span>}
      </p>
    </div>
  );
}
