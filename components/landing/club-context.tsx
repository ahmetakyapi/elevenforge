"use client";

import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { kitGlow } from "@/components/ui/crest";
import type { LandingClub } from "./data";

type Ctx = { clubs: LandingClub[]; club: LandingClub; pick: (id: string) => void };
const ClubContext = createContext<Ctx | null>(null);

/** Seçilen kulüp sayfa boyunca taşınır: sahadaki forma ve gazetenin manşeti. */
export function ClubProvider({ clubs, children }: { clubs: LandingClub[]; children: ReactNode }) {
  const [id, setId] = useState(clubs[0].id);
  const value = useMemo(
    () => ({ clubs, club: clubs.find((c) => c.id === id) ?? clubs[0], pick: setId }),
    [clubs, id],
  );
  return (
    <ClubContext.Provider value={value}>
      <div style={{ "--club": kitGlow(value.club) } as CSSProperties}>{children}</div>
    </ClubContext.Provider>
  );
}

export function useClub() {
  const ctx = useContext(ClubContext);
  if (!ctx) throw new Error("useClub, ClubProvider içinde kullanılmalı");
  return ctx;
}
