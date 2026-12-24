"use client";

import { AlertTriangle, Target, Timer } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { placeAutoBid } from "./auto-bid-actions";
import { WishlistToggle } from "./wishlist-toggle";
import s from "./transfer.module.css";

/**
 * Expanded-listing quick actions: automatic purchase + wishlist. The button
 * opens an inline ceiling; once submitted, the next transfer-bots tick (or a
 * direct buy) completes the purchase the moment the listing price drops to it.
 */
export function ListingExtraActions({
  listingId,
  playerId,
  priceEur,
  watching = false,
}: {
  listingId: string;
  playerId: string;
  priceEur: number;
  watching?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [maxM, setMaxM] = useState(String(Math.round(priceEur / 100_000) / 10));
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const submit = () => {
    const maxEur = Math.round(Number(maxM) * 1_000_000);
    if (!(maxEur > 0)) {
      toast({
        icon: <AlertTriangle size={18} />,
        title: "Geçersiz Fiyat",
        body: "Üst sınır sıfırdan büyük olmalı.",
        accent: "var(--danger)",
      });
      return;
    }
    startTransition(async () => {
      const res = await placeAutoBid({ listingId, maxEur });
      if (!res.ok) {
        toast({ icon: <AlertTriangle size={18} />, title: "Kurulamadı", body: res.error, accent: "var(--danger)" });
        return;
      }
      setOpen(false);
      toast({
        icon: <Target size={18} />,
        title: "Otomatik Alım Kuruldu",
        body: `Fiyat €${maxM}M ya da altına indiğinde senin adına alınacak.`,
        accent: "var(--emerald)",
      });
    });
  };

  return (
    <>
      <WishlistToggle playerId={playerId} initial={watching} />
      {!open ? (
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)} disabled={pending}>
          <Timer size={18} strokeWidth={1.7} />
          Fiyat Düşünce Al
        </button>
      ) : (
        <form
          className={s.auto}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label>
            En fazla €
            <input
              type="number"
              min={0.1}
              step={0.1}
              value={maxM}
              onChange={(e) => setMaxM(e.target.value)}
              className="input"
              autoFocus
            />
            M
          </label>
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Kuruluyor…" : "Kur"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Vazgeç
          </button>
        </form>
      )}
    </>
  );
}
