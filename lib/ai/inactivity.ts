/**
 * Bir süredir girmeyen menajerin kulübü.
 *
 * On on iki kişilik ligde bir kişi mutlaka ara verir. Kulübü donarsa sakatı
 * sahaya çıkar, rakiplerine bedava puan dağıtır ve bütün tablo bozulur. Bu yüzden
 * beş gün girmeyenin yerine yardımcı antrenör geçer.
 *
 * Yardımcı yalnız takımı sahaya çıkarır (lib/ai/manager.ts): oyuncu satmaz,
 * para harcamaz, taktiği değiştirmez. Menajer döndüğü an her şeyi bıraktığı
 * gibi bulur.
 */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { execRows } from "@/lib/db-batch";

/** Yardımcı antrenör devreye girmeden geçen gün. */
const INACTIVITY_DAYS = 5;

export async function syncInactiveManagers(
  opts: { leagueId?: string } = {},
): Promise<{ takenOver: number }> {
  // Hiç girmemiş hesapta süre kayıttan sayılır: yeni kurulan kulüp, sahibi
  // oyunu açamadan elinden alınmaz.
  const cutoff = new Date(Date.now() - INACTIVITY_DAYS * 24 * 3600 * 1000).toISOString();
  const inLeague = opts.leagueId ? sql`AND clubs.league_id = ${opts.leagueId}::uuid` : sql``;
  const [row] = await execRows<{ n: number }>(
    db,
    sql`WITH away AS (
      UPDATE clubs SET ai_managed = true
      FROM users
      WHERE users.id = clubs.owner_user_id AND NOT clubs.ai_managed AND NOT clubs.is_bot ${inLeague}
        AND COALESCE(users.last_login_at, users.created_at) < ${cutoff}::timestamptz
      RETURNING clubs.id, clubs.league_id, clubs.name
    ),
    told AS (
      INSERT INTO feed_events (league_id, club_id, event_type, text)
      SELECT league_id, id, 'morale',
        name || ' menajeri bir süredir yok. O dönene kadar takımı yardımcı antrenör sahaya çıkarıyor.'
      FROM away
    )
    SELECT count(*)::int AS n FROM away`,
  );
  return { takenOver: Number(row?.n ?? 0) };
}
