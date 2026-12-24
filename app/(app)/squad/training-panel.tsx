"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, CircleAlert, Dumbbell, Handshake, Target } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { ATTR_LABEL, overallShare, primaryAttr, TRAINABLE, type TrainableAttr } from "@/lib/attributes";
import { weeklyGain } from "@/lib/progression";
import type { FriendlyAllowance } from "@/lib/queries/friendlies";
import type { Player } from "@/types";
import { TaskRow } from "../dashboard/task-row";
import { playFriendly, setTrainingFocus, toggleTraining } from "./actions";
import { Dialog } from "./dialog";
import { dec, GROUPS } from "./shared";
import s from "./squad.module.css";

type Club = { trainingLevel: number; coachTier: number };

/** Antrenman işinin attığı zarla aynı hesap; haftalık puan olarak. */
const gainOf = (p: Player, club: Club) =>
  weeklyGain({ age: p.age, overall: p.ovr, potential: p.pot, morale: p.mor ?? 3, fitness: p.fit ?? 90 }, club);

/** Bu alanda çalışmak genel gücü ne sıklıkla artırır, seçeneğin yanında. */
const shareNote = (p: Player, a: TrainableAttr) => {
  const share = overallShare(p.role, p.pos, a);
  return share >= 0.95 ? " (gücü artırır)" : share >= 0.3 ? " (gücü bazen artırır)" : "";
};

/** Kaleciye şut, saha oyuncusuna kalecilik çalıştırmanın anlamı yok. */
const focusOptions = (p: Player) =>
  TRAINABLE.filter((a) => (p.pos === "GK" ? ["goalkeeping", "physical", "pace"].includes(a) : a !== "goalkeeping"));

/** Kadronun iki işi: haftalık antrenman ve günlük dostluk maçı. */
export function TrainingRows({
  squad,
  trainingLevel,
  coachTier,
  friendly,
}: Club & { squad: Player[]; friendly: FriendlyAllowance }) {
  const [open, setOpen] = useState<"training" | "friendly" | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const fail = (body: string) => toast({ icon: <CircleAlert size={18} />, title: "Olmadı", body, accent: "var(--danger)" });

  const slots = useMemo(() => {
    const club = { trainingLevel, coachTier };
    return GROUPS.map(({ pos, label }) => {
      const line = squad.filter((p) => p.pos === pos);
      const active = line.find((p) => p.status === "training");
      // Boş yere öneri: kalan payı en çok olan değil, haftada en çok gelişecek
      // olan. Satıştaki oyuncuyu sunucu geri çevirir, önerilmez.
      const pick = line.filter((p) => !p.status && p.id).sort((a, b) => gainOf(b, club) - gainOf(a, club))[0];
      const p = active ?? pick;
      return { pos, label, p, active: !!active, gain: p ? gainOf(p, club) : 0 };
    });
  }, [squad, trainingLevel, coachTier]);
  const empty = slots.filter((x) => !x.active && x.p).length;

  // Dostluk maçı en yorgun oyuncunun işine yarar.
  const tired = useMemo(
    () =>
      squad
        .filter((p) => p.id && p.status !== "injured" && p.status !== "suspended" && p.status !== "listed")
        .sort((a, b) => (a.fit ?? 100) - (b.fit ?? 100))
        .slice(0, 5),
    [squad],
  );

  const toggle = (p: Player, adding: boolean) =>
    startTransition(async () => {
      const res = await toggleTraining(p.id!);
      if (!res.ok) return fail(res.error);
      toast({
        icon: adding ? <Dumbbell size={18} /> : <Check size={18} />,
        title: adding ? "Antrenmana Alındı" : "Antrenmandan Çıktı",
        body: p.n,
        accent: "var(--emerald)",
      });
    });

  const focus = (p: Player, attr: TrainableAttr) =>
    startTransition(async () => {
      const res = await setTrainingFocus({ playerId: p.id!, focus: attr });
      if (!res.ok) return fail(res.error);
      toast({ icon: <Target size={18} />, title: "Çalışma Alanı Değişti", body: `${p.n}: ${ATTR_LABEL[attr]}`, accent: "var(--accent)" });
    });

  const runFriendly = (p: Player) =>
    startTransition(async () => {
      const res = await playFriendly(p.id!);
      if (!res.ok) return fail(res.error);
      toast({
        icon: <Check size={18} />,
        title: res.ovrBump ? `${p.n} Gelişti` : "Dostluk Maçı Oynandı",
        body: `${p.n}: kondisyon ${res.fitness}${res.ovrBump ? ", gücü bir puan arttı" : ""}. ${res.remaining} hakkın kaldı.`,
        accent: "var(--emerald)",
      });
    });

  const left = friendly.remaining > 0;
  return (
    <div className={`glass ${s.work}`}>
      <TaskRow
        Icon={Dumbbell}
        title="Antrenman"
        note={empty > 0 ? `${empty} mevkide yer boş` : "Dört mevkide de çalışan var"}
        waiting={empty > 0}
        onOpen={() => setOpen("training")}
      />
      <TaskRow
        Icon={Handshake}
        title="Dostluk Maçı"
        note={left ? `Bugün ${friendly.remaining} hakkın var` : "Hakların 24 saat içinde yenilenir"}
        onOpen={() => setOpen("friendly")}
      />

      {open === "training" && (
        <Dialog title="Antrenman" sub="Her mevkiden bir oyuncu gelişir. Başkasını seçmek için kadroda adına dokun." onClose={() => setOpen(null)}>
          <ul className={s.jobs}>
            {slots.map(({ pos, label, p, active, gain }) => (
              <li key={pos}>
                <div>
                  <b>{p?.n ?? "Uygun oyuncu yok"}</b>
                  <p>{label}{p && `, gücü ${p.ovr}, haftada +${dec(gain)}`}</p>
                </div>
                {p && active && (
                  <select
                    className="input"
                    aria-label={`${p.n} hangi alanda çalışsın`}
                    disabled={pending}
                    value={p.trainingFocus ?? primaryAttr(p.role, p.pos)}
                    onChange={(e) => focus(p, e.target.value as TrainableAttr)}
                  >
                    {focusOptions(p).map((a) => (
                      <option key={a} value={a}>{ATTR_LABEL[a]}{shareNote(p, a)}</option>
                    ))}
                  </select>
                )}
                {p && (
                  <button type="button" className={active ? "btn btn-ghost" : "btn"} disabled={pending} onClick={() => toggle(p, !active)}>
                    {active ? "Çıkar" : "Antrenmana Al"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {open === "friendly" && (
        <Dialog
          title="Dostluk Maçı"
          sub={
            left
              ? `Kondisyonu ve morali yükseltir, €150K tutar. Bugün ${friendly.remaining}/${friendly.cap} hakkın var.`
              : "Bugünkü hakların bitti, 24 saat içinde yenilenir."
          }
          onClose={() => setOpen(null)}
        >
          <ul className={s.jobs}>
            {tired.map((p) => (
              <li key={p.id}>
                <div>
                  <b>{p.n}</b>
                  <p>Kondisyon {p.fit ?? 0}, moral {p.mor ?? 0}/5</p>
                </div>
                <button type="button" className="btn" disabled={pending || !left} onClick={() => runFriendly(p)}>Oynat</button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </div>
  );
}
