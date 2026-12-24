/**
 * Günün iki işi: antrenman (iyileşme, dinlenme, gelişim) ve sponsor haftası.
 *
 * İkisi de lig başına birkaç ifadeyle biter. Oyuncu başına ayrı sorgu, ağ
 * gecikmesiyle çarpılınca görevi süresine sığdırmıyordu.
 */
import { and, eq, isNotNull, lte, sql } from "drizzle-orm";
import { overallShare, primaryAttr, type TrainableAttr } from "@/lib/attributes";
import { db } from "@/lib/db";
import { execRows, recordset, updateRows, withRetry } from "@/lib/db-batch";
import { recoveredStatus } from "@/lib/engine/apply-match";
import { secondaryRolesOf } from "@/lib/formations";
import { GROWTH_SOURCE, growthLines, writeGains, type Gain } from "@/lib/growth";
import { postEntries } from "@/lib/money";
import { growthChance, type ProgressionContext } from "@/lib/progression";
import { roleName } from "@/lib/role-names";
import { clubs, feedEvents, leagues, players } from "@/lib/schema";
import { parseStaffJson } from "@/lib/staff";
import { daysToLearn, parseFocus, roleFocus } from "@/lib/training-focus";
import { euroM } from "@/lib/utils";
import { claimTick, tickWindow, type Tick } from "./tick";

type JobOptions = {
  leagueId?: string;
  /** Nöbeti atlar: testler bir oturumda haftalarca gün oynatır. */
  force?: boolean;
  tick?: Tick;
};

async function leagueIds(only?: string): Promise<string[]> {
  if (only) return [only];
  return (await db.select({ id: leagues.id }).from(leagues)).map((l) => l.id);
}

export type TrainingResult = {
  promoted: number;
  healed: number;
  fitnessBumped: number;
  /** Gücü artanlar, kulüp kulüp tek cümle. */
  lines: Array<{ clubId: string; text: string }>;
};

/**
 * Günlük antrenman. Tek bir lig için, gün verilmeden çağrılırsa nöbetsizdir:
 * bu bilinçli bir el işidir. Zamanlayıcıdan gelen çağrı günde bir kez işler.
 */
export async function runDailyTraining(opts: JobOptions = {}): Promise<TrainingResult> {
  const total: TrainingResult = { promoted: 0, healed: 0, fitnessBumped: 0, lines: [] };
  const guarded = !opts.force && (opts.tick !== undefined || !opts.leagueId);
  for (const id of await leagueIds(opts.leagueId)) {
    if (guarded && !(await claimTick(`training:${id}`, opts.tick))) continue;
    const day = await trainLeague(id, opts.tick?.at ?? new Date());
    total.promoted += day.promoted;
    total.healed += day.healed;
    total.fitnessBumped += day.fitnessBumped;
    total.lines.push(...day.lines);
  }
  return total;
}

async function trainLeague(leagueId: string, at: Date): Promise<TrainingResult> {
  const clubRows = await db
    .select({
      id: clubs.id,
      ownerUserId: clubs.ownerUserId,
      trainingLevel: clubs.trainingLevel,
      staffJson: clubs.staffJson,
    })
    .from(clubs)
    .where(eq(clubs.leagueId, leagueId));
  const contextOf = new Map<string, ProgressionContext>(
    clubRows.map((c) => [
      c.id,
      {
        trainingLevel: c.trainingLevel,
        coachTier: parseStaffJson(c.staffJson).headCoach?.tier ?? 0,
      },
    ]),
  );

  const healed = await db
    .update(players)
    .set({ status: recoveredStatus, injuryUntil: null })
    .where(
      and(
        eq(players.leagueId, leagueId),
        eq(players.status, "injured"),
        isNotNull(players.injuryUntil),
        lte(players.injuryUntil, at),
      ),
    )
    .returning();

  /*
    Depo ne kadar boşsa gece o kadar dolar. Herkese sabit +8 verilirken maç dokuz
    on puan götürüyordu, her as oyuncu sezon ortasında dibe iniyordu. Böyle takım
    bir yerde dengelenir: normal ayarlarla sürekli oynayan 90 civarında, tam presle
    70 civarında kalır; genç yaşlıdan biraz çabuk toparlar.

    Sakat oyuncu dinlenmez, kondisyonu erir: bir haftalık sakat 80'lerde, uzun
    süreli 60'ta döner, ilk maçında dinlendirmek bir karardır.

    Dipteki moral de kendiliğinden kalkar, iyi antrenörle daha çabuk. Yoksa kötü
    gidişteki takım yalnız batardı: moral düşük reytingle iner, düşük moral
    reytingi düşürür. Yüksek moral da kendiliğinden biraz söner, yoksa kazanan
    takım sezon boyu tepede kalıyordu.
  */
  const [rested] = await execRows<{ n: number }>(
    db,
    sql`WITH rested AS (
      UPDATE players SET
        fitness = CASE WHEN players.status = 'injured'
          THEN LEAST(players.fitness, GREATEST(60, players.fitness - 2))
          ELSE LEAST(100, players.fitness + ROUND(
            (5 + (100 - players.fitness) * 0.25)
            * CASE WHEN players.age <= 23 THEN 1.12 WHEN players.age >= 32 THEN 0.88 ELSE 1 END)::int)
          END,
        morale = players.morale
          + CASE WHEN players.morale < 3 AND random() < COALESCE(v.mend, 0) THEN 1
              WHEN players.morale > 3 AND random() < 0.07 * (players.morale - 3) THEN -1 ELSE 0 END
      FROM players p LEFT JOIN ${recordset(
        [...contextOf].map(([id, c]) => ({ club_id: id, mend: 0.3 + c.coachTier * 0.17 })),
        { club_id: "uuid", mend: "float8" },
      )} ON v.club_id = p.club_id
      WHERE players.id = p.id AND p.league_id = ${leagueId}::uuid
        AND (p.fitness < 100 OR p.status = 'injured' OR (p.morale <> 3 AND p.club_id IS NOT NULL))
      RETURNING p.fitness AS was, players.fitness AS now
    ) SELECT count(*) FILTER (WHERE now > was)::int AS n FROM rested`,
  );

  const { promoted, lines } = await developTrainees(leagueId, contextOf);
  // Yalnız menajeri olan kulübe yazılır: botun antrenman günlüğünü okuyan yok.
  const managed = new Set(clubRows.filter((c) => c.ownerUserId).map((c) => c.id));
  const told = lines.filter((l) => managed.has(l.clubId));
  if (told.length > 0) {
    await db.insert(feedEvents).values(
      told.map((l) => ({ leagueId, ...l, eventType: "morale" as const, createdAt: at })),
    );
  }
  return { promoted, healed: healed.length, fitnessBumped: Number(rested?.n ?? 0), lines };
}

/**
 * Antrenman yuvasındaki oyuncuların günü.
 *
 * Özellik çalışan zar atar: kazanan zar seçilen özelliği yükseltir, çoğu zaman
 * gücü de (ne sıklıkla olduğu, o özelliğin oyuncunun işindeki payıdır). Mevki
 * öğrenen zar atmaz, bir gün ilerler: öğrenirken gücü artmaz, takas budur.
 */
async function developTrainees(
  leagueId: string,
  contextOf: Map<string, ProgressionContext>,
): Promise<Pick<TrainingResult, "promoted" | "lines">> {
  const trainees = await db
    .select()
    .from(players)
    .where(and(eq(players.leagueId, leagueId), eq(players.status, "training")));

  const gains: Gain[] = [];
  const lessons: Array<{ id: string; trainingFocus: string; secondaryRoles: string }> = [];
  const learned: TrainingResult["lines"] = [];
  for (const p of trainees) {
    const focus = parseFocus(p);
    const primary = primaryAttr(p.role, p.position);
    if ("role" in focus) {
      const day = focus.day + 1;
      const done = day >= daysToLearn(p, focus.role);
      const roles = secondaryRolesOf(p);
      lessons.push({
        id: p.id,
        trainingFocus: done ? primary : roleFocus(focus.role, day),
        secondaryRoles: JSON.stringify(done ? [...new Set([...roles, focus.role])] : roles),
      });
      if (done && p.clubId) {
        learned.push({
          clubId: p.clubId,
          text: `${GROWTH_SOURCE.training}: ${p.name} artık ${roleName(focus.role)} mevkisinde de oynar.`,
        });
      }
      continue;
    }
    if (Math.random() >= growthChance(p, contextOf.get(p.clubId ?? ""))) continue;
    // 99'daki özellik çalışılmaz ama gün boşa gitmez.
    const attr: TrainableAttr = p[focus.attr] >= 99 ? primary : focus.attr;
    const up = p.overall < 99 && Math.random() < overallShare(p.role, p.position, attr);
    gains.push({ player: p, attr, up });
  }
  await writeGains(db, gains);
  await updateRows(db, players, lessons, ["trainingFocus", "secondaryRoles"], sql`players.status = 'training'`);
  return { promoted: gains.length, lines: [...growthLines("training", gains), ...learned] };
}

type Contract = Record<string, unknown> & {
  name: string;
  seasonBonusCents: number;
  weeksLeft: number;
};

/** Okunamayan sözleşme null döner: tahmini bir bedel ödenmez, sözleşme kapanır. */
function readContract(json: string): Contract | null {
  try {
    const c = JSON.parse(json) as Contract;
    return Number.isFinite(c?.weeksLeft) && Number.isFinite(c?.seasonBonusCents) ? c : null;
  } catch {
    return null;
  }
}

/**
 * Sponsor haftası. Maaş, sözleşme ve faiz oyundan kalktı (lib/economy.ts); geriye
 * menajerin seçtiği tek şey kaldı: sponsor. Maç başı ödemesi maç günü yazılır,
 * burada hafta sayılır ve süresi dolan sözleşmenin sezon bonusu ödenir.
 *
 * Bu oyunda her gün bir hafta oynanır, bu yüzden iş maç günü başına bir kez
 * çalışır. Kulüpler parayla aynı işlemde kapılır: yeniden denenen görev ikinci
 * bir hafta düşmez, ikinci bir bonus ödemez.
 */
export async function runWeeklyEconomy(opts: JobOptions = {}): Promise<{ clubs: number }> {
  let ticked = 0;
  for (const id of await leagueIds(opts.leagueId)) ticked += await sponsorWeek(id, opts);
  return { clubs: ticked };
}

async function sponsorWeek(leagueId: string, opts: JobOptions): Promise<number> {
  const { at, before } = tickWindow(opts.tick);
  const due = opts.force
    ? sql``
    : sql`AND (last_economy_run_at IS NULL OR last_economy_run_at < ${before.toISOString()}::timestamptz)`;
  return withRetry(() =>
    db.transaction(async (tx) => {
      const claimed = await execRows<{ id: string; name: string; deal: string | null }>(
        tx,
        sql`UPDATE clubs SET last_economy_run_at = ${at.toISOString()}::timestamptz
          WHERE league_id = ${leagueId}::uuid ${due}
          RETURNING id, name, active_sponsor_json AS deal`,
      );
      const signed = claimed.flatMap((c) =>
        c.deal ? [{ id: c.id, name: c.name, contract: readContract(c.deal) }] : [],
      );
      const over = signed.flatMap((c) =>
        c.contract && c.contract.weeksLeft <= 1 ? [{ ...c, contract: c.contract }] : [],
      );
      await updateRows(
        tx,
        clubs,
        signed.map(({ id, contract }) => ({
          id,
          activeSponsorJson:
            contract && contract.weeksLeft > 1
              ? JSON.stringify({ ...contract, weeksLeft: contract.weeksLeft - 1 })
              : null,
        })),
        ["activeSponsorJson"],
      );
      await postEntries(
        tx,
        leagueId,
        over.map(({ id, contract }) => ({
          clubId: id,
          kind: "sponsor" as const,
          amountCents: contract.seasonBonusCents,
          note: "Sponsor sezon bonusu",
        })),
      );
      if (over.length > 0) {
        await tx.insert(feedEvents).values(
          over.map(({ id, name, contract }) => ({
            leagueId,
            clubId: id,
            eventType: "morale" as const,
            text: `${name}, ${contract.name} sponsorluğunu tamamladı ve ${euroM(contract.seasonBonusCents)} sezon bonusu aldı.`,
          })),
        );
      }
      return claimed.length;
    }),
  );
}
