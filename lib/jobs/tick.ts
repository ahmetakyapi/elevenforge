/**
 * Bir işin hangi oyun günü için çalıştığı.
 *
 * Lig takvimi gerçek saatle birebir gitmez: zamanlayıcı günde bir de gelir,
 * saatte bir de; elle ilerleyen lig bir akşamda beş hafta oynar. "Son 20 saatte
 * çalıştım mı" diye soran günlük iş, elle oynanan ikinci haftada oyuncuyu
 * dinlendirmiyor, geç gelen görevde de günü atlıyordu. Bunun yerine her iş
 * "bu gün için çalıştım mı" diye sorar:
 *
 *   due  günün kendisi; işin işareti bundan eskiyse gün henüz işlenmemiştir
 *   at   yazılacak saat: maçın oynandığı, sakatlığın sayıldığı an
 *
 * Gün verilmeden çağrılan iş (tek tek uçlar, betikler) eski kurala döner:
 * aynı iş 20 saat içinde ikinci kez çalışmaz.
 */
import { and, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/schema";

export type Tick = { due: Date; at: Date };

const COOLDOWN_MS = 20 * 3600 * 1000;

/** İşin yazacağı saat ve "bundan eski işaret işlenmemiş sayılır" sınırı. */
export function tickWindow(tick?: Tick): { at: Date; before: Date } {
  if (tick) return { at: tick.at, before: tick.due };
  const at = new Date();
  return { at, before: new Date(at.getTime() - COOLDOWN_MS) };
}

/**
 * İşareti yalnız eskiyse ilerletir ve ilerletenin çağrı olup olmadığını söyler.
 * Tek ifade: aynı anda gelen iki çağrıdan yalnız biri kazanır.
 */
export async function claimTick(key: string, tick?: Tick): Promise<boolean> {
  const { at, before } = tickWindow(tick);
  const claimed = await db
    .insert(jobRuns)
    .values({ key, ranAt: at })
    .onConflictDoUpdate({
      target: jobRuns.key,
      set: { ranAt: at },
      setWhere: sql`${jobRuns.ranAt} < ${before}`,
    })
    .returning();
  return claimed.length > 0;
}

/** Bir ligin aynı anda tek elden ilerlemesi için kilit. */
const lockKey = (leagueId: string) => `league:${leagueId}`;

/** Kilidi tutan süreç ölürse bu süre sonunda başkası alabilir. */
const LOCK_TTL_MS = 6 * 60 * 1000;

/**
 * Lig kilidini almayı dener. Dönen damga kilidi bırakırken gösterilir; süresi
 * dolup başkasına geçmiş bir kilidi eski sahibi bırakamaz.
 */
export async function lockLeague(leagueId: string): Promise<Date | null> {
  const stamp = new Date();
  const free = new Date(stamp.getTime() - LOCK_TTL_MS);
  const got = await db
    .insert(jobRuns)
    .values({ key: lockKey(leagueId), ranAt: stamp })
    .onConflictDoUpdate({
      target: jobRuns.key,
      set: { ranAt: stamp },
      setWhere: sql`${jobRuns.ranAt} < ${free}`,
    })
    .returning();
  return got.length > 0 ? stamp : null;
}

export async function unlockLeague(leagueId: string, stamp: Date): Promise<void> {
  await db
    .delete(jobRuns)
    .where(and(inArray(jobRuns.key, [lockKey(leagueId)]), sql`${jobRuns.ranAt} = ${stamp}`));
}
