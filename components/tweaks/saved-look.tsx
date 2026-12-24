"use client";

import { useLayoutEffect } from "react";

/**
 * Kayıtlı temayı çizimden önce basar. İlk HTML'de bu işi kök yerleşimdeki
 * satır içi betik yapar; belge istemcide yeniden kurulunca (global-error ve
 * oradan dönüş) o betik çalışmaz.
 */
export function SavedLook() {
  useLayoutEffect(() => {
    try {
      const look = JSON.parse(localStorage.getItem("ef.tweaks") ?? "{}") as { theme?: string; accent?: string };
      if (look.theme) document.documentElement.setAttribute("data-theme", look.theme);
      if (look.accent) document.documentElement.setAttribute("data-accent", look.accent);
    } catch {}
  }, []);
  return null;
}
