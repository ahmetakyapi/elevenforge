"use client";

/** Oyuncu penceresi: neyi iyi yapar, hazır mı, antrenmana girsin mi. */
import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Dumbbell } from "lucide-react";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { ATTR_LABEL, type TrainableAttr } from "@/lib/attributes";
import { roleNames } from "@/lib/role-names";
import { fmtEUR } from "@/lib/utils";
import type { Player } from "@/types";
import { toggleTraining } from "./actions";
import { Dialog } from "./dialog";
import { ATTRS, dec, StatusMark } from "./shared";
import s from "./squad.module.css";

export function PlayerSheet({ player: p, club, onClose, onCompare }: { player: Player; club: KitClub; onClose: () => void; onCompare: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const training = p.status === "training";
  const out = p.status === "injured" || p.status === "suspended";
  const room = p.pot - p.ovr;
  const fail = (title: string, body: string) =>
    toast({ icon: <CircleAlert size={18} />, title, body, accent: "var(--danger)" });

  const train = () =>
    startTransition(async () => {
      const res = await toggleTraining(p.id!);
      if (!res.ok) return fail("Antrenman Değişmedi", res.error);
      const on = res.status === "training";
      toast({
        icon: on ? <Dumbbell size={18} /> : <Check size={18} />,
        title: on ? "Antrenmana Alındı" : "Antrenmandan Çıktı",
        body: p.n,
        accent: "var(--emerald)",
      });
      router.refresh();
    });

  const facts: Array<[string, string]> = [
    ["Kondisyon", `${p.fit ?? 0}`],
    ["Moral", `${p.mor ?? 0}/5`],
    ["Son Maçlar", p.form?.length ? p.form.slice(-5).map(dec).join("  ") : "Henüz oynamadı"],
    ["Değer", fmtEUR(p.val ?? 0)],
    ...(p.trainingFocus
      ? ([["Çalıştığı Alan", ATTR_LABEL[p.trainingFocus as TrainableAttr] ?? p.trainingFocus]] as Array<[string, string]>)
      : []),
  ];

  return (
    <Dialog
      title={p.n}
      sub={<>{roleNames(p.role, p.secondaryRoles)}, {p.age} yaş<StatusMark status={p.status} /></>}
      lead={<Shirt club={club} number={p.num} size={76} keeper={p.pos === "GK"} />}
      onClose={onClose}
    >
      <dl className={s.bars}>
        <div data-main>
          <dt>Güç</dt>
          <dd>{p.ovr}<small>{room > 0 ? `en çok ${p.pot} olur` : "en yüksek hâlinde"}</small></dd>
        </div>
        {ATTRS.filter((a) => a.key !== "goalkeeping" || p.pos === "GK").map((a) => (
          <div key={a.key}>
            <dt>{a.label}</dt>
            <span aria-hidden><i style={{ transform: `scaleX(${(p[a.key] ?? 0) / 99})` }} /></span>
            <dd>{p[a.key] ?? 0}</dd>
          </div>
        ))}
      </dl>
      <dl className={s.facts}>
        {facts.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <footer className={s.sheetFoot}>
        <button type="button" className="btn btn-primary" disabled={pending || !p.id || out} onClick={train}>
          {training ? "Antrenmandan Çıkar" : "Antrenmana Al"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCompare}>Karşılaştır</button>
        {p.id && <Link href={`/player/${p.id}`} className="btn btn-ghost">Profil</Link>}
      </footer>
    </Dialog>
  );
}
