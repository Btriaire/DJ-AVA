"use client";

export function PadSpectrum({ bands, color, active }: { bands: number[]; color: string; active: boolean }) {
  if (bands.length === 0) return null;

  const n = bands.length;
  const W = n * 4 - 1;
  const H = 24;

  const fill = active ? "rgba(10, 10, 10, 0.85)" : `color-mix(in oklab, ${color} 55%, transparent)`;

  return (
    <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: "absolute", left: 8, right: 8, bottom: 7, width: "calc(100% - 16px)", height: 14, pointerEvents: "none" }}>
      {bands.map((band, i) => (
        <rect key={i} x={i * 4} width={3} rx={1} height={1 + Math.min(1, Math.max(0, band)) * 22} y={H - (1 + Math.min(1, Math.max(0, band)) * 22)} fill={fill} />
      ))}
    </svg>
  );
}
