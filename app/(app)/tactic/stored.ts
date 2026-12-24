"use client";

import { useSyncExternalStore } from "react";

/*
  Sekmede duran metin: başka ekrana gidip dönünce de sayfa yenilenince de
  silinmez. Tarayıcı depoyu kapatmışsa yalnız yenilemeye dayanmaz.
*/
const held = new Map<string, string | null>();
const watchers = new Set<() => void>();

function read(key: string): string | null {
  if (!held.has(key)) {
    try {
      held.set(key, sessionStorage.getItem(key));
    } catch {
      held.set(key, null);
    }
  }
  return held.get(key) ?? null;
}

export function writeStored(key: string, value: string | null) {
  held.set(key, value);
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    /* bellektekiyle sürer */
  }
  watchers.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  watchers.add(notify);
  return () => {
    watchers.delete(notify);
  };
};

export const useStored = (key: string) => useSyncExternalStore(subscribe, () => read(key), () => null);
