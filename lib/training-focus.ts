/**
 * Antrenmandaki oyuncu neye çalışıyor: bir özelliğe ya da yeni bir mevkiye.
 *
 * İkisi de `players.training_focus` alanında durur: özellik kendi adıyla
 * ("pace"), mevki geçen günüyle ("role:RB:3"). Alanın dolu olması aynı zamanda
 * "antrenman yeri onun" demektir: sakatlanan ya da ceza alan oyuncu dönünce
 * yerine geri gelir. Yeri bırakan oyuncunun alanı boşaltılır.
 */
import { primaryAttr, TRAINABLE, type TrainableAttr } from "@/lib/attributes";
import { isKin, ROLE_POSITION, secondaryRolesOf, type SlotPlayer } from "@/lib/formations";

export type Focus = { attr: TrainableAttr } | { role: string; day: number };

/** Bir oyuncunun öğrenebileceği ek mevki sayısı. */
const MAX_EXTRA_ROLES = 3;

export function parseFocus(p: { trainingFocus?: string | null; role: string; position: string }): Focus {
  const raw = p.trainingFocus ?? "";
  if ((TRAINABLE as readonly string[]).includes(raw)) return { attr: raw as TrainableAttr };
  const [kind, role, day] = raw.split(":");
  if (kind === "role" && role in ROLE_POSITION) return { role, day: Number(day) || 0 };
  return { attr: primaryAttr(p.role, p.position) };
}

export const roleFocus = (role: string, day = 0) => `role:${role}:${day}`;

type Learner = SlotPlayer & { age: number };

/** Yeni mevkiyi öğrenmek kaç gün sürer: benzer iş çabuk, yabancı bölge uzun. */
export function daysToLearn(p: Learner, role: string): number {
  const days = isKin(p.role, role) ? 8 : ROLE_POSITION[role] === p.position ? 14 : 24;
  return Math.round(p.age > 28 ? days * 1.5 : days);
}

/** Öğrenebileceği mevkiler, çabuk öğrenilen başta. Kaleci başka yerde oynamaz. */
export function learnableRoles(p: Learner): Array<{ role: string; days: number }> {
  const known = secondaryRolesOf(p);
  if (p.role === "GK" || known.length >= MAX_EXTRA_ROLES) return [];
  return Object.keys(ROLE_POSITION)
    .filter((role) => role !== "GK" && role !== p.role && !known.includes(role))
    .map((role) => ({ role, days: daysToLearn(p, role) }))
    .sort((a, b) => a.days - b.days);
}
