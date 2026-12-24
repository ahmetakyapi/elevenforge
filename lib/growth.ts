/**
 * Gelişimin veritabanına yazımı. Antrenman, maç deneyimi ve dostluk maçı buradan
 * geçer: üçünde de çalışılan özellik yükselir, güçle birlikte fiyat da değişir.
 * Dostluk maçı yalnız gücü yazarken oyuncu kâğıtta büyüyor, sahada aynı
 * kalıyordu.
 */
import { sql } from "drizzle-orm";
import { TRAINABLE, type TrainableAttr } from "@/lib/attributes";
import { recordset, type Exec } from "@/lib/db-batch";
import { marketValueCents } from "@/lib/economy";
import type { DBPlayer } from "@/lib/schema";

export type Gain = {
  player: Pick<DBPlayer, "id" | "clubId" | "name" | "age" | "position" | "overall" | "potential">;
  attr: TrainableAttr;
  /** Güç de bir puan artıyor mu? */
  up: boolean;
};

export async function writeGains(exec: Exec, gains: Gain[]): Promise<void> {
  if (gains.length === 0) return;
  const rows = gains.map(({ player: p, attr, up }) => {
    const overall = Math.min(99, p.overall + (up ? 1 : 0));
    return {
      id: p.id,
      up: up ? 1 : 0,
      value: marketValueCents(overall, Math.max(p.potential, overall), p.age, p.position),
      ...Object.fromEntries(TRAINABLE.map((k) => [k, k === attr ? 1 : 0])),
    };
  });
  const attributes = sql.join(
    TRAINABLE.map((k) => {
      const name = sql.identifier(k);
      return sql`${name} = LEAST(99, players.${name} + v.${name})`;
    }),
    sql`, `,
  );
  await exec.execute(sql`UPDATE players SET ${attributes},
      overall = LEAST(99, players.overall + v.up),
      potential = GREATEST(players.potential, LEAST(99, players.overall + v.up)),
      market_value_cents = CASE WHEN v.up > 0 THEN v.value ELSE players.market_value_cents END
    FROM ${recordset(rows, {
      id: "uuid",
      up: "int",
      value: "bigint",
      ...Object.fromEntries(TRAINABLE.map((k) => [k, "int"])),
    })}
    WHERE players.id = v.id`);
}

/**
 * Menajere "neden gelişti"yi söyleyen akış satırlarının başlangıcı. Kulübün
 * kendi ekranları okur, lig akışı bunları göstermez.
 */
export const GROWTH_SOURCE = { training: "Antrenman", match: "Maç deneyimi" } as const;

/** Gücü artanları kulüp kulüp tek satırda anlatır: "Antrenman: Taylan Aydın 67 oldu." */
export function growthLines(
  source: keyof typeof GROWTH_SOURCE,
  gains: Gain[],
): Array<{ clubId: string; text: string }> {
  const byClub = new Map<string, string[]>();
  for (const { player: p, up } of gains) {
    if (!up || !p.clubId) continue;
    const line = `${p.name} ${Math.min(99, p.overall + 1)}`;
    byClub.set(p.clubId, [...(byClub.get(p.clubId) ?? []), line]);
  }
  return [...byClub].map(([clubId, names]) => ({
    clubId,
    text: `${GROWTH_SOURCE[source]}: ${names.join(", ")} oldu.`,
  }));
}
