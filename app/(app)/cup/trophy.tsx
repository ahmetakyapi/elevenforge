/** Kupa: tek ışık kaynağından aydınlanan metal, yalnız SVG.
 *
 * `uid` elle verilir: kupa sayfada iki kez çizilir (ağaç ve telefon sekmesi).
 * Kimlikler ortak olunca ikinci kopya geçişlerini gizli olan ilkinde arar ve
 * kupa boş çizilirdi. useId yetmez, React aynı elemanı iki yere aynı kimlikle koyar.
 */
export function TrophyArt({ uid, className }: { uid: string; className?: string }) {
  return (
    <svg viewBox="0 0 200 240" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${uid}cupGold`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a5a0c" />
          <stop offset=".2" stopColor="#f0c04a" />
          <stop offset=".36" stopColor="#fff1b8" />
          <stop offset=".54" stopColor="#e0a526" />
          <stop offset=".82" stopColor="#94610f" />
          <stop offset="1" stopColor="#d9a233" />
        </linearGradient>
        <linearGradient id={`${uid}cupDeep`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b3a06" />
          <stop offset="1" stopColor="#b57c18" />
        </linearGradient>
        <linearGradient id={`${uid}cupBase`} x1="0" x2="1">
          <stop offset="0" stopColor="#0b0f1a" />
          <stop offset=".35" stopColor="#39415a" />
          <stop offset="1" stopColor="#0b0f1a" />
        </linearGradient>
      </defs>
      {/* Kulplar */}
      <g fill="none" stroke={`url(#${uid}cupGold)`} strokeWidth="9" strokeLinecap="round">
        <path d="M52 44C20 38 10 58 20 82c8 20 26 30 48 34" />
        <path d="M148 44c32-6 42 14 32 38-8 20-26 30-48 34" />
      </g>
      {/* Gövde */}
      <path d="M46 24h108c2 52-10 94-40 110H86C56 118 44 76 46 24Z" fill={`url(#${uid}cupGold)`} />
      <path d="M46 24h108l-.4 14H46.400Z" fill="#fff" opacity=".18" />
      <ellipse cx="100" cy="24" rx="54" ry="11" fill={`url(#${uid}cupDeep)`} />
      <ellipse cx="100" cy="24" rx="54" ry="11" fill="none" stroke="#ffe9a3" strokeWidth="3" />
      {/* Oluklar */}
      <g fill="none" stroke="#7a4e0a" strokeOpacity=".45" strokeWidth="2">
        <path d="M70 100c4 16 10 26 18 32M100 104v30M130 100c-4 16-10 26-18 32" />
        <path d="M50 84c30 14 70 14 100 0" />
      </g>
      <path d="M64 42c0 26 4 44 12 58" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="6" strokeLinecap="round" />
      {/* Yıldız */}
      <path d="m100 48 5 10.500 11.500 1.500-8.400 8 2.100 11.400L100 73.800 89.800 79.400l2.100-11.400-8.400-8L95 58.500Z" fill="#7a4e0a" opacity=".55" />
      {/* Ayak */}
      <path d="M90 134h20l4 14-6 24h-16l-6-24Z" fill={`url(#${uid}cupGold)`} />
      <ellipse cx="100" cy="149" rx="17" ry="6" fill="#ffe9a3" />
      <ellipse cx="100" cy="149" rx="17" ry="6" fill={`url(#${uid}cupGold)`} opacity=".75" />
      <path d="M72 184c4-9 14-13 28-13s24 4 28 13Z" fill={`url(#${uid}cupGold)`} />
      <path d="M62 184h76l6 40H56Z" fill={`url(#${uid}cupBase)`} />
      <path d="M62 184h76" stroke="#ffe9a3" strokeWidth="2.500" />
      <rect x="78" y="196" width="44" height="16" rx="2" fill={`url(#${uid}cupGold)`} />
    </svg>
  );
}
