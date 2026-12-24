import { useId, type CSSProperties } from "react";
import type { AchievementCode } from "@/lib/jobs/achievements";

/** Kupanın gövdesi; hepsi 0 0 64 72 içinde, kaidesi y=64'te rafa oturur. */
const BODY: Record<AchievementCode, { d: string; extra?: string; metal: [string, string, string] }> = {
  // Kulplu büyük lig kupası
  champion: {
    d: "M18 8h28v14c0 12-5 19-11 21v8h8v6H21v-6h8v-8c-6-2-11-9-11-21Z",
    extra: "M18 13H8c0 11 4 17 11 18M46 13h10c0 11-4 17-11 18",
    metal: ["#fff1b0", "#f0b91f", "#94620a"],
  },
  // İnce uzun eleme kupası
  "cup-winner": {
    d: "M20 6h24c0 14-3 20-8 24-2 2-2 5-1 9l4 12h5v6H20v-6h5l4-12c1-4 1-7-1-9-5-4-8-10-8-24Z",
    metal: ["#ffffff", "#b9c4d6", "#5b6880"],
  },
  // Lig ve kupa bir arada: yıldızlı madalya
  double: {
    d: "M32 24a16.500 16.500 0 1 1 0 33 16.500 16.500 0 0 1 0-33Zm0 6.500-3 6.600-7.200.8 5.400 4.800-1.500 7.100 6.300-3.600 6.300 3.600-1.500-7.100 5.400-4.800-7.200-.8Z",
    extra: "M22 6l7 19M42 6l-7 19",
    metal: ["#fff1b0", "#f0b91f", "#94620a"],
  },
  // Yükselme: yukarı ok taşıyan levha
  "first-promotion": {
    d: "M14 8h36v28c0 10-8 16-18 21-10-5-18-11-18-21Zm18 8L21 28h7v12h8V28h7Z",
    metal: ["#a9f5d2", "#17a673", "#0a5a3e"],
  },
  // Yenilmez sezon: kesme elmas
  "perfect-season": {
    d: "M18 10h28l10 14-24 28L8 24Zm-10 14h48M18 10l6 14 8 28 8-28 6-14M24 24l8-14 8 14",
    metal: ["#e6e8ff", "#7f86f7", "#3a3fa8"],
  },
  // En çok gol: top, kaidesiyle
  "top-scorer-team": {
    d: "M32 7a21 21 0 1 1 0 42 21 21 0 0 1 0-42Zm0 11-9 6.500 3.400 10.500h11.200L41 24.500Z",
    extra: "M32 18V7.500M23 24.500l-10-3M26.400 35l-6.200 9M37.600 35l6.200 9M41 24.500l10-3",
    metal: ["#ffffff", "#c9d1de", "#64708a"],
  },
};

/** Kazanılmamış kupa aynı biçimin gölgesidir; renk taşımaz. */
export function TrophyArt({
  code,
  size = 96,
  locked = false,
  className,
  style,
}: {
  code: AchievementCode;
  size?: number;
  locked?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const { d, extra, metal } = BODY[code];
  const ink = locked ? "color-mix(in oklab, var(--text) 26%, transparent)" : metal[2];
  return (
    <svg
      width={(size * 64) / 72}
      height={size}
      viewBox="0 0 64 72"
      aria-hidden
      className={className}
      style={{ flexShrink: 0, overflow: "visible", ...style }}
    >
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2=".7">
          <stop offset="0" stopColor={metal[1]} />
          <stop offset=".3" stopColor={metal[0]} />
          <stop offset=".62" stopColor={metal[1]} />
          <stop offset="1" stopColor={metal[2]} />
        </linearGradient>
      </defs>
      {extra && (
        <path d={extra} fill="none" stroke={locked ? ink : `url(#${id}m)`} strokeWidth={code === "top-scorer-team" ? 1.6 : 4} strokeLinecap="round" />
      )}
      <path
        d={d}
        fillRule="evenodd"
        fill={locked ? "color-mix(in oklab, var(--text) 9%, transparent)" : `url(#${id}m)`}
        stroke={ink}
        strokeWidth="1.400"
        strokeLinejoin="round"
      />
      {code === "top-scorer-team" && !locked && (
        <path d={extra} fill="none" stroke={ink} strokeWidth="1.600" />
      )}
      {(code === "perfect-season" || code === "top-scorer-team" || code === "double" || code === "first-promotion") && (
        <path d="M28 48h8l2 11H26Z" fill={locked ? "color-mix(in oklab, var(--text) 9%, transparent)" : metal[2]} stroke={ink} strokeWidth="1.200" />
      )}
      <path
        d="M17 59h30v3.500h4V68H13v-5.500h4Z"
        fill={locked ? "color-mix(in oklab, var(--text) 9%, transparent)" : "#1b2233"}
        stroke={locked ? ink : "#3b465f"}
        strokeWidth="1.200"
      />
    </svg>
  );
}
