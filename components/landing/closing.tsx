import Link from "next/link";
import { Plus } from "lucide-react";
import { LogoLockup } from "@/components/brand/logo";
import s from "./landing.module.css";

const FAQ = [
  ["Maçlar ne zaman oynanır?", "Ligi kurarken bir saat seçersin, örneğin 21:00. Her gün o saatte haftanın bütün maçları aynı anda oynanır. İstersen lig ayarlarından haftayı elle oynatan bir düğme de açabilirsin."],
  ["Arkadaşlarım katılmazsa ne olur?", "Boş kulüpleri bot menajerler yönetir. Her birinin kendi kişiliği var: kadrosunu dizer, transfer yapar, sana teklif götürür. Arkadaşın sonradan katılınca bir bot kulübünü devralır."],
  ["Transfer pazarı nasıl işliyor?", "Pazar her lig için ayrıdır ve yalnızca transfer dönemlerinde açıktır. Aynı anda en fazla 5 oyuncunu satışa çıkarabilirsin; satılmayan ilanın fiyatı zamanla düşer. İyi oyuncular açık artırmaya çıkar, listede olmayan bir oyuncu için kulübüne doğrudan teklif de götürebilirsin."],
  ["Maç anlatımı neye göre yazılıyor?", "Maç motorunun ürettiği olaylara göre: şutlar, kurtarışlar, kartlar, değişiklikler ve goller dakika dakika anlatılır. Hakemin sertliği ve maçın derbi olup olmadığı da anlatıma yansır."],
  ["Telefonda oynanır mı?", "Evet. Kadro, taktik ve maç ekranları dahil bütün oyun telefona göre düzenlenir; uygulama indirmen gerekmez."],
] as const;

export function Faq() {
  return (
    <section id="sorular" className={`${s.section} ${s.faq}`} aria-labelledby="sorular-baslik">
      <h2 id="sorular-baslik">Sık Sorulanlar</h2>
      <div>
        {FAQ.map(([q, a]) => (
          <details key={q} name="sss">
            <summary>{q}<Plus size={20} strokeWidth={1.8} aria-hidden /></summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className={s.closing} aria-labelledby="son-baslik">
      <div className={s.closingCopy}>
        <h2 id="son-baslik">Bu Akşam Kim Kazanacak?</h2>
        <p>Takımını kur, davet kodunu gruba at.</p>
        <Link href="/register" className={`btn btn-primary ${s.cta}`}>
          Ligini Kur
        </Link>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className={s.footer}>
      <Link href="/" className={s.brand} aria-label="ElevenForge"><LogoLockup size={20} icon="anvil" /></Link>
      <nav aria-label="Alt menü">
        <Link href="/login">Giriş Yap</Link>
        <a href="mailto:ahmetakyapii@gmail.com">İletişim</a>
        <a href="https://github.com/ahmetakyapi/elevenforge">GitHub</a>
      </nav>
      <span>© 2026 ElevenForge. Kurgusal bir oyun evrenidir.</span>
    </footer>
  );
}
