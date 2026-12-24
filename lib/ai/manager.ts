/**
 * The AI manager tick.
 *
 * Runs daily for every club that has no active human manager and does the
 * things a human would do between matches:
 *
 *   1. Picks a starting XI and a bench from the players who are fit.
 *   2. Adjusts formation and tactics to its personality and recent form.
 *   3. Renews contracts that are about to expire.
 *   4. Sells surplus/ageing players onto the transfer market at a real price,
 *      crediting the selling club.
 *   5. Buys: signs free agents, buys from the market, and sends direct offers
 *      to other clubs for players it wants.
 *   6. Responds to offers it has received.
 *   7. Keeps the squad above a minimum size so it can always field a team.
 *
 * Before this existed, bot clubs never changed anything after league
 * creation. Their squads shrank every season (retirements and expiring
 * contracts with nothing replacing them), they could not be traded with, and
 * a market listing for one of their players paid them nothing. That is what
 * made two thirds of a 16-club league feel like scenery.
 *
 * Everything here is deterministic per club per day (see dailyRng) and
 * idempotent via clubs.aiLastRunAt, so a retried cron does not double-spend.
 */
import { and, asc, desc, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { refereeFor, seedFromId } from "@/lib/engine/referees";
import { isAvailable } from "@/lib/lineup";
import {
  DISTRESS_SALE_RATE,
  freeAgentFeeCents,
  MIN_AI_ASKING_MULTIPLIER,
} from "@/lib/economy";
import { creditClub, debitClub, purchaseFacilityLevel } from "@/lib/money";
import {
  closeDealsForPlayer,
  freeJerseyNumber,
  settledStatus,
} from "@/lib/transfer-move";
import {
  clubs,
  feedEvents,
  fixtures,
  leagues,
  players,
  transferBids,
  transferHistory,
  transferListings,
  transferOffers,
  type Club,
  type DBPlayer,
} from "@/lib/schema";
import { SPONSORS } from "@/lib/sponsors";
import { STAFF } from "@/lib/staff";
import { chooseGamePlan } from "./game-plan";
import { syncInactiveManagers } from "./inactivity";
import { dailyRng, traitForClub, type AiTrait } from "./profile";
import {
  POSITION_CAP,
  POSITION_FLOOR,
  STARTERS,
  askingMultiplier,
  buyerContext,
  capForRecentSigning,
  counterReason,
  euroM,
  fitFor,
  isExpendable,
  listingCapCents,
  recentSince,
  refusalReason,
  standingOf,
  walkAwayMultiplier,
  type Fit,
  type RecentMove,
} from "./valuation";
import { transferWindow } from "@/lib/transfer-window";

/** A squad this size can always field 11 plus cover for injuries. */
const HARD_MIN_SQUAD = 16;
const MAX_SQUAD = 26;
/**
 * A full squad still makes room for somebody who would walk into the side;
 * releaseSurplus brings the number back down. With a hard stop at MAX_SQUAD
 * most bots stopped shopping after one season of academy intake.
 */
const STARTER_ROOM = 2;
const hasRoomFor = (squad: DBPlayer[], fit: Fit) =>
  squad.length < MAX_SQUAD + (fit.kind === "starter" ? STARTER_ROOM : 0);
const OFFER_TTL_MS = 3 * 24 * 3600 * 1000;
/** Mirrors upgradeCostCents in app/(app)/dashboard/upgrade-actions.ts. */
const FACILITY_BASE_COST_CENTS = 500_000_000;

function dayStamp(now: Date): number {
  return Math.floor(now.getTime() / (24 * 3600 * 1000));
}

/** Rough worth of a player to a club, used for both buying and selling. */
function valueToClub(p: DBPlayer, trait: AiTrait): number {
  const youth = p.age <= 22 ? trait.youthBias * 12 : p.age >= 31 ? -10 : 0;
  const ceiling = (p.potential - p.overall) * 0.8;
  return p.overall + youth + ceiling;
}

/** Take a sold player out of the squad the rest of this tick works from. */
function dropFrom(squad: DBPlayer[], id: string): void {
  const i = squad.findIndex((p) => p.id === id);
  if (i >= 0) squad.splice(i, 1);
}

/** What one league looks like to every bot in it, loaded once per sweep. */
type LeagueView = {
  clubs: Map<string, Pick<Club, "id" | "name" | "aiManaged" | "prestige" | "division">>;
  /** Signings from the last two weeks, by player: see capForRecentSigning. */
  recent: Map<string, RecentMove>;
};

async function loadLeagueView(leagueId: string, now: Date): Promise<LeagueView> {
  const [clubRows, moves] = await Promise.all([
    db
      .select({
        id: clubs.id,
        name: clubs.name,
        aiManaged: clubs.aiManaged,
        prestige: clubs.prestige,
        division: clubs.division,
      })
      .from(clubs)
      .where(eq(clubs.leagueId, leagueId)),
    db
      .select()
      .from(transferHistory)
      .where(
        and(
          eq(transferHistory.leagueId, leagueId),
          gt(transferHistory.completedAt, recentSince(now)),
        ),
      )
      .orderBy(asc(transferHistory.completedAt)),
  ]);
  return {
    clubs: new Map(clubRows.map((c) => [c.id, c])),
    recent: new Map(
      moves.map((m) => [
        m.playerId,
        { clubId: m.toClubId, priceCents: Number(m.priceCents) },
      ]),
    ),
  };
}

/** 1. Team sheet + 2. tactics. */
async function manageTeamSheet(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
): Promise<void> {
  const [fx] = await db
    .select()
    .from(fixtures)
    .where(
      and(
        eq(fixtures.leagueId, club.leagueId),
        eq(fixtures.status, "scheduled"),
        or(eq(fixtures.homeClubId, club.id), eq(fixtures.awayClubId, club.id)),
      ),
    )
    .orderBy(asc(fixtures.scheduledAt))
    .limit(1);
  const isHome = fx?.homeClubId === club.id;
  const opponent = fx
    ? await db
        .select()
        .from(players)
        .where(eq(players.clubId, isHome ? fx.awayClubId : fx.homeClubId))
    : [];
  const plan = chooseGamePlan({
    squad,
    trait,
    rng,
    next: fx
      ? { opponent, isHome, refereeStrictness: refereeFor(fx.rngSeed ?? seedFromId(fx.id)).strictness }
      : null,
  });
  await db
    .update(clubs)
    .set({
      formation: plan.formation,
      ...plan.dials,
      lineupJson: JSON.stringify(plan.lineup),
      // No written changes: the engine's own bench reads the match as it goes.
      subPlanJson: "[]",
    })
    .where(eq(clubs.id, club.id));
}

/*
 * Step 3 used to renew expiring contracts. Contracts and wages are gone from
 * the game (see lib/economy.ts), so there is nothing to renew: a player stays
 * at his club until somebody buys him. The step numbering below is left as it
 * was rather than shifted, so the log lines and the comments in runAiManagers
 * still line up with what they describe.
 */

/** 4. List surplus players so the market has real, club-owned stock. */
async function listSurplus(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
  view: LeagueView,
): Promise<number> {
  if (squad.length <= trait.minSquad) return 0;
  // An overfull dressing room clears out faster than a comfortable one.
  const maxListed = squad.length > MAX_SQUAD ? 5 : 3;

  const alreadyListed = await db
    .select({ playerId: transferListings.playerId })
    .from(transferListings)
    .where(
      and(
        eq(transferListings.sellerClubId, club.id),
        eq(transferListings.status, "active"),
      ),
    );
  if (alreadyListed.length >= maxListed) return 0;
  const listedIds = new Set(alreadyListed.map((r) => r.playerId));

  // Sell from the bottom of the pecking order: the least useful players the
  // club can spare without dropping below its comfort level.
  const ranked = [...squad]
    .filter((p) => {
      if (listedIds.has(p.id) || p.status === "listed") return false;
      // Somebody signed last week is not surplus this week.
      if (view.recent.has(p.id)) return false;
      const standing = standingOf(p, squad);
      return standing === "squad" || standing === "surplus";
    })
    .sort((a, b) => valueToClub(a, trait) - valueToClub(b, trait));

  const room = Math.min(
    maxListed - alreadyListed.length,
    squad.length - alreadyListed.length - trait.minSquad,
  );
  let listed = 0;
  // Track the squad as it shrinks so the floor is checked against reality,
  // not against the roster as it was at the start of the tick.
  const remaining = squad.filter((p) => !listedIds.has(p.id));
  for (const p of ranked.slice(0, room)) {
    if (rng() > 0.5) continue;
    if (!isExpendable(p, remaining)) continue;
    // Price around market value, shaded by how keen they are to sell.
    const multiplier = 1.25 - trait.sellWillingness * 0.35;
    const priceCents = Math.max(
      1_000_000,
      Math.round(Number(p.marketValueCents) * multiplier),
    );
    try {
      await db.insert(transferListings).values({
        leagueId: club.leagueId,
        playerId: p.id,
        // Crucially NOT null: a bot listing used to have sellerClubId=null,
        // so when it sold the money went nowhere and the bot lost a player
        // for free.
        sellerClubId: club.id,
        isBotMarket: false,
        priceCents,
        originalPriceCents: priceCents,
        expiresAt: new Date(Date.now() + 48 * 3600 * 1000),
      });
    } catch {
      continue; // already listed (unique index) — fine
    }
    await db
      .update(players)
      .set({ status: "listed" })
      .where(and(eq(players.id, p.id), eq(players.status, "active")));
    const idx = remaining.findIndex((r) => r.id === p.id);
    if (idx >= 0) remaining.splice(idx, 1);
    listed++;
  }
  return listed;
}

/**
 * 4a-ii. Sell from strength.
 *
 * `listSurplus` above ranks the squad by `valueToClub` and lists from the
 * bottom, which is correct for clearing deadwood and catastrophic for the
 * market: the bottom of a squad is by definition old and weak, so every bot
 * listed the same kind of player and nobody ever listed a good one. Measured
 * on the live league — 103 listings, ratings 60-79, median 68, not a single
 * player at 80+, while the best player at an AI club was 87. A market where
 * nothing is ever worth buying is not a transfer market.
 *
 * Real clubs sell good players when they are covered in that position. This
 * looks for genuine depth and offers the best man OUTSIDE the starting line.
 * It used to offer the second best in the position, which is a starter
 * everywhere but in goal: the biggest club in the league auctioned off half
 * its strike force to a side in the bottom three. The asking price carries a
 * premium because the club does not need the money.
 *
 * One per tick, so quality trickles into the market rather than flooding it.
 */
/**
 * How long an auction stays open.
 *
 * Long enough that a human who logs in once a day sees it at least once —
 * a shorter window would hand every contested player to whoever happened to
 * be online, which is the problem auctions exist to fix.
 */
const AUCTION_WINDOW_MS = 36 * 3600 * 1000;

async function listQualitySurplus(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
  view: LeagueView,
): Promise<number> {
  if (squad.length <= trait.minSquad) return 0;
  // A reluctant seller mostly sits on its depth.
  if (rng() > 0.25 + trait.sellWillingness * 0.4) return 0;

  const listedRows = await db
    .select({ playerId: transferListings.playerId })
    .from(transferListings)
    .where(
      and(
        eq(transferListings.sellerClubId, club.id),
        eq(transferListings.status, "active"),
      ),
    );
  const listedIds = new Set(listedRows.map((r) => r.playerId));

  const candidates: DBPlayer[] = [];
  for (const position of ["GK", "DEF", "MID", "FWD"] as const) {
    const inPos = squad
      .filter(
        (p) =>
          p.position === position &&
          !listedIds.has(p.id) &&
          p.status === "active",
      )
      .sort((a, b) => b.overall - a.overall);

    // Depth means a spare body ABOVE the floor, not merely meeting it.
    if (inPos.length <= POSITION_FLOOR[position]) continue;
    const second = inPos
      .slice(STARTERS[position])
      .find((p) => !view.recent.has(p.id));
    if (!second) continue;
    // Only worth surfacing if he would actually interest somebody.
    if (second.overall < 72) continue;
    candidates.push(second);
  }
  if (candidates.length === 0) return 0;

  // Offer the best of the spare men — that is the one another club wants.
  const pick = candidates.sort((a, b) => b.overall - a.overall)[0];
  if (!isExpendable(pick, squad.filter((p) => !listedIds.has(p.id)))) return 0;

  // A club selling from strength is not desperate: it asks above the odds.
  // The floor is MIN_AI_ASKING_MULTIPLIER so this can never undercut what the
  // same bot would demand in a direct negotiation, which would otherwise open
  // a buy-here-sell-there arbitrage.
  const premium = Math.max(
    MIN_AI_ASKING_MULTIPLIER,
    1.6 - trait.sellWillingness * 0.2,
  );
  const priceCents = Math.round(Number(pick.marketValueCents) * premium);

  try {
    await db.insert(transferListings).values({
      leagueId: club.leagueId,
      playerId: pick.id,
      sellerClubId: club.id,
      isBotMarket: false,
      priceCents,
      originalPriceCents: priceCents,
      // Longer than a deadwood listing: this is a standing invitation, not a
      // clearance sale, and it gives human managers time to save up.
      expiresAt: new Date(Date.now() + 96 * 3600 * 1000),
      // Good players go to auction. This is the half of the market worth
      // competing over, and an auction is what turns "click first" into a
      // decision. Deadwood in listSurplus stays buy-it-now, because nobody
      // wants a bidding war over a 33-year-old squad filler.
      bidsCloseAt: new Date(Date.now() + AUCTION_WINDOW_MS),
    });
  } catch {
    return 0; // unique index — already listed
  }
  await db
    .update(players)
    .set({ status: "listed" })
    .where(and(eq(players.id, pick.id), eq(players.status, "active")));
  return 1;
}

/**
 * 4b. Emergency sales for a club that has run out of money.
 *
 * Without this a club that fell far enough into the red was stuck there
 * forever: every guarded debit refuses, so it cannot buy, cannot renew, and
 * cannot recover — it just rots at the bottom of the table with a wage bill
 * it will never pay. A real club in that position sells someone.
 *
 * The buyer is "a club abroad" rather than a league rival, because a
 * distressed sale has to be able to complete immediately. The distress
 * discount makes it a genuinely bad outcome to avoid, not a money tap.
 */
async function emergencySales(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
): Promise<number> {
  const [fresh] = await db.select().from(clubs).where(eq(clubs.id, club.id));
  if (!fresh || fresh.balanceCents >= 0) return 0;

  // Sell the most valuable players the club can spare, best price first, until
  // the books balance or the squad hits the floor.
  const sellable = [...squad]
    .filter((p) => p.status !== "injured")
    .sort((a, b) => Number(b.marketValueCents) - Number(a.marketValueCents));

  let deficit = -fresh.balanceCents;
  let sold = 0;
  let size = squad.length;
  const remaining = [...squad];

  for (const p of sellable) {
    if (deficit <= 0) break;
    if (size <= HARD_MIN_SQUAD) break;
    // Even a fire sale keeps enough bodies in each position to field a team.
    if (!isExpendable(p, remaining)) continue;
    const fee = Math.round(Number(p.marketValueCents) * DISTRESS_SALE_RATE);
    if (fee <= 0) continue;

    const moved = await db
      .update(players)
      .set({ clubId: null, status: settledStatus() })
      .where(and(eq(players.id, p.id), eq(players.clubId, club.id)))
      .returning();
    if (moved.length === 0) continue;

    // A distress sale can pull a player who was mid-auction or under offer.
    await closeDealsForPlayer(p.id);
    await creditClub(club.id, fee, undefined, {
      kind: "transfer_out",
      note: `${p.name} (zorunlu satış)`,
    });
    await db.insert(feedEvents).values({
      leagueId: club.leagueId,
      clubId: club.id,
      eventType: "transfer",
      text: `${club.name} mali sıkıntı nedeniyle ${p.name} ile yollarını ayırdı (€${(fee / 100 / 1_000_000).toFixed(1).replace(".", ",")}M).`,
    });
    const idx = remaining.findIndex((r) => r.id === p.id);
    if (idx >= 0) remaining.splice(idx, 1);
    dropFrom(squad, p.id);
    deficit -= fee;
    size--;
    sold++;
  }
  void trait;
  return sold;
}

/**
 * 4c. Run the club off the pitch: training, staff, facilities, sponsors.
 *
 * Humans have four compounding levers — put youngsters on the training slot,
 * hire a physio/coach/scout, upgrade the stadium and training ground, and
 * sign a sponsor. Bots used none of them, so their squads only ever decayed
 * while a human's improved. Over a couple of seasons that is not a
 * difficulty setting, it is a permanent handicap that makes two thirds of
 * the league irrelevant.
 */
async function developClub(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
): Promise<{ trained: number; hired: number; upgraded: number; sponsored: number }> {
  const out = { trained: 0, hired: 0, upgraded: 0, sponsored: 0 };

  // ── Training slots: one per position group, best prospect first ──
  const currentTrainees = squad.filter((p) => p.status === "training");
  const groups: Array<DBPlayer["position"]> = ["GK", "DEF", "MID", "FWD"];
  for (const pos of groups) {
    if (currentTrainees.some((p) => p.position === pos)) continue;
    const candidate = squad
      .filter(
        (p) =>
          p.position === pos &&
          p.status === "active" &&
          p.overall < p.potential &&
          p.age <= 24,
      )
      .sort(
        (a, b) => b.potential - b.overall - (a.potential - a.overall),
      )[0];
    if (!candidate) continue;
    await db
      .update(players)
      .set({ status: "training" })
      .where(and(eq(players.id, candidate.id), eq(players.status, "active")));
    out.trained++;
  }

  const [fresh] = await db.select().from(clubs).where(eq(clubs.id, club.id));
  if (!fresh) return out;

  // ── Sponsor: free money, so take the best one prestige allows ──
  if (!fresh.activeSponsorJson) {
    const affordable = SPONSORS.filter((sp) => fresh.prestige >= sp.minPrestige).sort(
      (a, b) => b.payPerMatchCents - a.payPerMatchCents,
    );
    const pick = affordable[0];
    if (pick) {
      await db
        .update(clubs)
        .set({
          activeSponsorJson: JSON.stringify({
            id: pick.id,
            name: pick.name,
            payPerMatchCents: pick.payPerMatchCents,
            bonusPerWinCents: pick.bonusPerWinCents,
            seasonBonusCents: pick.seasonBonusCents,
            weeksLeft: pick.weeks,
          }),
        })
        .where(and(eq(clubs.id, club.id), isNull(clubs.activeSponsorJson)));
      out.sponsored++;
    }
  }

  // ── Staff: fill empty slots the club can comfortably afford ──
  let staff: Partial<Record<"headCoach" | "physio" | "scout", { id: string }>> = {};
  if (fresh.staffJson) {
    try {
      staff = JSON.parse(fresh.staffJson);
    } catch {
      staff = {};
    }
  }
  // Only spend a slice of the balance on non-playing staff.
  const staffBudget = Math.round(fresh.balanceCents * 0.08);
  for (const role of ["physio", "headCoach", "scout"] as const) {
    if (staff[role]) continue;
    if (rng() > 0.5) continue;
    const best = STAFF.filter(
      (m) => m.role === role && m.hireCostCents <= staffBudget,
    ).sort((a, b) => b.tier - a.tier)[0];
    if (!best) continue;
    const paid = await debitClub(club.id, best.hireCostCents, undefined, {
      kind: "staff",
      note: best.name,
    });
    if (!paid) break;
    staff = { ...staff, [role]: { id: best.id } };
    await db
      .update(clubs)
      .set({ staffJson: JSON.stringify(staff) })
      .where(eq(clubs.id, club.id));
    out.hired++;
  }

  // ── Facilities: a long-term investment, taken when cash is comfortable ──
  const [afterStaff] = await db.select().from(clubs).where(eq(clubs.id, club.id));
  if (afterStaff) {
    for (const field of ["trainingLevel", "stadiumLevel"] as const) {
      const level = afterStaff[field];
      if (level >= 5) continue;
      const cost = FACILITY_BASE_COST_CENTS * Math.pow(2, level - 1);
      // Keep a healthy reserve so an upgrade never starves the wage bill.
      if (afterStaff.balanceCents < cost * 3) continue;
      if (rng() > 0.3) continue;
      const done = await purchaseFacilityLevel(club.id, field, level, cost);
      if (done) out.upgraded++;
    }
  }

  return out;
}

/**
 * 4d. Let go of players nobody bought.
 *
 * Every season roll hands each club up to three academy players, and a listing
 * only shrinks a squad if somebody buys. So squads crept from 25 to 29 in one
 * season, passed MAX_SQUAD, and from then on the club could not sign anyone
 * for the rest of the game. A manager in that position releases people.
 */
async function releaseSurplus(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  view: LeagueView,
): Promise<number> {
  let released = 0;
  while (squad.length > MAX_SQUAD && released < 2) {
    const pick = squad
      .filter(
        (p) =>
          p.status === "active" &&
          !p.loanOwnerClubId &&
          !view.recent.has(p.id) &&
          isExpendable(p, squad) &&
          standingOf(p, squad) !== "starter" &&
          standingOf(p, squad) !== "star",
      )
      .sort((a, b) => {
        // An overcrowded position empties first, then the least useful man.
        const crowd = (p: DBPlayer) =>
          squad.filter((s) => s.position === p.position).length >
          POSITION_CAP[p.position]
            ? 1
            : 0;
        return crowd(b) - crowd(a) || valueToClub(a, trait) - valueToClub(b, trait);
      })[0];
    if (!pick) break;
    const gone = await db
      .update(players)
      .set({ clubId: null, jerseyNumber: null })
      .where(
        and(
          eq(players.id, pick.id),
          eq(players.clubId, club.id),
          eq(players.status, "active"),
        ),
      )
      .returning();
    dropFrom(squad, pick.id);
    if (gone.length === 0) continue;
    await closeDealsForPlayer(pick.id);
    released++;
  }
  return released;
}

/** 5a. Sign a free agent who fills a gap or improves the side. */
async function signFreeAgents(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  view: LeagueView,
): Promise<number> {
  if (squad.length >= MAX_SQUAD + STARTER_ROOM) return 0;

  // On the market is not free: a player with an open listing is bought there.
  const pool = await db
    .select({ player: players })
    .from(players)
    .leftJoin(
      transferListings,
      and(
        eq(transferListings.playerId, players.id),
        eq(transferListings.status, "active"),
      ),
    )
    .where(
      and(
        eq(players.leagueId, club.leagueId),
        isNull(players.clubId),
        isNull(transferListings.id),
      ),
    );
  if (pool.length === 0) return 0;

  const [fresh] = await db
    .select({ balance: clubs.balanceCents })
    .from(clubs)
    .where(eq(clubs.id, club.id));
  let budget = Math.round(Number(fresh?.balance ?? 0) * trait.splurge);

  let signed = 0;
  while (signed < 2) {
    // Judged again after each signing, because the first may have closed the
    // gap the second was meant for.
    const target = pool
      .filter((row) => !squad.some((s) => s.id === row.player.id))
      .map((row) => ({
        player: row.player,
        // The same signing-on fee a human pays. Bots used to pay half of it.
        fee: freeAgentFeeCents(Number(row.player.marketValueCents), row.player.overall),
        fit: fitFor(row.player, squad, trait),
      }))
      .filter(
        (c) => c.fit !== null && hasRoomFor(squad, c.fit) && c.fee <= budget,
      )
      .sort((a, b) => b.fit!.score - a.fit!.score)[0];
    if (!target) break;
    const p = target.player;
    pool.splice(pool.findIndex((row) => row.player.id === p.id), 1);

    const paid = await debitClub(club.id, target.fee, undefined, {
      kind: "free_agent_fee",
      note: p.name,
    });
    if (!paid) continue;
    const jersey = await freeJerseyNumber(club.id);
    const claimed = await db
      .update(players)
      .set({ clubId: club.id, status: settledStatus(), jerseyNumber: jersey })
      .where(and(eq(players.id, p.id), isNull(players.clubId)))
      .returning();
    if (claimed.length === 0) {
      await creditClub(club.id, target.fee, undefined, {
        kind: "transfer_refund",
        note: p.name,
      }); // someone beat us to him
      continue;
    }
    budget -= target.fee;
    squad.push(claimed[0]);
    view.recent.set(p.id, { clubId: club.id, priceCents: target.fee });
    await db.insert(transferHistory).values({
      leagueId: club.leagueId,
      playerId: p.id,
      fromClubId: null,
      toClubId: club.id,
      priceCents: target.fee,
    });
    await db.insert(feedEvents).values({
      leagueId: club.leagueId,
      clubId: club.id,
      eventType: "transfer",
      text: `${club.name} serbest oyuncu ${p.name} ile anlaştı.`,
    });
    signed++;
  }
  return signed;
}

/** 5b. Buy from the open market. */
/**
 * Bid on other clubs' auctions.
 *
 * Shares buyFromMarket's judgement about who is worth having — same budget
 * share, same "does he improve us" test, same MAX_AI_PRICE_MULTIPLIER ceiling
 * that stops a price-blind bot turning the listing band into a money printer.
 * The difference is that nothing is bought and nothing is charged here: a bid
 * is a row, and resolveTransferBids settles it when the auction closes.
 *
 * Bids beat the current top by a personality-flavoured margin rather than
 * jumping to the ceiling, so an auction between two bots actually escalates
 * and a human watching it can decide whether to go again.
 */
async function bidOnAuctions(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
  view: LeagueView,
): Promise<number> {
  if (squad.length >= MAX_SQUAD + STARTER_ROOM) return 0;
  const [fresh] = await db.select().from(clubs).where(eq(clubs.id, club.id));
  if (!fresh || fresh.balanceCents <= 0) return 0;
  const budget = Math.round(fresh.balanceCents * trait.splurge);
  if (budget <= 0) return 0;

  const open = await db
    .select()
    .from(transferListings)
    .where(
      and(
        eq(transferListings.leagueId, club.leagueId),
        eq(transferListings.status, "active"),
        gt(transferListings.bidsCloseAt, new Date()),
        or(
          isNull(transferListings.sellerClubId),
          ne(transferListings.sellerClubId, club.id),
        ),
      ),
    );
  if (open.length === 0) return 0;

  const listedPlayers = await db
    .select()
    .from(players)
    .where(inArray(players.id, open.map((l) => l.playerId)));
  const byId = new Map(listedPlayers.map((p) => [p.id, p]));

  // Current top bid per listing, so a raise is a raise.
  const topByListing = new Map<string, number>();
  const existing = await db
    .select({
      listingId: transferBids.listingId,
      amount: transferBids.amountCents,
      bidder: transferBids.bidderClubId,
    })
    .from(transferBids)
    .where(
      and(
        inArray(transferBids.listingId, open.map((l) => l.id)),
        eq(transferBids.status, "active"),
      ),
    );
  const alreadyBid = new Set<string>();
  for (const e of existing) {
    const amount = Number(e.amount);
    topByListing.set(
      e.listingId,
      Math.max(topByListing.get(e.listingId) ?? 0, amount),
    );
    if (e.bidder === club.id) alreadyBid.add(e.listingId);
  }

  const candidates = open
    .map((l) => {
      const player = byId.get(l.playerId);
      return { listing: l, player, fit: player ? fitFor(player, squad, trait) : null };
    })
    .filter(
      (c): c is { listing: (typeof open)[number]; player: DBPlayer; fit: Fit } =>
        !!c.player &&
        !!c.fit &&
        hasRoomFor(squad, c.fit) &&
        c.player.clubId !== club.id &&
        !alreadyBid.has(c.listing.id),
    )
    .sort((a, b) => b.fit.score - a.fit.score);

  let placed = 0;
  // At most two live bids a day, but look further down the list than two: the
  // best man is often out of reach, and giving up there left auctions unsold.
  for (const c of candidates.slice(0, 6)) {
    if (placed >= 2) break;
    if (rng() > 0.6) continue;
    /*
      How high this club will go, and why it depends on the seller.

      MAX_AI_PRICE_MULTIPLIER (1.15×) exists to stop a human farming the AI:
      a bot ACCEPTS an incoming offer at MIN_AI_ASKING_MULTIPLIER (1.35×), so
      if a bot would ever pay more than a bot asks, selling to one and buying
      back from another is free money, repeatable daily.

      That exploit needs a human on one side of the trade. Bot-to-bot money
      never leaves the AI economy, and holding bots to 1.15× on an auction
      whose reserve is 1.35× by construction meant they could never bid at
      all — thirty-three open auctions in production with zero bids on any of
      them, because every candidate was skipped on this line.

      So: the hard cap still applies whenever a HUMAN is selling, and bots may
      contest each other's auctions a little above the reserve.
    */
    const sellerIsHuman =
      c.listing.sellerClubId !== null &&
      view.clubs.get(c.listing.sellerClubId)?.aiManaged === false;
    const ceiling = Math.min(
      budget,
      sellerIsHuman
        ? listingCapCents(c.player, view.recent.get(c.player.id))
        : Math.round(
            Number(c.player.marketValueCents) *
              Math.max(
                MIN_AI_ASKING_MULTIPLIER * 1.15,
                walkAwayMultiplier(c.fit, trait, false),
              ),
          ),
    );
    const top = topByListing.get(c.listing.id) ?? 0;
    // Open at the asking price; otherwise raise over the leader.
    const target =
      top === 0
        ? c.listing.priceCents
        : Math.round(top * (1.04 + trait.bidAggression * 0.03));
    if (target > ceiling) continue;

    try {
      await db.insert(transferBids).values({
        leagueId: club.leagueId,
        listingId: c.listing.id,
        bidderClubId: club.id,
        amountCents: target,
      });
    } catch {
      // The partial unique index refused a second live bid from this club.
      // Same handling as sendOffers: a duplicate is a no-op, not an error.
      continue;
    }
    placed++;
  }
  return placed;
}

async function buyFromMarket(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
  view: LeagueView,
): Promise<number> {
  if (squad.length >= MAX_SQUAD + STARTER_ROOM) return 0;
  const [fresh] = await db.select().from(clubs).where(eq(clubs.id, club.id));
  if (!fresh || fresh.balanceCents <= 0) return 0;
  let budget = Math.round(fresh.balanceCents * trait.splurge);
  if (budget <= 0) return 0;

  const listings = await db
    .select()
    .from(transferListings)
    .where(
      and(
        eq(transferListings.leagueId, club.leagueId),
        eq(transferListings.status, "active"),
        // Auctions are not for sale at the asking price; bidOnAuctions handles
        // those. Buying one here would bypass every other bidder.
        isNull(transferListings.bidsCloseAt),
        // Never buy your own player back. `seller <> $id` is NULL, not true,
        // for the null-seller rows of the bot market, so the null case has to
        // be spelled out.
        or(
          isNull(transferListings.sellerClubId),
          ne(transferListings.sellerClubId, club.id),
        ),
      ),
    );
  if (listings.length === 0) return 0;

  const listedPlayers = await db
    .select()
    .from(players)
    .where(inArray(players.id, listings.map((l) => l.playerId)));
  const byId = new Map(listedPlayers.map((p) => [p.id, p]));

  const considered = new Set<string>();
  let bought = 0;
  for (let look = 0; look < 6 && bought < 2; look++) {
    // The best available for the squad as it is NOW: after signing a right
    // back the club no longer needs the second one it had its eye on.
    const c = listings
      .map((listing) => {
        const player = byId.get(listing.playerId);
        return { listing, player, fit: player ? fitFor(player, squad, trait) : null };
      })
      .filter(
        (x): x is { listing: (typeof listings)[number]; player: DBPlayer; fit: Fit } =>
          !!x.player &&
          !!x.fit &&
          hasRoomFor(squad, x.fit) &&
          !considered.has(x.listing.id) &&
          x.player.clubId !== club.id &&
          x.listing.priceCents <= budget &&
          // Never pay a silly price. A price-blind buyer turns the listing
          // band into a money printer: sign someone cheap, list him at the top
          // of the band, let the AI buy.
          x.listing.priceCents <=
            listingCapCents(x.player, view.recent.get(x.player.id)),
      )
      .sort((a, b) => b.fit.score - a.fit.score)[0];
    if (!c) break;
    considered.add(c.listing.id);
    if (rng() > 0.55) continue;

    const claimed = await db
      .update(transferListings)
      .set({ status: "sold" })
      .where(
        and(
          eq(transferListings.id, c.listing.id),
          eq(transferListings.status, "active"),
        ),
      )
      .returning();
    if (claimed.length === 0) continue;
    // The price may have decayed since the read; pay what is on the tag now.
    const price = Number(claimed[0].priceCents);

    const paid = await debitClub(club.id, price, undefined, {
      kind: "transfer_in",
      note: c.player.name,
    });
    if (!paid) {
      await db
        .update(transferListings)
        .set({ status: "active" })
        .where(eq(transferListings.id, c.listing.id));
      continue;
    }
    const jersey = await freeJerseyNumber(club.id);
    const moved = await db
      .update(players)
      .set({ clubId: club.id, status: settledStatus(), jerseyNumber: jersey })
      .where(
        and(
          eq(players.id, c.player.id),
          c.listing.sellerClubId
            ? eq(players.clubId, c.listing.sellerClubId)
            : isNull(players.clubId),
        ),
      )
      .returning();
    if (moved.length === 0) {
      // Somebody else took him between the claim and the move. Refund, void
      // the listing and release the player, or he stays 'listed' and invisible
      // to team selection.
      await creditClub(club.id, price, undefined, {
        kind: "transfer_refund",
        note: c.player.name,
      });
      await db
        .update(transferListings)
        .set({ status: "expired" })
        .where(eq(transferListings.id, c.listing.id));
      await db
        .update(players)
        .set({ status: settledStatus() })
        .where(and(eq(players.id, c.player.id), eq(players.status, "listed")));
      continue;
    }
    if (c.listing.sellerClubId) {
      await creditClub(c.listing.sellerClubId, price, undefined, {
        kind: "transfer_out",
        note: c.player.name,
      });
    }
    await closeDealsForPlayer(c.player.id);
    await db.insert(transferHistory).values({
      leagueId: club.leagueId,
      playerId: c.player.id,
      fromClubId: c.listing.sellerClubId,
      toClubId: club.id,
      priceCents: price,
    });
    await db.insert(feedEvents).values({
      leagueId: club.leagueId,
      clubId: club.id,
      eventType: "transfer",
      text: `${club.name}, ${c.player.name} transferini bitirdi (${euroM(price)}).`,
    });
    squad.push(moved[0]);
    view.recent.set(c.player.id, { clubId: club.id, priceCents: price });
    budget -= price;
    bought++;
  }
  return bought;
}

/** The furthest this club goes for a player another club owns, in cents. */
function directLimit(
  p: DBPlayer,
  fit: Fit,
  trait: AiTrait,
  view: LeagueView,
): number {
  const sellerIsHuman = view.clubs.get(p.clubId ?? "")?.aiManaged === false;
  return capForRecentSigning(
    p,
    view.recent.get(p.id),
    Math.round(
      Number(p.marketValueCents) * walkAwayMultiplier(fit, trait, sellerIsHuman),
    ),
  );
}

/** How far above its own limit a club still treats a counter as negotiation. */
const SERIOUS_COUNTER = 1.25;
/** Offers a manager can have on the desk before bots wait their turn. */
const MAX_APPROACHES_PER_CLUB = 3;
/** How long a club leaves a player alone after its last approach for him. */
const APPROACH_PAUSE_MS = 10 * 24 * 3600 * 1000;

/** 5c. Approach another club directly for a player who is not for sale. */
async function sendOffers(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  rng: () => number,
  view: LeagueView,
): Promise<number> {
  if (rng() > 0.35) return 0;
  if (squad.length >= MAX_SQUAD + STARTER_ROOM) return 0;
  const [fresh] = await db.select().from(clubs).where(eq(clubs.id, club.id));
  if (!fresh) return 0;
  const budget = Math.round(fresh.balanceCents * trait.splurge);
  if (budget < 1_000_000) return 0;

  const [targets, approached, listedRows, onDesk] = await Promise.all([
    db
      .select()
      .from(players)
      .where(and(eq(players.leagueId, club.leagueId), ne(players.clubId, club.id))),
    // Asking about the same man every morning is not negotiating. The old
    // code always chose the top of one list, so a star with a refusing club
    // collected the same rejected offer from the same bot all window.
    db
      .select({ playerId: transferOffers.playerId })
      .from(transferOffers)
      .where(
        and(
          eq(transferOffers.fromClubId, club.id),
          gt(transferOffers.createdAt, new Date(Date.now() - APPROACH_PAUSE_MS)),
        ),
      ),
    db
      .select({ playerId: transferListings.playerId })
      .from(transferListings)
      .where(
        and(
          eq(transferListings.leagueId, club.leagueId),
          eq(transferListings.status, "active"),
        ),
      ),
    db
      .select({ clubId: transferOffers.toClubId })
      .from(transferOffers)
      .where(
        and(
          eq(transferOffers.leagueId, club.leagueId),
          eq(transferOffers.status, "pending"),
        ),
      ),
  ]);
  const deskOf = new Map<string, number>();
  for (const o of onDesk) deskOf.set(o.clubId, (deskOf.get(o.clubId) ?? 0) + 1);
  const skip = new Set([
    ...[...approached, ...listedRows].map((r) => r.playerId),
    // Nobody lets go of a man he signed last week.
    ...view.recent.keys(),
  ]);

  const shortlist = targets
    .map((p) => {
      const fit = p.clubId && !skip.has(p.id) ? fitFor(p, squad, trait) : null;
      return { p, fit, limit: fit ? directLimit(p, fit, trait, view) : 0 };
    })
    .filter((c): c is { p: DBPlayer; fit: Fit; limit: number } => {
      if (!c.fit || c.fit.kind === "depth" || !hasRoomFor(squad, c.fit)) return false;
      const value = Number(c.p.marketValueCents);
      // No bot sells below MIN_AI_ASKING_MULTIPLIER, so an approach that
      // cannot reach it is wasted ink.
      const sellerIsHuman = view.clubs.get(c.p.clubId!)?.aiManaged === false;
      if ((deskOf.get(c.p.clubId!) ?? 0) >= MAX_APPROACHES_PER_CLUB) return false;
      const entry = sellerIsHuman ? value : value * MIN_AI_ASKING_MULTIPLIER;
      return entry <= budget && c.limit >= entry;
    })
    .sort((a, b) => b.fit.score - a.fit.score)
    .slice(0, 4);
  if (shortlist.length === 0) return 0;

  // Not always the top name: four clubs with the same gap would otherwise all
  // chase one player and none of the other three.
  const { p: target, limit } =
    shortlist[Math.floor(rng() * rng() * shortlist.length)] ?? shortlist[0];
  const amount = Math.min(
    budget,
    limit,
    // A club knows another club will not sell a man it kept off the market at
    // cost, so it opens where the talk can start. A human gets the club's own
    // temperament instead: some open low.
    Math.round(
      Number(target.marketValueCents) *
        (view.clubs.get(target.clubId!)?.aiManaged === false
          ? trait.bidAggression
          : Math.max(1.15, trait.bidAggression)),
    ),
  );
  try {
    await db.insert(transferOffers).values({
      leagueId: club.leagueId,
      playerId: target.id,
      fromClubId: club.id,
      toClubId: target.clubId!,
      amountCents: amount,
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
    });
  } catch {
    return 0; // already has a pending offer for him
  }
  return 1;
}

/**
 * 5d. Answer the counters this club has been sent.
 *
 * Nobody did, so every counter a human or a bot named sat unanswered until the
 * window shut: 27 of 29 direct approaches in a measured season died that way.
 * The club pays the counter if it is within reach, makes one last offer if it
 * is close, and otherwise says it is out.
 */
async function answerCounters(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  view: LeagueView,
): Promise<void> {
  const open = await db
    .select({ offer: transferOffers, player: players })
    .from(transferOffers)
    .innerJoin(players, eq(players.id, transferOffers.playerId))
    .where(
      and(
        eq(transferOffers.fromClubId, club.id),
        eq(transferOffers.status, "countered"),
      ),
    );
  if (open.length === 0) return;
  const [fresh] = await db
    .select({ balance: clubs.balanceCents })
    .from(clubs)
    .where(eq(clubs.id, club.id));
  let budget = Math.round(Number(fresh?.balance ?? 0) * trait.splurge);

  for (const { offer, player } of open) {
    const settle = (set: Partial<typeof transferOffers.$inferInsert>) =>
      db
        .update(transferOffers)
        .set(set)
        .where(
          and(eq(transferOffers.id, offer.id), eq(transferOffers.status, "countered")),
        );
    const fit =
      player.clubId === offer.toClubId &&
      squad.length < MAX_SQUAD + STARTER_ROOM
        ? fitFor(player, squad, trait)
        : null;
    const limit = fit ? Math.min(budget, directLimit(player, fit, trait, view)) : 0;
    const counter = Number(offer.counterCents ?? 0);
    const amount = Number(offer.amountCents);

    if (fit && counter > 0 && counter <= limit) {
      await settle({
        amountCents: counter,
        counterCents: null,
        status: "pending",
        respondedAt: null,
        expiresAt: new Date(Date.now() + OFFER_TTL_MS),
        message: `${club.name} istediğiniz ${euroM(counter)} rakamını kabul etti.`,
      });
      budget -= counter;
    } else if (fit && limit >= amount * 1.03 && counter <= limit * SERIOUS_COUNTER) {
      // Only a counter within reach is worth a better bid. Without this,
      // asking for €900M was a free way to make any club name its ceiling.
      await settle({
        amountCents: limit,
        counterCents: null,
        status: "pending",
        respondedAt: null,
        expiresAt: new Date(Date.now() + OFFER_TTL_MS),
        message: `${club.name} teklifini artırdı. Bu son rakamları.`,
      });
    } else {
      await settle({
        status: "withdrawn",
        respondedAt: new Date(),
        message: fit
          ? `${club.name} için ${euroM(counter)} fazla, çekildiler.`
          : `${club.name} bu transferden vazgeçti.`,
      });
    }
  }
}

/**
 * 6. Answer offers this club has received. Humans get a real counterpart:
 *    a fair bid is accepted, a cheap one is countered, an insult is refused,
 *    and every answer says why.
 */
async function respondToOffers(
  club: Club,
  squad: DBPlayer[],
  trait: AiTrait,
  view: LeagueView,
  /**
   * When false, the club may only REJECT. Accepting moves a player between
   * clubs and countering names a price that becomes bindable the moment the
   * window reopens. Both are trading, and trading is what a closed window
   * stops.
   */
  marketOpen = true,
): Promise<number> {
  const incoming = await db
    .select()
    .from(transferOffers)
    .where(
      and(
        eq(transferOffers.toClubId, club.id),
        eq(transferOffers.status, "pending"),
      ),
    )
    // Two clubs after the same man: the better bid is read first, and an equal
    // one goes to whoever asked earlier.
    .orderBy(desc(transferOffers.amountCents), asc(transferOffers.createdAt));
  let handled = 0;

  for (const offer of incoming) {
    handled++;
    // Read from the live squad: a sale two offers ago changes this answer.
    const p = squad.find((s) => s.id === offer.playerId);
    const answer = (set: Partial<typeof transferOffers.$inferInsert>) =>
      db
        .update(transferOffers)
        .set({ respondedAt: new Date(), ...set })
        .where(
          and(eq(transferOffers.id, offer.id), eq(transferOffers.status, "pending")),
        );
    const reject = (reason: string) => answer({ status: "rejected", message: reason });

    if (!p) {
      await reject("Bu oyuncu artık kadromuzda değil.");
      continue;
    }
    if (!marketOpen) {
      await reject("Transfer dönemi kapalı, teklifi görüşemiyoruz.");
      continue;
    }
    // Never sell down to a squad that cannot field a team.
    if (squad.length <= HARD_MIN_SQUAD) {
      await reject("Kadromuz zaten dar, satış düşünmüyoruz.");
      continue;
    }
    // Two bots used to pass the same defender back and forth for the same fee.
    if (view.recent.get(p.id)?.clubId === club.id) {
      await reject(`${p.name} kulübe daha yeni katıldı, satılık değil.`);
      continue;
    }
    // Men already on the market count as gone.
    if (!isExpendable(p, squad.filter((s) => s.id === p.id || s.status !== "listed"))) {
      await reject(
        p.position === "GK"
          ? `${p.name} giderse kalede yedeksiz kalırız, satılık değil.`
          : `Bu mevkide zaten eksiğiz, ${p.name} satılık değil.`,
      );
      continue;
    }

    const buyer = view.clubs.get(offer.fromClubId);
    const context = buyerContext(club, buyer);
    const askingPrice = Math.round(
      Number(p.marketValueCents) * askingMultiplier(p, squad, trait, context),
    );
    const amount = Number(offer.amountCents);

    if (amount >= askingPrice) {
      // Accept: move the player and settle up, guarded at every step.
      const paid = await debitClub(offer.fromClubId, amount, undefined, {
        kind: "transfer_in",
        note: p.name,
      });
      if (!paid) {
        await reject("Rakamda anlaştık ama kasanızda bu para yok.");
        continue;
      }
      const jersey = await freeJerseyNumber(offer.fromClubId);
      const moved = await db
        .update(players)
        .set({
          clubId: offer.fromClubId,
          status: settledStatus(),
          jerseyNumber: jersey,
        })
        .where(and(eq(players.id, p.id), eq(players.clubId, club.id)))
        .returning();
      if (moved.length === 0) {
        await creditClub(offer.fromClubId, amount, undefined, {
          kind: "transfer_refund",
          note: p.name,
        });
        await reject("Bu oyuncu artık kadromuzda değil.");
        continue;
      }
      await creditClub(club.id, amount, undefined, {
        kind: "transfer_out",
        note: p.name,
      });
      await answer({ status: "accepted", message: "Teklif kabul edildi." });
      await closeDealsForPlayer(p.id, offer.id);
      await db.insert(transferHistory).values({
        leagueId: club.leagueId,
        playerId: p.id,
        fromClubId: club.id,
        toClubId: offer.fromClubId,
        priceCents: amount,
      });
      await db.insert(feedEvents).values({
        leagueId: club.leagueId,
        clubId: offer.fromClubId,
        eventType: "transfer",
        text: `${p.name}, ${club.name} kulübünden ${buyer?.name ?? "yeni kulübüne"} kulübüne geçti (${euroM(amount)}).`,
      });
      dropFrom(squad, p.id);
      view.recent.set(p.id, { clubId: offer.fromClubId, priceCents: amount });
      continue;
    }

    if (amount >= askingPrice * 0.65) {
      // Close enough to talk: name a price.
      await answer({
        status: "countered",
        counterCents: askingPrice,
        expiresAt: new Date(Date.now() + OFFER_TTL_MS),
        message: counterReason(p, squad, askingPrice, context),
      });
      continue;
    }

    await reject(refusalReason(p, squad, askingPrice));
  }
  return handled;
}

/** 7. Emergency cover so a club can always field eleven. */
async function emergencyCover(club: Club, squad: DBPlayer[]): Promise<number> {
  const fit = squad.filter((p) => isAvailable(p));
  const keepers = fit.filter((p) => p.position === "GK").length;
  if (fit.length >= 12 && keepers > 0) return 0;

  const pool = (
    await db
      .select({ player: players })
      .from(players)
      .leftJoin(
        transferListings,
        and(
          eq(transferListings.playerId, players.id),
          eq(transferListings.status, "active"),
        ),
      )
      .where(
        and(
          eq(players.leagueId, club.leagueId),
          isNull(players.clubId),
          isNull(transferListings.id),
        ),
      )
  )
    .map((row) => row.player)
    .filter((p) => isAvailable(p))
    // These cost nothing, so they are stopgaps: the weakest who can stand in,
    // never the best unattached player in the league for free.
    .sort((a, b) => a.overall - b.overall);

  const have = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of fit) have[p.position]++;
  let count = fit.length;
  let signed = 0;
  while (count < 13 || have.GK === 0) {
    // Whichever line is shortest of a full team gets the next body.
    const want = (["GK", "DEF", "MID", "FWD"] as const)
      .filter((pos) => pool.some((p) => p.position === pos))
      .sort((a, b) => have[a] / STARTERS[a] - have[b] / STARTERS[b])[0];
    if (!want || (count >= 13 && want !== "GK")) break;
    const [p] = pool.splice(pool.findIndex((x) => x.position === want), 1);
    const claimed = await db
      .update(players)
      .set({
        clubId: club.id,
        status: "active",
        jerseyNumber: await freeJerseyNumber(club.id),
      })
      .where(and(eq(players.id, p.id), isNull(players.clubId)))
      .returning();
    if (claimed.length === 0) continue;
    squad.push(claimed[0]);
    have[want]++;
    count++;
    signed++;
  }
  return signed;
}

export type AiTickResult = {
  clubsManaged: number;
  listed: number;
  bidsPlaced: number;
  signed: number;
  bought: number;
  offersSent: number;
  offersHandled: number;
  emergency: number;
  emergencySales: number;
  released: number;
  trained: number;
  hired: number;
  upgraded: number;
  sponsored: number;
};

/**
 * Run the AI for every club without an active human manager.
 *
 * `force` skips the once-per-day guard (used by tests).
 */
export async function runAiManagers(
  opts: { leagueId?: string; force?: boolean } = {},
): Promise<AiTickResult> {
  const now = new Date();
  const today = dayStamp(now);

  // Hand dormant human clubs to the AI before deciding who to manage.
  // syncInactiveManagers existed but nothing in production ever called it —
  // there was no cron route and no other caller, so an abandoned club stayed
  // abandoned forever no matter how long its manager had been gone.
  await syncInactiveManagers(opts.leagueId ? { leagueId: opts.leagueId } : {});

  const managed = await db
    .select()
    .from(clubs)
    .where(
      opts.leagueId
        ? and(eq(clubs.leagueId, opts.leagueId), eq(clubs.aiManaged, true))
        : eq(clubs.aiManaged, true),
    );

  // Which leagues are in a transfer window, looked up once for the whole
  // sweep. runAiManagers never touched the leagues table before; without this
  // the bots would keep trading straight through a closed window while every
  // human action was refused, which is worse than having no window at all.
  const leagueRows = await db
    .select({
      id: leagues.id,
      weekNumber: leagues.weekNumber,
      seasonLength: leagues.seasonLength,
    })
    .from(leagues)
    .where(
      opts.leagueId ? eq(leagues.id, opts.leagueId) : sql`true`,
    );
  const windowByLeague = new Map(
    leagueRows.map((l) => [l.id, transferWindow(l)]),
  );

  const result: AiTickResult = {
    clubsManaged: 0,
    listed: 0,
    bidsPlaced: 0,
    signed: 0,
    bought: 0,
    offersSent: 0,
    offersHandled: 0,
    emergency: 0,
    emergencySales: 0,
    released: 0,
    trained: 0,
    hired: 0,
    upgraded: 0,
    sponsored: 0,
  };

  // One picture of each league for the whole sweep; signings made during the
  // sweep are written back into it so two bots do not chase the same man.
  const views = new Map<string, LeagueView>();

  for (const club of managed) {
    // Idempotency: one full tick per club per day, so a retried cron does
    // not let a bot buy twice.
    if (!opts.force && club.aiLastRunAt) {
      if (dayStamp(club.aiLastRunAt) >= today) continue;
    }
    const claimed = await db
      .update(clubs)
      .set({ aiLastRunAt: now })
      .where(
        and(
          eq(clubs.id, club.id),
          club.aiLastRunAt
            ? eq(clubs.aiLastRunAt, club.aiLastRunAt)
            : isNull(clubs.aiLastRunAt),
        ),
      )
      .returning();
    if (!opts.force && claimed.length === 0) continue;

    const trait = traitForClub(club.id);
    const rng = dailyRng(club.id, today);
    const squad = await db
      .select()
      .from(players)
      .where(eq(players.clubId, club.id));

    // Everything that puts a player on the market or acquires one waits for
    // the window. emergencyCover and emergencySales deliberately do NOT: a
    // club with ten players or a club €50M in the red has to be able to dig
    // itself out, and a window that can trap a club in an unplayable state is
    // a rule that breaks the game rather than shaping it.
    const marketOpen = windowByLeague.get(club.leagueId)?.open ?? true;
    let view = views.get(club.leagueId);
    if (!view) {
      view = await loadLeagueView(club.leagueId, now);
      views.set(club.leagueId, view);
    }

    result.emergency += await emergencyCover(club, squad);
    // respondToOffers accepts pending offers, and accepting is a complete
    // inter-club transfer — debit, move, credit, history row. It used to run
    // ABOVE this flag, so a bot honoured offers while the market was shut
    // while the identical human action (respondToTransferOffer) was refused.
    // Same act, two answers, depending on who performed it.
    //
    // Rejecting stays available while closed: that is unwinding a commitment,
    // like withdrawing a listing or a bid, and leaving offers unanswered would
    // only make them pile up.
    result.offersHandled += await respondToOffers(club, squad, trait, view, marketOpen);
    result.emergencySales += await emergencySales(club, squad, trait);
    if (marketOpen) {
      await answerCounters(club, squad, trait, view);
      result.released += await releaseSurplus(club, squad, trait, view);
      result.listed += await listSurplus(club, squad, trait, rng, view);
      result.listed += await listQualitySurplus(club, squad, trait, rng, view);
      result.bidsPlaced += await bidOnAuctions(club, squad, trait, rng, view);
      result.signed += await signFreeAgents(club, squad, trait, view);
      result.bought += await buyFromMarket(club, squad, trait, rng, view);
      result.offersSent += await sendOffers(club, squad, trait, rng, view);
    }

    const dev = await developClub(club, squad, trait, rng);
    result.trained += dev.trained;
    result.hired += dev.hired;
    result.upgraded += dev.upgraded;
    result.sponsored += dev.sponsored;

    // Re-read the squad after all the trading so the team sheet reflects it.
    const finalSquad = await db
      .select()
      .from(players)
      .where(eq(players.clubId, club.id));
    await manageTeamSheet(club, finalSquad, trait, rng);
    result.clubsManaged++;
  }

  // Expire stale offers league-wide.
  await db
    .update(transferOffers)
    .set({ status: "expired" })
    .where(
      and(
        // A counter nobody answered dies too; it used to sit there for ever.
        inArray(transferOffers.status, ["pending", "countered"]),
        lt(transferOffers.expiresAt, now),
        ...(opts.leagueId ? [eq(transferOffers.leagueId, opts.leagueId)] : []),
      ),
    );

  return result;
}
