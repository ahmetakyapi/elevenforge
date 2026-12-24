/**
 * Oynanmış maçların sonuçlarını kulüplere ve oyunculara yazar: puan, hasılat,
 * gol, kart, ceza, sakatlık, reyting, moral, kondisyon ve akış satırı.
 *
 * Lig haftası da kupa turu da buradan geçer, çünkü kupa maçı da gerçek maçtır:
 * ceza çektirir, sarı kart sayacını yürütür, oyuncu sakatlar.
 *
 * Bir haftanın bütün maçları BİR işlemde ve toplu yazılır. Oyuncu başına bir
 * sorgu, 18 maçlık haftayı bin ağ sıçramasına çıkarıyordu. Maçı "oynandı"
 * diye kapmak çağıranın işi: aynı işlemin içinde önce maç kapılır, sonra
 * yalnız kapılan maçlar buraya verilir; yarıda kalan işlem hepsini geri alır.
 */
import { sql } from "drizzle-orm";
import { primaryAttr } from "@/lib/attributes";
import { execRows, recordset, type Exec } from "@/lib/db-batch";
import { matchIncomeCents } from "@/lib/economy";
import { growthLines, writeGains, type Gain } from "@/lib/growth";
import { postEntries, type MoneyEntry } from "@/lib/money";
import { matchGrowthChance } from "@/lib/progression";
import { feedEvents, type Club, type DBPlayer } from "@/lib/schema";
import type { MatchResult, MatchSideUpdate, PlayerUpdate } from "./match";

export type PlayedMatch = {
  home: Club;
  away: Club;
  result: MatchResult;
};

/**
 * Cezası ya da sakatlığı biten oyuncunun döneceği yer: transfer listesi, kendi
 * antrenman yeri (lib/training-focus.ts) ya da kadro. Bu dal yokken bir maç ceza
 * alan oyuncu antrenmandan sessizce çıkıyor, yer sezon boyu boş kalıyordu.
 */
export const backTo = sql`CASE
  WHEN EXISTS (
    SELECT 1 FROM transfer_listings l WHERE l.player_id = players.id AND l.status = 'active'
  ) THEN 'listed'
  WHEN players.training_focus IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM players mate
    WHERE mate.club_id = players.club_id AND mate.position = players.position AND mate.status = 'training'
  ) THEN 'training'
  ELSE 'active' END`;

/** İyileşen oyuncunun durumu: hâlâ ceza borcu olabilir. */
export const recoveredStatus = sql`(CASE
  WHEN players.suspension_matches_left > 0 THEN 'suspended'
  ELSE ${backTo} END)::player_status`;

/**
 * Bu kulüplerin cezalıları bir maçı daha dışarıda geçirdi. Sakatlar da sayılır:
 * ceza, oyuncu oynayabilecek olsa da olmasa da işler.
 */
export async function serveSuspensions(exec: Exec, clubIds: string[]): Promise<void> {
  if (clubIds.length === 0) return;
  await exec.execute(sql`UPDATE players SET
      suspension_matches_left = players.suspension_matches_left - 1,
      status = (CASE
        WHEN players.status = 'injured' THEN 'injured'
        WHEN players.suspension_matches_left > 1 THEN 'suspended'
        ELSE ${backTo} END)::player_status
    FROM ${recordset(clubIds.map((id) => ({ id })), { id: "uuid" })}
    WHERE players.club_id = v.id AND players.suspension_matches_left > 0`);
}

/** Beşin katını geçen her sarı bir maç, kırmızı iki maç ceza demektir. */
function banFor(p: DBPlayer, u: PlayerUpdate): number {
  if (u.red > 0) return 2;
  const before = Math.floor(p.yellowCardsSeason / 5);
  return Math.floor((p.yellowCardsSeason + u.yellow) / 5) > before ? 1 : 0;
}

const chance = (odds: number) => Math.random() < odds;

/**
 * Maçtan sonra moral. İyi gün herkesi kaldırır; dipteki için düzgün bir gün de
 * yeter. Sonuç küçük bir pay ekler, tepedeki moral de kendiliğinden biraz iner:
 * böyle güçlü takım 4,3, zayıf takım 3,4 civarında yaşar.
 */
function moodAfter(p: DBPlayer, rating: number, result: MatchSideUpdate["result"]): number {
  let step = rating >= 7.6 || (p.morale < 3 && rating >= 6.8) ? 1 : rating < 5.7 ? -1 : 0;
  if (result === "W" && chance(0.1)) step++;
  if (result === "L" && chance(0.12)) step--;
  return p.morale === 5 && step >= 0 && chance(0.12) ? -1 : step;
}

/**
 * Oynatılmayan as oyuncu küser: sağlam, gücü on bire yeter ama süre almadı.
 * İki yıldızın altına bundan düşmez.
 */
function benched(side: SideOf, players: Map<string, DBPlayer>, played: Set<string>): string[] {
  const starters = side.updates.toSorted((a, b) => b.minutes - a.minutes).slice(0, 11);
  const level =
    starters.reduce((sum, u) => sum + (players.get(u.playerId)?.overall ?? 0), 0) /
    Math.max(1, starters.length);
  return [...players.values()]
    .filter(
      (p) =>
        p.clubId === side.club.id &&
        !played.has(p.id) &&
        p.status !== "injured" &&
        p.status !== "suspended" &&
        p.morale > 2 &&
        p.overall >= level - 1 &&
        chance(0.1),
    )
    .map((p) => p.id);
}

function lastFive(json: string, rating: number): string {
  let ratings: number[] = [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (Array.isArray(parsed)) ratings = parsed as number[];
  } catch {
    /* okunamayan geçmiş boş sayılır */
  }
  return JSON.stringify([...ratings, rating].slice(-5));
}

type SideOf = { club: Club; result: MatchSideUpdate["result"]; updates: PlayerUpdate[] };

/** Maçın iki tarafı, herkes kendi kulübünde. */
function sidesOf({ home, away, result }: PlayedMatch, players: Map<string, DBPlayer>): SideOf[] {
  return [
    { club: home, result: result.homeUpdate.result },
    { club: away, result: result.awayUpdate.result },
  ].map((side) => ({
    ...side,
    updates: result.playerUpdates.filter((u) => players.get(u.playerId)?.clubId === side.club.id),
  }));
}

async function applyPlayerUpdates(
  exec: Exec,
  sides: SideOf[],
  players: Map<string, DBPlayer>,
  at: Date,
): Promise<Gain[]> {
  const gains: Gain[] = [];
  const rows = sides.flatMap((side) => {
    const onPitch = side.updates.map((u) => {
      const p = players.get(u.playerId)!;
      const out = u.injuredMinutes ?? 0;
      if (chance(matchGrowthChance(p, u.minutes, u.rating))) {
        gains.push({ player: p, attr: primaryAttr(p.role, p.position), up: true });
      }
      return {
        id: p.id,
        apps: 1,
        goals: u.goals,
        assists: u.assists,
        yellow: u.yellow,
        red: u.red,
        ratings: lastFive(p.lastRatings, u.rating),
        mood: moodAfter(p, u.rating, side.result),
        // Bedeli motor belirler: yüksek pres ve tempo kondisyondan yer.
        drain: u.fitnessDrain ?? 10,
        ban: banFor(p, u),
        injured: out > 0 ? new Date(at.getTime() + out * 60_000).toISOString() : null,
      };
    });
    const sulking = benched(side, players, new Set(side.updates.map((u) => u.playerId)));
    return [
      ...onPitch,
      ...sulking.map((id) => ({
        id,
        apps: 0,
        goals: 0,
        assists: 0,
        yellow: 0,
        red: 0,
        ratings: null,
        mood: -1,
        drain: 0,
        ban: 0,
        injured: null,
      })),
    ];
  });
  if (rows.length === 0) return gains;
  // Atılıp bir de sakatlanan oyuncu cezayı da borçludur: ceza hep yazılır,
  // durum sakatlığı gösterir.
  await exec.execute(sql`UPDATE players SET
      goals_season = players.goals_season + v.goals,
      assists_season = players.assists_season + v.assists,
      yellow_cards_season = players.yellow_cards_season + v.yellow,
      red_cards_season = players.red_cards_season + v.red,
      career_goals = players.career_goals + v.goals,
      career_assists = players.career_assists + v.assists,
      career_apps = players.career_apps + v.apps,
      last_ratings = COALESCE(v.ratings, players.last_ratings),
      morale = LEAST(5, GREATEST(1, players.morale + v.mood)),
      fitness = LEAST(players.fitness, GREATEST(35, players.fitness - v.drain)),
      suspension_matches_left = players.suspension_matches_left + v.ban,
      injury_until = COALESCE(v.injured, players.injury_until),
      status = (CASE
        WHEN v.injured IS NOT NULL THEN 'injured'
        WHEN v.ban > 0 THEN 'suspended'
        ELSE players.status::text END)::player_status
    FROM ${recordset(rows, {
      id: "uuid",
      apps: "int",
      goals: "int",
      assists: "int",
      yellow: "int",
      red: "int",
      ratings: "text",
      mood: "int",
      drain: "int",
      ban: "int",
      injured: "timestamptz",
    })}
    WHERE players.id = v.id`);
  await writeGains(exec, gains);
  return gains;
}

/** Sponsorun maç başı ödemesi ve varsa galibiyet primi. */
function sponsorPay(club: Club, won: boolean): MoneyEntry[] {
  if (!club.activeSponsorJson) return [];
  try {
    const deal = JSON.parse(club.activeSponsorJson) as Record<string, unknown>;
    const cents = (key: string) => {
      const n = Number(deal[key]);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const amountCents = cents("payPerMatchCents") + (won ? cents("bonusPerWinCents") : 0);
    if (amountCents === 0) return [];
    return [
      {
        clubId: club.id,
        kind: "sponsor",
        amountCents,
        note: won ? "Maç başı + galibiyet primi" : "Maç başı ödeme",
      },
    ];
  } catch {
    return [];
  }
}

/** Lig haftasına özgü olan: puan tablosu, hasılat, sponsor ve skor satırı. */
async function applyLeaguePoints(
  exec: Exec,
  leagueId: string,
  matches: PlayedMatch[],
  players: Map<string, DBPlayer>,
  at: Date,
): Promise<void> {
  const sides = matches.flatMap((m) => [
    { club: m.home, isHome: true, update: m.result.homeUpdate },
    { club: m.away, isHome: false, update: m.result.awayUpdate },
  ]);
  await exec.execute(sql`UPDATE clubs SET
      season_points = clubs.season_points + v.points,
      season_wins = clubs.season_wins + v.won,
      season_draws = clubs.season_draws + v.drawn,
      season_losses = clubs.season_losses + v.lost,
      season_goals_for = clubs.season_goals_for + v.scored,
      season_goals_against = clubs.season_goals_against + v.conceded
    FROM ${recordset(
      sides.map(({ club, update: u }) => ({
        id: club.id,
        points: u.points,
        won: u.result === "W" ? 1 : 0,
        drawn: u.result === "D" ? 1 : 0,
        lost: u.result === "L" ? 1 : 0,
        scored: u.goalsFor,
        conceded: u.goalsAgainst,
      })),
      { id: "uuid", points: "int", won: "int", drawn: "int", lost: "int", scored: "int", conceded: "int" },
    )}
    WHERE clubs.id = v.id`);
  await postEntries(
    exec,
    leagueId,
    sides.flatMap(({ club, isHome, update: u }) => [
      {
        clubId: club.id,
        kind: "match_income" as const,
        amountCents: matchIncomeCents(u.result, isHome, club.prestige),
        note: u.result === "W" ? "Galibiyet hasılatı" : "Maç hasılatı",
      },
      ...sponsorPay(club, u.result === "W"),
    ]),
  );
  await exec.insert(feedEvents).values(
    matches.map(({ home, away, result }) => {
      const goals = result.events
        .filter((e) => e.type === "goal" && e.scorerId)
        .map((e) => `${players.get(e.scorerId!)?.name ?? "?"} ${e.minute}'`);
      return {
        leagueId,
        clubId: home.id,
        eventType: "match" as const,
        text:
          `${home.name} ${result.homeScore} - ${result.awayScore} ${away.name}` +
          (goals.length > 0 ? ` — ${goals.join(", ")}` : ""),
        createdAt: at,
      };
    }),
  );
}

/**
 * Kapılmış maçların bütün sonuçlarını yazar. `competition` kupa ise puan ve
 * hasılat yazılmaz, oyunculara olan aynıdır.
 */
export async function applyMatches(
  exec: Exec,
  input: {
    leagueId: string;
    at: Date;
    competition: "league" | "cup";
    matches: PlayedMatch[];
    players: Map<string, DBPlayer>;
  },
): Promise<void> {
  const { leagueId, at, matches, players } = input;
  if (matches.length === 0) return;
  if (input.competition === "league") {
    await applyLeaguePoints(exec, leagueId, matches, players, at);
  }
  await serveSuspensions(exec, matches.flatMap((m) => [m.home.id, m.away.id]));
  const sides = matches.flatMap((m) => sidesOf(m, players));
  const gains = await applyPlayerUpdates(exec, sides, players, at);
  const managed = new Set(sides.filter((s) => s.club.ownerUserId).map((s) => s.club.id));
  const lines = growthLines("match", gains).filter((l) => managed.has(l.clubId));
  if (lines.length > 0) {
    await exec.insert(feedEvents).values(
      lines.map((l) => ({ leagueId, ...l, eventType: "morale" as const, createdAt: at })),
    );
  }
}

/**
 * Oynanmamış maçları kapar: yalnız burada kapılanlar bu koşunundur. Ligin
 * kulüpleri aynı anda, kimlik sırasıyla kilitlenir; o sırada kapanmak isteyen
 * bir transfer kilitlenip düşmez, sırasını bekler.
 */
export async function claimMatches(
  exec: Exec,
  leagueId: string,
  table: "fixtures" | "cup_fixtures",
  rows: Array<Record<string, unknown> & { id: string }>,
  shape: Record<string, string>,
  at: Date,
): Promise<Set<string>> {
  if (rows.length === 0) return new Set();
  const name = sql.identifier(table);
  const sets = Object.keys(shape).map(
    (column) => sql`${sql.identifier(column)} = v.${sql.identifier(column)}`,
  );
  const won = await execRows<{ id: string }>(
    exec,
    sql`WITH turn AS MATERIALIZED (
        SELECT id FROM clubs WHERE league_id = ${leagueId}::uuid ORDER BY id FOR UPDATE
      )
      UPDATE ${name} SET status = 'finished', played_at = ${at.toISOString()}::timestamptz, ${sql.join(sets, sql`, `)}
      FROM ${recordset(rows, { id: "uuid", ...shape })}
      WHERE ${name}.id = v.id AND ${name}.status = 'scheduled' AND (SELECT count(*) FROM turn) > 0
      RETURNING ${name}.id`,
  );
  return new Set(won.map((r) => r.id));
}
