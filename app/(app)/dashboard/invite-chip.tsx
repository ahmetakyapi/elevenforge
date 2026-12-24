"use client";

import { useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { copyText } from "@/lib/clipboard";
import s from "./invite-chip.module.css";

/**
 * Davet kodu, dokununca kopyalanır; `bare` kod zaten ekrandayken yalnız eylemi gösterir. Üç durum: kopyalama reddedilirse
 * "Kopyalandı" demez (lib/clipboard.ts).
 */
export function InviteChip({ code, bare }: { code: string; bare?: boolean }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const handleCopy = async () => {
    setState((await copyText(code)) ? "ok" : "fail");
    window.setTimeout(() => setState("idle"), 2200);
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className={s.chip}
      data-state={state}
      title="Davet kodunu kopyala"
      aria-label={`Davet kodu ${code}, kopyala`}
    >
      {!bare && <code>{code}</code>}
      <span aria-live="polite">
        {state === "ok" ? "Kopyalandı" : state === "fail" ? "Kopyalanamadı" : "Kodu Kopyala"}
      </span>
      {state === "ok" ? (
        <Check size={15} strokeWidth={2} />
      ) : state === "fail" ? (
        <X size={15} strokeWidth={2} />
      ) : (
        <Copy size={15} strokeWidth={1.7} />
      )}
    </button>
  );
}
