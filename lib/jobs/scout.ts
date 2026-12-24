/**
 * Kaşifler: gönder, dönenleri raporla, rapordaki adaylardan birini imzala.
 *
 * Bir kaşif üç saatte döner, baş kaşifin her kademesi yarım saat kısaltır. Rapor
 * üç adaydır ve biri imzalanır: satın alabileceğin bir forvet, belki yıldız
 * olacak bir genç, sıradan bir yedek.
 */
import { and, asc, eq, inArray, lt, lte, sql } from "drizzle-orm";
import { attributesFor } from "@/lib/attributes";
import { db } from "@/lib/db";
import { updateRows, withRetry } from "@/lib/db-batch";
import { marketValueCents } from "@/lib/economy";
import { seasonProgress } from "@/lib/market-quality";
import { debitClub } from "@/lib/money";
import { freshName, generatePlayer, rollSecondaryRoles } from "@/lib/player-gen";
import { pushScoutReports } from "@/lib/push-dispatch";
import { clubs, feedEvents, leagues, players, scouts, transferHistory } from "@/lib/schema";
import { findScoutCandidates, type ScoutPoolPlayer } from "@/lib/scout-pool";
import { parseStaffJson } from "@/lib/staff";
import { transferWindow, windowClosedError } from "@/lib/transfer-window";
import type { Position } from "@/types";

/**
 * Raporun geçerli kaldığı süre. İki transfer dönemi arası en çok on beş maç
 * günü sürer; dönem kapalıyken gelen rapor bir sonraki dönemi görmeli.
 */
const REPORT_DAYS = 21;
const CANDIDATES_PER_REPORT = 3;
const TRIP_HOURS = 3;
const HOURS_PER_TIER = 0.5;
const MAX_IN_FIELD = 3;
const SCOUT_FEE_CENTS = 50_000_000;
const POSITIONS: readonly Position[] = ["GK", "DEF", "MID", "FWD"];

type ScoutCandidate = {
  name: string;
  nat: string;
  position: Position;
  role: string;
  secondaryRoles: string[];
  age: number;
  overall: number;
  potential: number;
  pace: number;
  shooting: number;
  passing: number;
  defending: number;
  physical: number;
  goalkeeping: number;
  /** Gerçek futbolcu: yaşı ve mevkisi lib/scout-pool.ts içindeki kaydından gelir. */
  real?: boolean;
  marketValueCents: number;
};

/**
 * Kulübün kaşif ekibinin görebildiği seviye.
 *
 * Baş kaşif erişim satın alır: bu görevde kimse yokken en üst seviyedeki isimler
 * rapora girmez, çünkü o ligi izleyen kimse yoktur. Sezon ilerledikçe pencere
 * pazarla aynı eğride genişler. Raporların sekizde biri beklenenden iyi çıkar.
 */
function scoutReach(tier: number, progress: number, r: () => number) {
  const base = 0.34 + tier * 0.11 + progress * 0.22;
  const luck = r() < 0.12 ? 0.28 * r() + 0.1 : (r() - 0.5) * 0.22;
  const band = Math.max(0.08, Math.min(1, base + luck));
  const maxOverall = Math.round(70 + band * 25);
  return { minOverall: Math.max(66, maxOverall - 10), maxOverall, tier: band };
}

function realCandidate(p: ScoutPoolPlayer): ScoutCandidate {
  return {
    name: p.name,
    nat: p.nat,
    position: p.position,
    role: p.role,
    secondaryRoles: rollSecondaryRoles(p.role),
    age: p.age,
    overall: p.overall,
    potential: p.potential,
    ...attributesFor(p.overall, p.role),
    real: true,
    marketValueCents: marketValueCents(p.overall, p.potential, p.age, p.position),
  };
}

/**
 * Tarife uyan gerçek oyuncu kalmadıysa uydurulan aday. Adı da uydurmadır:
 * tanınan bir ada yanlış yaş yazıldığı an bütün rapor inandırıcılığını yitirir.
 */
function inventedCandidate(
  position: Position,
  nation: string,
  ages: [number, number],
  tier: number,
  taken: Set<string>,
): ScoutCandidate {
  const named = freshName(taken, Math.random, undefined, nation);
  const { nationality, ...player } = generatePlayer({
    name: named.name,
    nationality: named.nat,
    position,
    age: ages[0] + Math.floor(Math.random() * (ages[1] - ages[0] + 1)),
    quality: tier,
  });
  return { ...player, nat: nationality, real: false };
}

function readReport(raw: string | null): ScoutCandidate[] | null {
  try {
    const list = JSON.parse(raw ?? "[]") as ScoutCandidate[];
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

type Refused = { ok: false; error: string };

/** Yazılanı geri almak için işlemin içinden atılır, dışarıda cevaba çevrilir. */
class Refusal extends Error {}

const refuse = (error: string): Refused => ({ ok: false, error });

/** Ücreti keser, kaşifi yola çıkarır: ikisi birlikte olur ya da hiçbiri. */
export async function sendScout(params: {
  leagueId: string;
  clubId: string;
  targetNationality: string;
  targetPosition: Position | "ANY";
  ageMin: number;
  ageMax: number;
}): Promise<{ ok: true; scoutId: string } | Refused> {
  try {
    return await db.transaction(async (tx) => {
      // Kasadan para kesen ifade kulüp satırını kilitler: aynı anda basılan iki
      // düğmeden ikincisi sayımı birincinin yolladığı kaşifle yapar.
      const paid = await debitClub(params.clubId, SCOUT_FEE_CENTS, tx, {
        kind: "scout",
        note: "Kaşif görevi",
      });
      if (!paid) throw new Refusal("Bütçe yetersiz.");
      const inField = await tx
        .select({ id: scouts.id })
        .from(scouts)
        .where(and(eq(scouts.clubId, params.clubId), eq(scouts.status, "active")));
      if (inField.length >= MAX_IN_FIELD) {
        throw new Refusal("Aynı anda en fazla 3 kaşif gönderebilirsin.");
      }
      const [club] = await tx
        .select({ staffJson: clubs.staffJson })
        .from(clubs)
        .where(eq(clubs.id, params.clubId));
      const tier = parseStaffJson(club?.staffJson ?? null).scout?.tier ?? 0;
      const hours = Math.max(1, TRIP_HOURS - tier * HOURS_PER_TIER);
      const [row] = await tx
        .insert(scouts)
        .values({ ...params, returnsAt: new Date(Date.now() + hours * 3600 * 1000) })
        .returning();
      return { ok: true as const, scoutId: row.id };
    });
  } catch (err) {
    if (err instanceof Refusal) return refuse(err.message);
    throw err;
  }
}

/** Dönme saati gelen kaşiflerin raporunu yazar. */
export async function processScoutReturns(
  opts: { leagueId?: string; now?: Date } = {},
): Promise<{ returned: number }> {
  const now = opts.now ?? new Date();
  const scope = opts.leagueId ? eq(scouts.leagueId, opts.leagueId) : undefined;
  await db
    .update(scouts)
    .set({ status: "expired" })
    .where(
      and(
        scope,
        eq(scouts.status, "returned"),
        lt(scouts.returnsAt, new Date(now.getTime() - REPORT_DAYS * 24 * 3600 * 1000)),
      ),
    );

  const due = await db
    .select({
      scout: scouts,
      clubName: clubs.name,
      owner: clubs.ownerUserId,
      staffJson: clubs.staffJson,
      weekNumber: leagues.weekNumber,
      seasonLength: leagues.seasonLength,
    })
    .from(scouts)
    .innerJoin(clubs, eq(clubs.id, scouts.clubId))
    .innerJoin(leagues, eq(leagues.id, scouts.leagueId))
    .where(and(scope, eq(scouts.status, "active"), lte(scouts.returnsAt, now)))
    .orderBy(asc(scouts.returnsAt));
  if (due.length === 0) return { returned: 0 };

  /*
    Ligde oynayan ya da başka bir raporda duran isim ikinci kez yazılmaz. Aynı
    ligin iki kulübü aynı yıldızı ayrı raporlardan imzalarsa ligde ondan iki
    tane olurdu.
  */
  const leagueIds = [...new Set(due.map((d) => d.scout.leagueId))];
  const [roster, open] = await Promise.all([
    db
      .select({ leagueId: players.leagueId, name: players.name })
      .from(players)
      .where(inArray(players.leagueId, leagueIds)),
    db
      .select({ leagueId: scouts.leagueId, resultsJson: scouts.resultsJson })
      .from(scouts)
      .where(and(inArray(scouts.leagueId, leagueIds), eq(scouts.status, "returned"))),
  ]);
  const takenIn = new Map(leagueIds.map((id) => [id, new Set<string>()]));
  for (const p of roster) takenIn.get(p.leagueId)!.add(p.name);
  for (const s of open) {
    for (const c of readReport(s.resultsJson) ?? []) takenIn.get(s.leagueId)!.add(c.name);
  }

  const reports = due.map((d) => {
    const { scout } = d;
    const taken = takenIn.get(scout.leagueId)!;
    const tier = parseStaffJson(d.staffJson).scout?.tier ?? 0;
    const target = scout.targetPosition as Position | "ANY";
    const candidates = Array.from({ length: CANDIDATES_PER_REPORT }, () => {
      const reach = scoutReach(tier, seasonProgress(d), Math.random);
      const search = (minOverall: number) =>
        findScoutCandidates({
          nat: scout.targetNationality,
          position: target,
          ageMin: scout.ageMin,
          ageMax: scout.ageMax,
          minOverall,
          maxOverall: reach.maxOverall,
          exclude: taken,
          today: now,
        });
      // Aralıkta kimse yoksa daha zayıf gerçek oyuncu, uydurma isimden iyidir.
      const inRange = search(reach.minOverall);
      const real = inRange.length > 0 ? inRange : search(0);
      const position = target === "ANY" ? POSITIONS[Math.floor(Math.random() * POSITIONS.length)] : target;
      const candidate =
        real.length > 0
          ? realCandidate(real[Math.floor(Math.random() * real.length)])
          : inventedCandidate(
              position,
              scout.targetNationality,
              [scout.ageMin, scout.ageMax],
              reach.tier,
              taken,
            );
      taken.add(candidate.name);
      return candidate;
    });
    return { id: scout.id, status: "returned" as const, resultsJson: JSON.stringify(candidates) };
  });
  const returned = await updateRows(
    db,
    scouts,
    reports,
    ["status", "resultsJson"],
    sql`${scouts.status} = 'active'`,
  );
  if (returned === 0) return { returned: 0 };
  await db.insert(feedEvents).values(
    due.map((d) => ({
      leagueId: d.scout.leagueId,
      clubId: d.scout.clubId,
      eventType: "scout" as const,
      text: `Kaşif ${CANDIDATES_PER_REPORT} adayla döndü.`,
    })),
  );
  await pushScoutReports(due.map((d) => ({ name: d.clubName, ownerUserId: d.owner })));
  return { returned };
}

/**
 * Rapordaki adaylardan birini imzalar.
 *
 * `callerClubId` oturumdan gelir ve şarttır: yoksa bir başkasının kaşif kimliğini
 * gönderen kişi o kulübe istemediği bir oyuncunun parasını ödetirdi. Rapor, para
 * ve oyuncu aynı işlemde yazılır; biri olmazsa hiçbiri olmaz.
 */
export async function claimScoutPlayer(
  callerClubId: string,
  scoutId: string,
  candidateIndex: number,
): Promise<{ ok: true; playerId: string } | Refused> {
  const [row] = await db
    .select({
      scout: scouts,
      weekNumber: leagues.weekNumber,
      seasonLength: leagues.seasonLength,
    })
    .from(scouts)
    .innerJoin(leagues, eq(leagues.id, scouts.leagueId))
    .where(eq(scouts.id, scoutId));
  if (!row) return refuse("Geçersiz kaşif");
  const { scout } = row;
  if (scout.clubId !== callerClubId) return refuse("Bu kaşif senin değil.");
  if (scout.status === "claimed") return refuse("Bu kaşif raporu zaten kullanıldı.");
  if (scout.status !== "returned") return refuse("Geçersiz kaşif");
  // Rapor her zaman okunur, imza transfer dönemini bekler.
  const window = transferWindow(row);
  if (!window.open) return windowClosedError(window);
  if (!scout.resultsJson) return refuse("Aday yok");
  const candidates = readReport(scout.resultsJson);
  if (!candidates) return refuse("Kaşif raporu okunamadı.");
  const c = Number.isInteger(candidateIndex) ? candidates[candidateIndex] : undefined;
  if (!c) return refuse("Aday bulunamadı");

  try {
    return await withRetry(() =>
      db.transaction(async (tx) => {
        const claimed = await tx
          .update(scouts)
          .set({ status: "claimed" })
          .where(and(eq(scouts.id, scoutId), eq(scouts.status, "returned")))
          .returning();
        if (claimed.length === 0) throw new Refusal("Bu kaşif raporu zaten kullanıldı.");
        const paid = await debitClub(scout.clubId, c.marketValueCents, tx, {
          kind: "scout",
          note: c.name,
        });
        if (!paid) throw new Refusal("Bütçe yetersiz");
        const [namesake] = await tx
          .select({ id: players.id })
          .from(players)
          .where(and(eq(players.leagueId, scout.leagueId), eq(players.name, c.name)))
          .limit(1);
        if (namesake) {
          throw new Refusal(`${c.name} bu arada ligde bir kulübe katıldı. Başka bir aday seç.`);
        }
        const [signed] = await tx
          .insert(players)
          .values({
            leagueId: scout.leagueId,
            clubId: scout.clubId,
            name: c.name,
            position: c.position,
            role: c.role,
            age: c.age,
            nationality: c.nat,
            overall: c.overall,
            potential: c.potential,
            // Rapor ne yazdıysa o oyuncu gelir. Nitelik taşımayan çok eski
            // raporlarda reytinge göre üretilir.
            ...(typeof c.pace === "number"
              ? {
                  pace: c.pace,
                  shooting: c.shooting,
                  passing: c.passing,
                  defending: c.defending,
                  physical: c.physical,
                  goalkeeping: c.goalkeeping,
                }
              : attributesFor(c.overall, c.role)),
            secondaryRoles: JSON.stringify(c.secondaryRoles ?? []),
            marketValueCents: c.marketValueCents,
            jerseyNumber: sql`(SELECT MIN(n) FROM generate_series(1, 99) AS n
              WHERE n NOT IN (SELECT jersey_number FROM players
                WHERE club_id = ${scout.clubId}::uuid AND jersey_number IS NOT NULL))`,
          })
          .returning();
        // Deftere geçer: nereden geldiği sayfasında görünür, bu hafta alındığı
        // fiyatın üstüne bir bota satılamaz.
        await tx.insert(transferHistory).values({
          leagueId: scout.leagueId,
          playerId: signed.id,
          fromClubId: null,
          toClubId: scout.clubId,
          priceCents: c.marketValueCents,
        });
        await tx.update(scouts).set({ claimedPlayerId: signed.id }).where(eq(scouts.id, scoutId));
        return { ok: true as const, playerId: signed.id };
      }),
    );
  } catch (err) {
    if (err instanceof Refusal) return refuse(err.message);
    throw err;
  }
}
