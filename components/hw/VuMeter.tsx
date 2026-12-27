"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ampToVu, ballistic, vuAngle, vuLabel } from "@/lib/hwMath";

const MARKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
const PIVOT = { x: 110, y: 150 };
const R = 112;
const pt = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return [PIVOT.x + r * Math.cos(a), PIVOT.y + r * Math.sin(a)]; };
const arc = (v0: number, v1: number, r: number) => { const [x0, y0] = pt(vuAngle(v0), r); const [x1, y1] = pt(vuAngle(v1), r); return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`; };

// An analogue VU meter: a face lit from behind, a printed scale, red zone, a needle with VU ballistics (about 300 ms), a peak lamp.
// getLevel returns the linear RMS amplitude 0..1; it is read every frame, nothing re-renders.
export function VuMeter({ getLevel, label = "VU", width = 220 }: { getLevel: () => number; label?: string; width?: number }) {
  const id = useId().replace(/:/g, "");
  const needle = useRef<SVGGElement>(null);
  const lamp = useRef<SVGCircleElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let raf = 0;
    let pos = -20; // in VU
    let drawn = Number.NaN; // the last value written to the DOM: nothing is written while the needle rests
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let v = -20;
      try { v = Math.max(-20, Math.min(3, ampToVu(getLevel()))); } catch { /* a meter that cannot read stays at rest */ }
      pos = ballistic(pos, v, dt, 0.3);
      const shown = Math.round(pos * 20) / 20;
      if (shown !== drawn) {
        drawn = shown;
        needle.current?.setAttribute("transform", `rotate(${vuAngle(pos)} ${PIVOT.x} ${PIVOT.y})`);
        lamp.current?.setAttribute("fill", pos > 1.5 ? "oklch(0.7 0.24 28)" : "oklch(0.3 0.04 40)");
        svg.current?.setAttribute("aria-valuetext", vuLabel(pos));
        svg.current?.setAttribute("aria-valuenow", String(Math.round(pos * 10) / 10));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [getLevel, label]);

  return (
    <svg ref={svg} viewBox="0 0 220 130" width={width} height={(width * 130) / 220} role="meter" aria-valuemin={-20} aria-valuemax={3} aria-valuenow={-20} aria-label={`Vumètre ${label}`} className="block">
      <defs>
        <radialGradient id={`face-${id}`} cx="50%" cy="80%" r="85%">
          <stop offset="0%" stopColor="color-mix(in oklab, var(--sk-led) 14%, white)" />
          <stop offset="70%" stopColor="color-mix(in oklab, var(--sk-led) 34%, white)" />
          <stop offset="100%" stopColor="color-mix(in oklab, var(--sk-led) 78%, white)" />
        </radialGradient>
        <clipPath id={`clip-${id}`}><rect x="6" y="6" width="208" height="118" rx="6" /></clipPath>
      </defs>
      <rect x="2" y="2" width="216" height="126" rx="8" fill="oklch(0.14 0.005 250)" />
      <rect x="6" y="6" width="208" height="118" rx="6" fill={`url(#face-${id})`} />
      <g clipPath={`url(#clip-${id})`}>
        <path d={arc(-20, 0, R)} fill="none" stroke="oklch(0.2 0.02 60)" strokeWidth="2" />
        <path d={arc(0, 3, R)} fill="none" stroke="oklch(0.55 0.22 28)" strokeWidth="6" />
        <path d={arc(-20, 3, R - 16)} fill="none" stroke="oklch(0.25 0.02 60)" strokeWidth="1" strokeOpacity={0.7} />
        {MARKS.map((v) => {
          const a = vuAngle(v);
          const [x1, y1] = pt(a, R - 4);
          const [x2, y2] = pt(a, R + 6);
          const [x, ty] = pt(a, R + 17), tx = Math.max(15, Math.min(205, x)); // the outer figures stay on the lit face
          const hot = v > 0;
          return (
            <g key={v}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hot ? "oklch(0.5 0.22 28)" : "oklch(0.2 0.02 60)"} strokeWidth="1.6" />
              <text x={tx} y={ty} fontSize="11" fontWeight="700" textAnchor="middle" dominantBaseline="middle" fill={hot ? "oklch(0.37 0.15 28)" : "oklch(0.2 0.02 60)"}>{Math.abs(v)}</text>
            </g>
          );
        })}
        <text x="22" y="30" fontSize="15" fontWeight="900" fill="oklch(0.2 0.02 60)">VU</text>
        <text x="110" y="96" fontSize="8" fontWeight="700" textAnchor="middle" fill="oklch(0.3 0.03 60)" letterSpacing="1">{label}</text>
        <circle ref={lamp} cx="196" cy="24" r="6" fill="oklch(0.3 0.04 40)" stroke="oklch(0.15 0.01 60)" strokeWidth="1.5" />
        {/* the needle and its shadow */}
        <g ref={needle} transform={`rotate(${vuAngle(-20)} ${PIVOT.x} ${PIVOT.y})`}>
          <line x1={PIVOT.x + 2} y1={PIVOT.y} x2={PIVOT.x + 2} y2={PIVOT.y - R - 2} stroke="oklch(0.2 0.02 60 / 0.25)" strokeWidth="2" />
          <line x1={PIVOT.x} y1={PIVOT.y} x2={PIVOT.x} y2={PIVOT.y - R - 2} stroke="oklch(0.12 0.01 60)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <rect x="4" y="106" width="212" height="22" fill="oklch(0.14 0.005 250)" />
      </g>
    </svg>
  );
}

// both needles share one reading per frame
function sharedReader(get: () => [number, number]): () => [number, number] {
  let t = 0;
  let v: [number, number] = [0, 0];
  return () => {
    const n = performance.now();
    if (n - t > 8) { v = get(); t = n; }
    return v;
  };
}

// Two meters in one bezel, left and right, as on a console. getLevels must be a stable function.
export function VuPair({ getLevels, width = 440 }: { getLevels: () => [number, number]; width?: number }) {
  const w = (width - 24) / 2;
  const [read] = useState(() => sharedReader(getLevels));
  const [left] = useState(() => () => read()[0]);
  const [right] = useState(() => () => read()[1]);
  return (
    <div className="hw-screen inline-flex items-center gap-1 p-1.5">
      <VuMeter getLevel={left} label="L" width={w} />
      <VuMeter getLevel={right} label="R" width={w} />
    </div>
  );
}
