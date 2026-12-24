"use server";

import { revalidatePath } from "next/cache";
import { playNextWeek } from "@/lib/jobs/game-loop";
import { requireLeagueContext } from "@/lib/session";

/**
 * Sıradaki haftayı beklemeden oynatır; tam bir oyun günü geçer. Lig ayarı kapalıysa
 * kimse, kurucuya bırakıldıysa yalnız kurucu basabilir: tek bir menajer herkesin
 * sezonunu ileri saramasın. `week` ekranda yazan haftadır, iki kez basılan düğme
 * iki hafta oynatmaz.
 */
export async function playNextRound(week?: number) {
  const ctx = await requireLeagueContext();
  if (!ctx.league.manualAdvanceEnabled) {
    return {
      ok: false as const,
      error: "Bu ligde maçlar her gün saatinde kendiliğinden oynanır. Kurucu lig ayarlarından elle oynatmayı açabilir.",
    };
  }
  if (ctx.league.commissionerOnlyAdvance && ctx.league.createdByUserId !== ctx.user.id) {
    return { ok: false as const, error: "Sadece lig kurucusu haftayı ileri sarabilir." };
  }
  const played = await playNextWeek(ctx.league.id, Number.isInteger(week) ? week : undefined);
  if (!played.ok) return played;
  revalidatePath("/", "layout");
  const { day } = played;
  return {
    ok: true as const,
    weekNumber: day.weekNumber ?? 0,
    simulated: day.simulated,
    newspaper: day.newspaper,
    trained: day.trained?.promoted ?? 0,
    /** Bu hafta kendi kadronda kim gelişti. */
    growth: day.trained?.lines.find((l) => l.clubId === ctx.club.id)?.text ?? null,
    scoutReturned: day.scoutReturned,
    econRan: day.econRan,
    rolled: played.rolled,
  };
}
