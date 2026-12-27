"use client";
import { useRef, type CSSProperties } from "react";

const LEN = 17; // the cap of .dj-fader, along the groove
const DEFAULT_COLOR = "var(--sk-led)";

// horizontal console fader (app/faders.css) with its LCD readout.
// Drag (shift = fine), click on the groove, wheel, arrows, double-click or Home to reset.
export function HSlider({ label, value, min, max, step = 0.01, onChange, format, color = DEFAULT_COLOR, reset, ticks = 8, className }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void;
  format?: (v: number) => string; color?: string; reset?: number; ticks?: number; className?: string;
}) {
  const groove = useRef<HTMLDivElement>(null);
  const span = max - min;
  const p = span > 0 ? Math.min(1, Math.max(0, (value - min) / span)) : 0;
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  // the value, not a step, moves by a fraction: 1/200 of the range for fine moves (the step can be coarse)
  const put = (v: number) => onChange(Number(snap(v).toFixed(6)));
  const at = (x: number) => {
    const r = groove.current!.getBoundingClientRect();
    return min + Math.min(1, Math.max(0, (x - r.left - LEN / 2) / (r.width - LEN))) * span;
  };
  const text = format ? format(value) : String(value);

  return (
    <div className={`flex min-w-[120px] flex-col gap-0.5 ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="hw-cap">{label}</span>
        <span className="rounded-sm border border-neutral-700 bg-black/70 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink">{text}</span>
      </div>
      <div
        role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}
        ref={groove} className={`fd-hand dj-fader ${reset === undefined ? "" : "fd-rest"}`}
        style={{ "--fd-p": p, "--cap-ink": color, "--fd-n": ticks, "--fd-major": ticks % 2 ? 1 : 2, "--fd-rest": reset !== undefined && span > 0 ? (reset - min) / span : 0 } as CSSProperties}
        onPointerDown={(e) => {
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          let last = e.clientX;
          let cur = value;
          // a click on the groove jumps there; a click on the cap only starts the drag
          if (Math.abs(at(e.clientX) - value) > span * 0.06) { cur = at(e.clientX); put(cur); }
          const move = (m: PointerEvent) => {
            const w = Math.max(1, groove.current!.getBoundingClientRect().width - LEN);
            cur += ((m.clientX - last) / w) * span * (m.shiftKey ? 0.15 : 1);
            last = m.clientX;
            cur = Math.min(max, Math.max(min, cur));
            put(cur);
          };
          const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
          el.addEventListener("pointercancel", up);
        }}
        onDoubleClick={() => put(reset ?? min)}
        onWheel={(e) => put(value - Math.sign(e.deltaY) * (e.shiftKey ? span / 200 : Math.max(step, span / 40)))}
        onKeyDown={(e) => {
          const st = e.shiftKey ? span / 200 : Math.max(step, span / 40);
          if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); put(value + st); }
          else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); put(value - st); }
          else if (e.key === "Home") { e.preventDefault(); put(reset ?? min); }
          else if (e.key === "End") { e.preventDefault(); put(max); }
        }}
      >
        <i className="fd-slot" /><i className="fd-cap" />
      </div>
    </div>
  );
}

// on or off: a key with its lamp
export function ToggleSwitch({ label, checked, onChange, color = DEFAULT_COLOR, hint }: {
  label: string; checked: boolean; onChange: (v: boolean) => void; color?: string; hint?: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="hw-btn hw-switch" style={{ ["--led" as string]: color }}>
      <span className="flex flex-col leading-tight">{label}{hint && <span className="text-[10px] font-normal">{hint}</span>}</span>
    </button>
  );
}

// options side by side in a dark groove, the active one lit (MaRuche/Falken; focus only moves with the arrow keys)
export function Segmented<T extends string | number>({ label, value, options, onChange, color = DEFAULT_COLOR }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; color?: string;
}) {
  const active = options.findIndex((o) => o.value === value);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const dir = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (active + dir + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className="flex flex-col gap-0.5">
      <span className="hw-cap">{label}</span>
      <div role="radiogroup" aria-label={label} className="prep-seg min-w-0 !flex-nowrap" onKeyDown={onKeyDown}>
        {options.map((o, i) => {
          const on = i === active;
          return (
            <button
              key={String(o.value)} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
              ref={(el) => { refs.current[i] = el; }}
              className="min-w-0 flex-1 truncate !px-1"
              style={{ ["--led" as string]: color }}
              onClick={() => { if (!on) onChange(o.value); }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
