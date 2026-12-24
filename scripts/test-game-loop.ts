/**
 * Oyun günü: gün bir kez oynanır, geride kalan lig toparlanır, elle oynatma iki
 * kez basılınca iki hafta gitmez.
 *
 * Kullanım: npm run test:loop
 */
// İlk sırada kalmalı: .env.local, veritabanı modülünden önce okunur.
import "./load-env";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "../lib/db";
import { advanceLeague, playNextWeek } from "../lib/jobs/game-loop";
import { lockLeague, unlockLeague } from "../lib/jobs/tick";
import { cupFixtures, fixtures, leagues, newspapers, players } from "../lib/schema";
import { assertLocalDatabase } from "./guard-remote-db";

let bad = 0;
const ok = (pass: boolean, text: string) => {
  console.log(`  ${pass ? "✓" : "✗"} ${text}`);
  if (!pass) bad++;
};
const DAY = 24 * 3600 * 1000;

async function main() {
  assertLocalDatabase("test-game-loop");
  const [league] = await db.select().from(leagues).limit(1);
  if (!league) throw new Error("önce seed çalıştır");
  const leagueId = league.id;
  const played = async () =>
    db
      .select({ week: fixtures.weekNumber, at: fixtures.playedAt })
      .from(fixtures)
      .where(and(eq(fixtures.leagueId, leagueId), eq(fixtures.status, "finished"), ne(fixtures.division, 0)));
  const nextAt = async () =>
    (
      await db
        .select({ at: fixtures.scheduledAt, week: fixtures.weekNumber })
        .from(fixtures)
        .where(and(eq(fixtures.leagueId, leagueId), eq(fixtures.status, "scheduled")))
        .orderBy(fixtures.weekNumber)
        .limit(1)
    )[0];

  console.log("\n=== Günü gelen hafta ===");
  const first = await nextAt();
  const later = new Date(first.at.getTime() + 3600 * 1000);
  const before = (await played()).length;
  const day = await advanceLeague(leagueId, { now: later });
  ok(day?.days.length === 1 && day.days[0].simulated === 18, `bir hafta oynandı (${day?.days[0]?.simulated} maç)`);
  ok((await played()).length === before + 18, "her maç bir kez yazıldı");
  ok(day?.days[0].newspaper === 1, "gazete aynı gün çıktı");
  const again = await advanceLeague(leagueId, { now: new Date(later.getTime() + 60_000) });
  ok(again?.days[0]?.weekNumber === null && (await played()).length === before + 18, "ikinci çağrı maç oynatmadı");
  ok(again?.days[0]?.trained?.promoted === 0, "ikinci çağrı antrenmanı yinelemedi");

  console.log("\n=== Kilit ===");
  const stamp = await lockLeague(leagueId);
  ok((await advanceLeague(leagueId, { now: later })) === null, "lig meşgulken gün başlamaz");
  const refused = await playNextWeek(leagueId);
  ok(!refused.ok, "lig meşgulken elle de oynatılmaz");
  if (stamp) await unlockLeague(leagueId, stamp);

  console.log("\n=== On gün geride kalan lig ===");
  const at = (await played()).length;
  const late = new Date(later.getTime() + 10 * DAY);
  const caught = await advanceLeague(leagueId, { now: late });
  ok(caught?.days.length === 1, `on hafta birden oynanmadı (${caught?.days.length} hafta)`);
  ok((await played()).length === at + 18, "yalnız sıradaki hafta oynandı");
  const following = await nextAt();
  ok(following.at > late && following.at.getTime() - late.getTime() < 2 * DAY, "sonraki hafta ertesi güne kuruldu");

  console.log("\n=== Elle oynatma ===");
  const w = following.week;
  const [hurt] = await db.select().from(players).where(eq(players.leagueId, leagueId)).limit(1);
  await db
    .update(players)
    .set({ status: "injured", injuryUntil: new Date(following.at.getTime() + 3 * DAY) })
    .where(eq(players.id, hurt.id));
  const one = await playNextWeek(leagueId, w);
  ok(one.ok && one.day.simulated === 18, `${w}. hafta oynandı`);
  const twice = await playNextWeek(leagueId, w);
  ok(!twice.ok, `aynı düğmeye ikinci basış reddedildi${twice.ok ? "" : ` (${twice.error})`}`);
  for (let i = 0; i < 4; i++) await playNextWeek(leagueId);
  const [healed] = await db.select().from(players).where(eq(players.id, hurt.id));
  ok(!healed || healed.status !== "injured" || healed.injuryUntil?.getTime() !== hurt.injuryUntil?.getTime(), "elle oynanan günler sakatlıktan düşer");

  console.log("\n=== Kupa arşivi ===");
  for (let i = 0; i < 3; i++) await playNextWeek(leagueId);
  const ties = await db.select().from(cupFixtures).where(and(eq(cupFixtures.leagueId, leagueId), eq(cupFixtures.status, "finished")));
  const filed = await db.select().from(fixtures).where(and(eq(fixtures.leagueId, leagueId), eq(fixtures.division, 0)));
  ok(ties.length > 0 && filed.length === ties.length, `oynanan her kupa maçı izlenebilir (${filed.length}/${ties.length})`);
  const [dup] = await db
    .select({ n: sql<number>`count(*) - count(distinct (${newspapers.seasonNumber}, ${newspapers.weekNumber}))` })
    .from(newspapers)
    .where(eq(newspapers.leagueId, leagueId));
  ok(Number(dup.n) === 0, "her haftanın tek gazetesi var");

  console.log(bad === 0 ? "\n✅ OYUN GÜNÜ DOĞRU" : `\n✗ ${bad} HATA`);
  process.exit(bad === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
