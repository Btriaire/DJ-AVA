"use client";
import { useRef } from "react";
import { SEQ_ROWS, type BeatLab, type SEQ_PRESETS, type SeqRow } from "@/lib/audio/jamModules";
import { SEQ_LABELS, SEQ_NAMES } from "@/lib/beatPresets";

const PRESETS: [keyof typeof SEQ_PRESETS, string][] = [...SEQ_NAMES, "clear" as const].map((n) => [n, SEQ_LABELS[n]]);
const ROW_LABEL: Record<SeqRow, string> = { kick: "Kick", snare: "Snare", clap: "Clap", hat: "Ch", open: "Oh", tom: "Tom", perc: "Perc" };
import { useTick } from "../ticker";

export function StepGrid({ beat, color }: { beat: BeatLab; color: string }) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useTick(() => {
    const step = beat.currentStep();
    if (overlayRef.current) {
      const bars = overlayRef.current.children;
      for (let i = 0; i < bars.length; i++) {
        (bars[i] as HTMLElement).style.background = i === step ? color : "rgba(255,255,255,.08)";
      }
    }
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <button
          aria-pressed={beat.seq}
          onClick={() => beat.set("seq", !beat.seq)}
          className={`hw-btn px-3 ${beat.seq ? "hw-btn-on" : ""}`}
         
        >
          Séquenceur
        </button>
        {PRESETS.map(([name, label]) => (
          <button
            key={name}
            type="button"
            onClick={() => beat.setPreset(name)}
            className="hw-btn px-2"
          >
            {label}
          </button>
        ))}
      </div>
      {SEQ_ROWS.map((row) => (
        <div key={row} className="flex items-center gap-2">
          <span className="w-9 shrink-0 text-[11px] font-bold">{ROW_LABEL[row]}</span>
          <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
            {beat.pattern[row].map((on, i) => (
              <button data-beat={i % 4 === 0 || undefined}
                key={i}
                type="button"
                aria-pressed={on}
                aria-label={`${ROW_LABEL[row]} pas ${i + 1}`}
                onClick={() => beat.toggleStep(row, i)}
                className="hw-step h-7"
                style={{ ["--rgb" as string]: color }}
              />
            ))}
          </div>
        </div>
      ))}
      {/* the step playing now, moved by the ticker without re-rendering */}
      <div className="flex items-center gap-2">
        <span className="w-8 shrink-0" />
        <div ref={overlayRef} className="grid flex-1 gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
          {Array.from({ length: 16 }, (_, i) => <div key={i} className="h-1 rounded-full" style={{ background: "var(--sk-lane)" }} />)}
        </div>
      </div>
    </div>
  );
}
