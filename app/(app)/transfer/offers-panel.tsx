"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, ChevronDown } from "lucide-react";
import { CrestMark, Shirt } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import { POS_FULL, fmtEUR } from "@/lib/utils";
import type { Position } from "@/types";
import type { OfferView } from "@/lib/queries/offers";
import {
  acceptCounterOffer,
  respondToTransferOffer,
  retractCounterOffer,
  reviseTransferOffer,
  withdrawTransferOffer,
} from "./offer-actions";
import s from "./transfer.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

const STATUS: Record<string, { text: string; tone: string }> = {
  pending: { text: "Cevap bekleniyor", tone: "even" },
  accepted: { text: "Kabul edildi", tone: "good" },
  rejected: { text: "Reddedildi", tone: "bad" },
  countered: { text: "Karşı teklif geldi", tone: "gold" },
  withdrawn: { text: "Geri çekildi", tone: "even" },
  expired: { text: "Süresi doldu", tone: "even" },
};

/** "12,5" typed in the form, as euros. */
const millions = (typed: string) => Math.round(Number(typed.replace(",", ".")) * 1_000_000);

/** "Değerinin %12 üstünde": the figure that decides a yes. */
function versusValue(amount: number, value: number): { text: string; tone: string } {
  if (value <= 0) return { text: "", tone: "even" };
  const pct = Math.round((amount / value - 1) * 100);
  if (Math.abs(pct) < 3) return { text: "tam değerinde", tone: "even" };
  return pct > 0
    ? { text: `değerinin %${pct} üstünde`, tone: "good" }
    : { text: `değerinin %${-pct} altında`, tone: "bad" };
}

/** Karşı teklif ve yeni teklif aynı küçük formu kullanır. */
function AmountForm({
  value,
  onChange,
  label,
  pending,
  onSend,
}: {
  value: string;
  onChange: (typed: string) => void;
  label: string;
  pending: boolean;
  onSend: (amountEur: number) => void;
}) {
  return (
    <form
      className={s.counter}
      onSubmit={(e) => {
        e.preventDefault();
        onSend(millions(value));
      }}
    >
      <label className={s.money}>
        €
        <input
          inputMode="decimal"
          value={value}
          autoFocus
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
        />
        M
      </label>
      <button type="submit" disabled={pending || !(millions(value) > 0)} className="btn">
        Gönder
      </button>
    </form>
  );
}

export default function OffersPanel({ offers, windowOpen }: { offers: OfferView[]; windowOpen: boolean }) {
  const [pending, startTransition] = useTransition();
  const [counterFor, setCounterFor] = useState<string | null>(null);
  const [counterValue, setCounterValue] = useState("");
  const toast = useToast();

  const incoming = offers.filter((o) => o.direction === "in" && o.status === "pending");
  // A counter we sent sits with the other side; it used to vanish from this
  // screen entirely, because only pending ones were listed.
  const countered = offers.filter((o) => o.direction === "in" && o.status === "countered");
  const outgoing = offers.filter((o) => o.direction === "out" && (o.status === "pending" || o.status === "countered"));
  const settled = offers.filter((o) => !["pending", "countered"].includes(o.status));

  type Result = { ok: boolean; error?: string; playerName?: string | null };
  const run = (fn: () => Promise<Result>, done: string | ((r: Result) => string)) =>
    startTransition(async () => {
      const res = await fn();
      toast(
        res.ok
          ? { icon: <Check size={18} />, title: typeof done === "string" ? done : done(res), accent: "var(--emerald)" }
          : { icon: <AlertTriangle size={18} />, title: "İşlem Başarısız", body: res.error, accent: "var(--danger)" },
      );
      if (res.ok) setCounterFor(null);
    });

  if (offers.length === 0) {
    return (
      <div className={`glass ${s.nothing}`}>
        <h2>Masada Teklif Yok</h2>
        <p>
          Satışta olmayan bir oyuncu için de kulübüne teklif götürebilirsin. Bir kulübün kadrosunu aç, oyuncuyu seç ve
          Teklif Yap de.
        </p>
        <div>
          <Link href="/standings" className="btn btn-primary">
            Kulüplere Bak
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={s.offers}>
      {incoming.length > 0 && (
        <section>
          <h2>Sana Gelenler</h2>
          <AnimatePresence initial={false}>
            {incoming.map((o) => {
              const vs = versusValue(o.amountEur, o.playerValueEur);
              return (
                <motion.div
                  key={o.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: EASE }}
                >
                  <Offer
                    o={o}
                    amount={o.amountEur}
                    note={vs.text}
                    tone={vs.tone}
                    line={`${o.otherClubName} istiyor`}
                    message={o.message}
                  >
                    <button
                      type="button"
                      disabled={pending || !windowOpen}
                      className={`btn ${windowOpen && o === incoming[0] ? "btn-primary" : ""}`}
                      onClick={() =>
                        run(() => respondToTransferOffer({ offerId: o.id, action: "accept" }), "Transfer Tamamlandı")
                      }
                    >
                      {windowOpen ? "Kabul Et" : "Dönem Kapalı"}
                    </button>
                    {windowOpen && (<button
                      type="button"
                      disabled={pending}
                      aria-expanded={counterFor === o.id}
                      className="btn"
                      onClick={() => {
                        setCounterFor(counterFor === o.id ? null : o.id);
                        // Above both his value and what they already put on the table.
                        const ask = Math.max(o.playerValueEur * 1.3, o.amountEur * 1.1);
                        setCounterValue(String(Math.ceil(ask / 100_000) / 10).replace(".", ","));
                      }}
                    >
                      Karşı Teklif
                    </button>)}
                    <button
                      type="button"
                      disabled={pending}
                      className="btn btn-ghost"
                      onClick={() =>
                        run(() => respondToTransferOffer({ offerId: o.id, action: "reject" }), "Teklif Reddedildi")
                      }
                    >
                      Reddet
                    </button>
                    {counterFor === o.id && (
                      <AmountForm
                        value={counterValue}
                        onChange={setCounterValue}
                        label="Karşı teklif, milyon euro"
                        pending={pending}
                        onSend={(counterEur) =>
                          run(
                            () => respondToTransferOffer({ offerId: o.id, action: "counter", counterEur }),
                            "Karşı Teklif Gönderildi",
                          )
                        }
                      />
                    )}
                  </Offer>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </section>
      )}

      {(outgoing.length > 0 || countered.length > 0) && (
        <section>
          <h2>Cevap Bekleyenler</h2>
          {outgoing.map((o) => (
            <Offer
              key={o.id}
              o={o}
              amount={o.counterEur ?? o.amountEur}
              note={o.counterEur !== null ? `istiyorlar, teklifin ${fmtEUR(o.amountEur)}` : STATUS[o.status].text}
              tone={o.counterEur !== null ? "gold" : "even"}
              line={`${o.otherClubName} oyuncusu`}
              message={o.message}
            >
              {o.status === "countered" && o.counterEur !== null && (
                <button
                  type="button"
                  disabled={pending || !windowOpen}
                  className="btn"
                  onClick={() =>
                    run(
                      () => acceptCounterOffer({ offerId: o.id }),
                      (r) => (r.playerName ? `${r.playerName} Takımında` : "Karşı Teklif Kabul Edildi"),
                    )
                  }
                >
                  {windowOpen ? `${fmtEUR(o.counterEur)} Öde` : "Dönem Kapalı"}
                </button>
              )}
              {o.status === "countered" && o.counterEur !== null && windowOpen && (
                <button
                  type="button"
                  disabled={pending}
                  aria-expanded={counterFor === o.id}
                  className="btn btn-ghost"
                  onClick={() => {
                    setCounterFor(counterFor === o.id ? null : o.id);
                    const halfway = (o.amountEur + (o.counterEur ?? o.amountEur)) / 2;
                    setCounterValue(String(Math.ceil(halfway / 100_000) / 10).replace(".", ","));
                  }}
                >
                  Teklifi Artır
                </button>
              )}
              <button
                type="button"
                disabled={pending}
                className="btn btn-ghost"
                onClick={() => run(() => withdrawTransferOffer({ offerId: o.id }), "Teklif Geri Çekildi")}
              >
                Geri Çek
              </button>
              {counterFor === o.id && (
                <AmountForm
                  value={counterValue}
                  onChange={setCounterValue}
                  label="Yeni teklif, milyon euro"
                  pending={pending}
                  onSend={(amountEur) =>
                    run(() => reviseTransferOffer({ offerId: o.id, amountEur }), "Yeni Teklifin Gitti")
                  }
                />
              )}
            </Offer>
          ))}
          {countered.map((o) => (
            <Offer
              key={o.id}
              o={o}
              amount={o.counterEur ?? o.amountEur}
              note={`istedin, teklifleri ${fmtEUR(o.amountEur)}`}
              tone="even"
              line={`${o.otherClubName} düşünüyor`}
            >
              <button
                type="button"
                disabled={pending}
                className="btn btn-ghost"
                onClick={() => run(() => retractCounterOffer({ offerId: o.id }), "Karşı Teklifin Geri Alındı")}
              >
                Geri Al
              </button>
            </Offer>
          ))}
        </section>
      )}

      {settled.length > 0 && (
        <details className={s.fold} open={incoming.length + outgoing.length + countered.length === 0}>
          <summary>
            Sonuçlananlar
            <ChevronDown size={18} strokeWidth={1.7} aria-hidden />
          </summary>
          <ul className={`glass ${s.list}`}>
            {settled.slice(0, 12).map((o) => (
              <li key={o.id} className={s.plain}>
                <CrestMark club={o.otherClubKit} size={26} />
                <span>{o.playerName}</span>
                <em>{STATUS[o.status]?.text ?? o.status}</em>
                <b>{fmtEUR(o.amountEur)}</b>
                {/* The other club's reason: "no" alone teaches nothing. */}
                {o.message && o.status !== "accepted" && <small>{o.message}</small>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Offer({
  o,
  amount,
  note,
  tone,
  line,
  message,
  children,
}: {
  o: OfferView;
  amount: number;
  note: string;
  tone: string;
  line: string;
  message?: string | null;
  children?: ReactNode;
}) {
  return (
    <article className={`glass ${s.offer}`}>
      <Shirt club={o.playerKit} number={o.playerNum} keeper={o.playerPos === "GK"} size={56} />
      <div className={s.who}>
        <Link href={`/player/${o.playerId}`}>{o.playerName}</Link>
        <span>
          {POS_FULL[o.playerPos as Position]}, {o.playerOvr} güç, {line}
        </span>
        {message && <q>{message}</q>}
      </div>
      <div className={s.price}>
        <b>{fmtEUR(amount)}</b>
        <span data-tone={tone}>{note}</span>
      </div>
      {children && <div className={s.offerActions}>{children}</div>}
    </article>
  );
}
