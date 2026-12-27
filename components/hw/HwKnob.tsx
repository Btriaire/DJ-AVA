"use client";
import { useCallback, useEffect, useRef } from "react";
import { angleOfNorm, knobArc, knobTicks, normOf, nudge, snapToDetent, valueOfNorm } from "@/lib/hwMath";

export type KnobSkin = "chrome" | "black" | "cream" | "red"; // the cap: turned aluminium (chrome, cream) or black (black, red)

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  onChange: (v: number) => void;
  size?: number; // brought to one of the four sizes of the app
  skin?: KnobSkin;
  ticks?: number; // marks on the scale around the knob (0 = none)
  numbers?: boolean; // engrave the values at the first, middle and last marks
  format?: (v: number) => string;
  disabled?: boolean;
  quiet?: boolean; // the caller shows the value itself
  detents?: number; // a stepped knob: this many positions from min to max, one click of the wheel or key per position
  color?: string; // the lamp of its scale, when it belongs to a deck or a stem
  bipolar?: boolean; // the scale lights from the middle (a filter, a pan)
}

const polar = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; };
// radial strokes in one path. Never one element with `opacity` per stroke: each costs a paint layer, and a page of knobs had 3000 of them
const strokes = (angles: number[], r1: number, r2: number) => angles.map((d) => `M${polar(d, r1).map((v) => v.toFixed(2)).join(" ")}L${polar(d, r2).map((v) => v.toFixed(2)).join(" ")}`).join("");

const sizeOf = (n: number) => (n < 48 ? 44 : n < 66 ? 56 : n < 92 ? 76 : 104);

// A hardware rotary: a rendered cap (scripts/render_faders.py) whose light stays put while the pointer turns, a scale lit up to the
// value. Drag up or down, wheel, arrow keys (shift for fine), double-click for the default.
export function HwKnob({ label, value, min, max, defaultValue = (min + max) / 2, onChange, size = 56, skin = "chrome", ticks = 11, numbers = false, format, disabled = false, detents, quiet = false, color = "var(--led, var(--sk-led))", bipolar = false }: Props) {
  const px = sizeOf(size), black = skin === "black" || skin === "red";
  const norm = normOf(value, min, max);
  const angle = angleOfNorm(norm);
  const drag = useRef<{ y: number; v: number } | null>(null);
  const root = useRef<SVGSVGElement>(null);
  const text = format ? format(value) : String(Math.round(value * 100) / 100);

  const down = useCallback((e: React.PointerEvent) => {
    if (disabled) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, v: value };
  }, [disabled, value]);
  const move = useCallback((e: React.PointerEvent) => {
    if (!drag.current) return;
    const px = e.shiftKey ? 600 : 160; // the whole range over this many pixels
    const v = valueOfNorm(normOf(drag.current.v, min, max) + (drag.current.y - e.clientY) / px, min, max);
    onChange(detents ? snapToDetent(v, min, max, detents) : v);
  }, [min, max, onChange, detents]);
  const up = useCallback(() => { drag.current = null; }, []);
  const key = useCallback((e: React.KeyboardEvent) => {
    if (disabled) return;
    const fine = e.shiftKey;
    let steps = 0;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") steps = 1;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") steps = -1;
    else if (e.key === "PageUp") steps = 10;
    else if (e.key === "PageDown") steps = -10;
    else if (e.key === "Home") { e.preventDefault(); onChange(min); return; }
    else if (e.key === "End") { e.preventDefault(); onChange(max); return; }
    else return;
    e.preventDefault();
    onChange(detents ? snapToDetent(value + Math.sign(steps) * ((max - min) / (detents - 1)), min, max, detents) : nudge(value, min, max, steps, fine));
  }, [disabled, value, min, max, onChange, detents]);

  // the wheel needs a non-passive listener to stop the page from scrolling under the knob
  useEffect(() => {
    const el = root.current;
    if (!el || disabled) return;
    const h = (e: WheelEvent) => { e.preventDefault(); onChange(detents ? snapToDetent(value + (e.deltaY < 0 ? 1 : -1) * ((max - min) / (detents - 1)), min, max, detents) : nudge(value, min, max, e.deltaY < 0 ? 1 : -1, e.shiftKey)); };
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  }, [disabled, value, min, max, onChange, detents]);

  const marks = knobTicks(detents ?? ticks, min, max);
  const [a0, a1] = knobArc(norm, bipolar), at = (lit: boolean) => marks.map((m) => m.angle).filter((a) => (a >= a0 - 0.5 && a <= a1 + 0.5) === lit);

  return (
    <div className="flex select-none flex-col items-center gap-0.5" style={{ opacity: disabled ? 0.65 : 1 }}>
      <svg
        ref={root}
        viewBox="0 0 100 100"
        width={px}
        height={px}
        style={{ background: `${black ? 'url("/faders/bouton-noir.webp")' : "var(--sk-knob)"} 0 0 / 100% 100% no-repeat` }}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        aria-disabled={disabled}
        className="cursor-ns-resize touch-none rounded-full"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        onDoubleClick={() => !disabled && onChange(defaultValue)}
      >
        <path d={strokes(at(false), 40, 46)} stroke="oklch(0.6 0.004 250)" strokeWidth={2.4} />
        <path d={strokes(at(true), 40, 46)} stroke={color} strokeWidth={2.8} />
        <line x1="50" y1="39" x2="50" y2="24.5" stroke={black ? "oklch(0.98 0 0)" : "var(--sk-mark)"} strokeWidth="3.8" transform={`rotate(${angle} 50 50)`} />
      </svg>
      {numbers && <span aria-hidden="true" className="-mt-2 flex justify-between text-[10px] leading-none text-soft" style={{ width: px }}><span>{Math.round(min * 100) / 100}</span><span>{Math.round(max * 100) / 100}</span></span>}
      <span className="text-center text-[11px] font-bold text-ink">{label}</span>
      {format && !quiet && <span className="font-mono text-[11px] tabular-nums text-soft">{text}</span>}
    </div>
  );
}
