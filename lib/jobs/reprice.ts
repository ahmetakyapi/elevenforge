/**
 * Yazılı her piyasa değerini güncel eğriye oturtur.
 *
 * `players.market_value_cents` oyuncu yaratılırken, gelişirken ya da yaşlanırken
 * yazılır. lib/economy.ts içindeki eğri değişince o günden beri dokunulmamış
 * satırlar eski ölçekte kalır, aynı iki kaleci iki ayrı fiyattan görünürdü.
 * Burada her satır eğriyle karşılaştırılır, yalnız farklı olanlar yazılır:
 * değişiklikten sonraki ilk çalışma ligi taşır, sonrakiler iş bulamaz.
 */
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { updateRows, type Exec } from "@/lib/db-batch";
import { marketValueCents } from "@/lib/economy";
import { players } from "@/lib/schema";

export async function repriceDriftedPlayers(leagueId: string, exec: Exec = db): Promise<number> {
  const rows = await exec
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
  const drifted = rows.flatMap((p) => {
    const value = marketValueCents(p.overall, p.potential, p.age, p.position);
    return Number(p.value) === value ? [] : [{ id: p.id, marketValueCents: value }];
  });
  return updateRows(exec, players, drifted, ["marketValueCents"]);
}
