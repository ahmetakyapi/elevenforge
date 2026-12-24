"use client";

import { Building2, Dumbbell, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "./dialog";
import { TaskRow } from "./task-row";
import s from "./decisions.module.css";
import { upgradeStadium, upgradeTraining } from "./upgrade-actions";

const COST_BY_LEVEL = [0, 500_000_000, 1_000_000_000, 2_000_000_000, 4_000_000_000, 0];
const fmtM = (cents: number) => `€${+(cents / 100_000_000).toFixed(1).replace(".", ",")}M`;

export function UpgradeWidget({
  stadiumLevel,
  trainingLevel,
}: {
  stadiumLevel: number;
  trainingLevel: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const upgrade = (kind: "stadium" | "training") => {
    startTransition(async () => {
      const fn = kind === "stadium" ? upgradeStadium : upgradeTraining;
      const res = await fn();
      if (!res.ok) {
        toast({ icon: <TriangleAlert size={18} />, title: "Yapılamadı", body: res.error, accent: "var(--danger)" });
        return;
      }
      toast({
        icon: kind === "stadium" ? <Building2 size={18} /> : <Dumbbell size={18} />,
        title: kind === "stadium" ? "Stadyum yükseltildi" : "Tesis yükseltildi",
        body: `Yeni seviye ${res.newLevel}`,
        accent: "var(--emerald)",
      });
    });
  };

  const places = [
    {
      kind: "stadium" as const,
      Icon: Building2,
      label: "Stadyum",
      level: stadiumLevel,
      effect: `Ev avantajı +${(0.5 * (stadiumLevel - 1) + 2.5).toFixed(1).replace(".", ",")}`,
    },
    {
      kind: "training" as const,
      Icon: Dumbbell,
      label: "Antrenman Tesisi",
      level: trainingLevel,
      effect: "Gençler daha hızlı gelişir",
    },
  ];

  return (
    <>
      <TaskRow
        Icon={Building2}
        title="Tesisler"
        note={`Stadyum ${stadiumLevel}, antrenman ${trainingLevel}. seviyede`}
        onOpen={() => setOpen(true)}
      />
      {open && (
        <Dialog title="Tesisler" sub="Her tesis en çok 5. seviyeye çıkar." onClose={() => setOpen(false)} locked={pending}>
          <div className={s.rows}>
            {places.map((p) => {
              const maxed = p.level >= 5;
              return (
                <div key={p.kind} className={s.row}>
                  <p.Icon size={20} strokeWidth={1.6} aria-hidden />
                  <div>
                    <b>
                      {p.label}, {p.level}. Seviye
                    </b>
                    <p>{p.effect}</p>
                  </div>
                  <button type="button" className="btn" disabled={maxed || pending} onClick={() => upgrade(p.kind)}>
                    {maxed ? "En Üst Seviye" : `Yükselt, ${fmtM(COST_BY_LEVEL[p.level] ?? 0)}`}
                  </button>
                </div>
              );
            })}
          </div>
        </Dialog>
      )}
    </>
  );
}
