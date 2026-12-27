"use client";

import type { PadDef } from "@/lib/audio/jamModules";
import { keyLabel } from "./jamKeys";
import { PadSpectrum } from "./PadSpectrum";
import { hzLabel, type PadSpectrumData } from "@/lib/padSpectrum";

const padColors: Record<string, string> = {
  kick: "oklch(0.72 0.17 38)",
  snare: "oklch(0.85 0.13 82)",
  "roll-snare": "oklch(0.85 0.13 82)",
  hat: "oklch(0.83 0.10 215)",
  "roll-hat": "oklch(0.83 0.10 215)",
  r8: "oklch(0.76 0.12 255)",
  r16: "oklch(0.76 0.12 255)",
  double: "oklch(0.76 0.12 255)",
  half: "oklch(0.76 0.12 255)",
  brake: "oklch(0.76 0.12 255)",
  scatter: "oklch(0.76 0.12 255)",
};

const FALLBACK = "oklch(0.76 0.12 255)";

export function DrumPadGrid({ m, list, keys }: { m: { press: (id: string, on: boolean, list?: PadDef[]) => void; padActive: (p: PadDef) => boolean; isRepeating?: (id: string) => boolean; waveOf?: (kind: "kick" | "snare" | "hat") => number[] | null; spectrumOf?: (kind: "kick" | "snare" | "hat") => PadSpectrumData | null }; list: PadDef[]; keys: string[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px", maxWidth: "460px" }}>
      {list.map((p, i) => {
        const color = padColors[p.id] ?? FALLBACK;
        const active = m.padActive(p);
        const wave = (p.id === "kick" || p.id === "snare" || p.id === "hat") ? m.waveOf?.(p.id as "kick" | "snare" | "hat") : null;
        const spectrum = (p.id === "kick" || p.id === "snare" || p.id === "hat") ? m.spectrumOf?.(p.id as "kick" | "snare" | "hat") : null;

        return (
          <button className={`hw-pad aspect-square overflow-hidden text-left touch-none select-none ${active ? "hw-pad-hit" : "hw-pad-loaded"}`}
            key={p.id}
            type="button"
            aria-pressed={active}
            aria-label={p.label}
            title={spectrum && spectrum.peakHz > 0 ? `${p.label} · dominante ${hzLabel(spectrum.peakHz)}` : undefined}
            style={{ ["--rgb" as string]: color }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              m.press(p.id, true, list);
            }}
            onPointerUp={() => {
              if (m.padActive(p)) m.press(p.id, false, list);
            }}
            onPointerCancel={() => {
              if (m.padActive(p)) m.press(p.id, false, list);
            }}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                m.press(p.id, true, list);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                m.press(p.id, false, list);
              }
            }}
          >
            {spectrum && <PadSpectrum bands={spectrum.bands} color={color} active={active} />}
            <div className="absolute left-2.5 top-2 text-[11px]">
              {keys[i] ? keyLabel(keys[i]) : ""}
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
              background: `color-mix(in oklab, ${color} 60%, transparent)` }} />
          </button>
        );
      })}
    </div>
  );
}
