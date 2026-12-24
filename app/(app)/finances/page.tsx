import { PageHeader } from "@/components/craft/page-header";
import { RollingNumber } from "@/components/ui/rolling-number";
import { LiveRefresh } from "@/components/dashboard-auto-refresh";
import { requireLeagueContext } from "@/lib/session";
import { formatInZone } from "@/lib/match-time";
import { loadFinances, type FinanceEntry, type FinanceLine } from "@/lib/queries/finances";
import { BalanceTrend } from "./balance-trend";
import { money, signed } from "./money";
import s from "./finances.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finans" };

/** Üst çubuktakiyle aynı sayı: milyonda bir ondalık. */
const inKasa = (n: number) =>
  Math.abs(n) >= 1_000_000 ? `${n < 0 ? "−" : ""}€${(Math.abs(n) / 1_000_000).toFixed(1).replace(".", ",")}M` : money(n);

const toneOf = (n: number) => (n > 0 ? s.up : n < 0 ? s.down : undefined);

/** Not, kalemin adını tekrarlıyorsa yazılmaz ("Maç Hasılatı / Maç hasılatı"). */
const noteOf = (e: FinanceEntry) =>
  e.note && e.note.toLocaleLowerCase("tr") !== e.label.toLocaleLowerCase("tr")
    ? e.note.replaceAll(" — ", ": ")
    : null;

export default async function FinancesPage() {
  const ctx = await requireLeagueContext();
  const d = await loadFinances(ctx, 30);

  const days = new Map<string, FinanceEntry[]>();
  for (const e of d.recent) {
    const key = formatInZone(new Date(e.at), ctx.league.timeZone, {
      day: "numeric",
      month: "long",
      weekday: "long",
    });
    days.set(key, [...(days.get(key) ?? []), e]);
  }

  return (
    <div className="page">
      <LiveRefresh intervalMs={60_000} />
      <PageHeader title="Finans" />

      <section className={`glass ${s.summary}`}>
        <div>
          <p className={s.label}>Kasa</p>
          <p className={`${s.balance} ${d.balanceEur < 0 ? s.down : ""}`}>
            <RollingNumber value={inKasa(d.balanceEur)} />
          </p>
          <p className={s.net}>
            Son 30 günde <b className={toneOf(d.netEur)}>{signed(d.netEur)}</b>
          </p>
        </div>
        <BalanceTrend entries={d.recent} />
      </section>

      {d.empty ? (
        <section className={`glass ${s.empty}`}>
          <h2>İlk Maçı Bekliyor</h2>
          <p>Maç hasılatı, sponsor ödemeleri ve transferler oynandıkça buraya işlenir.</p>
        </section>
      ) : (
        <div className={s.columns}>
          <section>
            <h2>Son Hareketler</h2>
            <div className={`glass ${s.list}`}>
              {[...days].map(([day, entries]) => (
                <div key={day}>
                  <h3>{day}</h3>
                  <ul>
                    {entries.map((e) => {
                      const note = noteOf(e);
                      return (
                        <li key={e.id} className={s.row}>
                          <span>
                            {e.label}
                            {note && <small>{note}</small>}
                          </span>
                          <b className={toneOf(e.amountEur)}>{signed(e.amountEur)}</b>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2>30 Günün Özeti</h2>
            <div className={`glass ${s.list}`}>
              <Lines title="Gelir" total={d.incomeEur} lines={d.income} />
              <Lines title="Gider" total={d.expenseEur} lines={d.expense} />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Lines({ title, total, lines }: { title: string; total: number; lines: FinanceLine[] }) {
  return (
    <div className={s.group}>
      <p className={s.total}>
        {title} <b>{money(Math.abs(total))}</b>
      </p>
      <ul>
        {lines.map((l) => (
          <li key={l.kind} className={s.row}>
            <span>{l.label}</span>
            <span>{money(Math.abs(l.amountEur))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
