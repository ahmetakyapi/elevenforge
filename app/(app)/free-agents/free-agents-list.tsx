"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronDown, PenLine } from "lucide-react";
import { Shirt } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { POS_FULL, fmtEUR } from "@/lib/utils";
import type { FreeAgentView } from "@/lib/queries/free-agents";
import { nationName, roleName } from "../transfer/labels";
import { signFreeAgent } from "./actions";
import s from "../transfer/transfer.module.css";

/** Kulübü olmayan oyuncu, kulüp forması değil antrenman grisi giyer. */
const NO_CLUB = { color: "#5b6678", color2: "#8b96a8", short: "" };

export function FreeAgentsList({
  agents,
  balanceEur,
  windowOpen,
}: {
  agents: FreeAgentView[];
  balanceEur: number;
  windowOpen: boolean;
}) {
  const [filter, setFilter] = useState<FreeAgentView["position"] | "ALL">("ALL");
  const [pending, startTransition] = useTransition();
  const [signing, setSigning] = useState<string | null>(null);
  const router = useRouter();
  const toast = useToast();

  const filtered = filter === "ALL" ? agents : agents.filter((a) => a.position === filter);

  const sign = (id: string, name: string) => {
    setSigning(id);
    startTransition(async () => {
      const res = await signFreeAgent({ playerId: id });
      setSigning(null);
      if (!res.ok) {
        toast({
          icon: <AlertTriangle size={18} />,
          title: "İmzalanamadı",
          body: res.error,
          accent: "var(--danger)",
        });
        return;
      }
      toast({
        icon: <PenLine size={18} />,
        title: `${name} İmzaladı`,
        body: "Yeni oyuncun kadronda.",
        accent: "var(--emerald)",
      });
      router.refresh();
    });
  };

  return (
    <>
      <div className={`${s.tools} ${s.lone}`}>
        <p aria-live="polite">{filtered.length} oyuncu</p>
        <span className={s.pick}>
          <select aria-label="Mevki" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="ALL">Tüm Mevkiler</option>
            {(["GK", "DEF", "MID", "FWD"] as const).map((p) => (
              <option key={p} value={p}>
                {POS_FULL[p]}
              </option>
            ))}
          </select>
          <ChevronDown size={16} strokeWidth={1.8} aria-hidden />
        </span>
      </div>
      {filtered.length === 0 ? (
        <div className={`glass ${s.nothing}`}>
          <h2>Bu Mevkide Boşta Oyuncu Yok</h2>
          <div>
            <button type="button" className="btn" onClick={() => setFilter("ALL")}>
              Tüm Mevkileri Göster
            </button>
          </div>
        </div>
      ) : (
        <div className={`glass ${s.list}`}>
          {filtered.map((a) => {
            const affordable = a.signingFeeEur <= balanceEur;
            return (
              <article key={a.id} className={s.row} data-still>
                <Shirt club={NO_CLUB} keeper={a.position === "GK"} size={48} />
                <div className={s.who}>
                  <Link href={`/player/${a.id}`}>{a.name}</Link>
                  <span>
                    {roleName(a.role)}, {a.age} yaş
                  </span>
                </div>
                <span className={s.note}>{nationName(a.nationality)}</span>
                <span className={s.ovr} title="Genel güç">
                  {a.overall}
                </span>
                <div className={s.price}>
                  <b>{fmtEUR(a.signingFeeEur)}</b>
                  <span className="sr-only">imza parası</span>
                </div>
                <button type="button" className="btn" disabled={pending || !affordable || !windowOpen} onClick={() => sign(a.id, a.name)}>
                  {pending && signing === a.id ? "İmzalanıyor…" : !windowOpen ? "Dönem Kapalı" : affordable ? "İmzala" : "Bütçen Yetmiyor"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
