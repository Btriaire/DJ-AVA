"use client";

import { useEffect, useId, useRef } from "react";

export function HwTube({
  getLevel,
  label,
  width = 54,
  hue = 55,
}: {
  getLevel: () => number;
  label: string;
  width?: number;
  hue?: number;
}) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<SVGEllipseElement>(null);
  const filamentRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGCircleElement>(null);
  const heatRef = useRef<SVGRectElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let smooth = 0;
    let lastShown = -1;

    const tick = (t: number) => {
      const dt = last ? Math.min(t - last, 100) : 16;
      last = t;

      let level = 0;
      try {
        level = getLevel();
      } catch {
        level = 0;
      }
      if (level < 0) level = 0;
      if (level > 1) level = 1;

      const tau = level > smooth ? 40 : 120;
      const alpha = 1 - Math.exp(-dt / tau);
      smooth += (level - smooth) * alpha;

      const shown = Math.round(smooth * 50) / 50;
      if (shown !== lastShown) {
        lastShown = shown;

        if (glowRef.current) {
          glowRef.current.style.opacity = String(0.1 + 0.9 * shown);
        }
        if (filamentRef.current) {
          filamentRef.current.style.opacity = String(0.5 + 0.5 * shown);
        }
        if (heatRef.current) {
          heatRef.current.style.opacity = String(0.6 * shown);
        }
        if (clipRef.current) {
          clipRef.current.style.opacity = shown > 0.9 ? "1" : "0";
        }
        if (svgRef.current) {
          svgRef.current.setAttribute("aria-valuenow", String(Math.round(shown * 100)));
          svgRef.current.style.filter = `drop-shadow(0 0 ${2 + 10 * shown}px oklch(0.78 0.19 ${hue} / ${0.15 + 0.7 * shown}))`;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getLevel, hue]);

  const height = width * 2;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox="0 0 60 120"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
      >
        <defs>
          <linearGradient id={`glass-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="oklch(0.95 0.02 250 / 0.15)" />
            <stop offset="0.5" stopColor="oklch(0.9 0.01 250 / 0.05)" />
            <stop offset="1" stopColor="oklch(0.85 0.01 250 / 0.1)" />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor={`oklch(0.85 0.2 ${hue})`} />
            <stop offset="1" stopColor={`oklch(0.85 0.2 ${hue} / 0)`} />
          </radialGradient>
          <filter id={`blur-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>

        {/* Bakelite socket */}
        <rect x="10" y="95" width="40" height="25" rx="3" fill="oklch(0.2 0.02 250)" />
        <rect x="14" y="98" width="32" height="4" rx="1" fill="oklch(0.3 0.02 250)" />

        {/* Gold pins */}
        <rect x="20" y="118" width="4" height="6" fill="oklch(0.8 0.12 80)" />
        <rect x="36" y="118" width="4" height="6" fill="oklch(0.8 0.12 80)" />

        {/* Clip lamp */}
        <circle ref={clipRef} cx="30" cy="92" r="3" fill="oklch(0.6 0.2 25)" style={{ opacity: 0 }} />

        {/* Glass envelope */}
        <path
          d="M 15 95 L 15 30 Q 15 10 30 10 Q 45 10 45 30 L 45 95 Z"
          fill={`url(#glass-${uid})`}
          stroke="oklch(0.9 0.01 250 / 0.3)"
          strokeWidth="1"
        />

        {/* White highlight stripe */}
        <path
          d="M 18 90 L 18 32 Q 18 14 28 12"
          fill="none"
          stroke="oklch(1 0 0 / 0.25)"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Anode plate */}
        <rect x="22" y="25" width="16" height="50" rx="2" fill="oklch(0.45 0.01 250)" />
        <rect
          ref={heatRef}
          x="22"
          y="25"
          width="16"
          height="50"
          rx="2"
          fill={`oklch(0.7 0.2 ${hue})`}
          style={{ opacity: 0 }}
        />

        {/* Grid lines */}
        <line x1="24" y1="35" x2="36" y2="35" stroke="oklch(0.6 0.01 250)" strokeWidth="0.5" />
        <line x1="24" y1="45" x2="36" y2="45" stroke="oklch(0.6 0.01 250)" strokeWidth="0.5" />
        <line x1="24" y1="55" x2="36" y2="55" stroke="oklch(0.6 0.01 250)" strokeWidth="0.5" />
        <line x1="24" y1="65" x2="36" y2="65" stroke="oklch(0.6 0.01 250)" strokeWidth="0.5" />

        {/* Glow ellipse */}
        <ellipse
          ref={glowRef}
          cx="30"
          cy="52"
          rx="19"
          ry="38"
          fill={`url(#glow-${uid})`}
          filter={`url(#blur-${uid})`}
          style={{ opacity: 0.1 }}
        />

        {/* Filament zig-zag */}
        <path
          ref={filamentRef}
          d="M 28 75 L 28 70 L 32 72 L 28 74 L 32 76 L 28 78 L 32 80 L 28 82 L 28 85"
          fill="none"
          stroke={`oklch(0.92 0.15 ${hue})`}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: 0.5 }}
        />

        {/* Idle orange dot at filament base */}
        <circle cx="28" cy="85" r="1.5" fill="oklch(0.7 0.15 30)" style={{ opacity: 0.6 }} />
      </svg>
      <span className="hw-cap">
        {label}
      </span>
    </div>
  );
}
