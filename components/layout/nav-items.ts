import { ArrowLeftRight, Home, Newspaper, Trophy, Users, type LucideIcon } from "lucide-react";

type NavPage = { href: string; label: string };
export type NavSection = {
  label: string;
  Icon: LucideIcon;
  pages: NavPage[];
  /** Menüde olmayan ama bu bölümün altında sayılan yollar. */
  also?: string[];
};

/*
 * Beş bölüm. Her sayfa ayrı bir menü maddesiydi (dokuz bağlantı ve bir "···"
 * menüsü); oyuncu her seferinde on beş kelimeyi tarıyordu. Şimdi çubukta
 * yalnız "ne yapacağım" sorusunun beş cevabı var, bölümün kendi sayfaları
 * başlıktan değişiyor (section-title.tsx). Kulübe ait ayar ve hesap işleri
 * arma menüsünde (club-menu.tsx).
 */
export const NAV_SECTIONS: NavSection[] = [
  { label: "Ana", Icon: Home, pages: [{ href: "/dashboard", label: "Ana" }] },
  {
    label: "Takım",
    Icon: Users,
    pages: [
      { href: "/squad", label: "Kadro" },
      { href: "/tactic", label: "Taktik" },
      { href: "/match", label: "Son Maç" },
    ],
  },
  {
    label: "Transfer",
    Icon: ArrowLeftRight,
    pages: [
      { href: "/transfer", label: "Pazar" },
      { href: "/free-agents", label: "Serbest Oyuncular" },
    ],
  },
  {
    label: "Lig",
    Icon: Trophy,
    pages: [
      { href: "/standings", label: "Puan Durumu" },
      { href: "/cup", label: "Kupa" },
      { href: "/stats", label: "İstatistik" },
    ],
    also: ["/club"],
  },
  {
    label: "Gündem",
    Icon: Newspaper,
    pages: [
      { href: "/newspaper", label: "Gazete" },
      { href: "/crew", label: "Sohbet" },
    ],
  },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function sectionOf(pathname: string): NavSection | undefined {
  return NAV_SECTIONS.find(
    (s) =>
      s.pages.some((p) => isActivePath(pathname, p.href)) ||
      s.also?.some((href) => isActivePath(pathname, href)),
  );
}

const ORDER = NAV_SECTIONS.flatMap((s) => s.pages);

/*
 * Menü sırasından yön: hedef, bulunduğun sayfanın sağındaysa sayfa sağdan
 * gelir (`nav-forward`), solundaysa soldan (`nav-back`). Menüde olmayan bir
 * sayfadan (oyuncu, kulüp, profil) menüye dönmek geri sayılır.
 * Animasyonlar app/craft.css; tür app/(app)/template.tsx'te okunur.
 */
export function navTransition(pathname: string, href: string): string[] | undefined {
  const from = ORDER.findIndex((item) => isActivePath(pathname, item.href));
  const to = ORDER.findIndex((item) => item.href === href);
  if (to === -1 || from === to) return undefined;
  if (from === -1) return ["nav-back"];
  return [to > from ? "nav-forward" : "nav-back"];
}
