"use client";
import { RELEASES, type ReleaseSec } from "@/lib/audio/padRelease";

// RELEASE: how long a pad keeps sounding after it ends or is let go (the note's own tail, fading out)
export function ReleasePicker({ value, color, onChange }: { value: number; color: string; onChange: (v: ReleaseSec) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Release" title="Release : le son continue et s'éteint doucement quand le pad se termine ou est relâché, au lieu de couper net">
      <span className="hw-cap">Release</span>
      {RELEASES.map((r) => (
        <button
          key={r.label}
          type="button"
          role="radio"
          aria-checked={value === r.sec}
          onClick={() => onChange(r.sec)}
          className={`hw-btn px-2 ${value === r.sec ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
          title={r.sec ? `${r.label} : ${r.sec} s de queue` : "Coupe net, comme avant"}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
