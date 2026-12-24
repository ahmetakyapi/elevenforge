"use client";

import { useState, useTransition } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { UNREACHABLE } from "@/lib/online";
import { updateLeagueSettings } from "./actions";
import { TimeSelect } from "./time-select";
import s from "./settings.module.css";

export function LeagueSettingsForm({
  initial,
}: {
  initial: {
    matchTime: string;
    commissionerOnlyAdvance: boolean;
    manualAdvanceEnabled: boolean;
  };
}) {
  const [matchTime, setMatchTime] = useState(initial.matchTime);
  const [commOnly, setCommOnly] = useState(initial.commissionerOnlyAdvance);
  const [manualAdvance, setManualAdvance] = useState(initial.manualAdvanceEnabled);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const dirty =
    matchTime !== initial.matchTime ||
    commOnly !== initial.commissionerOnlyAdvance ||
    manualAdvance !== initial.manualAdvanceEnabled;

  const save = () => {
    startTransition(async () => {
      // Dokunulmayan ayar gönderilmez: eski liglerin "9:00" biçimindeki
      // saati, başka bir ayarın kaydını engellemesin.
      const res = await updateLeagueSettings({
        matchTime: matchTime === initial.matchTime ? undefined : matchTime,
        commissionerOnlyAdvance: commOnly === initial.commissionerOnlyAdvance ? undefined : commOnly,
        manualAdvanceEnabled: manualAdvance === initial.manualAdvanceEnabled ? undefined : manualAdvance,
      }).catch(() => UNREACHABLE);
      if (!res.ok) {
        toast({ icon: <TriangleAlert size={18} />, title: "Kaydedilemedi", body: res.error, accent: "var(--danger)" });
        return;
      }
      toast({
        icon: <Check size={18} />,
        title: "Ayarlar güncellendi",
        body: matchTime !== initial.matchTime ? `Maçlar artık saat ${matchTime}.` : undefined,
        accent: "var(--emerald)",
      });
    });
  };

  const reset = () => {
    setMatchTime(initial.matchTime);
    setCommOnly(initial.commissionerOnlyAdvance);
    setManualAdvance(initial.manualAdvanceEnabled);
  };

  return (
    <>
      <div className={`glass ${s.card}`} data-no-reveal>
        <div className={s.row} role="group" aria-labelledby="match-time">
          <div>
            <h2 id="match-time" className={s.label}>Maç Saati</h2>
            <p className={s.desc}>
              Ligin maçları her gün bu saatte oynanır. Değişince oynanmamış bütün maçlar yeni saate taşınır.
            </p>
          </div>
          <TimeSelect value={matchTime} onChange={setMatchTime} />
        </div>

        <div className={s.row} data-inline>
          <div>
            <h2 id="manual" className={s.label}>Haftayı Elle Oynat</h2>
            <p className={s.desc}>
              Ana sayfaya sıradaki haftayı hemen oynatan bir düğme ekler. Kapalıyken yalnız maç saati beklenir.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className={s.switch}
            aria-checked={manualAdvance}
            aria-labelledby="manual"
            onClick={() => setManualAdvance((v) => !v)}
          />
        </div>

        {manualAdvance && (
          <div className={s.row} role="group" aria-labelledby="who">
            <div>
              <h2 id="who" className={s.label}>Kim Oynatabilir</h2>
              <p className={s.desc}>
                Düğmeyi ligde kimler görsün.
              </p>
            </div>
            <div className={s.segments}>
              <button type="button" aria-pressed={commOnly} onClick={() => setCommOnly(true)}>
                Yalnız Kurucu
              </button>
              <button type="button" aria-pressed={!commOnly} onClick={() => setCommOnly(false)}>
                Herkes
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={s.save}>
        <p aria-live="polite">{dirty && "Kaydedilmemiş değişiklik var."}</p>
        {dirty && (
          <div>
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={pending}>
              Vazgeç
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={pending}>
              <Check size={17} strokeWidth={2} />
              {pending ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
