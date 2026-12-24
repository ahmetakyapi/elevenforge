/**
 * Biten haftanın gazetesi: manşet, haftanın on biri, krallıklar ve iç sayfalar.
 *
 * Bir haftanın gazetesi bir kez basılır. Yeniden çalışan görev aynı haftayı
 * ikinci kez yazmaz, akışa ikinci bir "gazete çıktı" satırı düşürmez.
 */
import { and, desc, eq, gte, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { sortStandings } from "@/lib/standings";
import type { MatchEvent, MatchStats } from "@/lib/engine/match";
import { buildTOTW, type WeekPerformance } from "@/lib/engine/totw";
import {
  clubs,
  feedEvents,
  fixtures,
  leagues,
  newspapers,
  players,
  transferHistory,
  users,
  type DBPlayer,
  type Fixture,
} from "@/lib/schema";
import {
  buildSections,
  EMPTY_SECTIONS,
  paperDivision,
  type SeasonFixture,
} from "./newspaper-sections";

/** İlk gazetenin baktığı transfer süresi; sonrakiler bir öncekinden bu yanayı yazar. */
const FIRST_PAPER_HOURS = 26;

// Düz toUpperCase() Gençlerbirliği'ni "GENÇLERBIRLIĞI" yazıyordu.
const upper = (s: string) => s.toLocaleUpperCase("tr-TR");

function headlineFor(winner: string, diff: number): string {
  if (diff >= 4) return `${upper(winner)} UÇURDU`;
  if (diff >= 3) return `${upper(winner)} FARK ATTI`;
  if (diff === 2) return `${upper(winner)} NETLİĞİ GÖSTERDİ`;
  return diff === 1 ? `${upper(winner)} GÜCÜ` : "KAZANAN ÇIKMADI";
}

function parse<T>(raw: string | null, fallback: T): T {
  try {
    return raw ? ((JSON.parse(raw) as T) ?? fallback) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Haftanın on biri, yalnız o hafta sahaya çıkanlardan ve o maçtaki puanıyla.
 * Oyuncunun son reytingine bakmak kupa maçını lig haftasına karıştırırdı.
 */
function teamOfTheWeek(week: Fixture[], roster: Map<string, DBPlayer>) {
  const performances = week.flatMap((fx): WeekPerformance[] => {
    const events = parse<MatchEvent[]>(fx.commentaryJson, []);
    const goals = events.filter((e) => e.type === "goal");
    const ratings = parse<Partial<MatchStats>>(fx.statsJson, {}).ratings ?? {};
    const sheet = parse<Partial<Record<"home" | "homeBench", Array<{ id: string }>>>>(
      fx.lineupsJson,
      {},
    );
    const atHome = new Set([...(sheet.home ?? []), ...(sheet.homeBench ?? [])].map((p) => p.id));
    return Object.entries(ratings).flatMap(([id, { r }]) => {
      const player = roster.get(id);
      if (!player || r < 6.5) return [];
      return [
        {
          player,
          rating: r,
          goals: goals.filter((e) => e.scorerId === id).length,
          assists: goals.filter((e) => e.assisterId === id).length,
          clubId: atHome.has(id) ? fx.homeClubId : fx.awayClubId,
        },
      ];
    });
  });
  return buildTOTW(performances);
}

/** Sezonun gidişinden doğrulanabilir tek bir cümle; haftadan haftaya değişir. */
function weekFact(
  season: SeasonFixture[],
  nameOf: Map<string, string>,
  weekNumber: number,
): string {
  const done = season
    .filter((f) => f.status === "finished" && f.homeScore !== null && f.awayScore !== null)
    .sort((a, b) => b.weekNumber - a.weekNumber);
  if (done.length === 0) return "";
  const margins = (clubId: string) =>
    done
      .filter((f) => f.homeClubId === clubId || f.awayClubId === clubId)
      .map((f) => (f.homeScore! - f.awayScore!) * (f.homeClubId === clubId ? 1 : -1));
  const run = (list: number[], test: (n: number) => boolean) => {
    const end = list.findIndex((n) => !test(n));
    return end === -1 ? list.length : end;
  };
  const best = (score: (clubId: string) => number) =>
    [...nameOf.keys()]
      .map((id) => ({ name: nameOf.get(id)!, n: score(id) }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "tr"))[0];

  const unbeaten = best((id) => run(margins(id), (n) => n >= 0));
  const winless = best((id) => run(margins(id), (n) => n <= 0));
  const wins = best((id) => run(margins(id), (n) => n > 0));
  const shutouts = best(
    (id) =>
      done.filter(
        (f) =>
          (f.homeClubId === id && f.awayScore === 0) || (f.awayClubId === id && f.homeScore === 0),
      ).length,
  );
  const goals = done.reduce((s, f) => s + f.homeScore! + f.awayScore!, 0);
  const facts = [
    unbeaten && unbeaten.n >= 4 ? `${unbeaten.name} son ${unbeaten.n} maçında yenilmedi.` : null,
    wins && wins.n >= 3 ? `${wins.name} üst üste ${wins.n} maç kazandı.` : null,
    winless && winless.n >= 5 ? `${winless.name} ${winless.n} maçtır kazanamıyor.` : null,
    shutouts && shutouts.n >= 3 ? `${shutouts.name} bu sezon ${shutouts.n} maçta gol yemedi.` : null,
    `Ligde bu sezon ${done.length} maçta ${goals} gol atıldı, maç başına ${(goals / done.length).toFixed(1).replace(".", ",")}.`,
  ].filter((f): f is string => f !== null);
  return facts[weekNumber % facts.length];
}

export async function generateNewspaper(opts: {
  leagueId: string;
  seasonNumber: number;
  weekNumber: number;
}): Promise<{ headline: string; totwCount: number } | null> {
  const { leagueId, seasonNumber, weekNumber } = opts;
  const ofWeek = and(
    eq(newspapers.leagueId, leagueId),
    eq(newspapers.seasonNumber, seasonNumber),
    eq(newspapers.weekNumber, weekNumber),
  );
  const [[printed], [previous], finished] = await Promise.all([
    db.select({ id: newspapers.id }).from(newspapers).where(ofWeek).limit(1),
    db
      .select({ at: newspapers.publishedAt })
      .from(newspapers)
      .where(eq(newspapers.leagueId, leagueId))
      .orderBy(desc(newspapers.publishedAt))
      .limit(1),
    db
      .select()
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, leagueId),
          eq(fixtures.seasonNumber, seasonNumber),
          eq(fixtures.weekNumber, weekNumber),
          eq(fixtures.status, "finished"),
          ne(fixtures.division, 0),
        ),
      ),
  ]);
  if (printed || finished.length === 0) return null;

  const since = previous?.at ?? new Date(Date.now() - FIRST_PAPER_HOURS * 3600 * 1000);
  const [clubRows, playerRows, season, moves] = await Promise.all([
    db
      .select({ club: clubs, manager: users.name })
      .from(clubs)
      .leftJoin(users, eq(users.id, clubs.ownerUserId))
      .where(eq(clubs.leagueId, leagueId)),
    db.select().from(players).where(eq(players.leagueId, leagueId)),
    db
      .select({
        homeClubId: fixtures.homeClubId,
        awayClubId: fixtures.awayClubId,
        homeScore: fixtures.homeScore,
        awayScore: fixtures.awayScore,
        status: fixtures.status,
        weekNumber: fixtures.weekNumber,
        division: fixtures.division,
      })
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, leagueId),
          eq(fixtures.seasonNumber, seasonNumber),
          ne(fixtures.division, 0),
        ),
      ),
    db
      .select()
      .from(transferHistory)
      .where(and(eq(transferHistory.leagueId, leagueId), gte(transferHistory.completedAt, since)))
      .orderBy(desc(transferHistory.priceCents))
      .limit(8),
  ]);
  const league = clubRows.map((r) => r.club);
  const clubById = new Map(league.map((c) => [c.id, c]));

  // Kapaktaki maç ile iç sayfadaki yazı aynı ligden, aynı sırayla seçilir.
  const division = paperDivision(finished, league);
  const week = finished.filter((f) => f.division === division);
  const margin = (f: Fixture) => Math.abs((f.homeScore ?? 0) - (f.awayScore ?? 0));
  const hero = [...week].sort((a, b) => margin(b) - margin(a))[0];
  const home = clubById.get(hero.homeClubId);
  const away = clubById.get(hero.awayClubId);
  if (!home || !away) return null;
  const diff = margin(hero);
  const winner = (hero.homeScore ?? 0) >= (hero.awayScore ?? 0) ? home : away;
  // Son düdükten sonra tek haber vardır.
  const champion =
    season.length > 0 && season.every((f) => f.status === "finished")
      ? sortStandings(league.filter((c) => c.division === 1), season)[0]
      : undefined;
  const headline = champion ? `Şampiyon ${champion.name}` : headlineFor(winner.name, diff);
  const score = `${hero.homeScore} - ${hero.awayScore}`;

  const inDivision = playerRows.filter((p) => clubById.get(p.clubId ?? "")?.division === division);
  const leaders = (key: "goalsSeason" | "assistsSeason") =>
    inDivision
      .filter((p) => p[key] > 0)
      .sort((a, b) => b[key] - a[key] || b.overall - a.overall)
      .slice(0, 5);
  const totw = teamOfTheWeek(week, new Map(playerRows.map((p) => [p.id, p])));

  // İç sayfalar kapaktan sonra gelir: yazılamayan bir bölüm okura bir sayfaya
  // mal olur, bütün gazeteye değil.
  let sections = EMPTY_SECTIONS;
  try {
    sections = buildSections({
      leagueId,
      seasonNumber,
      weekNumber,
      division,
      weekFixtures: week,
      seasonFixtures: season,
      clubs: league,
      owners: new Map(
        clubRows.flatMap((r) =>
          r.club.ownerUserId && r.manager ? [[r.club.ownerUserId, r.manager] as const] : [],
        ),
      ),
      players: playerRows,
      transfers: moves,
    });
  } catch (err) {
    console.error("[gazete] iç sayfalar yazılamadı", err);
  }

  const printedNow = await db
    .insert(newspapers)
    .values({
      leagueId,
      seasonNumber,
      weekNumber,
      coverJson: JSON.stringify({
        heroFixtureId: hero.id,
        heroHomeClubId: home.id,
        heroAwayClubId: away.id,
        homeScore: hero.homeScore ?? 0,
        awayScore: hero.awayScore ?? 0,
        headline,
        subhead: champion
          ? `Sezon ${seasonNumber} ${champion.seasonPoints} puanla noktalandı.`
          : diff === 0
            ? `${home.name} ile ${away.name} puanları paylaştı: ${score}.`
            : `${winner.name} ${diff >= 3 ? "rakibini mağlup etti" : "kazandı"}: ${score}.`,
        weekNumber,
        seasonNumber,
      }),
      totwJson: JSON.stringify(totw),
      scorersJson: JSON.stringify(
        leaders("goalsSeason").map((p) => ({ name: p.name, clubId: p.clubId, g: p.goalsSeason })),
      ),
      assistsJson: JSON.stringify(
        leaders("assistsSeason").map((p) => ({ name: p.name, clubId: p.clubId, a: p.assistsSeason })),
      ),
      sectionsJson: JSON.stringify(sections),
      funFact: weekFact(
        season.filter((f) => f.division === division),
        new Map(league.filter((c) => c.division === division).map((c) => [c.id, c.name])),
        weekNumber,
      ),
    })
    .onConflictDoNothing()
    .returning();
  if (printedNow.length === 0) return null;
  await db.insert(feedEvents).values({
    leagueId,
    clubId: winner.id,
    eventType: "paper",
    text: `${weekNumber}. haftanın gazetesi çıktı: “${headline}”`,
  });
  return { headline, totwCount: totw.length };
}

/** İçinde bulunulan sezonun son biten haftasının gazetesini basar. */
export async function runWeeklyNewspaper(
  opts: { leagueId?: string } = {},
): Promise<{ generated: number }> {
  const rows = await db
    .select({ id: leagues.id, seasonNumber: leagues.seasonNumber })
    .from(leagues)
    .where(opts.leagueId ? eq(leagues.id, opts.leagueId) : eq(leagues.status, "active"));
  let generated = 0;
  for (const league of rows) {
    const [last] = await db
      .select({ weekNumber: fixtures.weekNumber })
      .from(fixtures)
      .where(
        and(
          eq(fixtures.leagueId, league.id),
          eq(fixtures.seasonNumber, league.seasonNumber),
          eq(fixtures.status, "finished"),
          ne(fixtures.division, 0),
        ),
      )
      .orderBy(desc(fixtures.weekNumber))
      .limit(1);
    if (!last) continue;
    const paper = await generateNewspaper({
      leagueId: league.id,
      seasonNumber: league.seasonNumber,
      weekNumber: last.weekNumber,
    });
    if (paper) generated++;
  }
  return { generated };
}
