import type { ReactNode } from "react";

/** Bölümü olmayan sayfanın başlığı (Finans, Profil, Lig Ayarları). */
export function PageHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-head-text">
        <h1 className="page-head-title">{title}</h1>
        {sub && <p className="page-head-sub">{sub}</p>}
      </div>
      {right && <div className="page-head-right">{right}</div>}
    </header>
  );
}
