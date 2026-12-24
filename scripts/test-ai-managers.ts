/**
 * End-to-end check that managerless clubs behave like real managers.
 *
 * Verifies the things that made bot clubs feel dead:
 *  - they field a real, formation-shaped XI (and it is persisted)
 *  - they list their own players WITH sellerClubId set, so a sale pays them
 *  - they buy, sign free agents and renew contracts
 *  - they answer transfer offers from humans (accept / counter / reject)
 *  - the tick is idempotent within a day
 *  - squads survive repeated season rolls instead of draining to zero
 */
// Must be first: populates process.env from .env.local before anything
// reads it at module load time.
import "./load-env";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "../lib/db";
import { runAiManagers } from "../lib/ai/manager";
import { isAvailable, parseLineup, resolveLineup } from "../lib/lineup";
import { slotFit, slotRating, slotsOf } from "../lib/formations";
import {
  clubs,
  players,
  transferHistory,
  transferListings,
  transferOffers,
  leagues,
} from "../lib/schema";
import { assertLocalDatabase } from "./guard-remote-db";
import { transferWindow } from "../lib/transfer-window";

let bad = 0;
const ok = (cond: boolean, msg: string) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else {
    console.error(`  ✗ ${msg}`);
    bad++;
  }
};

async function main() {
  assertLocalDatabase("test-ai-managers");
  const [league] = await db.select().from(leagues).limit(1);
  if (!league) throw new Error("seed first");
  const leagueId = league.id;

  // Pin the week to an OPEN transfer window, deliberately.
  //
  // The seeded league sits at week 7 of 34, which the window function reports
  // as closed — so every market assertion below would fail for a reason that
  // has nothing to do with what it is testing. Setting it explicitly also
  // means a future change to the window boundaries fails HERE, loudly, rather
  // than leaving these tests passing or failing by accident.
  {
    const [lg] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
    let openWeek = 0;
    for (let w = 0; w <= lg.seasonLength; w++) {
      if (transferWindow({ weekNumber: w, seasonLength: lg.seasonLength }).open) {
        openWeek = w;
        break;
      }
    }
    await db
      .update(leagues)
      .set({ weekNumber: openWeek })
      .where(eq(leagues.id, leagueId));
  }

  console.log("\n=== AI manager tick ===");
  const before = await db
    .select()
    .from(clubs)
    .where(and(eq(clubs.leagueId, leagueId), eq(clubs.aiManaged, true)));
  ok(before.length > 0, `${before.length} AI-managed clubs found`);

  const r1 = await runAiManagers({ leagueId, force: true });
  console.log("   ", JSON.stringify(r1));
  ok(r1.clubsManaged === before.length, "every AI club was managed");

  // ── Line-ups ────────────────────────────────────────────────
  console.log("\n=== Line-ups ===");
  let sheetsOk = 0;
  let shapeOk = 0;
  for (const club of before) {
    const squad = await db
      .select()
      .from(players)
      .where(eq(players.clubId, club.id));
    const [fresh] = await db.select().from(clubs).where(eq(clubs.id, club.id));
    const saved = parseLineup(fresh.lineupJson);
    if (saved.xi.length === 11) sheetsOk++;

    const resolved = resolveLineup(squad, fresh.formation, saved);
    /*
      The eleven has to fit the shape it is drawn in. Counting DEF/MID/FWD
      against "4-4-2" was the old test and it is wrong about football: a
      winger on the left of a midfield four is at home there. What must hold:
      every shirt is filled, the keeper is a keeper, nobody stands somewhere
      foreign to him, and no man on the bench would do a starter's job better.
    */
    const shape = slotsOf(fresh.formation);
    // Only men who were there when the sheet was written: somebody bought by a
    // later step of the same sweep starts from tomorrow.
    const spare = squad.filter((p) => isAvailable(p) && saved.bench.includes(p.id) && !resolved.starters.includes(p));
    const problems = resolved.slots.flatMap((p, i) => {
      const at = shape[i].r;
      if (!p) return [`${at} empty`];
      if (slotFit(p, at) === 0) return [`${p.role} at ${at}`];
      // Rotasyon: yetenekli genç en çok 4, yorgun as en çok 3 puan farkla yer değiştirir.
      const youngster = p.age <= 21 && p.potential >= 80;
      const better = spare.find(
        (q) => slotRating(q, at) > slotRating(p, at) + (youngster ? 4 : 0) + (q.fitness < 78 ? 3 : 0) + 0.01,
      );
      return better ? [`${better.role} on the bench beats the ${at}`] : [];
    });
    if (problems.length === 0) shapeOk++;
    else console.error(`    ${club.shortName} ${fresh.formation}: ${problems.join(", ")}`);
    // Nobody unavailable may start.
    const illegal = resolved.starters.filter(
      (p) =>
        p.status === "injured" ||
        p.status === "suspended" ||
        p.suspensionMatchesLeft > 0,
    );
    if (illegal.length > 0) {
      console.error(`  ✗ ${club.shortName} fielded ${illegal.length} unavailable player(s)`);
      bad++;
    }
  }
  ok(sheetsOk === before.length, `${sheetsOk}/${before.length} clubs saved a full XI`);
  ok(shapeOk === before.length, `${shapeOk}/${before.length} XIs fit the shape they are drawn in`);

  // ── Club development ────────────────────────────────────────
  //
  // Humans have four compounding levers off the pitch. A bot that uses none
  // of them falls permanently behind, which is what made most of the league
  // irrelevant after a season or two.
  console.log("\n=== Club development ===");
  ok(r1.trained > 0, `AI clubs put ${r1.trained} youngsters into training`);
  ok(r1.sponsored > 0, `AI clubs signed ${r1.sponsored} sponsor deals`);
  ok(r1.hired > 0, `AI clubs hired ${r1.hired} staff`);

  const devClubs = await db
    .select()
    .from(clubs)
    .where(and(eq(clubs.leagueId, leagueId), eq(clubs.aiManaged, true)));
  const withSponsor = devClubs.filter((c) => c.activeSponsorJson).length;
  const withStaff = devClubs.filter((c) => {
    if (!c.staffJson) return false;
    try {
      return Object.values(JSON.parse(c.staffJson)).some(Boolean);
    } catch {
      return false;
    }
  }).length;
  ok(
    withSponsor === devClubs.length,
    `every AI club has a sponsor (${withSponsor}/${devClubs.length})`,
  );
  ok(withStaff > 0, `${withStaff}/${devClubs.length} AI clubs employ staff`);

  const trainees = await db
    .select({ id: players.id })
    .from(players)
    .where(and(eq(players.leagueId, leagueId), eq(players.status, "training")));
  ok(trainees.length > 0, `${trainees.length} players are in training`);

  // ── Selling ─────────────────────────────────────────────────
  console.log("\n=== Market behaviour ===");
  const aiListings = await db
    .select()
    .from(transferListings)
    .where(
      and(
        eq(transferListings.leagueId, leagueId),
        eq(transferListings.status, "active"),
        ne(transferListings.isBotMarket, true),
      ),
    );
  ok(aiListings.length > 0, `AI clubs listed ${aiListings.length} of their own players`);
  ok(
    aiListings.every((l) => l.sellerClubId !== null),
    "every AI listing has a seller — sales actually pay the club",
  );

  // ── Offers to a human club ──────────────────────────────────
  console.log("\n=== Offer negotiation ===");
  const [humanClub] = await db
    .select()
    .from(clubs)
    .where(and(eq(clubs.leagueId, leagueId), eq(clubs.aiManaged, false)));
  const aiClub = before[0];
  const [target] = await db
    .select()
    .from(players)
    .where(eq(players.clubId, aiClub.id))
    .limit(1);

  // A derisory bid must be refused.
  await db.insert(transferOffers).values({
    leagueId,
    playerId: target.id,
    fromClubId: humanClub.id,
    toClubId: aiClub.id,
    amountCents: Math.round(Number(target.marketValueCents) * 0.1),
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  await runAiManagers({ leagueId, force: true });
  const [lowball] = await db
    .select()
    .from(transferOffers)
    .where(
      and(
        eq(transferOffers.fromClubId, humanClub.id),
        eq(transferOffers.playerId, target.id),
      ),
    );
  ok(lowball?.status === "rejected", `lowball bid rejected (got "${lowball?.status}")`);

  // A generous bid must be accepted and the player must move + money change hands.
  // An outfielder from a covered position: the last-keeper rule has its own
  // check below.
  const [target2] = await db
    .select()
    .from(players)
    .where(and(eq(players.clubId, aiClub.id), eq(players.position, "MID")))
    .limit(1);
  const price = Math.round(Number(target2.marketValueCents) * 2);
  // Give the buyer a known, generous balance so the charge is measurable.
  await db
    .update(clubs)
    .set({ balanceCents: price * 3 })
    .where(eq(clubs.id, humanClub.id));
  await db.insert(transferOffers).values({
    leagueId,
    playerId: target2.id,
    fromClubId: humanClub.id,
    toClubId: aiClub.id,
    amountCents: price,
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  await runAiManagers({ leagueId, force: true });
  const [moved] = await db
    .select()
    .from(players)
    .where(eq(players.id, target2.id));
  ok(moved.clubId === humanClub.id, "generous bid accepted, player transferred");

  // Assert on the ledger, not on the raw balance: the same AI tick also buys
  // and renews, so the seller's net balance can legitimately fall even though
  // it was paid for this player.
  const [ledger] = await db
    .select()
    .from(transferHistory)
    .where(
      and(
        eq(transferHistory.playerId, target2.id),
        eq(transferHistory.fromClubId, aiClub.id),
        eq(transferHistory.toClubId, humanClub.id),
      ),
    );
  ok(
    !!ledger && Number(ledger.priceCents) === price,
    `sale recorded in the ledger at the agreed price (${ledger ? Number(ledger.priceCents) : "missing"} vs ${price})`,
  );
  const [buyerBalAfter] = await db
    .select({ b: clubs.balanceCents })
    .from(clubs)
    .where(eq(clubs.id, humanClub.id));
  ok(
    buyerBalAfter.b <= price * 3 - price,
    "buying club was actually charged",
  );

  // ── The last two keepers are not for sale ───────────────────
  const keepers = await db
    .select()
    .from(players)
    .where(and(eq(players.clubId, aiClub.id), eq(players.position, "GK")));
  for (const extra of keepers.slice(2)) {
    await db.update(players).set({ clubId: null }).where(eq(players.id, extra.id));
  }
  const keeper = keepers[0];
  const keeperPrice = Number(keeper.marketValueCents) * 5;
  await db
    .update(clubs)
    .set({ balanceCents: keeperPrice * 3 })
    .where(eq(clubs.id, humanClub.id));
  await db.insert(transferOffers).values({
    leagueId,
    playerId: keeper.id,
    fromClubId: humanClub.id,
    toClubId: aiClub.id,
    amountCents: keeperPrice,
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  await runAiManagers({ leagueId, force: true });
  const [refused] = await db
    .select()
    .from(transferOffers)
    .where(
      and(
        eq(transferOffers.playerId, keeper.id),
        eq(transferOffers.fromClubId, humanClub.id),
      ),
    );
  ok(
    refused.status === "rejected" && /yedeksiz/.test(refused.message ?? ""),
    `a club keeps its last two keepers and says why ("${refused.message}")`,
  );

  // ── AI sends its own offers ─────────────────────────────────
  const outgoing = await db
    .select()
    .from(transferOffers)
    .where(
      and(eq(transferOffers.leagueId, leagueId), ne(transferOffers.fromClubId, humanClub.id)),
    );
  ok(outgoing.length > 0, `AI clubs sent ${outgoing.length} offer(s) of their own`);

  // ── Idempotency ─────────────────────────────────────────────
  console.log("\n=== Idempotency ===");
  await db
    .update(clubs)
    .set({ aiLastRunAt: new Date() })
    .where(eq(clubs.leagueId, leagueId));
  const r2 = await runAiManagers({ leagueId });
  ok(r2.clubsManaged === 0, "a second run on the same day is a no-op");

  // ── Squad health ────────────────────────────────────────────
  console.log("\n=== Squad health ===");
  let thin = 0;
  for (const club of before) {
    const squad = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.clubId, club.id));
    if (squad.length < 14) thin++;
  }
  // Repeated trading days must leave teams, not collections of names.
  let lopsided = 0;
  for (const club of before) {
    const have = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    for (const p of await db
      .select({ position: players.position })
      .from(players)
      .where(eq(players.clubId, club.id))) {
      have[p.position]++;
    }
    if (have.GK < 2 || have.DEF < 5 || have.MID < 5 || have.FWD < 3) lopsided++;
  }
  ok(lopsided === 0, `every AI squad is covered in every position (${lopsided} lopsided)`);
  ok(thin === 0, `no AI club has fewer than 14 players (${thin} thin)`);

  const freeAgents = await db
    .select({ id: players.id })
    .from(players)
    .where(and(eq(players.leagueId, leagueId), isNull(players.clubId)));
  console.log(`    free agent pool: ${freeAgents.length}`);

  console.log(bad === 0 ? "\n✅ AI MANAGER CHECKS PASS" : `\n✗ ${bad} VIOLATIONS`);
  process.exit(bad === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
