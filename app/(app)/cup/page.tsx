import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { SectionTitle } from "@/components/layout/section-title";
import { CrestMark, type KitClub } from "@/components/ui/crest";
import { CUP_RUNNER_UP_PRIZE_CENTS, CUP_WINNER_PRIZE_CENTS } from "@/lib/economy";
import { requireLeagueContext } from "@/lib/session";
import { loadCupBracket, type CupTie } from "@/lib/queries/cup";
import { fmtEUR } from "@/lib/utils";
import { CupFollow } from "./cup-follow";
import { CupRounds } from "./cup-rounds";
import { TrophyArt } from "./trophy";
import s from "./cup.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kupa" };

const ROUND_LABEL = ["Son 16", "Çeyrek Final", "Yarı Final", "Final"];
const ROUND_TAB = ["Son 16", "Çeyrek", "Yarı Final", "Final"];

export default async function CupPage() {
  const ctx = await requireLeagueContext();
  const { ties } = await loadCupBracket(ctx);
  const me = ctx.club.id;
  const rounds = [1, 2, 3, 4].map((r) => ties.filter((t) => t.round === r));
  // The round being played: the first with an undecided tie, or the final.
  const open = rounds.findIndex((r) => r.some((t) => t.winnerId === null));
  const now = open === -1 ? 3 : open;
  const final = rounds[3][0];
  const prize = (cents: number) => fmtEUR(cents / 100);
  const stage = (uid: string) =>
    final && (
      <div className={s.stage}>
        <TrophyArt uid={uid} className={s.trophy} />
        {(final.homeId || final.awayId) && <Tie t={final} me={me} />}
        <p>
          Şampiyona {prize(CUP_WINNER_PRIZE_CENTS)}, ikinciye {prize(CUP_RUNNER_UP_PRIZE_CENTS)}
        </p>
      </div>
    );

  return (
    <div className="page">
      <LiveRefresh intervalMs={60_000} />
      <SectionTitle sub="Tek maç, kaybeden elenir" />

      {ties.length === 0 ? (
        <section className={`glass ${s.empty}`}>
          <TrophyArt uid="empty" className={s.trophy} />
          <h2>Kura Henüz Çekilmedi</h2>
          <p>Ligde en az 16 kulüp olduğunda sezon başında kura çekilir ve eşleşmeler burada görünür.</p>
        </section>
      ) : (
        <>
          <MyTie ties={ties} me={me} myKit={{ color: ctx.club.color, color2: ctx.club.color2, short: ctx.club.shortName }} />
          <CupFollow className={s.tree}>
            {rounds.map((r, i) => (
              <section key={i} className={s.col}>
                <h2 data-now={i === now || undefined}>
                  {ROUND_LABEL[i]} <span>{r[0]?.dateLabel}</span>
                </h2>
                {i === 3 ? (
                  stage("tree")
                ) : (
                  <ol>
                    {r.map((t) => (
                      <li key={t.id} data-first={i === 0 || undefined}>
                        <Tie t={t} me={me} />
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ))}
          </CupFollow>
          <div className={s.mobile}>
            <CupRounds
              initial={now}
              rounds={rounds.map((r, i) => ({
                label: ROUND_TAB[i],
                content:
                  i === 3 ? (
                    stage("tab")
                  ) : r.some((t) => t.homeId || t.awayId) ? (
                    r.map((t) => <Tie key={t.id} t={t} me={me} />)
                  ) : (
                    <p className={s.later}>{r[0]?.dateLabel}. Eşleşmeler önceki tur bitince belli olur.</p>
                  ),
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}

/** One line that answers "what does the cup mean for me right now". */
function MyTie({ ties, me, myKit }: { ties: CupTie[]; me: string; myKit: KitClub }) {
  const mine = ties.filter((t) => t.homeId === me || t.awayId === me);
  const last = mine[mine.length - 1];
  let title = "Bu Sezon Kupada Değilsin";
  let body = "Kurada 16 takımın arasına giremedin. Eşleşmeleri buradan izleyebilirsin.";
  let rival: KitClub | null = null;
  if (last) {
    const home = last.homeId === me;
    const rivalName = home ? last.awayName : last.homeName;
    const color = home ? last.awayColor : last.homeColor;
    if (color) {
      rival = {
        color,
        color2: (home ? last.awayColor2 : last.homeColor2) ?? color,
        short: (home ? last.awayShort : last.homeShort) ?? "",
      };
    }
    const label = ROUND_LABEL[last.round - 1];
    const score = `${last.homeScore}-${last.awayScore}`;
    const pens = last.homeScore === last.awayScore;
    if (last.winnerId === null) {
      title = rivalName ? `${label} Rakibin ${rivalName}` : `${label} Rakibini Bekliyorsun`;
      body = `${last.dateLabel}, ${home ? "kendi sahanda" : "deplasmanda"}`;
    } else if (last.winnerId === me) {
      if (last.round === 4) rival = null; // Kupa senin: arma da seninki.
      title = last.round === 4 ? "Kupa Senin" : `${label} Turunu Geçtin`;
      body = last.round === 4 ? `Finalde ${rivalName} karşısında ${score}${pens ? ", penaltılarla kazandın" : ""}.` : `${rivalName} maçı ${score} bitti${pens ? ", penaltılarla geçtin" : ""}. Sıradaki rakibin bekleniyor.`;
    } else {
      title = last.round === 4 ? "Finalde Kaybettin" : `${label} Turunda Elendin`;
      body = `${rivalName} maçı ${score} bitti${pens ? ", penaltılarda kaybettin" : ""}.`;
    }
  }
  return (
    <section className={`glass ${s.mine}`}>
      <CrestMark club={rival ?? myKit} size={52} />
      <div>
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
    </section>
  );
}

type SideData = {
  id: string | null;
  name: string | null;
  kit: KitClub | null;
  score: number | null;
};

const sideOf = (t: CupTie, which: "home" | "away"): SideData => {
  const color = which === "home" ? t.homeColor : t.awayColor;
  return {
    id: which === "home" ? t.homeId : t.awayId,
    name: which === "home" ? t.homeName : t.awayName,
    kit: color
      ? {
          color,
          color2: (which === "home" ? t.homeColor2 : t.awayColor2) ?? color,
          short: (which === "home" ? t.homeShort : t.awayShort) ?? "",
        }
      : null,
    score: which === "home" ? t.homeScore : t.awayScore,
  };
};

function Tie({ t, me }: { t: CupTie; me: string }) {
  const sides = [sideOf(t, "home"), sideOf(t, "away")];
  if (!sides[0].id && !sides[1].id) {
    return (
      <p className={s.wait}>
        <span className="sr-only">Henüz belli değil</span>
      </p>
    );
  }
  return (
    <div
      className={`glass ${s.tie}`}
      data-you={sides.some((x) => x.id === me) || undefined}
      data-clubs={sides.map((x) => x.id).filter(Boolean).join(" ")}
    >
      {sides.map((side, i) => {
        const won = t.winnerId !== null && t.winnerId === side.id;
        return (
          <div key={i} className={s.side} data-club={side.id ?? undefined} data-lost={(t.winnerId !== null && !won) || undefined}>
            {side.kit ? <CrestMark club={side.kit} size={24} /> : <i />}
            <span>{side.name ?? "Rakibi bekleniyor"}</span>
            {won && t.homeScore === t.awayScore && <small>penaltılarla</small>}
            {side.score !== null && <b>{side.score}</b>}
          </div>
        );
      })}
    </div>
  );
}
