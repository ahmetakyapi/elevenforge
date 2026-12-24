/**
 * Atomic club money operations.
 *
 * Every balance change in the game must go through here. The rule that makes
 * this safe under 10-12 concurrent managers is that the guard and the write
 * live in the *same* statement:
 *
 *     UPDATE clubs SET balance_cents = balance_cents - $amt
 *      WHERE id = $club AND balance_cents >= $amt
 *
 * A read-then-write (`balanceCents: club.balanceCents - cost`) is never
 * acceptable: two actions that both read €10M and both write €10M-€8M leave
 * the club at €2M having spent €16M, and any credit landing between the read
 * and the write is erased entirely (lost update).
 */
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { execRows, recordset, type Exec } from "@/lib/db-batch";
import { clubLedger, clubs, type LedgerKind } from "@/lib/schema";

/**
 * Minimal structural type satisfied by both `db` and a drizzle transaction
 * handle, so callers can opt into running inside a transaction. `insert` is
 * part of it because the ledger row must land in the SAME transaction as the
 * balance change it describes — a ledger that can be committed without its
 * money move, or vice versa, is worse than no ledger.
 */
export type Executor = Pick<typeof db, "update" | "insert">;

/**
 * What a money move was for.
 *
 * Every balance change already flows through this file, so this is the one
 * place that can answer "where did the money go" without instrumenting a
 * dozen call sites and hoping none is ever forgotten. The kind is required,
 * not optional: an unlabelled entry would show up on the Finans page as an
 * unexplained number, which is exactly the state the page exists to fix.
 *
 * THE ENTRY IS WRITTEN ONLY WHEN THE MONEY ACTUALLY MOVED. A refused debit
 * (insufficient funds) returns false and writes nothing — a ledger row for a
 * transaction that never happened would break the invariant the page and the
 * tests both rest on: for any club, the sum of its ledger equals the change in
 * its balance.
 */
export type MoneyReason = {
  kind: LedgerKind;
  /** Short Turkish description shown on the Finans page, e.g. a player name. */
  note?: string;
  /**
   * Optional breakdown for a single balance statement that represents several
   * distinct things at once — the weekly economy moves one net delta made of
   * wages, staff salaries, interest and a sponsor payment. Writing four
   * separate UPDATEs instead would be four round trips per club, and the
   * header of lib/jobs/training.ts exists precisely because per-row writes
   * timed out against Neon.
   *
   * MUST sum to the amount actually moved, or the reconciliation invariant
   * (SUM(ledger) == change in balance) silently breaks. Enforced below.
   */
  split?: Array<{ kind: LedgerKind; amountCents: number; note?: string }>;
};

/**
 * Record a completed money move.
 *
 * `row` is the club as it exists AFTER the write, straight from the same
 * statement's RETURNING clause — so the resulting balance is exact and costs
 * no extra query, and `leagueId` comes along for free rather than being
 * threaded through every caller.
 */
async function writeLedger(
  exec: Executor,
  row: { id: string; leagueId: string; balanceCents: number },
  amountCents: number,
  reason: MoneyReason | undefined,
): Promise<void> {
  if (!reason) return;
  const balanceAfterCents = Number(row.balanceCents);

  if (reason.split && reason.split.length > 0) {
    const total = reason.split.reduce((sum, part) => sum + part.amountCents, 0);
    if (Math.round(total) !== Math.round(amountCents)) {
      throw new Error(
        `Defter dökümü tutmuyor: ${total} != ${amountCents} (${reason.kind}).`,
      );
    }
    const rows = reason.split
      .filter((part) => Math.round(part.amountCents) !== 0)
      .map((part) => ({
        leagueId: row.leagueId,
        clubId: row.id,
        kind: part.kind,
        amountCents: Math.round(part.amountCents),
        balanceAfterCents,
        note: part.note ?? null,
      }));
    if (rows.length > 0) await exec.insert(clubLedger).values(rows);
    return;
  }

  await exec.insert(clubLedger).values({
    leagueId: row.leagueId,
    clubId: row.id,
    kind: reason.kind,
    amountCents,
    balanceAfterCents,
    note: reason.note ?? null,
  });
}

/** Reject NaN/Infinity/negative/fractional money before it reaches bigint. */
export function normalizeAmount(amountCents: number): number {
  if (typeof amountCents !== "number" || !Number.isFinite(amountCents)) {
    throw new Error("Geçersiz tutar.");
  }
  const rounded = Math.round(amountCents);
  if (rounded < 0) throw new Error("Tutar negatif olamaz.");
  if (rounded > Number.MAX_SAFE_INTEGER) throw new Error("Tutar çok büyük.");
  return rounded;
}

/**
 * Charge a club. Returns false (without touching the balance) when the club
 * cannot afford it — callers must treat false as "transaction refused" and
 * abort whatever they were about to hand over.
 */
export async function debitClub(
  clubId: string,
  amountCents: number,
  exec: Executor = db,
  reason?: MoneyReason,
): Promise<boolean> {
  const amt = normalizeAmount(amountCents);
  if (amt === 0) return true;
  const rows = await exec
    .update(clubs)
    .set({ balanceCents: sql`${clubs.balanceCents} - ${amt}` })
    .where(and(eq(clubs.id, clubId), gte(clubs.balanceCents, amt)))
    .returning();
  if (rows.length === 0) return false; // refused: no money moved, no entry
  await writeLedger(exec, rows[0], -amt, reason);
  return true;
}

/** Pay a club. Always succeeds; credits never need an affordability guard. */
export async function creditClub(
  clubId: string,
  amountCents: number,
  exec: Executor = db,
  reason?: MoneyReason,
): Promise<void> {
  const amt = normalizeAmount(amountCents);
  if (amt === 0) return;
  const rows = await exec
    .update(clubs)
    .set({ balanceCents: sql`${clubs.balanceCents} + ${amt}` })
    .where(eq(clubs.id, clubId))
    .returning();
  if (rows.length === 0) return; // club vanished mid-flight
  await writeLedger(exec, rows[0], amt, reason);
}

/**
 * Buy one level of a facility: charge and increment in a single statement.
 *
 * The level guard is what makes it safe against a double submit — the second
 * request no longer matches `level = expected` and so buys nothing — and the
 * balance guard does the same for affordability. Both must be in the SAME
 * statement as the write, which is why this cannot go through debitClub.
 *
 * Shared by the human upgrade action and the AI manager so there is one
 * implementation rather than two subtly different ones.
 */
export async function purchaseFacilityLevel(
  clubId: string,
  facility: "stadiumLevel" | "trainingLevel",
  currentLevel: number,
  costCents: number,
  exec: Executor = db,
  reason?: MoneyReason,
): Promise<boolean> {
  const cost = normalizeAmount(costCents);
  const column =
    facility === "stadiumLevel" ? clubs.stadiumLevel : clubs.trainingLevel;
  const rows = await exec
    .update(clubs)
    .set({
      [facility]: currentLevel + 1,
      balanceCents: sql`${clubs.balanceCents} - ${cost}`,
    })
    .where(
      and(
        eq(clubs.id, clubId),
        eq(column, currentLevel),
        gte(clubs.balanceCents, cost),
      ),
    )
    .returning();
  if (rows.length === 0) return false;
  await writeLedger(exec, rows[0], -cost, reason);
  return true;
}

/**
 * Apply a signed delta that is allowed to push the balance negative — used by
 * the weekly economy, where wages must still be charged to a club that cannot
 * pay them (going into the red is a game state, not an error).
 */
export async function adjustClubBalance(
  clubId: string,
  deltaCents: number,
  exec: Executor = db,
  reason?: MoneyReason,
): Promise<void> {
  if (!Number.isFinite(deltaCents)) throw new Error("Geçersiz tutar.");
  const delta = Math.round(deltaCents);
  if (delta === 0) return;
  const rows = await exec
    .update(clubs)
    .set({ balanceCents: sql`${clubs.balanceCents} + ${delta}` })
    .where(eq(clubs.id, clubId))
    .returning();
  if (rows.length === 0) return;
  await writeLedger(exec, rows[0], delta, reason);
}

/** One signed line of a batch: negative is money out, positive is money in. */
export type MoneyEntry = {
  clubId: string;
  kind: LedgerKind;
  amountCents: number;
  note?: string;
};

/** The entries as rows of `e`, numbered so a club's lines keep their order. */
function entrySet(entries: MoneyEntry[]) {
  return recordset(
    entries.map((e, seq) => ({
      club_id: e.clubId,
      kind: e.kind,
      amount: Math.round(e.amountCents),
      note: e.note ?? null,
      seq,
    })),
    { club_id: "uuid", kind: "ledger_kind", amount: "bigint", note: "text", seq: "int" },
    "e",
  );
}

/*
  Every line of a batch shows the balance as it stood after THAT line, so a
  club's page reads as a running account even when three of its lines were
  written by one statement. `moved` holds the balance after all of them.
*/
const RUNNING_BALANCE = sql`moved.balance_cents - COALESCE(SUM(entry.amount) OVER (
  PARTITION BY entry.club_id ORDER BY entry.seq
  ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING), 0)::bigint`;

function checkEntries(entries: MoneyEntry[]): MoneyEntry[] {
  for (const e of entries) {
    if (!Number.isFinite(e.amountCents)) throw new Error("Geçersiz tutar.");
  }
  return entries.filter((e) => Math.round(e.amountCents) !== 0);
}

/**
 * Post many entries for one league in a single statement: every balance and
 * every ledger row together.
 *
 * Match day pays 36 clubs, up to three lines each. One statement per line was
 * a hundred round trips; this is one. Like `adjustClubBalance` it may push a
 * club into the red, so it is for money the game moves (gate receipts,
 * sponsors, prizes), never for something a manager chose to buy.
 */
export async function postEntries(
  exec: Exec,
  leagueId: string,
  entries: MoneyEntry[],
): Promise<void> {
  const rows = checkEntries(entries);
  if (rows.length === 0) return;
  await execRows(
    exec,
    sql`WITH entry AS MATERIALIZED (SELECT * FROM ${entrySet(rows)}),
      moved AS (
        UPDATE clubs SET balance_cents = clubs.balance_cents + s.total
        FROM (SELECT club_id, SUM(amount)::bigint AS total FROM entry GROUP BY club_id) s
        WHERE clubs.id = s.club_id AND clubs.league_id = ${leagueId}::uuid
        RETURNING clubs.id, clubs.balance_cents
      )
      INSERT INTO club_ledger (league_id, club_id, kind, amount_cents, balance_after_cents, note, created_at)
      SELECT ${leagueId}::uuid, entry.club_id, entry.kind, entry.amount, ${RUNNING_BALANCE},
        entry.note, now() + entry.seq * interval '1 microsecond'
      FROM entry JOIN moved ON moved.id = entry.club_id`,
  );
}

/** What one club buys in a batch of investments. */
export type Investment = {
  clubId: string;
  staffJson: string | null;
  trainingLevel: number;
  stadiumLevel: number;
  lines: Array<{ kind: LedgerKind; costCents: number; note?: string }>;
};

/**
 * Staff and facilities for many clubs in one statement. Each club is charged
 * the sum of its lines, and only if it can cover all of them: the guard sits
 * in the same UPDATE as the money, as everywhere else in this file.
 *
 * Returns the ids of the clubs that paid.
 */
export async function investForClubs(
  exec: Exec,
  leagueId: string,
  buys: Investment[],
): Promise<string[]> {
  const wanted = buys.filter((b) => b.lines.length > 0);
  if (wanted.length === 0) return [];
  const entries = wanted.flatMap((b) =>
    b.lines.map((l) => ({
      clubId: b.clubId,
      kind: l.kind,
      amountCents: -normalizeAmount(l.costCents),
      note: l.note,
    })),
  );
  const paid = await execRows<{ id: string }>(
    exec,
    sql`WITH entry AS MATERIALIZED (SELECT * FROM ${entrySet(checkEntries(entries))}),
      moved AS (
        UPDATE clubs SET balance_cents = clubs.balance_cents + s.total,
          staff_json = v.staff_json, training_level = v.training_level, stadium_level = v.stadium_level
        FROM ${recordset(
          wanted.map((b) => ({
            club_id: b.clubId,
            staff_json: b.staffJson,
            training_level: b.trainingLevel,
            stadium_level: b.stadiumLevel,
          })),
          { club_id: "uuid", staff_json: "text", training_level: "int", stadium_level: "int" },
        )}
        JOIN (SELECT club_id, SUM(amount)::bigint AS total FROM entry GROUP BY club_id) s ON s.club_id = v.club_id
        WHERE clubs.id = v.club_id AND clubs.league_id = ${leagueId}::uuid
          AND clubs.balance_cents + s.total >= 0
        RETURNING clubs.id, clubs.balance_cents
      ),
      written AS (
        INSERT INTO club_ledger (league_id, club_id, kind, amount_cents, balance_after_cents, note, created_at)
        SELECT ${leagueId}::uuid, entry.club_id, entry.kind, entry.amount, ${RUNNING_BALANCE},
          entry.note, now() + entry.seq * interval '1 microsecond'
        FROM entry JOIN moved ON moved.id = entry.club_id
      )
      SELECT id FROM moved`,
  );
  return paid.map((r) => r.id);
}

/**
 * Close the books and reopen them at a new balance, for every club at once.
 *
 * The one money write that is not a transaction. Every other path here moves
 * an amount between a club and the world and cares deeply about what the
 * balance was beforehand — that is the entire point of the guarded delta. The
 * season roll does something different: it ENDS the accounting period. Last
 * season's balance is not carried forward and is not netted against anything;
 * it simply stops existing, and a new one is set from the club's prestige.
 * See lib/economy.ts for why the balance resets rather than accumulating.
 *
 * It still lives in this file, and it still writes a ledger row, because the
 * invariant is "every balance change is recorded here" and a reset is a
 * balance change. Doing it with a bare `db.update` in the season job — which
 * is what it looked like at first — would have been the first money write in
 * the game with no record attached, and scripts/test-exploits.ts is right to
 * refuse it.
 *
 * The ledger entry is the DELTA, not the new balance, so the sum-of-entries
 * invariant survives the reset.
 */
export async function resetClubBalances(
  exec: Exec,
  leagueId: string,
  budgets: Array<{ clubId: string; opensAtCents: number }>,
): Promise<void> {
  if (budgets.length === 0) return;
  await execRows(
    exec,
    sql`WITH book AS MATERIALIZED (
        SELECT clubs.id, clubs.balance_cents AS was, v.balance AS opens
        FROM clubs JOIN ${recordset(
          budgets.map((b) => ({
            club_id: b.clubId,
            balance: normalizeAmount(b.opensAtCents),
          })),
          { club_id: "uuid", balance: "bigint" },
        )} ON v.club_id = clubs.id
        WHERE clubs.league_id = ${leagueId}::uuid
        FOR UPDATE OF clubs
      ),
      opened AS (
        UPDATE clubs SET balance_cents = book.opens FROM book WHERE clubs.id = book.id
      )
      INSERT INTO club_ledger (league_id, club_id, kind, amount_cents, balance_after_cents, note)
      SELECT ${leagueId}::uuid, id, 'other', opens - was, opens, ${SEASON_BUDGET_NOTE}
      FROM book WHERE opens <> was`,
  );
}

/** The ledger line that marks a season's opening budget. */
export const SEASON_BUDGET_NOTE = "Sezon açılış bütçesi";
