/**
 * Keep every stored market value on the current curve.
 *
 * `players.market_value_cents` is written when a player is created, trains or
 * ages. Whenever the curve in lib/economy.ts changes, rows nobody has touched
 * since keep last month's price, so a keeper who trained yesterday and one who
 * did not were quoted on two different scales. This compares each row with the
 * curve and rewrites only the ones that differ: the first run after a change
 * moves the league over, every later run finds nothing to do.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { marketValueCents } from "@/lib/economy";
import { players } from "@/lib/schema";

const CHUNK = 200;

export async function repriceDriftedPlayers(leagueId: string): Promise<number> {
  const rows = await db
    .select({
      id: players.id,
      overall: players.overall,
      potential: players.potential,
      age: players.age,
      position: players.position,
      value: players.marketValueCents,
    })
    .from(players)
    .where(eq(players.leagueId, leagueId));

  const drifted = rows
    .map((p) => ({
      id: p.id,
      from: Number(p.value),
      to: marketValueCents(p.overall, p.potential, p.age, p.position),
    }))
    .filter((p) => p.from !== p.to);

  for (let i = 0; i < drifted.length; i += CHUNK) {
    const chunk = drifted.slice(i, i + CHUNK);
    await db
      .update(players)
      .set({
        marketValueCents: sql`CASE ${sql.join(
          chunk.map(
            (p) => sql`WHEN ${players.id} = ${p.id} THEN ${p.to}::bigint`,
          ),
          sql` `,
        )} ELSE ${players.marketValueCents} END`,
      })
      .where(
        inArray(
          players.id,
          chunk.map((p) => p.id),
        ),
      );
  }
  return drifted.length;
}
