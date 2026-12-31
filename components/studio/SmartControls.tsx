"use client";
// The curve of the equaliser of a track, drawn from its settings.
import { useMemo } from "react";
import { eqResponseDb, type ChannelStrip } from "@/lib/studioStrip";

const LOG_MIN = Math.log10(20);
const LOG_MAX = Math.log10(20000);
const xOfFreq = (hz: number) => ((Math.log10(hz) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 240;
const yOfDb = (db: number) => 42 - (Math.max(-15, Math.min(15, db)) / 15) * 34;

export function EqCurveSvg({ strip, mini = false, onClick }: { strip: ChannelStrip; mini?: boolean; onClick?: () => void }) {
  const { linePath, fillPath } = useMemo(() => {
    const steps = mini ? 24 : 48;
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const freq = Math.pow(10, LOG_MIN + (i / steps) * (LOG_MAX - LOG_MIN));
      const x = (i / steps) * 240;
      const y = yOfDb(eqResponseDb(strip, freq));
      pts.push([x, y]);
    }
    const lp = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const fp = `${lp} L240,42 L0,42 Z`;
    return { linePath: lp, fillPath: fp };
  }, [strip, mini]);

  return (
    <svg
      viewBox="0 0 240 84"
      preserveAspectRatio="none"
      className={mini ? "lg-mini-eq" : "lg-eq-svg"}
      role={onClick ? "button" : "img"}
      aria-label="Courbe Channel EQ"
      onClick={onClick}
    >
      {!mini &&
        [100, 1000, 10000].map((hz) => {
          const x = xOfFreq(hz);
          return (
            <g key={hz}>
              <line x1={x} y1={4} x2={x} y2={80} stroke="oklch(1 0 0 / 0.08)" strokeWidth="1" />
              <text x={x + 3} y={78} fill="oklch(0.7 0 0 / 0.55)" fontSize="8" fontFamily="monospace">
                {hz >= 1000 ? `${hz / 1000}k` : hz}
              </text>
            </g>
          );
        })}
      <line x1="0" y1="42" x2="240" y2="42" stroke="oklch(1 0 0 / 0.2)" strokeDasharray="3 3" strokeWidth="1" />
      <path d={fillPath} fill="oklch(0.8 0.13 var(--h, 205) / 0.22)" />
      <path d={linePath} fill="none" stroke="oklch(0.86 0.13 var(--h, 205))" strokeWidth={mini ? 3 : 2.2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
