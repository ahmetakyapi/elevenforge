/** Yanıtı hiç gelmeyen eylemin yerine: `await action(...).catch(() => UNREACHABLE)`. */
export const UNREACHABLE = { ok: false as const, error: "Sunucuya ulaşılamadı. Birazdan yeniden dene." };

/**
 * Sunucuya gerçekten ulaşılabiliyor mu.
 *
 * Next başarısız bir yenilemeyi tam sayfa gezinmeye çevirir; bağlantı o an
 * kopuksa oyun kapanıp yerine tarayıcının hata sayfası gelir. Kendiliğinden
 * yapılan her yenileme bu yüzden önce buraya sorar.
 */
export async function reachable(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch("/api/ping", { cache: "no-store", signal: AbortSignal.timeout(4_000) });
    return res.ok;
  } catch {
    return false;
  }
}
