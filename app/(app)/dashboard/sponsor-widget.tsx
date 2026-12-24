"use client";

import { Briefcase, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { signSponsor } from "./sponsor-actions";
import type { Sponsor } from "@/lib/sponsors";
import { Dialog } from "./dialog";
import { TaskRow } from "./task-row";
import { Stars } from "./stars";
import s from "./decisions.module.css";

type ActiveSponsor = {
  id: string;
  name: string;
  payPerMatchCents: number;
  bonusPerWinCents: number;
  seasonBonusCents: number;
  weeksLeft: number;
};

const fmtM = (cents: number) => `€${String(+(cents / 100_000_000).toFixed(2)).replace(".", ",")}M`;

export function SponsorWidget({
  active,
  offers,
  prestige,
}: {
  active: ActiveSponsor | null;
  offers: Sponsor[];
  prestige: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const sign = (id: string) => {
    startTransition(async () => {
      const res = await signSponsor({ sponsorId: id });
      if (!res.ok) {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "Sponsor reddedildi",
          body: res.error,
          accent: "var(--danger)",
        });
        return;
      }
      toast({
        icon: <Briefcase size={18} />,
        title: "Sponsor anlaşması imzalandı",
        body: "Maç başı + galibiyet + sezon bonusu aktif.",
        accent: "var(--emerald)",
      });
      setOpen(false);
    });
  };

  const eligible = offers.filter((sp) => prestige >= sp.minPrestige);

  return (
    <>
      <TaskRow
        Icon={Briefcase}
        title="Sponsor"
        note={
          active
            ? `${active.name}, ${active.weeksLeft} hafta daha`
            : `${eligible.length} teklif imzanı bekliyor`
        }
        waiting={!active && eligible.length > 0}
        onOpen={() => setOpen(true)}
      />

      {open && active && (
        <Dialog title={active.name} sub={`Anlaşman ${active.weeksLeft} hafta daha sürüyor.`} onClose={() => setOpen(false)}>
          <dl className={s.terms}>
            <div><dt>Maç başı</dt><dd>{fmtM(active.payPerMatchCents)}</dd></div>
            <div><dt>Galibiyet bonusu</dt><dd>{fmtM(active.bonusPerWinCents)}</dd></div>
            <div><dt>Sezon sonu bonusu</dt><dd>{fmtM(active.seasonBonusCents)}</dd></div>
          </dl>
        </Dialog>
      )}
      {open && !active && (
        <Dialog
          title="Sponsor Teklifleri"
          sub={`Kulübün prestiji ${prestige}. Aynı anda tek sponsorla çalışırsın.`}
          onClose={() => setOpen(false)}
          locked={pending}
        >
          <div className={s.rows}>
            {[...offers]
              .sort(
                (a, b) =>
                  Number(prestige >= b.minPrestige) - Number(prestige >= a.minPrestige) || b.tier - a.tier,
              )
              .map((sp) => {
                const eligible = prestige >= sp.minPrestige;
                return (
                  <div key={sp.id} className={s.row} data-locked={!eligible || undefined}>
                    <div>
                      <b>
                        {sp.name} <Stars tier={sp.tier} />
                      </b>
                      <p>
                        Maç başı {fmtM(sp.payPerMatchCents)}, galibiyet {fmtM(sp.bonusPerWinCents)}, sezon sonu{" "}
                        {fmtM(sp.seasonBonusCents)}. {sp.weeks} hafta sürer.
                      </p>
                    </div>
                    <button type="button" className="btn" disabled={!eligible || pending} onClick={() => sign(sp.id)}>
                      {eligible ? "İmzala" : `${sp.minPrestige} Prestij Gerek`}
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
