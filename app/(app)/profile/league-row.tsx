"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, TriangleAlert } from "lucide-react";
import { switchLeagueAction } from "@/app/(app)/switch-league-action";
import { CrestMark } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import type { ManagerProfile } from "@/lib/queries/manager-profile";
import s from "./profile.module.css";

/** Satır o lige geçer. Eskiden hepsi /dashboard'a, yani açık olan lige gidiyordu. */
export function LeagueRow({ league: l }: { league: ManagerProfile["ownedLeagues"][number] }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const open = () =>
    startTransition(async () => {
      if (!l.isCurrent) {
        const res = await switchLeagueAction({ leagueId: l.leagueId });
        if (!res.ok) {
          toast({
            icon: <TriangleAlert size={18} />,
            title: "Lig açılamadı",
            body: res.error ?? "Birazdan yeniden dene.",
            accent: "var(--danger)",
          });
          return;
        }
      }
      router.push("/dashboard");
    });

  return (
    <button type="button" className={s.league} onClick={open} disabled={pending}>
      <CrestMark club={{ color: l.clubColor, color2: l.clubColor2, short: l.clubShort }} size={40} />
      <span className={s.leagueName}>
        {l.leagueName}
        <small>
          {l.clubName}, Sezon {l.seasonNumber}, Hafta {l.weekNumber}
          {l.isCommissioner && ", kurucu"}
        </small>
      </span>
      <span className={s.stat}>
        {l.rank}. sırada
      </span>
      <ChevronRight size={18} strokeWidth={1.8} aria-hidden />
    </button>
  );
}
