import { requireLeagueContext } from "@/lib/session";
import { loadManagerProfile, type ManagerProfile } from "@/lib/queries/manager-profile";
import { ACHIEVEMENT_META, type AchievementCode } from "@/lib/jobs/achievements";
import { formatInZone } from "@/lib/match-time";
import { Shirt } from "@/components/ui/crest";
import { LeagueRow } from "./league-row";
import { TrophyArt } from "./trophy-art";
import s from "./profile.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profil" };

/** Oyunun bugün verdiği dört kupa ve kazanma koşulu (lib/jobs/achievements, cup). */
const SHELF: Array<[AchievementCode, string]> = [
  ["champion", "Ligi zirvede bitir"],
  ["cup-winner", "Kupa finalini kazan"],
  ["perfect-season", "Sezonu yenilmeden bitir"],
  ["top-scorer-team", "Ligin en golcü takımı ol"],
];

export default async function ProfilePage() {
  const ctx = await requireLeagueContext();
  const p = await loadManagerProfile(ctx);
  const club = { color: ctx.club.color, color2: ctx.club.color2, short: ctx.club.shortName };

  return (
    <div className="page">
      <header className={s.who}>
        <Shirt club={club} size={92} />
        <div>
          <h1>{p.name}</h1>
          <p>{p.email}</p>
          <p>{formatInZone(p.joinedAtMs, ctx.league.timeZone, { month: "long", year: "numeric" })} tarihinden beri menajer</p>
        </div>
      </header>

      <section>
        <h2 className={s.title}>Liglerim</h2>
        <div className={`glass ${s.leagues}`}>
          {p.ownedLeagues.map((l) => (
            <LeagueRow key={l.leagueId} league={l} />
          ))}
        </div>
      </section>

      <TrophyShelf trophies={p.trophies} />
    </div>
  );
}

/**
 * Kupa rafı. Kasa her sezon başında sıfırlanır; menajerin geriye kalan tek
 * kaydı burasıdır. Kazanılmayanlar gölge olarak yerlerini ve koşulunu gösterir.
 */
function TrophyShelf({ trophies }: { trophies: ManagerProfile["trophies"] }) {
  const won = new Map<AchievementCode, ManagerProfile["trophies"]>();
  for (const t of trophies) won.set(t.code, [...(won.get(t.code) ?? []), t]);
  // Rafta yeri olmayan eski bir ödül kazanılmışsa o da görünür.
  const extra = [...won.keys()]
    .filter((c) => !SHELF.some(([code]) => code === c))
    .map((c): [AchievementCode, string] => [c, ""]);

  return (
    <section>
      <h2 className={s.title}>Kupa Rafı</h2>
      <ul className={`glass ${s.shelf}`}>
        {[...SHELF, ...extra].map(([code, how]) => {
          const items = won.get(code) ?? [];
          return (
            <li key={code} data-won={items.length > 0 || undefined}>
              <TrophyArt code={code} size={92} locked={items.length === 0} />
              <b>
                {ACHIEVEMENT_META[code].label}
                {items.length > 1 && `, ${items.length} Kez`}
              </b>
              <span>
                {items.length === 0
                  ? how
                  : items
                      .map((t) => (t.season !== null ? `${t.leagueName}, Sezon ${t.season}` : t.leagueName))
                      .join(" · ")}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
