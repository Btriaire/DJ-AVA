"use client";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { FULL, REPEATS, isFull, snapTrim, type Repeats, type Trim } from "@/lib/audio/padTrim";

const LEN = 10; // a cap, along the slot
// The thin slider under a pad: the left handle makes the pad start later, the right one makes it end sooner.
// Drag anywhere on it (the nearest handle follows), arrows on a handle move it one step, double-click resets.
export function PadTrim({ value, steps, color, label, onChange }: { value: Trim; steps: number; color: string; label: string; onChange: (t: Trim) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<0 | 1 | null>(null);
  const full = isFull(value);

  const frac = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left - LEN / 2) / Math.max(1, r.width - LEN)));
  };
  const move = (h: 0 | 1, x: number) => {
    const t: Trim = h === 0 ? [x, value[1]] : [value[0], x];
    const s = snapTrim(t, steps, h);
    if (s[0] !== value[0] || s[1] !== value[1]) onChange(s);
  };
  const key = (h: 0 | 1) => (e: KeyboardEvent) => {
    const d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    move(h, value[h] + d / steps);
  };
  const run = (x: number) => `calc((100% - ${LEN}px) * ${x.toFixed(4)})`;
  const handle = (h: 0 | 1) => (
    <span
      role="slider"
      tabIndex={0}
      aria-label={h === 0 ? `Début du pad ${label}` : `Fin du pad ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value[h] * 100)}
      aria-valuetext={`${Math.round(value[h] * 100)} %`}
      onKeyDown={key(h)}
      className="fd-cap"
      style={{ "--fd-p": value[h], ...(full ? {} : { "--cap-ink": color }) } as CSSProperties}
    />
  );

  return (
    <div
      ref={track}
      className="fd-hand mx-1 mt-1.5"
      style={{ "--cap-len": `${LEN}px`, "--cap-wide": "17px", "--fd-n": steps <= 32 ? steps : 8 } as CSSProperties}
      title="Découpe : glisse la poignée de gauche pour démarrer plus tard, celle de droite pour finir plus tôt (double-clic : tout le sample)"
      onPointerDown={(e) => {
        const x = frac(e);
        const h: 0 | 1 = Math.abs(x - value[0]) <= Math.abs(x - value[1]) ? 0 : 1;
        setDrag(h);
        e.currentTarget.setPointerCapture(e.pointerId);
        move(h, x);
      }}
      onPointerMove={(e) => {
        if (drag === null) return;
        move(drag, frac(e));
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
      onDoubleClick={() => onChange(FULL)}
    >
      <i className="fd-slot" />
      <i className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full" style={{ left: `calc(${LEN / 2}px + ${run(value[0])})`, width: run(value[1] - value[0]), background: full ? "rgba(255,255,255,0.28)" : color }} />
      {handle(0)}
      {handle(1)}
    </div>
  );
}

// how many times a stem's loops play before stopping by themselves: 1, 2, 4, 8 or endless
export function RepeatsPicker({ value, color, onChange, compact = false }: { value: number; color: string; onChange: (v: Repeats) => void; compact?: boolean }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Répétitions de la boucle" title="Combien de fois une boucle se répète avant de s'arrêter seule (∞ : jusqu'à ce qu'on l'arrête)">
      <span className="hw-cap">Répét.</span>
      {REPEATS.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={n ? `${n} fois` : "à l'infini"}
          onClick={() => onChange(n)}
          className={compact ? "hw-btn !min-h-6 min-w-6 px-1" : "hw-btn min-w-7 px-1.5"}
          style={{ ["--led" as string]: color }}
        >
          {n ? `${n}×` : "∞"}
        </button>
      ))}
    </div>
  );
}
