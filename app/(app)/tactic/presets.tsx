"use client";

import { useState, useTransition } from "react";
import { Check, CircleAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "../dashboard/dialog";
import { savePreset } from "./actions";
import { PRESET_SLOTS, styleOf, unanswered, type Draft, type Preset } from "./sheet";
import s from "./tactic.module.css";

/** Eski kaydın adı yoktur; hazır planı, o da yoksa dizilişi söylenir. */
const nameOf = (p: Pick<Preset, "formation" | "dials" | "name">) => p.name ?? styleOf(p)?.label ?? p.formation;

/**
 * Yedi yuva. "Aç" kaydı yalnız ekrana getirir, "Buraya Kaydet" ekrandakini
 * yuvaya yazar; ikisi de sıradaki maçın taktiğine dokunmaz.
 */
export function Presets({
  presets,
  sheet,
  onOpen,
  onClose,
}: {
  presets: Array<Preset | null>;
  sheet: Draft;
  onOpen: (preset: Preset, name: string) => void;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  if (target !== null) {
    const full = presets[target];
    return (
      <Dialog
        title={`Kayıt ${PRESET_SLOTS[target]}`}
        sub={full ? `Burada ${nameOf(full)} duruyor. Kaydedersen üstüne yazılır.` : "Diziliş, on bir ve oyun planı birlikte saklanır."}
        onBack={() => setTarget(null)}
        onClose={onClose}
        locked={pending}
      >
        <form
          className={s.presetForm}
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const { formation, dials, lineup } = sheet;
              const res = await savePreset({ slot: target, name, formation, dials, xi: lineup.xi }).catch(unanswered);
              if (!res.ok) {
                toast({ icon: <CircleAlert size={18} />, title: "Kaydedilemedi", body: res.error, accent: "var(--danger)" });
                return;
              }
              setTarget(null);
              toast({ icon: <Check size={18} />, title: "Kayıt Saklandı", body: name, accent: "var(--emerald)" });
            });
          }}
        >
          <label>
            Kaydın Adı
            <input className="input" value={name} maxLength={24} required autoFocus onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary" disabled={pending || !name.trim()}>
            {pending ? "Kaydediliyor…" : full ? "Üstüne Yaz" : "Kaydet"}
          </button>
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Kayıtlar"
      sub="Açtığın kayıt ekrana gelir. Maçta uygulanması için sonra Taktiği Kaydet'e dokun."
      onClose={onClose}
    >
      <ul className={s.presets}>
        {PRESET_SLOTS.map((letter, i) => {
          const p = presets[i];
          return (
            <li key={letter}>
              <b>{letter}</b>
              {p ? (
                <span>
                  {nameOf(p)}
                  <small>{[...new Set([p.formation, styleOf(p)?.label])].filter((t) => t && t !== nameOf(p)).join(", ")}</small>
                </span>
              ) : (
                <span data-empty>Boş</span>
              )}
              {p && (
                <button type="button" className="btn btn-ghost" aria-label={`${nameOf(p)} kaydını aç`} onClick={() => onOpen(p, nameOf(p))}>
                  Aç
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                aria-label={`Kayıt ${letter}, buraya kaydet`}
                onClick={() => {
                  setName(p ? nameOf(p) : nameOf({ ...sheet, name: undefined }));
                  setTarget(i);
                }}
              >
                Buraya Kaydet
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
