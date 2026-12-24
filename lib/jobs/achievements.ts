/**
 * Kupa dolabı: sezon sonunda ve kupa finalinde verilen rozetler.
 *
 * Aynı rozet aynı sezonda ikinci kez yazılmaz; denetim yazan ifadenin içinde,
 * bu yüzden yeniden çalışan sezon sonu dolabı şişirmez.
 */
import { sql } from "drizzle-orm";
import { recordset, type Exec } from "@/lib/db-batch";
import type { Club } from "@/lib/schema";

export type AchievementCode =
  | "champion"
  | "cup-winner"
  | "double"
  | "first-promotion"
  | "perfect-season"
  | "top-scorer-team";

export type AchievementMeta = {
  label: string;
  emoji: string;
  tint: string;
};

export const ACHIEVEMENT_META: Record<AchievementCode, AchievementMeta> = {
  champion: { label: "Şampiyon", emoji: "🏆", tint: "var(--gold)" },
  "cup-winner": { label: "Kupa Şampiyonu", emoji: "🥇", tint: "var(--accent)" },
  double: { label: "Çiftli (Lig + Kupa)", emoji: "🎖", tint: "var(--gold)" },
  "first-promotion": { label: "İlk Çıkış", emoji: "🚀", tint: "var(--emerald)" },
  "perfect-season": { label: "Yenilmez Sezon", emoji: "💎", tint: "var(--indigo)" },
  "top-scorer-team": { label: "En Çok Gol Atan Takım", emoji: "🎯", tint: "var(--accent)" },
};

export type Award = { clubId: string; code: AchievementCode };

export async function awardAchievements(
  exec: Exec,
  input: { leagueId: string; season: number; awards: Award[] },
): Promise<void> {
  if (input.awards.length === 0) return;
  await exec.execute(sql`INSERT INTO achievements (league_id, club_id, code, payload_json)
    SELECT ${input.leagueId}::uuid, v.club_id, v.code, ${JSON.stringify({ season: input.season })}::text
    FROM ${recordset(
      input.awards.map((a) => ({ club_id: a.clubId, code: a.code })),
      { club_id: "uuid", code: "text" },
    )}
    WHERE NOT EXISTS (
      SELECT 1 FROM achievements a
      WHERE a.club_id = v.club_id AND a.code = v.code
        AND (a.payload_json::jsonb ->> 'season')::int = ${input.season}::int
    )`);
}

/**
 * Biten sezonun rozetleri. `topFlight` Süper Lig'in son sırasıyla kulüpleri:
 * alt ligin birincisi "Şampiyon" değildir, onun ödülü yükselmektir.
 */
export function seasonAwards(input: {
  topFlight: Club[];
  allClubs: Club[];
  promoted: string[];
  cupWinnerId: string | null;
  /** Daha önce yükselmiş kulüpler: "ilk çıkış" bir kez verilir. */
  promotedBefore: Set<string>;
}): Award[] {
  const awards: Award[] = [];
  const champion = input.topFlight[0];
  if (champion) {
    awards.push({ clubId: champion.id, code: "champion" });
    if (champion.id === input.cupWinnerId) awards.push({ clubId: champion.id, code: "double" });
  }
  for (const c of input.allClubs) {
    if (c.seasonLosses === 0 && c.seasonWins + c.seasonDraws > 0) {
      awards.push({ clubId: c.id, code: "perfect-season" });
    }
  }
  const sharpest = Math.max(0, ...input.topFlight.map((c) => c.seasonGoalsFor));
  const top = input.topFlight.find((c) => c.seasonGoalsFor === sharpest);
  if (top && sharpest > 0) awards.push({ clubId: top.id, code: "top-scorer-team" });
  for (const id of input.promoted) {
    if (!input.promotedBefore.has(id)) awards.push({ clubId: id, code: "first-promotion" });
  }
  return awards;
}
