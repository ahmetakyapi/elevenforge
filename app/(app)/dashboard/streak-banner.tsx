"use client";

import { useTransition } from "react";
import { Flame, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import type { StreakInfo } from "@/lib/queries/dashboard";
import s from "./dashboard.module.css";
import { claimDailyReward } from "./streak-actions";
import { fmtEUR } from "@/lib/utils";

export function StreakBanner({ streak }: { streak: StreakInfo }) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();

  if (streak.streak === 0 || !streak.rewardAvailable) return null;

  const claim = () =>
    startTransition(async () => {
      const res = await claimDailyReward();
      if (res.ok) {
        toast({
          icon: <Flame size={18} />,
          title: `${streak.streak}. gün ödülü`,
          body: `+${fmtEUR(res.granted)} kasaya girdi`,
          accent: "var(--gold)",
        });
        router.refresh();
      } else {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "Ödül alınamadı",
          body: res.error,
          accent: "var(--muted)",
        });
      }
    });

  return (
    <div className={s.task} data-static>
      <Flame size={20} strokeWidth={1.6} aria-hidden />
      <span className={s.taskText}>
        <b>Günlük Ödül</b>
        <span>{streak.streak}. gün, {fmtEUR(streak.rewardEur)}</span>
      </span>
      <button type="button" className="btn btn-sm" disabled={pending} onClick={claim}>
        {pending ? "Alınıyor…" : "Ödülü Al"}
      </button>
    </div>
  );
}
