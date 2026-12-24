"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check, CircleAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { sendTransferOffer } from "@/app/(app)/transfer/offer-actions";
import { MIN_AI_ASKING_MULTIPLIER, MIN_LISTING_MULTIPLIER } from "@/lib/economy";
import { euroM } from "@/lib/utils";
import s from "./player.module.css";

const M = 1_000_000;
/** Milyon euro, yukarı yuvarlanır: 10'un altında ondalık kalır. */
const inMillions = (eur: number) => {
  const step = eur < 10 * M ? 10 : 1;
  return String(Math.ceil((eur / M) * step) / step).replace(".", ",");
};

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
  const min = inMillions(marketValueEur * MIN_LISTING_MULTIPLIER);
  // Botun kabul ettiği en düşük bedelin hemen üstü (lib/economy.ts).
  const suggested = inMillions(marketValueEur * (MIN_AI_ASKING_MULTIPLIER + 0.05));
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(suggested);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  /** Bot kulübün cevabı hemen gelir; insan kulübünde teklif beklemede kalır. */
  const reply = (
    answer: { status: string; counterCents: number | null } | null,
    sent: string,
  ): { icon: ReactNode; title: string; body: string } => {
    if (answer?.status === "accepted") {
      return { icon: <Check size={18} />, title: "Teklif Kabul Edildi", body: `${playerName} takımında.` };
    }
    if (answer?.status === "rejected") {
      return { icon: <CircleAlert size={18} />, title: "Teklif Reddedildi", body: `${playerName} için bu tutar yetmedi.` };
    }
    if (answer?.status === "countered" && answer.counterCents !== null) {
      return {
        icon: <Check size={18} />,
        title: "Karşı Teklif Geldi",
        body: `${playerName} için ${euroM(Number(answer.counterCents))} istiyorlar. Transfer ekranında cevapla.`,
      };
    }
    return { icon: <Check size={18} />, title: "Teklif Gönderildi", body: `${playerName} için €${sent}M teklif ettin.` };
  };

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
      toast({ ...reply(res.answer, amount), accent: "var(--emerald)" });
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
