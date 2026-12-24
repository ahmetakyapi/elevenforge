"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, CircleAlert, Dumbbell, Handshake, Target } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { ATTR_LABEL, overallShare, TRAINABLE, type TrainableAttr } from "@/lib/attributes";
import { FRIENDLY_DRAIN, FRIENDLY_MIN_FITNESS, seasonEndOverall } from "@/lib/progression";
import { roleName } from "@/lib/role-names";
import { learnableRoles, parseFocus } from "@/lib/training-focus";
import type { FriendlyAllowance } from "@/lib/queries/friendlies";
import type { Player } from "@/types";
import { TaskRow } from "../dashboard/task-row";
import { playFriendly, setTrainingFocus, toggleTraining } from "./actions";
import { Dialog } from "./dialog";
import { GROUPS } from "./shared";
import s from "./squad.module.css";

type Club = { trainingLevel: number; coachTier: number; weeksLeft: number };

const asTrainee = (p: Player) => ({
  ...p,
  position: p.pos,
  secondaryRoles: p.secondaryRoles ?? [],
  overall: p.ovr,
  potential: p.pot,
  morale: p.mor ?? 3,
  fitness: p.fit ?? 90,
});

/** Antrenman işinin attığı zarla aynı hesap: böyle devam ederse sezon sonundaki güç. */
function expected(p: Player, club: Club): number {
  const focus = parseFocus(asTrainee(p));
  if (!("attr" in focus)) return p.ovr;
  return seasonEndOverall(asTrainee(p), club, club.weeksLeft, overallShare(p.role, p.pos, focus.attr));
}

/** Satırın altındaki tek cümle: neye çalışıyor, nereye varır. */
function outlook(p: Player, club: Club): string {
  const focus = parseFocus(asTrainee(p));
  if ("role" in focus) {
    const days = learnableRoles(asTrainee(p)).find((r) => r.role === focus.role)?.days ?? 0;
    return `${roleName(focus.role)} mevkisini öğreniyor, ${Math.max(1, days - focus.day)} gün kaldı`;
  }
  const end = Math.round(expected(p, club));
  return end > p.ovr ? `Gücü ${p.ovr}, sezon sonunda yaklaşık ${end}` : `Gücü ${p.ovr}, sezon sonuna kadar pek değişmez`;
}

/** Bu alanda çalışmak genel gücü ne sıklıkla artırır, seçeneğin yanında. */
const shareNote = (p: Player, a: TrainableAttr) => {
  const share = overallShare(p.role, p.pos, a);
  return share >= 0.95 ? " (gücü artırır)" : share >= 0.3 ? " (gücü bazen artırır)" : "";
};

/** Kaleciye şut, saha oyuncusuna kalecilik çalıştırmanın anlamı yok. */
const focusOptions = (p: Player) =>
  TRAINABLE.filter((a) => (p.pos === "GK" ? ["goalkeeping", "physical", "pace"].includes(a) : a !== "goalkeeping"));

/** Listede önerilen yeni mevki sayısı; en çabuk öğrenilenler. */
const NEW_ROLES = 5;

const focusValue = (p: Player) => {
  const now = parseFocus(asTrainee(p));
  return "role" in now ? `role:${now.role}` : now.attr;
};

/** Kadronun iki işi: haftalık antrenman ve günlük dostluk maçı. */
export function TrainingRows({
  squad,
  trainingLevel,
  coachTier,
  weeksLeft,
  friendly,
}: Club & { squad: Player[]; friendly: FriendlyAllowance }) {
  const [open, setOpen] = useState<"training" | "friendly" | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const fail = (body: string) => toast({ icon: <CircleAlert size={18} />, title: "Olmadı", body, accent: "var(--danger)" });

  const club = useMemo(() => ({ trainingLevel, coachTier, weeksLeft }), [trainingLevel, coachTier, weeksLeft]);
  const slots = useMemo(() => {
    return GROUPS.map(({ pos, label }) => {
      const line = squad.filter((p) => p.pos === pos);
      const active = line.find((p) => p.status === "training");
      // Boş yere öneri: kalan payı en çok olan değil, haftada en çok gelişecek
      // olan. Satıştaki oyuncuyu sunucu geri çevirir, önerilmez.
      const pick = line.filter((p) => !p.status && p.id).sort((a, b) => expected(b, club) - b.ovr - (expected(a, club) - a.ovr))[0];
      const p = active ?? pick;
      return { pos, label, p, active: !!active };
    });
  }, [squad, club]);
  const empty = slots.filter((x) => !x.active && x.p).length;

  // Dostluk maçı ligde az oynayan dinç oyuncunun işine yarar.
  const idle = useMemo(
    () =>
      squad
        .filter((p) => p.id && (!p.status || p.status === "training") && (p.fit ?? 0) >= FRIENDLY_MIN_FITNESS)
        .sort((a, b) => (a.form?.length ?? 0) - (b.form?.length ?? 0) || b.pot - b.ovr - (a.pot - a.ovr))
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

  const focus = (p: Player, choice: string) =>
    startTransition(async () => {
      const res = await setTrainingFocus({ playerId: p.id!, focus: choice });
      if (!res.ok) return fail(res.error);
      toast({ icon: <Target size={18} />, title: "Çalışma Alanı Değişti", body: `${p.n}: ${choice.startsWith("role:") ? roleName(choice.slice(5)) : ATTR_LABEL[choice as TrainableAttr]}`, accent: "var(--accent)" });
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
            {slots.map(({ pos, label, p, active }) => (
              <li key={pos}>
                <div>
                  <b>{p?.n ?? "Uygun oyuncu yok"}</b>
                  <p>{p ? outlook(p, club) : label}</p>
                </div>
                {p && active && (
                  <select
                    className="input"
                    aria-label={`${p.n} hangi alanda çalışsın`}
                    disabled={pending}
                    value={focusValue(p)}
                    onChange={(e) => focus(p, e.target.value)}
                  >
                    {focusOptions(p).map((a) => (
                      <option key={a} value={a}>{ATTR_LABEL[a]}{shareNote(p, a)}</option>
                    ))}
                    {learnableRoles(asTrainee(p)).slice(0, NEW_ROLES).map(({ role, days }) => (
                      <option key={role} value={`role:${role}`}>Yeni mevki: {roleName(role)} ({days} gün)</option>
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
              ? `Süre bulamayan oyuncu maç oynar: gelişir, morali artar, kondisyonu ${FRIENDLY_DRAIN} düşer. €150K tutar.`
              : "Bugünkü hakların bitti, 24 saat içinde yenilenir."
          }
          onClose={() => setOpen(null)}
        >
          <ul className={s.jobs}>
            {idle.map((p) => (
              <li key={p.id}>
                <div>
                  <b>{p.n}</b>
                  <p>Gücü {p.ovr}, kondisyonu {p.fit ?? 0}</p>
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
