"use client";

export function DrumStepGrid({ voices, rows, current, running, selected, hue, onToggle, onSelect, muted, onMute }: {
  voices: { id: string; label: string }[];
  rows: Record<string, string>;
  current: number;
  running: boolean;
  selected: string;
  hue: Record<string, number>;
  onToggle: (voice: string, step: number) => void;
  onSelect: (voice: string) => void;
  muted: Record<string, boolean>;
  onMute: (voice: string) => void;
}) {
  return (
    <div
      role="grid"
      aria-label="Motif : 8 voix sur 16 pas"
      className="rounded p-2"
      style={{
        background: "var(--sk-well)",
        border: "1px solid var(--sk-rim)",
        boxShadow: "inset 0 1px 2px rgba(0,0,0,0.4)" }}
    >
      <div role="row" className="flex items-center" style={{ marginBottom: 2 }}>
        <div className="w-[74px] shrink-0" />
        {Array.from({ length: 16 }, (_, i) => <div key={i} className={`w-6 text-center text-[11px] tabular-nums ${i % 4 === 0 ? "ml-2 font-bold text-ink first:ml-0.5" : "ml-0.5 text-soft"}`}>{i + 1}</div>)}
      </div>
      {voices.map((voice) => {
        const row = rows[voice.id] ?? "";
        const h = hue[voice.id] ?? 250;
        const isSelected = selected === voice.id;
        const isMuted = muted[voice.id] ?? false;
        return (
          <div role="row" key={voice.id} className="flex items-center" style={{ marginBottom: 2 }}>
            <button type="button" onClick={() => onSelect(voice.id)} aria-pressed={isSelected} className="hw-btn w-[74px] shrink-0 truncate px-1.5 text-left" style={{ ["--led" as string]: `oklch(0.8 0.17 ${h})` }}>
              {voice.label}
            </button>
            {Array.from({ length: 16 }, (_, i) => {
              const ch = row[i] ?? ".";
              const isOff = ch === ".";
              const isHit = ch === "x";
                            const stateLabel = isOff ? "éteint" : isHit ? "coup" : "accent";
              return (
                <div key={i} role="gridcell" className={`w-6 ${i > 0 && i % 4 === 0 ? "ml-2" : "ml-0.5"} ${isMuted ? "opacity-45" : ""}`}>
                  <button
                    type="button" onClick={() => onToggle(voice.id, i)} aria-label={`${voice.label} pas ${i + 1} : ${stateLabel}`} title="Clic : éteint, coup, accent"
                    className="hw-step h-7 w-full" data-beat={i % 4 === 0 || undefined} data-on={!isOff || undefined} data-now={(running && i === current) || undefined}
                    style={{ ["--rgb" as string]: `oklch(${isHit ? "0.62 0.15" : "0.84 0.16"} ${h})` }}
                  />
                </div>
              );
            })}
            <button type="button" onClick={() => onMute(voice.id)} aria-pressed={isMuted} aria-label={`Couper ${voice.label}`} title="Couper cette voix" className="hw-btn ml-2 w-8 shrink-0" style={{ ["--led" as string]: "var(--sk-bad)" }}>M</button>
          </div>
        );
      })}
    </div>
  );
}
