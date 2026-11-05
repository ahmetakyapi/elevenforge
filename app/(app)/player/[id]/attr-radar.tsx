/**
 * Özellik radarı: altı değer, altı köşe. Çubuklar sayıyı söyler, radar
 * şekli: hızlı bir kanat ile güçlü bir stoperin altıgeni birbirine hiç
 * benzemez. Sunucuda çizilir; şekil yüklemede merkezden büyür
 * (craft.css § 18). Değerler yanındaki çubuklarda zaten metin olarak var,
 * bu yüzden çizim ekran okuyucudan gizli.
 */
export function AttrRadar({
  values,
  labels,
  tone,
}: {
  values: number[];
  labels: string[];
  tone: string;
}) {
  const C = 100;
  const R = 74;
  const n = values.length;
  const at = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
  };
  const ring = (f: number) =>
    Array.from({ length: n }, (_, i) => at(i, R * f).map((v) => v.toFixed(1)).join(",")).join(" ");
  const shape = values
    .map((v, i) => at(i, (R * Math.max(0, Math.min(99, v))) / 99).map((x) => x.toFixed(1)).join(","))
    .join(" ");
  return (
    <svg viewBox="0 0 200 200" className="attr-radar" aria-hidden style={{ ["--tone" as string]: tone }}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={ring(f)} className="ar-ring" />
      ))}
      {values.map((_, i) => {
        const [x, y] = at(i, R);
        return <line key={i} x1={C} y1={C} x2={x} y2={y} className="ar-spoke" />;
      })}
      <polygon points={shape} className="ar-shape" />
      {labels.map((l, i) => {
        const [x, y] = at(i, R + 16);
        return (
          <text key={l} x={x} y={y} className="ar-label" textAnchor="middle" dominantBaseline="middle">
            {l}
          </text>
        );
      })}
    </svg>
  );
}
