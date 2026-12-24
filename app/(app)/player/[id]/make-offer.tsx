"use client";

import { useState, useTransition } from "react";
import { Check, CircleAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { sendTransferOffer } from "@/app/(app)/transfer/offer-actions";
import s from "./player.module.css";

const M = 1_000_000;

/**
 * Listede olmayan oyuncuya teklif. Bu akış yokken bir oyuncuyu almanın tek
 * yolu kulübünün onu satışa çıkarmasını beklemekti.
 */
export default function MakeOffer({
  playerId,
  playerName,
  marketValueEur,
}: {
  playerId: string;
  playerName: string;
  marketValueEur: number;
}) {
  const min = Math.max(1, Math.round((marketValueEur * 0.5) / M));
  const suggested = Math.max(1, Math.round((marketValueEur * 1.2) / M));
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(suggested));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const submit = () => {
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) {
      setError("Milyon euro olarak bir tutar yaz.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await sendTransferOffer({ playerId, amountEur: Math.round(value * M) });
      if (!res.ok) {
        setError(res.error);
        toast({ icon: <CircleAlert size={18} />, title: "Teklif Gönderilemedi", body: res.error, accent: "var(--danger)" });
        return;
      }
      toast({
        icon: <Check size={18} />,
        title: "Teklif Gönderildi",
        body: `${playerName} için €${amount}M teklif ettin.`,
        accent: "var(--emerald)",
      });
      setOpen(false);
    });
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-primary">
        Teklif Yap
      </button>
    );
  }

  return (
    <form
      className={s.offer}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      <label className={s.amount}>
        <span aria-hidden>€</span>
        <input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Teklif, milyon euro" aria-invalid={!!error} aria-describedby="offer-note" />
        <span>milyon</span>
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Gönderiliyor…" : "Teklifi Gönder"}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">
        Vazgeç
      </button>
      <p id="offer-note" data-error={error ? true : undefined}>
        {error ?? `En az €${min}M. Kulübünü ikna etmek için önerimiz €${suggested}M.`}
      </p>
    </form>
  );
}
