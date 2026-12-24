import { SQUAD_PACKS, SQUAD_PACKS_D2, type SquadPack } from "@/lib/squad-packs";

export type LandingClub = {
  id: string; name: string; short: string; city: string;
  color: string; color2: string;
  division: 1 | 2;
  /** 4-3-3 sırasında on bir: [soyad, forma numarası, genel güç]. */
  xi: Array<[string, number, number]>;
};

const ROLES = ["GK", "LB", "CB", "CB", "RB", "CM", "CDM", "CM", "LW", "ST", "RW"];
const LINE: Record<string, string> = {
  GK: "GK", LB: "DEF", CB: "DEF", RB: "DEF", CM: "MID", CDM: "MID", LW: "FWD", ST: "FWD", RW: "FWD",
};

/** Formanın altına sığan ad: tek kelimelik lakap ya da soyad. */
const shirtName = (n: string) => n.split(" ").slice(n.includes(" ") ? 1 : 0).join(" ").split(" ").at(-1)!;

function build({ club, players }: SquadPack, division: 1 | 2): LandingClub {
  const left = [...players].sort((a, b) => b.ovr - a.ovr);
  const xi = ROLES.map((role) => {
    let i = left.findIndex((p) => p.role === role);
    if (i < 0) i = left.findIndex((p) => p.pos === LINE[role]);
    const p = left.splice(i < 0 ? 0 : i, 1)[0];
    return [shirtName(p.n), p.num ?? 0, p.ovr] as [string, number, number];
  });
  return { ...club, division, xi };
}

/** Oyundaki gerçek kulüpler ve kadrolar; sunucuda küçültülüp sayfaya iner. */
export const LANDING_CLUBS: LandingClub[] = [
  ...SQUAD_PACKS.map((p) => build(p, 1)),
  ...SQUAD_PACKS_D2.map((p) => build(p, 2)),
];
