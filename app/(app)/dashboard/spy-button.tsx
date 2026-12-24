"use client";

import { Eye, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { roleName } from "@/lib/role-names";
import { Dialog } from "./dialog";
import s from "./spy-button.module.css";
import { sendSpy, type SpyReport } from "./spy-actions";

const MENTALITY_LABEL = ["Çok Defansif", "Defansif", "Dengeli", "Hücumcu", "Çok Hücumcu"];
const PRESSING_LABEL = ["Az", "Düşük", "Orta", "Yoğun", "Çok Yoğun"];
const TEMPO_LABEL = ["Yavaş", "Sakin", "Orta", "Hızlı", "Çok Hızlı"];

/**
 * Inline spy button + modal panel. One click → server-side spy → modal with
 * opponent formation, dial readout, projected XI. Idempotent per fixture
 * (cached row), so re-clicking is free.
 */
export function SpyButton({ spied }: { spied: boolean }) {
  const [report, setReport] = useState<SpyReport | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const res = await sendSpy();
            if (!res.ok) {
              toast({
                icon: <TriangleAlert size={18} />,
                title: "Casus geri döndü",
                body: res.error,
                accent: "var(--danger)",
              });
              return;
            }
            setReport(res.report);
          });
        }}
        title="Rakibin taktiğini ve dizilişini öğren"
      >
        <Eye size={16} strokeWidth={1.7} />
        {pending ? "Bekle…" : spied || report ? "Casus Raporu" : "Casus Gönder, €1M"}
      </button>
      {report && (
        <Dialog
          title={report.targetName}
          sub="Beklenen taktiği ve ilk on biri"
          onClose={() => setReport(null)}
        >
          <dl className={s.dials}>
            <Dial label="Diziliş" value={report.formation} />
            <Dial label="Mentalite" value={at(MENTALITY_LABEL, report.mentality)} />
            <Dial label="Baskı" value={at(PRESSING_LABEL, report.pressing)} />
            <Dial label="Tempo" value={at(TEMPO_LABEL, report.tempo)} />
          </dl>
          <ul className={s.lineup}>
            {report.lineup.map((p, i) => (
              <li key={`${p.name}-${i}`}>
                <span className={s.player}>{p.name}</span>
                <span className={s.role}>{roleName(p.role)}</span>
                <b>{p.ovr}</b>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}

const at = (labels: string[], i: number) => labels[Math.max(0, Math.min(labels.length - 1, i))];

function Dial({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
