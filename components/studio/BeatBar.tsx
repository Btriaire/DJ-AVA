"use client";

import { type Beat, type Shape, stylesOf } from "@/lib/studioBeats";

interface Props {
  beats: Beat[];
  beat: string | null;
  shape: Shape;
  kits: { id: string; label: string; hint: string }[];
  kit: string;
  onKit: (id: string) => void;
  onBeat: (id: string) => void;
  onShape: (s: Shape) => void;
  onDice: () => void;
}

const BARS: Shape["bars"][] = [1, 2, 4, 8];
const FILLS: { value: Shape["fill"]; label: string }[] = [
  { value: 0, label: "Sans" },
  { value: 2, label: "2" },
  { value: 4, label: "4" },
  { value: 8, label: "8" },
];

// Icon paths: chevrons for the arrows, a die for the variation button.
const CHEV_LEFT = "M15 6l-6 6 6 6";
const CHEV_RIGHT = "M9 6l6 6-6 6";
const DIE =
  "M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" +
  "M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01";

function Glyph({ d }: { d: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

// Index of the selected kit, falling back to the first one.
function kitIndex(kits: Props["kits"], kit: string): number {
  const i = kits.findIndex((k) => k.id === kit);
  return i < 0 ? 0 : i;
}

// One step through a list, wrapping around; null when the list is empty.
function step<T>(list: T[], from: number, dir: number): T | null {
  if (list.length === 0) return null;
  return list[(from + dir + list.length) % list.length] ?? null;
}

// 0..1 slider with a percentage readout.
function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="bb-g">
      <small>{label}</small>
      <input type="range" min={0} max={1} step={0.05} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{Math.round(value * 100)} %</output>
    </div>
  );
}

export function BeatBar({ beats, beat, shape, kits, kit, onKit, onBeat, onShape, onDice }: Props) {
  const current = beats.find((b) => b.id === beat) ?? null;
  const style = current?.style ?? "";
  const styles = stylesOf(beats);
  // Hand-written parts list every rhythm so the arrows still work.
  const list = current ? beats.filter((b) => b.style === current.style) : beats;
  const at = list.findIndex((b) => b.id === beat);
  const ki = kitIndex(kits, kit);
  const kitId = kits[ki]?.id ?? "";
  const kitHint = kits[ki]?.hint;

  const shiftBeat = (dir: number) => {
    const next = step(list, at, dir);
    if (next) onBeat(next.id);
  };
  const shiftKit = (dir: number) => {
    const next = step(kits, ki, dir);
    if (next) onKit(next.id);
  };
  // Picking a style plays its first rhythm.
  const pickStyle = (s: string) => {
    const first = beats.find((b) => b.style === s);
    if (first) onBeat(first.id);
  };
  const patch = (p: Partial<Shape>) => onShape({ ...shape, ...p });

  return (
    <div className="bb">
      <div className="bb-g">
        <small>Batterie</small>
        <button type="button" className="hw-btn" aria-label="Batterie précédente" disabled={kits.length === 0} onClick={() => shiftKit(-1)}><Glyph d={CHEV_LEFT} /></button>
        <select className="prep-input" aria-label="Batterie" title={kitHint} value={kitId} disabled={kits.length === 0} onChange={(e) => onKit(e.target.value)}>
          {kits.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
        <button type="button" className="hw-btn" aria-label="Batterie suivante" disabled={kits.length === 0} onClick={() => shiftKit(1)}><Glyph d={CHEV_RIGHT} /></button>
      </div>

      <div className="bb-g">
        <small>Style</small>
        <select className="prep-input" aria-label="Style" value={style} onChange={(e) => pickStyle(e.target.value)}>
          {style === "" && <option value="" disabled>Écrit à la main</option>}
          {styles.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="bb-g">
        <small>Rythme</small>
        <button type="button" className="hw-btn" aria-label="Rythme précédent" disabled={list.length === 0} onClick={() => shiftBeat(-1)}><Glyph d={CHEV_LEFT} /></button>
        <select className="prep-input" aria-label="Rythme" value={current?.id ?? ""} disabled={list.length === 0} onChange={(e) => onBeat(e.target.value)}>
          {current === null && <option value="" disabled>Choisir…</option>}
          {list.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select>
        <button type="button" className="hw-btn" aria-label="Rythme suivant" disabled={list.length === 0} onClick={() => shiftBeat(1)}><Glyph d={CHEV_RIGHT} /></button>
      </div>

      <div className="bb-g">
        <small>Longueur</small>
        {BARS.map((n) => (
          <button key={n} type="button" className="hw-btn" aria-pressed={shape.bars === n} title={`${n} mesure${n > 1 ? "s" : ""}`} onClick={() => patch({ bars: n })}>
            {n}
          </button>
        ))}
      </div>

      <Slider label="Notes" value={shape.busy} onChange={(v) => patch({ busy: v })} />
      <Slider label="Force" value={shape.loud} onChange={(v) => patch({ loud: v })} />
      <Slider label="Humain" value={shape.human} onChange={(v) => patch({ human: v })} />

      <div className="bb-g">
        <small>Relance</small>
        {FILLS.map((f) => (
          <button key={f.value} type="button" className="hw-btn" aria-pressed={shape.fill === f.value} title="Une relance toutes les n mesures" onClick={() => patch({ fill: f.value })}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="bb-g">
        <button type="button" className="hw-btn" aria-pressed={shape.half} onClick={() => patch({ half: !shape.half })}>
          Demi-tempo
        </button>
      </div>

      <div className="bb-g">
        <button type="button" className="hw-btn" onClick={onDice}>
          <Glyph d={DIE} />
          Autre variation
        </button>
      </div>
    </div>
  );
}
