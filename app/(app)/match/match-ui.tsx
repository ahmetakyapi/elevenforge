"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { SectionTitle } from "@/components/layout/section-title";
import { CrestMark, inkOn, kitGlow, type KitClub } from "@/components/ui/crest";
import type { MatchReplayData, NextFixturePreview } from "@/lib/queries/match";
import type { MatchEvent } from "@/lib/engine/match";
import { roleName } from "@/lib/role-names";
import { refereeNote } from "@/lib/engine/referees";
import { BallIcon, EventIcon, isRedCard } from "./event-icon";
import { MatchPitch } from "./pitch";
import { Feed, HOLD_MS, Pulse, tidy, Transport, useReplay, type Replay } from "./replay";
import s from "./match.module.css";

type Match = NonNullable<MatchReplayData>;

export default function MatchUi({
  match,
  next = null,
}: {
  match: MatchReplayData;
  next?: NextFixturePreview;
}) {
  if (!match) return <BeforeFirstMatch next={next} />;
  // Yeni maç gelince oynatma sıfırdan kurulur (LiveRefresh aynı sayfada
  // yeni veriyi getirir; eski maçın saati yeni maça taşınmasın).
  return <MatchReport key={match.fixtureId} match={match} />;
}

const TABS = [
  { key: "moments", label: "Önemli Anlar" },
  { key: "teams", label: "Kadrolar" },
  { key: "feed", label: "Anlatım" },
  { key: "stats", label: "İstatistik" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function MatchReport({ match }: { match: Match }) {
  const replay = useReplay(match.events);
  const { started, done } = replay;
  const [picked, setTab] = useState<Tab | null>(null);
  // Oynarken anlatım, bitince özet; kullanıcı seçerse seçtiği kalır.
  const shows = (key: Tab) => (key === "stats" ? done : key === "teams" ? done && !!match.lineups : true);
  const tab: Tab = picked && shows(picked) ? picked : done ? "moments" : "feed";
  // Yeri kayıtlı olmayan eski maçta saha çizilmez, uydurulmaz.
  const lineups = match.lineups?.home.starters.every((p) => p.x !== undefined) ? match.lineups : null;
  const best = match.stats.motmId ? match.names[match.stats.motmId] : undefined;
  const home = match.homeClubCrest;
  const away = match.awayClubCrest;
  const colors = { "--home": kitGlow(home), "--away": kitGlow(away) } as CSSProperties;
  const referee = match.stats.refereeName !== "—" ? `, hakem ${match.stats.refereeName}` : "";

  return (
    <div className="page" style={colors}>
      <SectionTitle
        sub={`${match.homeClubCity === match.awayClubCity ? "Derbi, " : ""}${match.weekNumber}. hafta, ${match.playedAtLabel}${referee}`}
      />

      <section className={`glass ${s.stage}`} aria-label="Tabela" data-live={(started && !done) || undefined}>
        <Side club={home} name={match.homeClubName} />
        <div className={s.center}>
          {started ? (
            <>
              <div className={s.score} aria-label={`Skor ${replay.scoreHome}, ${replay.scoreAway}`}>
                <Digit value={replay.scoreHome} />
                <i aria-hidden />
                <Digit value={replay.scoreAway} />
              </div>
              <p>{done ? "Maç Sonucu" : `${replay.clock}. dakika`}</p>
            </>
          ) : (
            // Skor sır kalır: izlemek isteyene sonucu sayfa söylemesin.
            <p>Maç oynandı, sonucu izlemeden görmeyeceksin.</p>
          )}
        </div>
        <Side club={away} name={match.awayClubName} />

        {started && !done && (
          <div className={s.live}>
            {lineups && (
              <MatchPitch replay={replay} lineups={lineups} home={home} away={away} names={match.names} />
            )}
            <Pulse visible={replay.visible} clock={replay.clock} length={match.events.at(-1)?.minute ?? 90} />
            <p className={s.caption}>{caption(match, replay)}</p>
          </div>
        )}
        {done && best && (
          <p className={s.best}>Maçın Oyuncusu <b>{best}</b>, {dec(match.stats.ratings?.[match.stats.motmId!]?.r ?? 0)}</p>
        )}

        <div className={s.actions}>
          {done && <Link href="/tactic" className="btn btn-primary btn-lg">Sıradaki Maça Hazırlan</Link>}
          {started ? (
            <Transport replay={replay} />
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={replay.start}>Maçı İzle</button>
              <button type="button" className="btn btn-ghost btn-lg" onClick={replay.finish}>Sonuca Git</button>
            </>
          )}
        </div>
        <GoalMoment replay={replay} match={match} />
      </section>

      {started && (
        <section className={`glass ${s.report}`} aria-label="Maç Raporu">
          <div className={s.tabs} role="tablist" aria-label="Maç Raporu">
            {TABS.filter(({ key }) => shows(key)).map(({ key, label }) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>
          <div role="tabpanel">
            {tab === "moments" && <Moments match={match} visible={replay.visible} />}
            {tab === "teams" && <Teams match={match} />}
            {tab === "feed" && <Feed visible={replay.visible} live={!done} />}
            {tab === "stats" && <Stats match={match} />}
          </div>
        </section>
      )}
    </div>
  );
}

/** Sahanın altındaki tek cümle: top yoldayken kimin geldiği, durunca ne olduğu. */
function caption(match: Match, { current, latest }: Replay): string {
  if (current && current !== latest && current.side) return `${sideName(match, current.side)} geliyor…`;
  return latest ? tidy(latest.text) : "";
}

function Side({ club, name }: { club: KitClub; name: string }) {
  return (
    <div className={s.club}>
      <CrestMark club={club} size={112} className={s.crest} />
      <b>{name}</b>
    </div>
  );
}

/** Rakam değişince yeniden bağlanır ve yerine düşer. */
function Digit({ value }: { value: number }) {
  return <b key={value}>{value}</b>;
}

/**
 * Gol anı: atan kulübün rengi tabelayı baştan başa geçer, golcünün adı yazar.
 * Süresi saatin golde beklediği süre kadar (hıza bölünür), dokununca geçilir.
 * Hareketi azaltan izleyicide oynatma olmadığı için hiç çizilmez.
 */
function GoalMoment({ replay, match }: { replay: Replay; match: Match }) {
  const { latest, playing, visible, speed } = replay;
  const goal = latest?.type === "goal" && playing ? latest : null;
  return (
    <>
      <span className="sr-only" aria-live="polite">
        {goal ? `Gol, ${scorer(match, goal)}. Skor ${goal.scoreHome}, ${goal.scoreAway}.` : ""}
      </span>
      {goal && (
        <button
          key={visible.length}
          type="button"
          className={s.goal}
          onClick={replay.next}
          aria-label="Gol anını geç"
          data-side={goal.side}
          style={{
            ["--kit" as string]: (goal.side === "home" ? match.homeClubCrest : match.awayClubCrest).color,
            ["--kit2" as string]: (goal.side === "home" ? match.homeClubCrest : match.awayClubCrest).color2,
            ["--ink" as string]: inkOn((goal.side === "home" ? match.homeClubCrest : match.awayClubCrest).color),
            ["--life" as string]: `${HOLD_MS[3] / speed}ms`,
          }}
        >
          <CrestMark club={goal.side === "home" ? match.homeClubCrest : match.awayClubCrest} size={112} className={s.goalCrest} />
          <span className={s.goalText}>
            <span className={s.goalWord}>GOL</span>
            <span className={s.goalName}>{scorer(match, goal)}</span>
            <span className={s.goalMeta}>
              {goal.minute}. Dakika
              {goal.assisterId && match.names[goal.assisterId] && (
                <><i>·</i><span>Asist {match.names[goal.assisterId]}</span></>
              )}
            </span>
          </span>
        </button>
      )}
    </>
  );
}

const sideName = (m: Match, side: MatchEvent["side"]) => (side === "home" ? m.homeClubName : m.awayClubName);
const scorer = (m: Match, e: MatchEvent) => (e.scorerId && m.names[e.scorerId]) || sideName(m, e.side);

/** Dakika ortada, ev sahibi solda, deplasman sağda. */
function Moments({ match, visible }: { match: Match; visible: MatchEvent[] }) {
  // Değişiklikler Kadrolar'da: iki takımın sekiz değişikliği golleri boğuyordu.
  const rows = visible.filter(
    (e) => e.side && (["goal", "card", "injury", "var"].includes(e.type) || (e.origin === "penalty" && e.type !== "goal")),
  );
  if (rows.length === 0) return <p className={s.quiet}>{visible.at(-1)?.type === "end" ? "Golsüz, kartsız bir maç." : "Goller, kartlar ve sakatlıklar burada sıralanır."}</p>;
  const text = (e: MatchEvent): ReactNode => {
    if (e.type === "goal") {
      const how = e.origin === "penalty" ? "penaltı" : e.origin === "freekick" ? "serbest vuruş" : null;
      return how ? <>{scorer(match, e)} <small>{how}</small></> : scorer(match, e);
    }
    if (e.type === "card") return (e.cardPlayerId && match.names[e.cardPlayerId]) || (isRedCard(e) ? "Kırmızı Kart" : "Sarı Kart");
    const name = (e.playerId && match.names[e.playerId]) || sideName(match, e.side);
    const what = e.type === "injury" ? "sakatlandı" : e.type === "var" ? "golü iptal" : "penaltı kaçırdı";
    return <>{name} <small>{what}</small></>;
  };
  return (
    <ol className={s.moments}>
      {rows.map((e, i) => (
        <li key={i} data-side={e.side} data-type={e.type}>
          <span className={s.what}>
            <EventIcon e={e} size={18} />
            <span>{text(e)}</span>
          </span>
          <span className={s.min}>{e.minute}&apos;</span>
        </li>
      ))}
    </ol>
  );
}

/** Kim oynadı, nasıl oynadı. Puan motorun verdiği maç puanı. */
function Teams({ match }: { match: Match }) {
  const { lineups, events, stats, names } = match;
  if (!lineups) return null;
  const team = (side: "home" | "away", name: string) => {
    const { formation, starters, bench } = lineups[side];
    const came = events.flatMap((e) => (e.type === "sub" && e.side === side && e.inId ? [{ id: e.inId, minute: e.minute }] : []));
    const role = new Map([...starters, ...bench].map((p) => [p.id, p.role]));
    const row = (id: string, minute?: number) => {
      const goals = events.filter((e) => e.type === "goal" && e.scorerId === id).length;
      const cards = events.filter((e) => e.type === "card" && e.cardPlayerId === id);
      const card = cards.find(isRedCard) ?? cards[0];
      const r = stats.ratings?.[id]?.r;
      return (
        <li key={id}>
          <span>
            <b>{names[id] ?? "Oyuncu"}</b>
            {goals > 0 && <i aria-label={`${goals} gol`}><BallIcon size={15} />{goals > 1 && goals}</i>}
            {card && <i aria-label={isRedCard(card) ? "Kırmızı kart" : "Sarı kart"}><EventIcon e={card} size={15} /></i>}
          </span>
          <small>{minute ? `${minute}. dakika` : roleName(role.get(id) ?? "")}</small>
          {r !== undefined && <strong data-best={id === stats.motmId || undefined}>{dec(r)}</strong>}
        </li>
      );
    };
    return (
      <section>
        <h3>{name}{formation && <small>{formation}</small>}</h3>
        <ul>{starters.map((p) => row(p.id))}</ul>
        {came.length > 0 && (
          <>
            <h4>Sonradan Girenler</h4>
            <ul>{came.map((c) => row(c.id, c.minute))}</ul>
          </>
        )}
      </section>
    );
  };
  return (
    <div className={s.teams}>
      {team("home", match.homeClubName)}
      {team("away", match.awayClubName)}
    </div>
  );
}

const dec = (n: number) => n.toFixed(1).replace(".", ",");

function Stats({ match }: { match: Match }) {
  const st = match.stats;
  const rows: Array<[label: string, home: number, away: number, fmt?: (n: number) => string]> = [
    // xG en üstte: skorun hak edilip edilmediğini söyleyen tek sayı.
    ["Beklenen Gol", st.xgHome, st.xgAway, dec],
    ["Topla Oynama", st.possessionHome, st.possessionAway, (n) => `%${n}`],
    ["Şut", st.shotsHome, st.shotsAway],
    ["İsabetli Şut", st.shotsOnHome, st.shotsOnAway],
    ["Korner", st.cornersHome, st.cornersAway],
    ...(st.foulsHome !== undefined && st.foulsAway !== undefined
      ? ([["Faul", st.foulsHome, st.foulsAway]] as Array<[string, number, number]>)
      : []),
    ["Kart", st.cardsHome, st.cardsAway],
  ];
  return (
    <dl className={s.stats}>
      {rows.map(([label, h, a, fmt = String]) => {
        const sum = h + a;
        return (
          <div key={label}>
            <dd data-lead={h > a || undefined}>{fmt(h)}</dd>
            <span aria-hidden><i style={{ transform: `scaleX(${sum ? h / sum : 0})` }} data-lead={h > a || undefined} /></span>
            <dt>{label}</dt>
            <span aria-hidden><i style={{ transform: `scaleX(${sum ? a / sum : 0})` }} data-lead={a > h || undefined} /></span>
            <dd data-lead={a > h || undefined}>{fmt(a)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** İlk düdükten önce: kim, ne zaman ve bu arada yapılacak tek iş. */
function BeforeFirstMatch({ next }: { next: NextFixturePreview }) {
  return (
    <div className="page">
      <SectionTitle sub="Maç oynanınca anlatımı ve istatistikleri burada açılır." />
      <section className={`glass ${s.stage}`}>
        {next ? (
          <>
            <Side club={next.homeClubCrest} name={next.homeClubName} />
            <div className={s.center}>
              <h2>İlk Maç</h2>
              <p>{next.weekNumber}. hafta, {next.scheduledAtLabel}</p>
              <p>Hakem {next.referee.name}. {refereeNote(next.referee.strictness)}.</p>
            </div>
            <Side club={next.awayClubCrest} name={next.awayClubName} />
          </>
        ) : (
          <div className={`${s.center} ${s.alone}`}>
            <h2>Henüz Maç Yok</h2>
            <p>Fikstür çekilince ilk maçın burada görünür.</p>
          </div>
        )}
        <div className={s.actions}>
          <Link href={next ? "/tactic" : "/dashboard"} className="btn btn-primary btn-lg">
            {next ? "Taktiği Hazırla" : "Ana Sayfaya Dön"}
          </Link>
        </div>
      </section>
    </div>
  );
}
