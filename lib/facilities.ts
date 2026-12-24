/** Kulübün iki tesisi: seviye, bedel ve ne işe yaradığı. Ekran ve sunucu aynı sayıyı okur. */
export type Facility = "stadiumLevel" | "trainingLevel";

export const TOP_LEVEL = 5;
const FIRST_COST_CENTS = 500_000_000;

/** Bir üst seviyenin bedeli; her seviyede ikiye katlanır. En üstteyse null. */
export const upgradeCostCents = (level: number): number | null =>
  level >= TOP_LEVEL ? null : FIRST_COST_CENTS * 2 ** (level - 1);

export const FACILITY_NAME: Record<Facility, string> = {
  stadiumLevel: "Stadyum",
  trainingLevel: "Antrenman Tesisi",
};

/** Ev sahibi takımın iç saha gücü (lib/engine/match.ts aynı değeri kullanır). */
export const homeAdvantage = (stadiumLevel: number) => 2.5 + (stadiumLevel - 1) * 0.5;
