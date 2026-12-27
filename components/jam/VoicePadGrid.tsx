"use client";

import type { PadDef } from "@/lib/audio/jamModules";
import { keyLabel } from "./jamKeys";
import { PadSpectrum } from "./PadSpectrum";
import { hzLabel, type PadSpectrumData } from "@/lib/padSpectrum";
import { PadTrim } from "./PadTrim";
import type { Trim } from "@/lib/audio/padTrim";

const padColors: Record<string, string> = {
  chop: "oklch(0.80 0.10 280)",
  stutter: "oklch(0.84 0.13 70)",
  "echo-end": "oklch(0.76 0.12 255)",
};

const FALLBACK = "oklch(0.76 0.12 255)";

export function VoicePadGrid({ m, list, keys, tint }: { m: { press: (id: string, on: boolean, list?: PadDef[]) => void; padActive: (p: PadDef) => boolean; isRepeating?: (id: string) => boolean; waveOf?: (i: number) => number[] | null; spectrumOf?: (i: number) => PadSpectrumData | null; padIndex?: (id: string) => number; trimOf?: (i: number) => Trim | null; setTrimOf?: (i: number, t: Trim) => void }; list: PadDef[]; keys: string[]; tint?: string }) {
  return (
    <div className="grid max-w-[600px] grid-cols-4 gap-2 @4xl:max-w-none @4xl:grid-cols-8">
      {list.map((p, i) => {
        const color = (p.id.startsWith("chop") && tint) || padColors[p.id.startsWith("chop") ? "chop" : p.id] || FALLBACK;
        const active = m.padActive(p);
        // LIVE pads of the stem slicers are slots 100.. (the found notes are 0..)
        const slot = m.padIndex?.(p.id) ?? -1;
        const trim = slot >= 0 ? m.trimOf?.(slot) ?? null : null; // the pads holding a note get the TRIM slider
        const spectrum = p.id.startsWith("chop") ? m.spectrumOf?.(parseInt(p.id.slice(4), 10)) : p.id.startsWith("live") ? m.spectrumOf?.(100 + parseInt(p.id.slice(4), 10)) : null;
        const wave = p.id.startsWith("chop") ? m.waveOf?.(parseInt(p.id.slice(4), 10)) : p.id.startsWith("live") ? m.waveOf?.(100 + parseInt(p.id.slice(4), 10)) : null;

        return (
          <div key={p.id} className="flex flex-col">
          <button className={`hw-pad aspect-square overflow-hidden text-left touch-none select-none ${active ? "hw-pad-hit" : "hw-pad-loaded"}`}
            type="button"
            aria-pressed={active}
            aria-label={p.label}
            title={spectrum && spectrum.peakHz > 0 ? `${p.label} · dominante ${hzLabel(spectrum.peakHz)}` : undefined}
            style={{ ["--rgb" as string]: color }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              if (p.mode === "toggle") {
                m.press(p.id, true, list);
              } else {
                m.press(p.id, true, list);
              }
            }}
            onPointerUp={() => {
              if (p.mode !== "toggle" && m.padActive(p)) m.press(p.id, false, list);
            }}
            onPointerCancel={() => {
              if (p.mode !== "toggle" && m.padActive(p)) m.press(p.id, false, list);
            }}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                if (p.mode === "toggle") {
                  m.press(p.id, true, list);
                } else {
                  m.press(p.id, true, list);
                }
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                if (p.mode !== "toggle") m.press(p.id, false, list);
              }
            }}
          >
            {spectrum && <PadSpectrum bands={spectrum.bands} color={color} active={active} />}
            <div className="absolute left-2.5 top-2 text-[11px]">
              {keys[i] ? keyLabel(keys[i]) : ""}
            </div>
            <div style={{ position: "absolute", bottom: spectrum ? "42px" : "26px", left: "12px", fontSize: "11px" }}>
              {p.sub}
            </div>
            <div style={{ position: "absolute", bottom: spectrum ? "24px" : "8px", left: "12px", fontSize: "13px", fontWeight: 700, lineHeight: 1.15, maxWidth: "calc(100% - 24px)" }}>
              {p.label}
            </div>
            {m.isRepeating?.(p.id) && (
              <span aria-hidden style={{ position: "absolute", bottom: spectrum ? "26px" : "10px", right: "12px", width: "9px", height: "9px", borderRadius: "999px", background: "var(--sk-well)", boxShadow: "0 0 0 2px color-mix(in oklab, #0a0a0a 40%, transparent)" }} />
            )}
            {wave && (
              <div style={{ position: "absolute", top: "8px", right: "10px", width: "64px", height: "24px" }}>
                <svg viewBox="0 0 64 24" style={{ width: "100%", height: "100%" }}>
                  {wave.map((peak, j) => (
                    <rect
                      key={j}
                      x={j * (64 / wave.length)}
                      y={(24 - (1 + peak * 21)) / 2}
                      width={64 / wave.length}
                      height={1 + peak * 21}
                      fill={`color-mix(in oklab, ${color} 70%, transparent)`}
                    />
                  ))}
                </svg>
              </div>
            )}
            <div style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "5px",
              background: active ? "oklch(0.97 0.02 95)" : `color-mix(in oklab, ${color} 45%, oklch(0.16 0.01 250))` }} />
          </button>
          {trim && m.setTrimOf && (
            <PadTrim value={trim} steps={16} color={color} label={p.label} onChange={(t) => m.setTrimOf!(slot, t)} />
          )}
          </div>
        );
      })}
    </div>
  );
}
