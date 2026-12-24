/** Yalnız "sunucu ayakta" der (lib/online.ts); veritabanına gitmez. */
export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
