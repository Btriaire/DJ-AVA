"use client";
// The small parts every box of the stereo is made of. The pictures come from scripts/render_hifi.py; their light stays put, only the pointer turns.
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { angleOfNorm, normOf, nudge, snapToDetent, valueOfNorm } from "@/lib/hwMath";

// one picture loop, at most `fps` times a second, asleep when the page is hidden
export function useFrames(draw: (now: number) => void, fps = 30): void {
  const job = useRef(draw);
  useEffect(() => { job.current = draw; });
  useEffect(() => {
    let id = 0, last = 0;
    const go = (now: number) => { id = requestAnimationFrame(go); if (now - last < 1000 / fps - 2) return; last = now; job.current(now); };
    id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
  }, [fps]);
}

export interface HfKnobProps { label: string; value: number; min: number; max: number; def: number; size: number; text: string; steps?: number; caption?: ReactNode; onChange: (v: number) => void }
// steps: number of positions of a clicking knob. Drag up or down, wheel, arrows (shift: fine), double click: back to `def`.
export function HfKnob({ label, value, min, max, def, size, text, steps, caption, onChange }: HfKnobProps) {
  const from = useRef<{ y: number; v: number } | null>(null), el = useRef<HTMLDivElement>(null);
  const put = (v: number) => onChange(steps ? snapToDetent(v, min, max, steps) : v), step = (n: number, fine: boolean) => put(steps ? value + n * ((max - min) / (steps - 1)) : nudge(value, min, max, n, fine));
  const wheel = useRef(step);
  useEffect(() => { wheel.current = step; });
  useEffect(() => { const e = el.current!, h = (w: WheelEvent) => { w.preventDefault(); wheel.current(w.deltaY < 0 ? 1 : -1, w.shiftKey); }; e.addEventListener("wheel", h, { passive: false }); return () => e.removeEventListener("wheel", h); }, []); // not passive: the page must not scroll under the knob
  const key = (e: KeyboardEvent) => { const n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]; if (n) { e.preventDefault(); e.stopPropagation(); step(n, e.shiftKey); } else if (e.key === "Home" || e.key === "End") { e.preventDefault(); put(e.key === "Home" ? min : max); } };
  return (
    <div className="hf-knobbox">
      <div ref={el} className="hf-knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value * 100) / 100} aria-valuetext={text} title={`${label} : ${text}`} style={{ "--s": `${size}px`, "--a": `${angleOfNorm(normOf(value, min, max))}deg` } as CSSProperties} onKeyDown={key} onDoubleClick={() => onChange(def)}
        onPointerDown={(e: PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, v: value }; }} onPointerMove={(e: PointerEvent) => { if (from.current) put(valueOfNorm(normOf(from.current.v, min, max) + (from.current.y - e.clientY) / (e.shiftKey ? 700 : 190), min, max)); }} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}><i /></div>
      {caption !== undefined && <span className="hf-cap">{caption}</span>}
    </div>
  );
}

// a push key with its small lamp. `on` undefined: a plain key, without a state
export function HfKey({ label, on, onClick, children, wide, lamp = "vert", disabled }: { label: string; on?: boolean; onClick: () => void; children?: ReactNode; wide?: boolean; lamp?: "vert" | "rouge" | "ambre"; disabled?: boolean }) {
  return <button type="button" className="hf-key" data-wide={wide || undefined} data-lamp={on === undefined ? undefined : lamp} aria-pressed={on} aria-label={label} title={label} disabled={disabled} onClick={onClick}><i>{children}</i><span>{label}</span></button>;
}

// the front of one box: screws, engraved name, feet
export function HfBox({ model, name, className = "", children }: { model: string; name: string; className?: string; children: ReactNode }) {
  return <section className={`hf-box ${className}`} aria-label={name}><header><b>AVA</b><span>{name}</span><em>{model}</em></header><div className="hf-front">{children}</div></section>;
}

// The digits of a fluorescent display: the strokes of the lit segments, 26 wide and 42 high each. In order: a top, b c right, d bottom, e f left, g middle
const STROKES = ["M5 2h14", "M21 4v15", "M21 23v15", "M5 40h14", "M3 23v15", "M3 4v15", "M5 21h14"], LIT: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g" };
export function segments(text: string): string {
  return [...text].map((c, i) => (c === ":" ? `M${i * 26 + 10} 12h5M${i * 26 + 10} 30h5` : [...(LIT[c] ?? "")].map((k) => STROKES["abcdefg".indexOf(k)].replace(/^M(\d+)/, (_, x) => `M${Number(x) + i * 26}`)).join(""))).join("");
}
