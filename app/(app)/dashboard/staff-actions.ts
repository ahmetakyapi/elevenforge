"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { debitClub } from "@/lib/money";
import { clubs, feedEvents } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { parseStaffJson, staffById, type StaffRole } from "@/lib/staff";
import { euroM } from "@/lib/utils";

const ROLE_LABEL: Record<StaffRole, string> = {
  headCoach: "başantrenör",
  physio: "fizyoterapist",
  scout: "baş kaşif",
};

class Refusal extends Error {}

/** Görevleri yeniden yazar. Bu arada başka bir istek yazdıysa hiçbir şey değişmez. */
async function assign(
  exec: Pick<typeof db, "update">,
  club: { id: string; staffJson: string | null },
  role: StaffRole,
  memberId: string | null,
): Promise<boolean> {
  const now = parseStaffJson(club.staffJson);
  const slot = (r: StaffRole) => (now[r] ? { id: now[r].id } : null);
  const next = { headCoach: slot("headCoach"), physio: slot("physio"), scout: slot("scout") };
  next[role] = memberId ? { id: memberId } : null;
  const written = await exec
    .update(clubs)
    .set({ staffJson: JSON.stringify(next) })
    .where(
      and(eq(clubs.id, club.id), sql`${clubs.staffJson} IS NOT DISTINCT FROM ${club.staffJson}`),
    )
    .returning();
  return written.length > 0;
}

/** Görevdekinin yerine yenisini alır; bedeli bir kez, peşin ödenir. */
export async function hireStaff(input: { staffId: string }) {
  const ctx = await requireLeagueContext();
  const member = staffById(input.staffId);
  if (!member) return { ok: false as const, error: "Personel bulunamadı." };
  if (parseStaffJson(ctx.club.staffJson)[member.role]?.id === member.id) {
    return { ok: false as const, error: `${member.name} zaten görevde.` };
  }
  try {
    await db.transaction(async (tx) => {
      const paid = await debitClub(ctx.club.id, member.hireCostCents, tx, {
        kind: "staff",
        note: member.name,
      });
      if (!paid) throw new Refusal(`Bütçe yetersiz (${euroM(member.hireCostCents)} gerek).`);
      if (!(await assign(tx, ctx.club, member.role, member.id))) {
        throw new Refusal("Ekibin az önce değişti. Sayfayı yenileyip tekrar dene.");
      }
      await tx.insert(feedEvents).values({
        leagueId: ctx.league.id,
        clubId: ctx.club.id,
        eventType: "morale",
        text: `${ctx.club.name} kulübünde yeni ${ROLE_LABEL[member.role]}: ${member.name}.`,
      });
    });
  } catch (err) {
    if (err instanceof Refusal) return { ok: false as const, error: err.message };
    throw err;
  }
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function fireStaff(input: { role: StaffRole }) {
  const ctx = await requireLeagueContext();
  if (!Object.hasOwn(ROLE_LABEL, input.role) || !parseStaffJson(ctx.club.staffJson)[input.role]) {
    return { ok: false as const, error: "Bu görevde kimse yok." };
  }
  if (!(await assign(db, ctx.club, input.role, null))) {
    return { ok: false as const, error: "Ekibin az önce değişti. Sayfayı yenileyip tekrar dene." };
  }
  revalidatePath("/dashboard");
  return { ok: true as const };
}
