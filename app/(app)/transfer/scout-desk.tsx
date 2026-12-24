"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, ChevronDown, Compass } from "lucide-react";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { durationTr } from "@/lib/time-words";
import { POS_FULL, fmtEUR } from "@/lib/utils";
import type { Position } from "@/types";
import { findScoutCandidates, SCOUT_NATIONALITIES } from "@/lib/scout-pool";
import type { ActiveScoutView, TransferPageData } from "@/lib/queries/transfer";
import { Dialog } from "../dashboard/dialog";
import { sendScoutAction } from "./actions";
import { claimScout } from "./claim-scout";
import { nationName, roleName } from "./labels";
import { BandField } from "./range";
import s from "./transfer.module.css";

const posName = (p: string) => (p === "ANY" ? "her mevki" : (POS_FULL[p as Position] ?? p).toLocaleLowerCase("tr"));

/** Kaşiflerden haber: dönenler bir karar ister, yoldakiler yalnız söylenir. */
export function ScoutNews({
  returned,
  active,
  kit,
}: {
  returned: TransferPageData["returnedScouts"];
  active: ActiveScoutView[];
  kit: KitClub;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  if (returned.length + active.length === 0) return null;
  // A refresh can take the open report away (claimed in another tab).
  const report = returned.find((x) => x.id === openId);

  const claim = (scoutId: string, idx: number, name: string) =>
    startTransition(async () => {
      const res = await claimScout(scoutId, idx);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpenId(null);
      toast({
        icon: <Check size={18} />,
        title: `${name} Takımında`,
        body: "Kaşifin bulduğu oyuncu kadrona katıldı.",
        accent: "var(--emerald)",
      });
    });

  return (
    <div className={`glass ${s.news}`}>
      {returned.map((r, i) => (
        <div key={r.id}>
          <Compass size={20} strokeWidth={1.6} aria-hidden />
          <p>
            <b>Kaşifin Döndü</b>
            {nationName(r.country)}, {posName(r.position)}, {r.candidates.length} aday
          </p>
          <button
            type="button"
            className={`btn ${i === 0 ? "btn-primary" : ""}`}
            onClick={() => {
              setError(undefined);
              setOpenId(r.id);
            }}
          >
            Adayları Gör
          </button>
        </div>
      ))}
      {active.map((x) => (
        <ScoutProgress key={x.id} scout={x} />
      ))}

      {report && (
        <Dialog
          title="Kaşifin Adayları"
          sub={error ?? "Birini imzalayabilirsin; ötekiler listeden düşer."}
          onClose={() => setOpenId(null)}
          locked={pending}
        >
          <div>
            {report.candidates.map((c, i) => (
              <div key={`${c.name}-${i}`} className={s.candidate}>
                <Shirt club={kit} keeper={c.position === "GK"} size={48} />
                <div className={s.who}>
                  <b>{c.name}</b>
                  <span>
                    {roleName(c.role)}, {c.age} yaş
                  </span>
                  <span>
                    {c.overall} güç, {c.potential} potansiyel
                  </span>
                </div>
                <button type="button" className="btn" disabled={pending} onClick={() => claim(report.id, i, c.name)}>
                  İmzala, {fmtEUR(c.marketValueEur)}
                </button>
              </div>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}

function ScoutProgress({ scout }: { scout: ActiveScoutView }) {
  const [sec, setSec] = useState(scout.returnsInSec);
  useEffect(() => {
    const i = setInterval(() => setSec((x) => Math.max(0, x - 10)), 10_000);
    return () => clearInterval(i);
  }, []);
  return (
    <div>
      <Compass size={20} strokeWidth={1.6} aria-hidden />
      <p>
        <b>Kaşifin Yolda</b>
        {nationName(scout.country)}, {posName(scout.position)}, {sec > 0 ? `${durationTr(sec)} sonra döner` : "dönmek üzere"}
      </p>
    </div>
  );
}

const NATIONS = [...SCOUT_NATIONALITIES].sort((a, b) => nationName(a).localeCompare(nationName(b), "tr"));
const POSITIONS = ["ANY", "GK", "DEF", "MID", "FWD"] as const;

/**
 * The scouting desk answers the brief BEFORE you commit.
 *
 * The pool is real data (lib/scout-pool.ts) in a plain module, so this screen
 * runs the same filter the job will run and says how many real footballers
 * match and how good the best of them is, which is what the €500K is buying.
 * Widen the ages, change country, and watch the number move.
 */
export function ScoutDialog({
  onClose,
  scoutTier,
  inField,
}: {
  onClose: () => void;
  scoutTier: number;
  inField: number;
}) {
  const toast = useToast();
  const [nat, setNat] = useState("BR");
  const [pos, setPos] = useState<Position | "ANY">("FWD");
  const [ages, setAges] = useState<[number, number]>([17, 24]);
  const [pending, startTransition] = useTransition();

  const [error, setError] = useState<string>();

  const hours = Math.max(1, 3 - scoutTier * 0.5);
  const full = inField >= 3;

  /*
    Same reach as `scoutReach` in lib/jobs/scout.ts minus its luck term, so
    this is the honest ceiling of what THIS department can find rather than
    what the whole pool contains.
  */
  const preview = useMemo(() => {
    const maxOverall = Math.round(70 + Math.min(1, 0.34 + scoutTier * 0.11 + 0.22) * 25);
    const matches = findScoutCandidates({
      nat,
      position: pos,
      ageMin: ages[0],
      ageMax: ages[1],
      minOverall: 0,
      maxOverall,
      exclude: new Set<string>(),
    }).sort((a, b) => b.overall - a.overall);
    return { count: matches.length, sample: matches.slice(0, 3) };
  }, [nat, pos, ages, scoutTier]);

  const submit = () =>
    startTransition(async () => {
      const res = await sendScoutAction({
        targetNationality: nat,
        targetPosition: pos,
        ageMin: ages[0],
        ageMax: ages[1],
      });
      if (res.ok) {
        toast({
          icon: <Compass size={18} />,
          title: "Kaşif Yola Çıktı",
          body: `${nationName(nat)}, ${posName(pos)}. ${durationTr(hours * 3600)} sonra döner.`,
          accent: "var(--emerald)",
        });
        onClose();
      } else {
        setError(res.error);
      }
    });

  return (
    <Dialog
      title="Kaşif Gönder"
      sub={`${durationTr(hours * 3600)} sonra üç adayla döner.`}
      onClose={onClose}
      locked={pending}
    >
      <div className={s.form}>
        <div className={s.pair}>
          <label className={s.field}>
            Ülke
            <span className={s.select}>
              <select className="input" value={nat} onChange={(e) => setNat(e.target.value)}>
                {NATIONS.map((code) => (
                  <option key={code} value={code}>
                    {nationName(code)}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} strokeWidth={1.7} aria-hidden />
            </span>
          </label>
          <label className={s.field}>
            Mevki
            <span className={s.select}>
              <select className="input" value={pos} onChange={(e) => setPos(e.target.value as Position | "ANY")}>
                {POSITIONS.map((k) => (
                  <option key={k} value={k}>
                    {k === "ANY" ? "Fark Etmez" : POS_FULL[k]}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} strokeWidth={1.7} aria-hidden />
            </span>
          </label>
        </div>
        <BandField label="Yaş aralığı" min={16} max={38} from={ages[0]} to={ages[1]} onChange={(a, b) => setAges([a, b])} />

        <p className={s.match} aria-live="polite">
          <b>{preview.count === 0 ? "Tanınmış Oyuncu Yok" : `${preview.count} Gerçek Oyuncu Uyuyor`}</b>
          {preview.count === 0
            ? "Kaşif yine gider ama kurgusal oyuncularla döner. Yaşı genişlet ya da başka ülke seç."
            : `En güçlüleri ${preview.sample.map((p) => `${p.name} (${p.overall})`).join(", ")}.`}
          {scoutTier === 0 && " Baş kaşifin yok, en üst seviyedeki isimleri göremezsin."}
        </p>
        {error && (
          <p className={s.formNote} data-bad role="alert">
            {error}
          </p>
        )}
        <div className={s.formEnd}>
          <button type="button" className="btn btn-primary" disabled={pending || full} onClick={submit}>
            {full ? "Üç Kaşif de Sahada" : pending ? "Gönderiliyor…" : "Kaşifi Yolla, €500K"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
