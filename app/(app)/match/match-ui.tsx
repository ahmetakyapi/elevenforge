"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { SectionTitle } from "@/components/layout/section-title";
import { CrestMark, inkOn, kitGlow, type KitClub } from "@/components/ui/crest";
import type { MatchReplayData, NextFixturePreview } from "@/lib/queries/match";
import type { MatchEvent } from "@/lib/engine/match";
import { roleName } from "@/lib/role-names";
import { refereeNote } from "@/lib/engine/referees";
import { BallIcon, EventIcon, isRedCard } from "./event-icon";
import { MatchPitch } from "./pitch";
import type { Playback } from "./playback";
import { Feed, labelOf, Pulse, Transport, useReplay, type Replay } from "./replay";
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
  return <MatchReport key={match.fixtureId} latest={match} />;
}

const TABS = [
  { key: "moments", label: "Önemli Anlar" },
  { key: "teams", label: "Kadrolar" },
  { key: "feed", label: "Anlatım" },
  { key: "stats", label: "İstatistik" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function MatchReport({ latest }: { latest: Match }) {
  // Sayfa arkada yenilenir; izlenen maçın kaydı ilk geldiği gibi kalır.
  const [match] = useState(latest);
  const replay = useReplay(match);
  const { playback, started, done, live, alone, beat, landed } = replay;
  const stage = useRef<HTMLElement>(null);
  const [picked, setTab] = useState<Tab | null>(null);
  // Oynarken anlatım, bitince özet; kullanıcı seçerse seçtiği kalır.
  const shows = (key: Tab) => (key === "stats" ? done : key === "teams" ? done && !!match.lineups : true);
  const tab: Tab = picked && shows(picked) ? picked : done ? "moments" : "feed";
  const best = match.stats.motmId ? match.names[match.stats.motmId] : undefined;
  const home = match.homeClubCrest;
  const away = match.awayClubCrest;
  const colors = { "--home": kitGlow(home), "--away": kitGlow(away) } as CSSProperties;
  const referee = match.stats.refereeName !== "—" ? `, hakem ${match.stats.refereeName}` : "";
  /** Saha açılır ve sahne ekranın başına gelir. */
  const play = (run: () => void) => {
    run();
    requestAnimationFrame(() => stage.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  /** Biten maçta anı yeniden oynatan işlev; sahası ya da yeri olmayan anda yok. */
  const watch = (e: MatchEvent) => {
    const at = playback.beats.findIndex((b) => b.events[0] === e);
    return done && playback.motion && !replay.still && at >= 0 ? () => play(() => playback.replay(at)) : undefined;
  };

  return (
    <div className="page" style={colors}>
      <SectionTitle
        sub={`${match.homeClubCity === match.awayClubCity ? "Derbi, " : ""}${match.round}, ${match.playedAtLabel}${referee}`}
      />

      <section
        ref={stage}
        className={`glass ${s.stage}`}
        aria-label="Tabela"
        data-live={live || undefined}
        data-paused={(live && !replay.running) || undefined}
      >
        <Side club={home} name={match.homeClubName} />
        <div className={s.center}>
          {started ? (
            <>
              <div className={s.score} aria-label={`Skor ${replay.scoreHome}, ${replay.scoreAway}`}>
                <Digit value={replay.scoreHome} />
                <i aria-hidden />
                <Digit value={replay.scoreAway} />
              </div>
              <p>{statusOf(match, replay)}</p>
            </>
          ) : (
            // Skor sır kalır: izlemek isteyene sonucu sayfa söylemesin.
            <p>Maç oynandı, sonucu izlemeden görmeyeceksin.</p>
          )}
        </div>
        <Side club={away} name={match.awayClubName} />

        {live && (
          <div className={s.live}>
            {playback.motion && (
              <MatchPitch playback={playback} motion={playback.motion} home={home} away={away} names={match.names}>
                {landed && beat.events[0].type === "goal" && (
                  <GoalMoment match={match} goal={beat.events[0]} playback={playback} />
                )}
              </MatchPitch>
            )}
            {!alone && <Pulse told={replay.told} clock={beat.events[0].minute} />}
            <p className={s.caption}>{replay.line}</p>
          </div>
        )}
        <span className="sr-only" aria-live="polite">{spoken(match, replay)}</span>
        {done && !live && best && (
          <p className={s.best}>Maçın Oyuncusu <b>{best}</b>, {dec(match.stats.ratings?.[match.stats.motmId!]?.r ?? 0)}</p>
        )}

        <div className={s.actions}>
          {done && !live && <Link href="/tactic" className="btn btn-primary btn-lg">Sıradaki Maça Hazırlan</Link>}
          {started ? (
            <Transport replay={replay} />
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={() => play(playback.start)}>Maçı İzle</button>
              <button type="button" className="btn btn-ghost btn-lg" onClick={playback.finish}>Sonuca Git</button>
            </>
          )}
        </div>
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
            {tab === "moments" && <Moments match={match} visible={replay.visible} watch={watch} />}
            {tab === "teams" && <Teams match={match} />}
            {tab === "feed" && <Feed visible={replay.visible} live={!done} />}
            {tab === "stats" && <Stats match={match} />}
          </div>
        </section>
      )}
    </div>
  );
}

/** Skorun altındaki satır. */
function statusOf(match: Match, { live, landed, beat, told }: Replay): string {
  const { shootout } = match.stats;
  const now = live ? beat.events[0] : null;
  if (!now || (landed && now.type === "end")) {
    return shootout ? `Maç Sonucu, penaltılar ${shootout.home}-${shootout.away}` : "Maç Sonucu";
  }
  if (now.type === "spot") {
    const { home, away } = told.at(-1)?.tally ?? { home: 0, away: 0 };
    return `Penaltılar ${home}-${away}`;
  }
  return landed && ["start", "half"].includes(now.type) ? labelOf(now) : `${now.minute}. dakika`;
}

/** Ekran okuyucuya söylenen: gol ve seri penaltı atışı. */
function spoken(match: Match, { live, landed, beat }: Replay): string {
  if (!live || !landed) return "";
  const [e] = beat.events;
  if (e.type === "goal") return `Gol, ${scorer(match, e)}. Skor ${e.scoreHome}, ${e.scoreAway}.`;
  return e.tally ? `${beat.text} Penaltılar ${e.tally.home}, ${e.tally.away}.` : "";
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
 * Gol anı: top ağda göründükten sonra atan kulübün rengi sahayı baştan başa
 * geçer, golcünün adı yazar. Canlandırma stilde durur, saatini oynatma sürer:
 * duraklatınca o karede kalır, hız değişince sıçramaz.
 */
function GoalMoment({ match, goal, playback }: { match: Match; goal: MatchEvent; playback: Playback }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const moves = panel.current!.getAnimations({ subtree: true });
    return playback.onFrame(() => moves.forEach((move) => { move.currentTime = playback.since; }));
  }, [playback]);
  const club = goal.side === "home" ? match.homeClubCrest : match.awayClubCrest;
  const assist = goal.assisterId && match.names[goal.assisterId];
  return (
    <div
      ref={panel}
      className={s.goal}
      data-side={goal.side}
      style={{ "--kit": club.color, "--ink": inkOn(club.color) } as CSSProperties}
    >
      <CrestMark club={club} size={112} className={s.goalCrest} />
      <span className={s.goalText}>
        <span className={s.goalWord}>GOL</span>
        <span className={s.goalName}>{scorer(match, goal)}</span>
        <span className={s.goalMeta}>{goal.minute}. dakika{assist && `, asist ${assist}`}</span>
      </span>
    </div>
  );
}

const sideName = (m: Match, side: MatchEvent["side"]) => (side === "home" ? m.homeClubName : m.awayClubName);
const scorer = (m: Match, e: MatchEvent) => (e.scorerId && m.names[e.scorerId]) || sideName(m, e.side);

/**
 * Dakika ortada, ev sahibi solda, deplasman sağda. Biten maçta gol, iptal gol
 * ve penaltı satırı düğmedir: o an sahada yeniden oynar.
 */
function Moments({
  match,
  visible,
  watch,
}: {
  match: Match;
  visible: MatchEvent[];
  watch: (e: MatchEvent) => (() => void) | undefined;
}) {
  // Değişiklikler Kadrolar'da: iki takımın sekiz değişikliği golleri boğuyordu.
  const rows = visible.filter(
    (e) => e.side && (["goal", "card", "injury", "var", "spot"].includes(e.type) || e.origin === "penalty"),
  );
  if (rows.length === 0) return <p className={s.quiet}>{visible.at(-1)?.type === "end" ? "Golsüz, kartsız bir maç." : "Goller, kartlar ve sakatlıklar burada sıralanır."}</p>;
  return (
    <ol className={s.moments}>
      {rows.map((e, i) => {
        const { who, note, cue } = momentOf(match, e);
        const again = cue && watch(e);
        const row = (
          <>
            <span className={s.what}>
              <EventIcon e={e} size={18} />
              <span>{who}{note && <> <small>{note}</small></>}</span>
            </span>
            <span className={s.min}>
              {again && <Play size={11} fill="currentColor" aria-hidden />}
              {e.tally ? `${e.tally.home}-${e.tally.away}` : <>{e.minute}&apos;</>}
            </span>
          </>
        );
        return (
          <li key={i} data-side={e.side} data-type={e.type}>
            {again ? (
              <button type="button" onClick={again} aria-label={`${who}, ${e.minute}. dakika ${cue}`}>{row}</button>
            ) : (
              <div>{row}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Satırda kim, ne yaptı; yeniden izlenebilen anda düğmenin sözü. */
function momentOf(match: Match, e: MatchEvent): { who: string; note?: string; cue?: string } {
  const named = (id?: string) => (id && match.names[id]) || sideName(match, e.side);
  switch (e.type) {
    case "goal": {
      const note = e.origin === "penalty" ? "penaltı" : e.origin === "freekick" ? "serbest vuruş" : undefined;
      return { who: scorer(match, e), note, cue: "golünü izle" };
    }
    case "card":
      return { who: (e.cardPlayerId && match.names[e.cardPlayerId]) || labelOf(e) };
    case "injury":
      return { who: named(e.playerId), note: "sakatlandı" };
    case "var":
      return { who: named(e.playerId), note: "golü iptal", cue: "iptal edilen golünü izle" };
    case "spot":
      return { who: scorer(match, e), note: e.scored ? undefined : "kaçırdı", cue: "penaltısını izle" };
    default:
      return { who: named(e.playerId), note: "penaltı kaçırdı", cue: "penaltısını izle" };
  }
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
