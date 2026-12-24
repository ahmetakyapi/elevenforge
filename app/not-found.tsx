import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <p className="lost-code" aria-hidden>404</p>
      <h1 className="t-h1">Top Dışarı Çıktı</h1>
      <p>Aradığın sayfa taşınmış ya da hiç var olmamış olabilir.</p>
      <Link href="/dashboard" className="btn btn-primary btn-lg">Kulübüne Dön</Link>
    </main>
  );
}
