"use client";

import { useState } from "react";
import { Check, Link2, X } from "lucide-react";
import { copyText } from "@/lib/clipboard";
import s from "./invite-chip.module.css";

/**
 * Davet bağlantısı: açan, kodu yazmadan kaydolup kulübünü seçer. Kod elle
 * yazmak isteyene yanında durur; `bare` kod zaten ekrandayken yalnız düğmeyi
 * gösterir. Kopyalama reddedilirse "Kopyalandı" demez (lib/clipboard.ts).
 */
export function InviteChip({ code, bare }: { code: string; bare?: boolean }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const invite = async () => {
    const url = `${window.location.origin}/register?kod=${code}`;
    // Telefonda bağlantı zaten bir sohbete gidiyor: doğrudan paylaşım penceresi.
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      const done = await navigator.share({ title: "ElevenForge", text: "Ligimde bir kulüp seni bekliyor.", url }).then(
        () => true,
        (e: DOMException) => e.name === "AbortError",
      );
      if (done) return;
    }
    setState((await copyText(url)) ? "ok" : "fail");
    window.setTimeout(() => setState("idle"), 2200);
  };
  return (
    <div className={s.invite}>
      {!bare && (
        <span className={s.code}>
          Davet kodu <b>{code}</b>
        </span>
      )}
      <button type="button" onClick={invite} className={s.copy} data-state={state}>
        {state === "ok" ? (
          <Check size={16} strokeWidth={2} aria-hidden />
        ) : state === "fail" ? (
          <X size={16} strokeWidth={2} aria-hidden />
        ) : (
          <Link2 size={16} strokeWidth={1.7} aria-hidden />
        )}
        <span aria-live="polite">
          {state === "ok" ? "Kopyalandı" : state === "fail" ? "Kopyalanamadı" : "Davet Bağlantısını Kopyala"}
        </span>
      </button>
    </div>
  );
}
