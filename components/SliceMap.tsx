"use client";
import { useMemo } from "react";
import { currentBarStart, describePattern, orderLine, slicePeaks } from "@/lib/slicerView";

const hueOf = (i: number, n: number) => Math.round(60 + (i / Math.max(1, n)) * 170);

// one slice drawn as a small waveform in its colour (nothing for a silent step)
function Wave({ peaks, hue, lit }: { peaks: number[] | null; hue: number; lit: boolean }) {
  const bins = peaks?.length ?? 0;
  return (
    <svg viewBox={`0 0 ${Math.max(1, bins)} 20`} preserveAspectRatio="none" aria-hidden="true" className="h-[34px] w-full">
      {peaks?.map((v, i) => {
        const h = Math.max(1, v * 18);
        return <rect key={i} x={i + 0.15} y={10 - h / 2} width={0.7} height={h} fill={`oklch(${lit ? 0.9 : 0.74} 0.14 ${hue})`} />;
      })}
      {!peaks && <line x1="0" y1="10" x2={Math.max(1, bins) || 24} y2="10" stroke="oklch(0.45 0.01 250)" strokeWidth="0.6" strokeDasharray="1 1" />}
    </svg>
  );
}

// The Slicer made visible: above, the bar as it is, cut into numbered slices; below, what you hear, step by step.
// The colours say which slice is which, so a reversed bar reads as the same colours in the opposite order.
export function SliceMap({ buffer, pos, gridOffset, bpm, shift, slices, pattern, playing }: { buffer: AudioBuffer | null; pos: number; gridOffset: number; bpm: number; shift: number; slices: number; pattern: number[]; playing: number }) {
  const start = bpm > 0 ? currentBarStart(pos, gridOffset, bpm, shift) : 0;
  const barKey = Math.round(start * 1000);
  // the slices of a bar are measured once per bar, not at every refresh of the panel
  const peaks = useMemo(
    () => (buffer && bpm > 0 ? slicePeaks(buffer.getChannelData(0), buffer.sampleRate, barKey / 1000, 240 / bpm / slices, slices, 24) : []),
    [buffer, bpm, slices, barKey]
  );
  const norm = Math.max(0.05, ...peaks.flat()); // the loudest slice fills the height
  const scaled = peaks.map((r) => r.map((v) => v / norm));
  const n = slices;

  return (
    <div className="flex flex-col gap-1.5 rounded-md p-2" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }} role="group" aria-label="Carte de la mesure">
      <div className="hw-cap">La mesure d&apos;origine, découpée en {n} tranches</div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }).map((_, i) => (
          <div key={i} className="flex flex-col items-center rounded px-[1px]" style={{ background: `oklch(0.2 0.03 ${hueOf(i, n)})` }}>
            <Wave peaks={scaled[i] ?? null} hue={hueOf(i, n)} lit={false} />
            <span className="font-mono text-[10px] font-bold text-soft">{String(i + 1).padStart(2, "0")}</span>
          </div>
        ))}
      </div>
      <div className="hw-cap">Ce que tu entends : {orderLine(pattern, n)}</div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }).map((_, step) => {
          const v = pattern[step] ?? -1;
          const lit = playing === step;
          return (
            <div key={step} className="flex flex-col items-center rounded px-[1px]" style={{ background: v >= 0 ? `oklch(${lit ? 0.38 : 0.2} 0.05 ${hueOf(v, n)})` : "var(--sk-well)", outline: lit ? "1.5px solid oklch(0.97 0.02 95)" : "none" }}>
              <Wave peaks={v >= 0 ? (scaled[v] ?? null) : null} hue={hueOf(Math.max(0, v), n)} lit={lit} />
              <span className="font-mono text-[10px] font-bold text-soft">{v >= 0 ? String(v + 1).padStart(2, "0") : "--"}</span>
            </div>
          );
        })}
      </div>
      <div className="text-[11px] font-semibold text-soft">{describePattern(pattern, n)}</div>
    </div>
  );
}
