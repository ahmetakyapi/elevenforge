"use client";

import { TriangleAlert, Zap } from "lucide-react";
import { useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { playNextRound } from "./actions";

export function PlayNextRoundButton({ week }: { week: number }) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  return (
    <button
      type="button"
      className="btn"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          const res = await playNextRound(week);
          if (res.ok) {
            toast({
              icon: <Zap size={18} />,
              title: `Hafta ${res.weekNumber} oynandı`,
              body: res.growth ?? `${res.simulated} maç oynandı${res.newspaper ? ", gazete yayında" : ""}`,
              accent: "var(--emerald)",
            });
          } else {
            toast({
              icon: <TriangleAlert size={18} />,
              title: "Hafta oynanamadı",
              body: res.error,
              accent: "var(--danger)",
            });
          }
        });
      }}
    >
      <Zap size={16} strokeWidth={1.7} />
      {pending ? "Maçlar oynanıyor…" : "Sıradaki Haftayı Oyna"}
    </button>
  );
}
