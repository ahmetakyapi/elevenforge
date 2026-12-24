"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { FACILITY_NAME, upgradeCostCents, type Facility } from "@/lib/facilities";
import { purchaseFacilityLevel } from "@/lib/money";
import { feedEvents } from "@/lib/schema";
import { requireLeagueContext } from "@/lib/session";
import { euroM } from "@/lib/utils";

async function upgrade(facility: Facility) {
  const { club, league } = await requireLeagueContext();
  const level = club[facility];
  const cost = upgradeCostCents(level);
  if (cost === null) return { ok: false as const, error: "Tesis zaten en üst seviyede." };
  const newLevel = level + 1;
  const done = await purchaseFacilityLevel(club.id, facility, level, cost, undefined, {
    kind: "facility",
    note: `${FACILITY_NAME[facility]}, Seviye ${newLevel}`,
  });
  if (!done) return { ok: false as const, error: `Bütçe yetersiz (${euroM(cost)} gerek).` };
  if (facility === "stadiumLevel") {
    await db.insert(feedEvents).values({
      leagueId: league.id,
      clubId: club.id,
      eventType: "morale",
      text: `${club.name} stadyumunu büyüttü, yeni seviye ${newLevel}.`,
    });
  }
  revalidatePath("/dashboard");
  return { ok: true as const, newLevel };
}

export async function upgradeStadium() {
  return upgrade("stadiumLevel");
}

export async function upgradeTraining() {
  return upgrade("trainingLevel");
}
