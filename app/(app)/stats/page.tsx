import Link from "next/link";
import type { ReactNode } from "react";
import { SectionTitle } from "@/components/layout/section-title";
import { CrestMark } from "@/components/ui/crest";
import { requireLeagueContext } from "@/lib/session";
import { loadLeagueStats, type StatsRow, type TeamStatRow } from "@/lib/queries/stats";
import { StatViews } from "./stat-views";
import s from "./stats.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "İstatistik" };

const FREE_KIT = { color: "#64748b", color2: "#e2e8f0", short: "—" };

type Row = {
  id: string;
  href: string;
  kit: { color: string; color2: string; short: string };
  name: string;
  sub?: string;
  mine: boolean;
  value: ReactNode;
};

const player = (r: StatsRow, value: ReactNode): Row => ({
  id: r.playerId,
  href: `/player/${r.playerId}`,
  kit: r.kit ?? FREE_KIT,
  name: r.name,
  sub: r.clubName ?? "Serbest",
  mine: r.isMine,
  value,
});
const team = (r: TeamStatRow): Row => ({
  id: r.clubId,
  href: `/club/${r.clubId}`,
  kit: r.kit,
  name: r.name,
  mine: r.isMine,
  value: r.value,
});

/** Altı sıralama, üç görünüm: aynı anda yalnız iki liste okunur. */
export default async function StatsPage() {
  const d = await loadLeagueStats(await requireLeagueContext());
  const cards = (r: StatsRow) => (
    <span className={s.cards} role="img" aria-label={`${r.yellow} sarı, ${r.red} kırmızı kart`}>
      {r.yellow > 0 && <span>{r.yellow}</span>}
      {r.red > 0 && <span data-red>{r.red}</span>}
    </span>
  );

  return (
    <div className="page">
      <SectionTitle sub={`Bu sezon ${d.totalGoals} gol atıldı, ${d.totalCards} kart çıktı`} />
      <StatViews
        views={[
          {
            key: "goals",
            label: "Gol ve Asist",
            content: (
              <>
                <Board title="Gol Krallığı" rows={d.topScorers.map((r) => player(r, r.goals))} empty="İlk golle birlikte krallık yarışı burada başlar." />
                <Board title="Asist Krallığı" rows={d.topAssists.map((r) => player(r, r.assists))} empty="İlk asistle birlikte liste dolmaya başlar." />
              </>
            ),
          },
          {
            key: "form",
            label: "Form ve Kart",
            content: (
              <>
                <Board title="Formda Olanlar" rows={d.topRated.map((r) => player(r, r.ratingAvg?.toFixed(1).replace(".", ",")))} empty="Form puanı oynanan maçların ardından hesaplanır." />
                <Board title="En Çok Kart Görenler" rows={d.cardsLeaders.map((r) => player(r, cards(r)))} empty="Bu sezon henüz kart çıkmadı." />
              </>
            ),
          },
          {
            key: "teams",
            label: "Takımlar",
            content: (
              <>
                <Board title="En Çok Gol Atanlar" rows={d.bestAttack.map(team)} empty="İlk maçlar oynanınca dolar." />
                <Board title="En Az Gol Yiyenler" rows={d.bestDefence.map(team)} empty="İlk maçlar oynanınca dolar." />
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

function Board({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <section>
      <h2 className={s.title}>{title}</h2>
      {rows.length === 0 ? (
        <p className={`glass ${s.empty}`}>{empty}</p>
      ) : (
        <ol className={`glass ${s.list}`}>
          {rows.map((r, i) => (
            <li key={r.id}>
              <Link href={r.href} data-me={r.mine || undefined}>
                <i>{i + 1}</i>
                <CrestMark club={r.kit} size={28} />
                <span>
                  <b>{r.name}</b>
                  {r.sub}
                </span>
                <strong>{r.value}</strong>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
