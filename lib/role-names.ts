/** Mevki kodları veride İngilizce (CB, CDM); ekranda Türkçesi yazar. */
const ROLE_NAMES: Record<string, string> = {
  GK: "Kaleci",
  CB: "Stoper",
  LB: "Sol Bek",
  RB: "Sağ Bek",
  LWB: "Sol Kanat Bek",
  RWB: "Sağ Kanat Bek",
  CDM: "Ön Libero",
  DM: "Ön Libero",
  CM: "Merkez Orta Saha",
  AM: "On Numara",
  CAM: "On Numara",
  LM: "Sol Orta Saha",
  RM: "Sağ Orta Saha",
  LW: "Sol Kanat",
  RW: "Sağ Kanat",
  CF: "İkinci Forvet",
  ST: "Santrfor",
};

export const roleName = (code: string) => ROLE_NAMES[code] ?? code;

/** Ana mevki ve yedekleri; veride tekrar edenler bir kez. */
export const roleNames = (role: string, secondary: readonly string[] = []) =>
  [...new Set([role, ...secondary].map(roleName))].join(", ");
