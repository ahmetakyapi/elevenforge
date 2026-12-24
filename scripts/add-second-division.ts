/**
 * Give an existing league its 1. Lig.
 *
 * The second division was added to `createStarterLeague`, so every league made
 * since has both tiers. Leagues created before that are stuck with a single
 * flat division — which quietly disables a whole set of features that are
 * already written and shipped:
 *
 *   - Promotion and relegation. `promotionPlan` moves nobody when
 *     the second tier holds fewer than three clubs, so the bottom of the table
 *     plays for nothing.
 *   - The board goal "Küme düşmemek", which is unfailable with nowhere to fall.
 *   - Half the transfer market: 1. Lig squads are where a mid-table Süper Lig
 *     club can actually afford to shop.
 *
 * ONLY LEAGUES THAT HAVE NOT KICKED OFF (weekNumber 0) are touched. A second
 * division needs its own full double round-robin — 34 rounds for 18 clubs —
 * and a league seven weeks into a fifteen-week season has nowhere to put them.
 * Those leagues pick the tier up at the next season roll instead, when a fresh
 * fixture list is drawn for everybody.
 *
 * Run:  npx tsx scripts/add-second-division.ts            (dry run)
 *       npx tsx scripts/add-second-division.ts --apply
 */
import "./load-env";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "../lib/db";
import { clubs, fixtures, leagues, players } from "../lib/schema";
import { SQUAD_PACKS_D2 } from "../lib/squad-packs";
import { seasonBudgetCents } from "../lib/economy";
import { seasonFixtures } from "../lib/calendar";
import { packPlayerRows, tierFor } from "../lib/league-setup";
import { hashId, makeRng } from "../lib/rng";
import { goalFor } from "../lib/season-rules";
import { assertLocalDatabase } from "./guard-remote-db";

const APPLY = process.argv.includes("--apply");

async function main() {
  const all = await db
    .select({
      id: leagues.id,
      name: leagues.name,
      code: leagues.inviteCode,
      week: leagues.weekNumber,
      season: leagues.seasonNumber,
      matchTime: leagues.matchTime,
      timeZone: leagues.timeZone,
    })
    .from(leagues)
    .orderBy(asc(leagues.createdAt));

  const candidates: typeof all = [];
  const deferred: typeof all = [];

  for (const l of all) {
    const [c] = await db
      .select({ d2: sql<number>`count(*) filter (where ${clubs.division} = 2)::int` })
      .from(clubs)
      .where(eq(clubs.leagueId, l.id));
    if (c.d2 > 0) continue;
    (l.week === 0 ? candidates : deferred).push(l);
  }

  for (const l of deferred) {
    console.log(
      `↷ ${l.name} [${l.code}] — sezon ${l.season} hafta ${l.week}, başlamış. ` +
        `1. Lig sezon sonunda eklenecek.`,
    );
  }
  if (candidates.length === 0) {
    console.log("Eklenecek lig yok.");
    return;
  }
  for (const l of candidates) {
    console.log(`+ ${l.name} [${l.code}] — ${SQUAD_PACKS_D2.length} kulüplük 1. Lig eklenecek.`);
  }

  if (!APPLY) {
    console.log("\n(kuru çalışma — eklemek için --apply ekleyin)");
    return;
  }
  assertLocalDatabase("add-second-division --apply");

  for (const l of candidates) {
    const newClubs = await db
      .insert(clubs)
      .values(
        SQUAD_PACKS_D2.map(({ club }, i, all) => {
          const { prestige } = tierFor(i, 2);
          return {
            leagueId: l.id,
            division: 2,
            isBot: true,
            aiManaged: true,
            name: club.name,
            shortName: club.short,
            city: club.city,
            color: club.color,
            color2: club.color2,
            balanceCents: seasonBudgetCents(prestige, 2),
            prestige,
            boardSeasonGoal: goalFor({ prestige, division: 2 }, all.map((_, j) => tierFor(j, 2).prestige)),
          };
        }),
      )
      .returning();
    const newPlayers = newClubs.flatMap((club, i) =>
      packPlayerRows(l.id, club.id, SQUAD_PACKS_D2[i], makeRng(hashId(club.id))),
    );
    await db.insert(players).values(newPlayers);
    // Üst ligle aynı günlerde oynanır: iki küme tek takvimi paylaşır.
    const rows = seasonFixtures({
      league: l,
      seasonNumber: l.season,
      clubs: newClubs,
      from: new Date(),
      firstDay: 0,
    });
    await db.insert(fixtures).values(rows);

    console.log(
      `  ✓ ${l.name}: ${newClubs.length} kulüp, ${newPlayers.length} oyuncu, ${rows.length} fikstür eklendi.`,
    );
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
