/**
 * ElevenForge Spor, haftalık gazete.
 *
 * Fotoğraf yok: manşet resmi iki kulübün kendi formasından dizilir ve yarım
 * tondan geçer (yalnız CSS). Sayfa bilerek temaya uymaz, açıkta da koyuda da
 * gazete kâğıdıdır; paleti modülde yerel değişkenlerdedir.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Newspaper as NewspaperIcon } from "lucide-react";
import { CrestMark, Shirt, type KitClub } from "@/components/ui/crest";
import { EmptyState, GlassCard } from "@/components/ui/primitives";
import { fmtEUR } from "@/lib/utils";
import type { NewspaperData } from "@/lib/queries/newspaper";
import { SectionTitle } from "@/components/layout/section-title";
import { Pages } from "./pages";
import s from "./newspaper.module.css";

type Paper = NonNullable<NewspaperData>;
type Result = Paper["sections"]["results"][number];
type TotwPlayer = Paper["totw"][number];

const UNKNOWN: KitClub = { color: "#6b6152", color2: "#d9cfba", short: "" };

/** Copy written by the weekly job may carry an em dash between two clubs. */
const plain = (t: string) =>
  t
    .replace(/\s*—\s*/g, " - ")
    // A score never breaks across two lines: non-breaking hyphen.
    .replace(/(\d)\s?-\s?(\d)/g, "$1\u2011$2");

/** "Ali, Veli, Ali" → "Ali (2), Veli" */
function tally(names: string[]): string {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  return [...count].map(([n, c]) => (c > 1 ? `${n} (${c})` : n)).join(", ");
}

export default function NewspaperUi({ paper }: { paper: NewspaperData }) {
  if (!paper) {
    return (
      <div className="page">
        <SectionTitle />
        <GlassCard pad={0} hover={false}>
          <EmptyState
            icon={<NewspaperIcon size={30} strokeWidth={1.4} />}
            title="Henüz Gazete Çıkmadı"
            description="İlk haftanın maçları oynandıktan sonra ElevenForge Spor'un manşeti, haftanın bütün maç raporları, puan durumu ve transfer borsası burada yayımlanır."
                        action={
              <Link href="/match" className="btn btn-outline">
                Maç Ekranına Git
              </Link>
            }
          />
        </GlassCard>
      </div>
    );
  }

  const { cover, sections: x, crestLookup, myClubId } = paper;
  const kit = (id: string) => crestLookup[id] ?? UNKNOWN;

  // Some rows only carry a club's name; the table knows whose it is.
  const idByName = new Map<string, string>();
  for (const r of x.table) idByName.set(r.name, r.clubId);
  for (const r of x.results) idByName.set(r.homeName, r.homeClubId).set(r.awayName, r.awayClubId);
  const kitOf = (name: string) => kit(idByName.get(name) ?? "");

  // Both ids: matching on the home side alone would also drop another match
  // by the same club if the paper ever covered two rounds.
  const isLead = (r: Result) => r.homeClubId === cover.heroHomeClubId && r.awayClubId === cover.heroAwayClubId;
  const leadResult = x.results.find(isLead);
  const others = x.results.filter((r) => !isLead(r));
  const mine = others.find((r) => r.homeClubId === myClubId || r.awayClubId === myClubId);
  const rest = others.filter((r) => r !== mine);

  const pages: Array<{ title: string; body: ReactNode }> = [
    {
      title: "Manşet",
      body: (
        <>
          <Lead paper={paper} result={leadResult} home={kit(cover.heroHomeClubId)} away={kit(cover.heroAwayClubId)} />
          {mine && (
            <Section title="Senin Maçın">
              <div className={s.mine}>
                <CrestMark club={kit(mine.homeClubId)} size={52} />
                <div>
                  <h4>
                    {mine.homeName} {mine.homeScore}-{mine.awayScore} {mine.awayName}
                  </h4>
                  <p>{plain(mine.report)}</p>
                </div>
                <CrestMark club={kit(mine.awayClubId)} size={52} />
              </div>
            </Section>
          )}
        </>
      ),
    },
  ];
  if (rest.length > 0 || x.upcoming.length > 0)
    pages.push({
      title: "Maçlar",
      body: (
        <>
          {rest.length > 0 && (
            <Section title="Haftanın Sonuçları">
              <div className={s.reports}>
                {rest.map((r) => (
                  <Report key={`${r.homeClubId}-${r.awayClubId}`} r={r} kit={kit} />
                ))}
              </div>
            </Section>
          )}
          <NextWeek upcoming={x.upcoming} predictions={x.predictions} kit={kit} myClubId={myClubId} />
        </>
      ),
    });
  if (paper.totw.length > 0 || paper.scorers.length > 0)
    pages.push({
      title: "Haftanın Enleri",
      body: (
        <>
          <div className={s.eleven}>
            {paper.totw.length > 0 && (
              <Section title="Haftanın On Biri">
                <Eleven players={paper.totw} kit={kit} />
              </Section>
            )}
            <div>
              <Chart title="Gol Krallığı" kit={kit} rows={paper.scorers.map((p) => ({ ...p, n: p.g }))} />
              <Chart title="Asist Krallığı" kit={kit} rows={paper.assists.map((p) => ({ ...p, n: p.a }))} />
            </div>
          </div>
          <div className={s.pair}>
            {x.clubOfWeek && (
              <Section title="Haftanın Takımı">
                <div className={s.best}>
                  <CrestMark club={kitOf(x.clubOfWeek.clubName)} size={64} />
                  <div>
                    <h4>{x.clubOfWeek.clubName}</h4>
                    <p>{x.clubOfWeek.line}</p>
                  </div>
                </div>
              </Section>
            )}
            {x.managerOfWeek && (
              <Section title="Haftanın Teknik Direktörü">
                <div className={s.best}>
                  <Shirt club={kit(x.managerOfWeek.clubId)} size={64} />
                  <p>{plain(x.managerOfWeek.note)}</p>
                </div>
              </Section>
            )}
          </div>
        </>
      ),
    });
  if (x.column || x.quotes.length > 0 || x.rumours.length > 0)
    pages.push({
      title: "Köşeler",
      body: (
        <>
          {x.column && (
            <Section title={x.column.title}>
              <p className={s.byline}>{x.column.author}</p>
              <div className={s.prose}>
                {x.column.body.map((para, i) => (
                  <p key={i} className={i === 0 ? s.drop : undefined}>
                    {para.replace(/\s+—\s+/g, ", ")}
                  </p>
                ))}
              </div>
            </Section>
          )}
          <div className={s.pair}>
            {x.rumours.length > 0 && (
              <Section title="Söylenti Masası">
                <ul className={s.rumours}>
                  {x.rumours.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
                <small>Bu bölümdeki hiçbir bilgi teyit edilmedi ve edilmeyecek.</small>
              </Section>
            )}
            {(x.quotes.length > 0 || x.letters.length > 0) && (
              <Section title="Tribün Köşesi">
                {[
                  ...x.quotes.map((q) => ({ text: q.text, by: q.voice })),
                  ...x.letters.map((l) => ({ text: l.text, by: l.from })),
                ].map((q, i) => (
                  <figure key={i} className={s.quote}>
                    <blockquote>{q.text}</blockquote>
                    <figcaption>{q.by}</figcaption>
                  </figure>
                ))}
              </Section>
            )}
          </div>
          {paper.funFact && (
            <p className={s.fact}>
              <b>Bunu biliyor muydun?</b> {plain(paper.funFact)}
            </p>
          )}
        </>
      ),
    });
  if (x.managerCards.length > 0 || x.transfers.length > 0 || x.discipline.length > 0)
    pages.push({
      title: "Karne",
      body: (
        <>
          {x.managerCards.length > 0 && (
            <Section title="Menajer Karnesi">
              <ul className={s.grades}>
                {x.managerCards.map((m, i) => (
                  <li key={i} data-human={m.human || undefined}>
                    <b data-grade={m.grade[0]}>{m.grade}</b>
                    <span>
                      <strong>{m.manager}</strong>
                      {m.club}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <div className={s.pair}>
            {x.transfers.length > 0 && (
              <Section title="Transfer Borsası">
                <ul className={s.lines}>
                  {x.transfers.map((t, i) => (
                    <li key={i}>
                      <span>
                        <b>{t.player}</b>
                        {t.fromName} kulübünden {t.toName} kulübüne
                      </span>
                      <strong>{fmtEUR(t.priceEur)}</strong>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {x.discipline.length > 0 && (
              <Section title="Disiplin">
                <ul className={s.lines}>
                  {x.discipline.map((d, i) => (
                    <li key={i}>
                      <span>
                        <b>{d.name}</b>
                        {d.clubName}
                        {d.banned && ", cezalı"}
                      </span>
                      <span className={s.cards}>
                        {[d.yellows > 0 && `${d.yellows} sarı`, d.reds > 0 && `${d.reds} kırmızı`]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </>
      ),
    });

  return (
    <div className="page">
      <SectionTitle sub={`${cover.weekNumber}. haftanın sayısı, ${paper.publishedAtLabel}`} />
      <article className={s.paper} data-newspaper>
        <p className={s.masthead}>
          ElevenForge <span>Spor</span>
        </p>
        <Pages pages={pages} />
      </article>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={s.section}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Lead({
  paper,
  result,
  home,
  away,
}: {
  paper: Paper;
  result: Result | undefined;
  home: KitClub;
  away: KitClub;
}) {
  const { cover, sections } = paper;
  const homeWon = cover.homeScore >= cover.awayScore;
  // Set to fill the measure in one line, or two when it is long: the size
  // follows the headline's length the way a compositor's would.
  const measure = cover.headline.length > 26 ? cover.headline.length / 1.8 : cover.headline.length;
  const [front, back] = homeWon ? [home, away] : [away, home];
  return (
    <section className={s.lead}>
      <h2 className="np-headline" style={{ ["--len" as string]: Math.max(10, measure) }}>{cover.headline}</h2>
      <div>
        <figure className={s.photo}>
          <div className={s.print} style={{ ["--spot" as string]: front.color }} aria-hidden>
            <div className={s.halftone}>
              <Shirt club={back} size={300} className={s.back} />
              <Shirt club={front} size={430} className={s.front} />
            </div>
          </div>
          <div className={s.score}>
            <span>
              <CrestMark club={home} size={48} />
              {cover.heroHomeClubName}
            </span>
            <b>
              {cover.homeScore}-{cover.awayScore}
            </b>
            <span>
              {cover.heroAwayClubName}
              <CrestMark club={away} size={48} />
            </span>
          </div>
          {result && result.scorers.length > 0 && (
            <figcaption>
              <b>Goller:</b> {tally(result.scorers)}
            </figcaption>
          )}
        </figure>
        <div className={s.story}>
          <p className={s.standfirst}>{plain(cover.subhead)}</p>
          {sections.lead.map((para, i) => (
            <p key={i} className={i === 0 ? s.drop : undefined}>
              {plain(para)}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}

function Report({ r, kit }: { r: Result; kit: (id: string) => KitClub }) {
  const line = (id: string, name: string, n: number, won: boolean) => (
    <div data-won={won || undefined}>
      <CrestMark club={kit(id)} size={22} />
      <span>{name}</span>
      <b>{n}</b>
    </div>
  );
  return (
    <article className={s.report}>
      <h4>
        {line(r.homeClubId, r.homeName, r.homeScore, r.homeScore > r.awayScore)}
        {line(r.awayClubId, r.awayName, r.awayScore, r.awayScore > r.homeScore)}
      </h4>
      <p>
        {plain(r.report)}
      </p>
    </article>
  );
}

const LINES: string[][] = [
  ["ST", "CF", "LW", "RW"],
  ["CDM", "CM", "AM", "CAM", "LM", "RM"],
  ["CB", "LB", "RB", "LWB", "RWB"],
  ["GK"],
];

function Eleven({ players, kit }: { players: TotwPlayer[]; kit: (id: string) => KitClub }) {
  return (
    <div className={s.pitch}>
      {LINES.map((codes) => players.filter((p) => codes.includes(p.position)))
        .filter((line) => line.length > 0)
        .map((line, i) => (
          <div key={i}>
            {line.map((p) => (
              <Link key={p.playerId} href={`/player/${p.playerId}`}>
                <Shirt club={kit(p.clubId)} keeper={p.position === "GK"} number={p.rating.toFixed(1).replace(".", ",")} size={56} />
                <span>{p.name}</span>
              </Link>
            ))}
          </div>
        ))}
    </div>
  );
}

function Chart({
  title,
  rows,
  kit,
}: {
  title: string;
  rows: Array<{ name: string; clubId: string; n: number }>;
  kit: (id: string) => KitClub;
}) {
  if (rows.length === 0) return null;
  return (
    <Section title={title}>
      <ol className={s.chart}>
        {rows.map((r, i) => (
          <li key={`${r.name}-${i}`}>
            <CrestMark club={kit(r.clubId)} size={22} />
            <span>{r.name}</span>
            <b>{r.n}</b>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/**
 * Fixtures and the fortune teller's calls on them. Two sections used to list
 * the same matches one after the other; a call now sits under its fixture.
 */
function NextWeek({
  upcoming,
  predictions,
  kit,
  myClubId,
}: {
  upcoming: Paper["sections"]["upcoming"];
  predictions: Paper["sections"]["predictions"];
  kit: (id: string) => KitClub;
  myClubId: string;
}) {
  if (upcoming.length === 0) return null;
  const calls = new Map(predictions.map((p) => [plain(p.fixture), p.call]));
  const rows = upcoming.map((u) => ({ ...u, call: calls.get(`${u.homeName} - ${u.awayName}`) }));
  // Fixtures with a call first, so the short rows close the columns.
  rows.sort((a, b) => Number(!!b.call) - Number(!!a.call));
  return (
    <Section title="Gelecek Hafta">
      <ul className={s.next}>
        {rows.map((u) => (
          <li
            key={`${u.homeClubId}-${u.awayClubId}`}
            data-mine={u.homeClubId === myClubId || u.awayClubId === myClubId || undefined}
          >
            <div>
              <CrestMark club={kit(u.homeClubId)} size={26} />
              <CrestMark club={kit(u.awayClubId)} size={26} />
              <b>
                {u.homeName} - {u.awayName}
              </b>
            </div>
            {u.call && <p>{u.call}</p>}
          </li>
        ))}
      </ul>
      {rows.some((r) => r.call) && (
        <small>Tahminler falcımıza ait. Tutmadığında bu köşe yayımlanmamış sayılır.</small>
      )}
    </Section>
  );
}
