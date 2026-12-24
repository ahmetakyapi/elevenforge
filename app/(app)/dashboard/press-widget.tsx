"use client";

import { ChevronRight, Mic, TriangleAlert } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import {
  answerPressConference,
  getOrCreatePressConference,
} from "./press-actions";
import { promptByCode } from "@/lib/press-conferences";
import { Dialog } from "./dialog";
import { TaskRow } from "./task-row";
import s from "./decisions.module.css";

type PressRow = {
  id: string;
  promptCode: string;
  answerCode: string | null;
};

/** Haftanın basın sorusu. Soru ilk çizimden sonra gelir; yoksa satır hiç çıkmaz. */
export function PressWidget() {
  const [row, setRow] = useState<PressRow | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    getOrCreatePressConference()
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) return;
        setRow({
          id: res.row.id,
          promptCode: res.row.promptCode,
          answerCode: res.row.answerCode,
        });
      })
      .catch((e) => {
        // Don't break the dashboard if the press table is missing or DB
        // is cold.
        console.warn("[press-widget] disabled:", e);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const prompt = row ? promptByCode(row.promptCode) : null;
  if (!row || !prompt) return null;

  const answer = (code: string) => {
    startTransition(async () => {
      const res = await answerPressConference({ pressId: row.id, answerCode: code });
      if (!res.ok) {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "Cevaplanamadı",
          body: res.error,
          accent: "var(--danger)",
        });
        return;
      }
      setRow({ ...row, answerCode: code });
      setOpen(false);
      const parts: string[] = [];
      if (res.moraleDelta !== 0) parts.push(`Moral ${res.moraleDelta > 0 ? "+" : ""}${res.moraleDelta}`);
      if (res.prestigeDelta !== 0) parts.push(`Prestij ${res.prestigeDelta > 0 ? "+" : ""}${res.prestigeDelta}`);
      toast({
        icon: <Mic size={18} />,
        title: "Basın açıklaması yapıldı",
        body: parts.length > 0 ? parts.join(" · ") : "Etkisiz açıklama.",
        accent: "var(--cyan)",
      });
      router.refresh();
    });
  };

  const chosen = prompt.answers.find((a) => a.code === row.answerCode);

  return (
    <>
      <TaskRow
        Icon={Mic}
        title="Basın Toplantısı"
        note={chosen ? "Bu haftaki açıklamanı yaptın" : prompt.question}
        waiting={!chosen}
        onOpen={() => setOpen(true)}
      />
      {open && (
        <Dialog title={prompt.question} onClose={() => setOpen(false)} locked={pending}>
          {chosen ? (
            <div className={s.quote}>
              <p>&ldquo;{chosen.text}&rdquo;</p>
              <p className={s.small}>{chosen.description.replaceAll(" — ", ": ")}</p>
            </div>
          ) : (
            <div className={s.answers}>
              {prompt.answers.map((a) => (
                <button
                  key={a.code}
                  type="button"
                  className={s.answer}
                  disabled={pending}
                  onClick={() => answer(a.code)}
                >
                  {a.text}
                  <ChevronRight size={18} strokeWidth={1.6} aria-hidden />
                </button>
              ))}
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
