"use client";

import { Eye, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { roleName } from "@/lib/role-names";
import { TACTIC_DIALS } from "@/lib/tactics";
import { Dialog } from "./dialog";
import s from "./spy-button.module.css";
import { sendSpy, type SpyReport } from "./spy-actions";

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
            {/* Adımların adı taktik ekranındakiyle aynı: rakibin ayarı kendi
                ayarınla yan yana okunabilsin. */}
            {TACTIC_DIALS.map((d) => {
              const v = report[d.key];
              return typeof v === "number" ? <Dial key={d.key} label={d.label} value={d.steps[Math.max(0, Math.min(4, v))]} /> : null;
            })}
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

function Dial({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
