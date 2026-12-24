"use client";

import { useEffect, useEffectEvent } from "react";
import { useRouter } from "next/navigation";
import { reachable } from "@/lib/online";

const RETRY_MS = 5_000;

/**
 * Sekme açıkken `run`ı aralıkla çağırır. Arkadaki sekmede durur; sekmeye
 * dönünce ve bağlantı gelince beklemeden çağırır. `run` false dönerse
 * (sunucuya ulaşılamadı) aralığın dolmasını beklemeden yeniden dener.
 */
export function usePolling(run: () => Promise<boolean>, intervalMs: number) {
  const onTick = useEffectEvent(run);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let busy = false;
    let stopped = false;
    const tick = async () => {
      clearTimeout(timer);
      if (busy || document.hidden) return;
      busy = true;
      const ok = await onTick().catch(() => false);
      busy = false;
      if (!stopped) timer = setTimeout(tick, ok ? intervalMs : Math.min(RETRY_MS, intervalMs));
    };
    timer = setTimeout(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [intervalMs]);
}

/**
 * Re-renders the server component tree every `intervalMs` so other players'
 * actions (transfers, offers, match results, standings) become visible
 * without a manual refresh.
 *
 * Mounted on every page whose content another player can change. Only the
 * dashboard had it before, so a manager sat on /transfer or /standings could
 * be looking at minutes-old data with no indication anything had moved.
 */
export function LiveRefresh({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const router = useRouter();
  usePolling(async () => {
    const up = await reachable();
    if (up) router.refresh();
    return up;
  }, intervalMs);
  return null;
}
