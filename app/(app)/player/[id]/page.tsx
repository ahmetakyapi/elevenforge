import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Shirt, type KitClub } from "@/components/ui/crest";
import { roleNames } from "@/lib/role-names";
import { requireLeagueContext } from "@/lib/session";
import { loadPlayerDetail } from "@/lib/queries/player-detail";
import { fmtEUR } from "@/lib/utils";
import { nationName } from "../../transfer/labels";
import { uuidSchema, validate } from "@/lib/validation";
import MakeOffer from "./make-offer";
import s from "./player.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Oyuncu" };

const STATUS: Record<string, { label: string; tone?: string }> = {
  injured: { label: "Sakat", tone: "var(--danger)" },
  suspended: { label: "Cezalı", tone: "var(--warn)" },
  training: { label: "Antrenmanda" },
  listed: { label: "Satışta" },
};

const dec = (n: number) => n.toFixed(1).replace(".", ",");
/** Kulüpsüz oyuncu: nötr forma. */
const NO_CLUB: KitClub = { color: "#64748b", color2: "#e2e8f0", short: "" };

export default async function PlayerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // `id` doğrudan adresten gelir ve uuid sütunuyla karşılaştırılır: bozuk bir
  // kimlik sunucu hatası değil, olmayan oyuncudur.
  if (!validate(uuidSchema, id).ok) notFound();
  const ctx = await requireLeagueContext();
  const p = await loadPlayerDetail(ctx, id);
  if (!p) notFound();

  const mine = p.clubId === ctx.club.id;
  const club: KitClub = p.clubColor
    ? { color: p.clubColor, color2: p.clubColor2 ?? "#ffffff", short: p.clubShort ?? "" }
    : NO_CLUB;
  const status = STATUS[p.status];
  const keeper = p.position === "GK";
  const attrs: Array<[string, number]> = [
    ["Hız", p.pace],
    ["Şut", p.shooting],
    ["Pas", p.passing],
    ["Defans", p.defending],
    ["Fizik", p.physical],
    // Saha oyuncusunun kaleciliği bir özellik değil; "Refleks" adıyla
    // basılınca zayıf yanı gibi okunuyordu.
    ...(keeper ? ([["Kalecilik", p.goalkeeping]] as Array<[string, number]>) : []),
  ];
  const form = p.recentForm;
  const cards = [
    p.yellowCardsSeason > 0 && `${p.yellowCardsSeason} sarı`,
    p.redCardsSeason > 0 && `${p.redCardsSeason} kırmızı`,
  ].filter(Boolean);
  const facts: Array<{ label: string; value: string; low?: boolean }> = [
    { label: "Piyasa Değeri", value: fmtEUR(p.marketValueEur) },
    { label: "Kondisyon", value: `${p.fitness}`, low: p.fitness < 75 },
    { label: "Moral", value: `${p.morale}/5`, low: p.morale < 3 },
    { label: "Bu Sezon", value: `${p.goalsSeason} gol, ${p.assistsSeason} asist` },
    ...(cards.length ? [{ label: "Kart", value: cards.join(", ") }] : []),
    { label: "Son Maç Puanları", value: form.length ? form.map(dec).join("  ") : "Henüz oynamadı" },
  ];
  const back = mine
    ? { href: "/squad", label: "Kadroya Dön" }
    : p.clubId
      ? { href: `/club/${p.clubId}`, label: `${p.clubName ?? "Kulüp"} Kadrosu` }
      : { href: "/free-agents", label: "Serbest Oyuncular" };

  return (
    <div className="page">
      <Link href={back.href} className={s.back}>
        <ArrowLeft size={18} strokeWidth={1.7} aria-hidden /> {back.label}
      </Link>

      <section className={`glass ${s.hero}`}>
        <Shirt club={club} number={p.jerseyNumber} size={200} keeper={keeper} className={s.shirt} />
        <div className={s.identity}>
          <h1>{p.name}</h1>
          <p>
            {[roleNames(p.role, p.secondaryRoles), `${p.age} yaş`, nationName(p.nationality)].join(", ")}
          </p>
          {status && <p><b style={{ color: status.tone }}>{status.label}</b></p>}
          <div className={s.cta}>
            {mine ? (
              <Link href="/tactic" className="btn btn-primary">Taktikte Gör</Link>
            ) : p.clubId ? (
              <MakeOffer playerId={p.id} playerName={p.name} marketValueEur={p.marketValueEur} />
            ) : (
              <Link href="/free-agents" className="btn btn-primary">İmza İçin Listede Gör</Link>
            )}
          </div>
        </div>
        <div className={s.rating}>
          <b>{p.overall}</b>
          <span>{p.potential > p.overall ? `Güç, en çok ${p.potential} olur` : "Güç, en yüksek hâlinde"}</span>
        </div>
      </section>

      <div className={s.grid}>
        <section>
          <h2>Özellikler</h2>
          <dl className={`glass ${s.attrs}`}>
            {attrs.map(([label, v]) => (
              <div key={label}>
                <dt>{label}</dt>
                <span aria-hidden><i style={{ transform: `scaleX(${v / 99})` }} /></span>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>Durum</h2>
          <dl className={`glass ${s.facts}`}>
            {facts.map(({ label, value, low }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd data-low={low || undefined}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {p.history.length > 0 && (
        <section className={s.history}>
          <h2>Transferleri</h2>
          <ol className="glass">
            {p.history.map((h, i) => (
              <li key={i}>
                <span>
                  {h.fromClubName ?? "Transfer Pazarı"} <ArrowRight size={16} strokeWidth={1.7} aria-label="kulübünden" /> <b>{h.toClubName}</b>
                </span>
                <b>{fmtEUR(h.priceEur)}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
