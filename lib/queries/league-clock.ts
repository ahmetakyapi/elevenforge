/** Ligde sıradaki işin saati: maç, biten açık artırma, dönen kaşif. */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { execRows } from "@/lib/db-batch";

export async function leagueClock(
  leagueId: string,
): Promise<{ matchAt: Date | null; nextAt: Date | null }> {
  const [row] = await execRows<{ match_at: string | Date | null; other_at: string | Date | null }>(
    db,
    sql`SELECT
      (SELECT MIN(f.scheduled_at) FROM fixtures f JOIN leagues l ON l.id = f.league_id
        WHERE f.league_id = ${leagueId}::uuid AND f.season_number = l.season_number AND f.status = 'scheduled') AS match_at,
      LEAST(
        (SELECT MIN(l.bids_close_at) FROM transfer_listings l WHERE l.league_id = ${leagueId}::uuid AND l.status = 'active'
          AND EXISTS (SELECT 1 FROM transfer_bids b WHERE b.listing_id = l.id AND b.status = 'active')),
        (SELECT MIN(returns_at) FROM scouts WHERE league_id = ${leagueId}::uuid AND status = 'active')
      ) AS other_at`,
  );
  const date = (v: string | Date | null | undefined) => (v ? new Date(v) : null);
  const [matchAt, otherAt] = [date(row?.match_at), date(row?.other_at)];
  const soonest = [matchAt, otherAt].flatMap((d) => (d ? [d.getTime()] : []));
  return { matchAt, nextAt: soonest.length > 0 ? new Date(Math.min(...soonest)) : null };
}
