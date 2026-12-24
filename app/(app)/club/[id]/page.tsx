import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CrestMark, Shirt } from "@/components/ui/crest";
import { requireLeagueContext } from "@/lib/session";
import { loadClubDetail, type ClubDetailPlayer } from "@/lib/queries/club-detail";
import { POS_FULL, fmtEUR } from "@/lib/utils";
import { uuidSchema } from "@/lib/validation";
import type { Position } from "@/types";
import { roleName } from "../../transfer/labels";
import s from "./club.module.css";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; bad?: boolean }> = {
  injured: { label: "Sakat", bad: true },
  suspended: { label: "Cezalı", bad: true },
  listed: { label: "Satışta" },
  training: { label: "Antrenmanda" },
};
const RESULT = { W: "Galibiyet", D: "Beraberlik", L: "Mağlubiyet" } as const;
const POSITIONS: Position[] = ["GK", "DEF", "MID", "FWD"];

type Props = { params: Promise<{ id: string }> };

// Başlık ve sayfa aynı kulübü bir kez okur.
const getClub = cache(async (id: string) => {
  if (!uuidSchema.safeParse(id).success) notFound();
  return (await loadClubDetail(await requireLeagueContext(), id)) ?? notFound();
});

export async function generateMetadata({ params }: Props) {
  return { title: (await getClub((await params).id)).name };
}

export default async function ClubPage({ params }: Props) {
  const club = await getClub((await params).id);

  const kit = { color: club.color, color2: club.color2, short: club.shortName };
  const gd = club.goalsFor - club.goalsAgainst;
  const next = club.next;
  const facts: Array<[string, string]> = [
    ["Lig", `${club.position}. sırada, ${club.points} puan`],
    ["Sonuçlar", `${club.wins}G ${club.draws}B ${club.losses}M`],
    ["Averaj", `${gd > 0 ? "+" : ""}${gd}`],
    ["Kadro değeri", fmtEUR(club.squadValueEur)],
    ["Ortalama güç", club.avgOverall.toFixed(1).replace(".", ",")],
    ["Prestij", `${club.prestige}`],
  ];

  return (
    <div className="page">
      <Link href="/standings" className={s.back}>
        <ArrowLeft size={18} strokeWidth={1.7} aria-hidden />
        Puan Durumu
      </Link>
      <header className={s.id}>
        <CrestMark club={kit} size={76} />
        <div>
          <h1>{club.name}</h1>
          <p>
            {club.city}, {club.division === 1 ? "Süper Lig" : "1. Lig"}. {club.isMine ? "Senin kulübün" : `Menajeri ${club.managerName}`}.
          </p>
        </div>
      </header>

      <div className={s.body}>
        <aside className={s.side}>
          <section className={`glass ${s.card}`} aria-label="Kulüp bilgileri">
            <dl>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className={s.title}>Maçlar</h2>
            <div className={`glass ${s.list}`}>
              {next && (
                <Link href={`/club/${next.opponentId}`} className={s.match}>
                  <CrestMark
                    size={26}
                    club={{ color: next.opponentColor, color2: next.opponentColor2, short: next.opponentShort }}
                  />
                  <span>{next.opponentName}</span>
                  <em>{next.isHome ? "Sıradaki, evinde" : "Sıradaki, deplasmanda"}</em>
                </Link>
              )}
              {club.recent.map((f) => (
                <Link key={f.id} href={`/club/${f.opponentId}`} className={s.match}>
                  <CrestMark size={26} club={{ color: f.opponentColor, color2: f.opponentColor2, short: f.opponentShort }} />
                  <span>{f.opponentName}</span>
                  {f.result && <i data-r={f.result} role="img" aria-label={RESULT[f.result]} />}
                  <b>
                    {f.isHome ? f.homeScore : f.awayScore}-{f.isHome ? f.awayScore : f.homeScore}
                  </b>
                </Link>
              ))}
              {!next && club.recent.length === 0 && <p className={s.none}>Fikstür çekilince maçları burada görünür.</p>}
            </div>
          </section>
        </aside>

        <section className={s.squad}>
          <h2 className={s.title}>Kadro</h2>
          {!club.isMine && club.squad.length > 0 && <p className={s.hint}>Teklif vermek için oyuncuyu seç.</p>}
          {club.squad.length === 0 ? (
            <p className={`glass ${s.none}`}>Bu kulübün kadrosunda oyuncu yok.</p>
          ) : (
            <div className={`glass ${s.list}`}>
              {POSITIONS.map((pos) => {
                const list = club.squad.filter((p) => p.pos === pos);
                if (list.length === 0) return null;
                return (
                  <section key={pos}>
                    <h3>{POS_FULL[pos]}</h3>
                    {list.map((p) => (
                      <PlayerRow key={p.id} p={p} kit={kit} />
                    ))}
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function PlayerRow({ p, kit }: { p: ClubDetailPlayer; kit: { color: string; color2: string; short: string } }) {
  const status = STATUS[p.status];
  return (
    <Link href={`/player/${p.id}`} className={s.player}>
      <Shirt club={kit} number={p.num} keeper={p.pos === "GK"} size={42} />
      <span className={s.who}>
        <b>{p.name}</b>
        <span>
          {roleName(p.role)}, {p.age} yaş
          {status && (
            <>
              , <em data-bad={status.bad}>{status.label.toLocaleLowerCase("tr")}</em>
            </>
          )}
        </span>
      </span>
      <span className={s.value}>{fmtEUR(p.valueEur)}</span>
      <span className={s.ovr} title="Genel güç">
        {p.ovr}
      </span>
    </Link>
  );
}
