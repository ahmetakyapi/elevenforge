import { useId, type ReactNode } from "react";

/**
 * Arma ve forma.
 *
 * Kulüpler oyunun her ekranında iki harfli bir daireydi; sekizi yeşil-beyaz
 * olan bir ligde bu, kimlik değil renkli nokta demekti. Şimdi her kulübün
 * kendi kalkan biçimi, deseni ve aynı desende bir forması var. Biçim ve desen
 * kulüp adının kısaltmasından türetilir: aynı kulüp her ekranda, her
 * yenilemede aynı armayı alır. Gerçek kulüp armaları kullanılmaz.
 *
 * Yalnız SVG: efekt, durum ve istemci kodu yok, sunucu bileşeninde de çalışır.
 */
export type KitClub = { color: string; color2: string; short: string };
type Pattern = "stripes" | "halves" | "sash" | "hoops" | "chevron" | "quarters" | "pinstripes" | "cross";

const PATTERNS: Pattern[] = ["stripes", "halves", "sash", "hoops", "chevron", "quarters", "pinstripes", "cross"];

/** Tanınan kulüplerde desen elle seçili; gerisi kısaltmadan türetilir. */
const KNOWN: Record<string, [shape: number, pattern: Pattern]> = {
  FB: [1, "stripes"], GS: [0, "halves"], BJK: [2, "stripes"], TS: [3, "halves"],
  İBFK: [4, "sash"], SAM: [0, "chevron"], GZT: [2, "stripes"], RİZ: [3, "hoops"],
  ALN: [4, "halves"], KON: [1, "quarters"], KSM: [2, "sash"], GFK: [0, "stripes"],
  KOC: [3, "stripes"], EYP: [4, "chevron"], GBR: [1, "halves"], COR: [2, "hoops"],
  AMD: [0, "cross"], ERZ: [3, "chevron"], BRS: [2, "hoops"], KAY: [1, "sash"],
};

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

function identity(short: string): [number, Pattern] {
  const known = KNOWN[short];
  if (known) return known;
  const h = hash(short);
  return [h % SHAPES.length, PATTERNS[(h >>> 5) % PATTERNS.length]];
}

/** 0 0 48 56 içinde beş kalkan. */
const SHAPES = [
  "M24 1.5 45 6v24c0 12-9 19.5-21 24.5C12 49.500 3 42 3 30V6Z",
  "M24 2c7 4 14 5 20.500 4.500 1.500 9 1.500 17-.5 25C41.500 42 34 49.500 24 54.500 14 49.500 6.500 42 4 31.500 2 23.500 2 15.500 3.500 6.500 10 7 17 6 24 2Z",
  "M4 3h40v28c0 11.500-8.500 19-20 23.500C12.500 50 4 42.500 4 31Z",
  "M24 1.500 30 6l14-2v26c0 12-8.500 20-20 24.500C12.500 50 4 42 4 30V4l14 2Z",
  "M24 1.500c12.500 0 21.500 10 21.500 26.500S36.500 54.500 24 54.500 2.500 44.500 2.500 28 11.500 1.500 24 1.500Z",
];

export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0.2;
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** Rengin üstünde okunan mürekkep. */
export const inkOn = (hex: string) => (luminance(hex) > 0.36 ? "#0b1020" : "#ffffff");

/** Zeminden ayrışması gereken yerde (ışık, çizgi) kulübün daha parlak rengi. */
export const kitGlow = (c: Pick<KitClub, "color" | "color2">) =>
  luminance(c.color) >= 0.04 ? c.color : c.color2;

function Field({ pattern, a, b }: { pattern: Pattern; a: string; b: string }): ReactNode {
  switch (pattern) {
    case "stripes":
      return [8.5, 27.5].map((x) => <rect key={x} x={x} width="10" y="0" height="56" fill={b} />).concat(
        <rect key="r" x="46" width="4" y="0" height="56" fill={b} />,
      );
    case "pinstripes":
      return [7, 15, 23, 31, 39].map((x) => <rect key={x} x={x} width="2.4" y="0" height="56" fill={b} />);
    case "halves":
      return <rect x="24" width="24" height="56" fill={b} />;
    case "sash":
      return <path d="M-4 12 12-4 54 38 38 54Z" fill={b} />;
    case "hoops":
      return [10, 28, 46].map((y) => <rect key={y} y={y} width="48" height="9" fill={b} />);
    case "chevron":
      return <path d="M0 16 24 34 48 16v13L24 47 0 29Z" fill={b} />;
    case "quarters":
      return <path d="M24 0h24v28H24ZM0 28h24v28H0Z" fill={b} />;
    case "cross":
      return <path d="M19 0h10v23h19v10H29v23H19V33H0V23h19Z" fill={b} />;
    default:
      return <rect width="48" height="56" fill={a} />;
  }
}

export function CrestMark({
  club,
  size = 28,
  title,
  className,
}: {
  club: KitClub;
  size?: number;
  title?: string;
  className?: string;
}) {
  const id = useId();
  const [shape, pattern] = identity(club.short);
  const d = SHAPES[shape];
  const letters = club.short.length > 3 ? club.short.slice(0, 2) : club.short;
  const detailed = size >= 44;
  const lettered = size >= 30;
  const rim = luminance(club.color2) > luminance(club.color) ? club.color2 : club.color;
  return (
    <svg
      data-crest
      className={className}
      width={(size * 48) / 56}
      height={size}
      viewBox="0 0 48 56"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ flexShrink: 0, display: "block", overflow: "visible" }}
    >
      <defs>
        <clipPath id={`${id}c`}><path d={d} /></clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".34" />
          <stop offset=".42" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".34" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="48" height="56" fill={club.color} />
        <Field pattern={pattern} a={club.color} b={club.color2} />
        {lettered && (
          <>
            <rect y={detailed ? 18 : 17} width="48" height={detailed ? 19 : 21} fill="#0a0f1c" />
            {detailed && (
              <path d="M0 18.700h48M0 36.300h48" stroke={rim} strokeWidth="1.400" />
            )}
            <text
              x="24"
              y={detailed ? 27.8 : 28}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#fff"
              fontFamily="var(--font-manrope), sans-serif"
              fontWeight="800"
              fontSize={letters.length > 2 ? (detailed ? 13.5 : 15.5) : detailed ? 16 : 18}
              letterSpacing={letters.length > 2 ? "-.3" : "0"}
            >
              {letters}
            </text>
          </>
        )}
        <rect width="48" height="56" fill={`url(#${id}g)`} />
      </g>
      <path d={d} fill="none" stroke="#0a0f1c" strokeWidth={size < 30 ? 2 : 3} strokeOpacity=".55" />
      <path d={d} fill="none" stroke={rim} strokeWidth={size < 30 ? 2.6 : 1.6} />
      <path d={d} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth=".7" />
    </svg>
  );
}

const SHIRT =
  "M22 5c2.600 4.200 6 6 10 6s7.400-1.800 10-6l5 1.500c5 1.700 8.600 4.600 11 9.500l4.500 11.500-10.500 5-3-5.500V59c-11.500 2.300-22.500 2.300-34 0V27l-3 5.500-10.500-5L6 16c2.400-4.900 6-7.800 11-9.500Z";

/** Kulübün deseninde forma; saha dizilişi, oyuncu sayfası ve transfer kartı. */
export function Shirt({
  club,
  number,
  size = 48,
  keeper = false,
  title,
  className,
}: {
  club: KitClub;
  number?: number | string | null;
  size?: number;
  /** Kaleci forması: rakipten ve takımdan ayrışan düz renk. */
  keeper?: boolean;
  title?: string;
  className?: string;
}) {
  const id = useId();
  const [, pattern] = identity(club.short);
  const a = keeper ? "#f2c230" : club.color;
  const b = keeper ? "#1a1f2e" : club.color2;
  const plain = keeper || pattern === "halves" || pattern === "sash";
  return (
    <svg
      data-shirt
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ flexShrink: 0, display: "block", overflow: "visible" }}
    >
      <defs>
        <clipPath id={`${id}s`}><path d={SHIRT} /></clipPath>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2=".25">
          <stop offset="0" stopColor="#000" stopOpacity=".3" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".62" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".38" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}s)`}>
        <rect width="64" height="64" fill={a} />
        {keeper ? null : (
          <g transform="translate(14 5) scale(.75 1)">
            <Field pattern={pattern} a={a} b={b} />
          </g>
        )}
        {/* Kollar tek renk, manşet ikinci renk. */}
        <path d="M-2 0h17v24L6 36l-9-6ZM66 0H49v24l9 12 9-6Z" fill={plain ? a : b} />
        <path d="m0 26 13 7-2 4-13-7Zm64 0-13 7 2 4 13-7Z" fill={plain ? b : a} />
        <path d="M20 4c3 6.500 7 9 12 9s9-2.500 12-9" fill="none" stroke={b} strokeWidth="3.400" />
        <path d="M15 27v33M49 27v33" stroke="#000" strokeOpacity=".28" strokeWidth="1" />
        <rect width="64" height="64" fill={`url(#${id}l)`} />
      </g>
      <path d={SHIRT} fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="1" />
      {number != null && (
        <text
          x="32"
          y="39"
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="var(--font-manrope), sans-serif"
          fontWeight="800"
          fontSize={String(number).length > 1 ? 21 : 25}
          letterSpacing="-.8"
          fill="#fff"
          stroke="#0a0f1c"
          strokeWidth="4.500"
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {number}
        </text>
      )}
    </svg>
  );
}
