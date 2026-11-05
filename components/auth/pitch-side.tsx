import Link from "next/link";
import { LogoLockup } from "@/components/brand/logo";

/*
 * Giriş ekranının sanat paneli: yukarıdan bakılan canlı bir saha.
 *
 * Biçilmiş çimde 4-3-3 dizili on bir oyuncu; top kalecinin ayağından çıkıp
 * altı pasla kaleye gider, pas çizgisi topun arkasından çizilir ve kendini
 * siler, sonra hücum baştan kurulur. Hepsi CSS: top `offset-path` ile pas
 * yolunu izler, çizgi `stroke-dashoffset` ile çizilir (craft.css § 17).
 * Hareketi azaltan okuyucu durağan sahayı ve çizilmiş pas yolunu görür.
 */
const XI: Array<[number, number]> = [
  [300, 548], // GK
  [120, 455], [235, 475], [365, 475], [480, 455], // DEF
  [190, 340], [300, 365], [410, 340], // MID
  [130, 200], [300, 175], [470, 200], // FWD
];
// GK → CB → CM → LW → ST → RW → kale
const PASS = "M300 548 L235 475 L300 365 L190 340 L130 200 L300 175 L470 200 L300 62";

export function PitchPatternSide() {
  return (
    <div className="auth-pitch">
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 600 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className="auth-pitch-svg"
      >
        <g className="ap-lines">
          <rect x="40" y="40" width="520" height="540" />
          <line x1="40" y1="310" x2="560" y2="310" />
          <circle cx="300" cy="310" r="64" />
          <rect x="170" y="40" width="260" height="96" />
          <rect x="235" y="40" width="130" height="38" />
          <rect x="170" y="484" width="260" height="96" />
          <rect x="235" y="542" width="130" height="38" />
        </g>
        <path className="ap-pass" d={PASS} pathLength={1} />
        {XI.map(([x, y], i) => (
          <g key={i} className="ap-player" style={{ ["--i" as string]: i }}>
            <circle cx={x} cy={y} r="13" className="ap-halo" />
            <circle cx={x} cy={y} r="7" className={i === 0 ? "ap-dot ap-gk" : "ap-dot"} />
          </g>
        ))}
        <circle className="ap-ball" r="5" style={{ offsetPath: `path("${PASS}")` }} />
      </svg>
      <div style={{ position: "absolute", top: 28, left: 28 }}>
        <Link href="/" style={{ textDecoration: "none", display: "flex" }}>
          <LogoLockup size={22} />
        </Link>
      </div>
      <div className="auth-pitch-copy">
        <div className="t-h2">Futbol Yönetimine Yeni Bir Başlangıç</div>
        <div className="t-small" style={{ marginTop: 8, color: "var(--text-2)" }}>
          Ligini kur, arkadaşlarını davet et; maçlar her gün seçtiğin saatte
          oynanır.
        </div>
      </div>
    </div>
  );
}
