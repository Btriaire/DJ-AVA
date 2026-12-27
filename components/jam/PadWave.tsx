"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { peaksOf } from "@/lib/wavePeaks";

const INK_ON = "oklch(0.15 0.01 250)";

export function PadWave({
  buffer,
  start,
  end,
  color,
  on,
  progress,
  trim,
}: {
  buffer: AudioBuffer;
  start: number;
  end: number;
  color: string;
  on: boolean;
  progress: () => number | null;
  trim?: [number, number];
}) {
  const peaks = useMemo(() => {
    const sr = buffer.sampleRate;
    const from = Math.round(start * sr);
    const to = Math.round(end * sr);
    if (to - from < 1) return new Float32Array(192);
    return peaksOf(buffer.getChannelData(0), from, to, 96);
  }, [buffer, start, end]);

  const d = useMemo(() => {
    let maxAbs = 0;
    for (let i = 0; i < peaks.length; i++) {
      const a = Math.abs(peaks[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = 1 / Math.max(maxAbs, 0.05);
    const n = Math.floor(peaks.length / 2);
    if (n === 0) return "";

    const top: string[] = [];
    const bot: string[] = [];
    for (let i = 0; i < n; i++) {
      const mn = peaks[2 * i] * scale;
      const mx = peaks[2 * i + 1] * scale;
      const x = (i + 0.5).toFixed(2);
      top.push(x + " " + (12 - mx * 11).toFixed(2));
      bot.push(x + " " + (12 - mn * 11).toFixed(2));
    }
    bot.reverse();

    let path = "M" + top[0];
    for (let i = 1; i < top.length; i++) path += "L" + top[i];
    for (let i = 0; i < bot.length; i++) path += "L" + bot[i];
    return path + "Z";
  }, [peaks]);

  const ink = on ? INK_ON : color;

  const clipId = "padwave-clip-" + useId().replace(/:/g, "");

  const progressRef = useRef(progress);
  const onRef = useRef(on);
  const lineRef = useRef<SVGLineElement | null>(null);
  const clipRectRef = useRef<SVGRectElement | null>(null);

  useEffect(() => {
    progressRef.current = progress;
    onRef.current = on;
  });

  useEffect(() => {
    const tick = () => {
      const playing = onRef.current;

      let p: number | null = null;
      if (playing) {
        const raw = progressRef.current();
        if (raw != null && Number.isFinite(raw)) {
          p = Math.max(0, Math.min(1, raw));
        }
      }

      const rect = clipRectRef.current;
      if (rect) {
        if (!playing) {
          rect.setAttribute("width", "96");
        } else if (p != null) {
          rect.setAttribute("width", (p * 96).toFixed(2));
        }
      }

      const line = lineRef.current;
      if (line) {
        if (playing && p != null) {
          const x = (p * 96).toFixed(2);
          line.setAttribute("x1", x);
          line.setAttribute("x2", x);
          line.style.opacity = "1";
        } else {
          line.style.opacity = "0";
        }
      }
    };

    tick();
    const id = setInterval(tick, 50);
    return () => clearInterval(id);
  }, []);

  const t0 = trim ? Math.max(0, Math.min(1, trim[0])) * 96 : 0;
  const t1 = trim ? Math.max(0, Math.min(1, trim[1])) * 96 : 96;
  const hasTrim = !!trim && (trim[0] > 0 || trim[1] < 1);

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        left: 8,
        right: 8,
        bottom: 6,
        height: 26,
        pointerEvents: "none",
        overflow: "hidden" }}
    >
      <svg
        viewBox="0 0 96 24"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
        style={{ display: "block" }}
      >
        <defs>
          <clipPath id={clipId}>
            <rect ref={clipRectRef} x={0} y={0} width={96} height={24} />
          </clipPath>
        </defs>

        <path d={d} fill={ink} fillOpacity={0.35} stroke="none" />
        <path
          d={d}
          fill={ink}
          fillOpacity={1}
          stroke="none"
          clipPath={"url(#" + clipId + ")"}
        />

        {hasTrim && (
          <>
            <rect
              x={0}
              y={0}
              width={t0}
              height={24}
              fill="oklch(0 0 0)"
              opacity={0.55}
            />
            <rect
              x={t1}
              y={0}
              width={Math.max(0, 96 - t1)}
              height={24}
              fill="oklch(0 0 0)"
              opacity={0.55}
            />
            <line
              x1={t0}
              y1={0}
              x2={t0}
              y2={24}
              stroke={ink}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={t1}
              y1={0}
              x2={t1}
              y2={24}
              stroke={ink}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}

        <line
          ref={lineRef}
          x1={0}
          y1={0}
          x2={0}
          y2={24}
          stroke={ink}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
          style={{ opacity: 0 }}
        />
      </svg>
    </div>
  );
}
