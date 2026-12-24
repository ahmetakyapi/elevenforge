"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Ligin saati gelince günü başlatır, bitince ekranı yeniler. Menajer bu sırada
 * sayfada gezebilir.
 */
export function LeagueTick({ matchAt, nextAt }: { matchAt: number | null; nextAt: number | null }) {
  const router = useRouter();
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (nextAt === null) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async (tries: number) => {
      const match = matchAt !== null && matchAt <= Date.now();
      setPlaying(match);
      const res = await fetch("/api/league/tick", { method: "POST" })
        .then((r) => (r.ok ? (r.json() as Promise<{ busy?: boolean }>) : null))
        .catch(() => null);
      if (gone) return;
      // Başka biri oynatıyorsa bitmesini bekler.
      if (res?.busy && tries < 12) {
        timer = setTimeout(() => run(tries + 1), 5000);
        return;
      }
      setPlaying(false);
      if (res) router.refresh();
    };
    // setTimeout 24 günden uzun süreyi hemen çalıştırır.
    const wait = Math.max(0, nextAt - Date.now());
    if (wait < 24 * 3600 * 1000) timer = setTimeout(() => run(0), wait + 500);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [matchAt, nextAt, router]);

  if (!playing) return null;
  return (
    <p role="status" className="league-tick">
      Haftanın maçları oynanıyor. Bitince ekran yenilenir.
    </p>
  );
}
