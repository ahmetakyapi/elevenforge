"use client";

import { useState, useTransition, type CSSProperties } from "react";
import { usePolling } from "@/components/dashboard-auto-refresh";
import { reachable } from "@/lib/online";

/** Kendiliğinden deneme araları; sonuncusu sayfa açılana dek sürer. */
const WAITS_MS = [3_000, 10_000, 30_000];

// Başarısız deneme bu ekranı söküp yeniden kurar; sayaç bileşende dursaydı
// her seferinde baştan başlardı. Son denemeden bir dakika sonra sıfırlanır.
let tries = 0;
let calm: ReturnType<typeof setTimeout>;

/** Açılamayan sayfa: `retry` veriyi yeniden çeker, düğmeye basılmasa da denenir. */
export function ErrorScreen({ retry, style }: { retry: () => void; style?: CSSProperties }) {
  const [pending, startTransition] = useTransition();
  const [checking, setChecking] = useState(false);
  const [offline, setOffline] = useState(false);

  const again = async () => {
    if (pending || checking) return true;
    setChecking(true);
    const up = await reachable();
    setChecking(false);
    setOffline(!up);
    if (up) {
      tries++;
      clearTimeout(calm);
      calm = setTimeout(() => {
        tries = 0;
      }, 60_000);
      startTransition(retry);
    }
    return up;
  };
  usePolling(again, WAITS_MS[Math.min(tries, WAITS_MS.length - 1)]);

  return (
    <div className="lost" role="alert" style={style}>
      <h1 className="t-h1">Sayfa Açılamadı</h1>
      <p>
        {offline
          ? "Bağlantı gelince sayfa kendiliğinden açılacak."
          : "Birazdan kendiliğinden yeniden denenecek."}
      </p>
      <button type="button" className="btn btn-primary btn-lg" onClick={again}>
        {pending || checking ? "Deneniyor…" : "Yeniden Dene"}
      </button>
    </div>
  );
}
