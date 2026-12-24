/**
 * Codes the database stores, in the words the screen speaks.
 *
 * `CDM` and `XK` are storage; a manager reads "Ön Libero" and "Kosova".
 * lib/utils only names fifteen countries, so the scout desk printed bare codes
 * for the rest. Static maps rather than Intl.DisplayNames: the server's ICU
 * and the browser's may disagree, and that is a hydration mismatch.
 */
import { NAT_NAMES } from "@/lib/utils";

const NATION: Record<string, string> = {
  AL: "Arnavutluk", AO: "Angola", AT: "Avusturya", AZ: "Azerbaycan", BA: "Bosna Hersek", BE: "Belçika", BJ: "Benin", CD: "Demokratik Kongo",
  CG: "Kongo", CH: "İsviçre", CI: "Fildişi Sahili", CL: "Şili", CM: "Kamerun", CO: "Kolombiya",
  CV: "Yeşil Burun", CW: "Curaçao", DZ: "Cezayir",
  EG: "Mısır", EN: "İngiltere", GB: "Birleşik Krallık", GE: "Gürcistan", GH: "Gana", GA: "Gabon", GW: "Gine-Bissau",
  HN: "Honduras", IL: "İsrail", IQ: "Irak", JM: "Jamaika", KM: "Komorlar", KY: "Cayman Adaları",
  LY: "Libya", ME: "Karadağ", MG: "Madagaskar",
  GM: "Gambiya", GN: "Gine", IE: "İrlanda", IS: "İzlanda", JP: "Japonya", KR: "Güney Kore", MA: "Fas",
  MK: "Kuzey Makedonya", ML: "Mali", MX: "Meksika", NO: "Norveç", PL: "Polonya", RO: "Romanya",
  RS: "Sırbistan", RU: "Rusya", SC: "İskoçya", SE: "İsveç", SI: "Slovenya", SK: "Slovakya", SN: "Senegal",
  SR: "Surinam", SY: "Suriye", TD: "Çad", TN: "Tunus", TZ: "Tanzanya", UA: "Ukrayna", US: "ABD",
  UY: "Uruguay", UZ: "Özbekistan", VE: "Venezuela", XK: "Kosova",
};

export { roleName } from "@/lib/role-names";
export const nationName = (code: string) => NAT_NAMES[code] ?? NATION[code] ?? code;
