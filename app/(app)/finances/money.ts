import { fmtEUR } from "@/lib/utils";

/** Eksi bakiye de kısalır: fmtEUR(-5_000_000) "€-5000000" yazar. */
export const money = (n: number) => (n < 0 ? `−${fmtEUR(-n)}` : fmtEUR(n));

export const signed = (n: number) => (n > 0 ? `+${fmtEUR(n)}` : money(n));
