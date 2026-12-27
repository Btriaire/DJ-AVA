"use client";
import { useRef } from "react";
import { AXIS_LOCK_PX, dragValue, lockAxis, paintRange, sliceLabel } from "@/lib/stepGesture";

const HOLD_MS = 400;

// A sequencer key: its position engraved above, a lamp that shows where the playback is, two digits that say what it plays.
// Drag up or down to change the slice (silence at the bottom), drag along the row to paint the same value on the keys you pass,
// double-click for silence, hold to loop it. Arrow keys change the value, Delete silences it.
export function HwStepKey({ index, position, value, slices, playing, selected, color, onChange, onPaint, onSelect, onHoldStart, onHoldEnd }: {
  index: number; // 0-based place in the row
  position: number; // the engraved number
  value: number; // -1 silence, else the slice
  slices: number;
  playing: boolean;
  selected: boolean;
  color: string;
  onChange: (v: number) => void;
  onPaint: (startValue: number, toIndex: number) => void; // the pointer went over key toIndex while painting the value the drag started with
  onSelect: () => void;
  onHoldStart: () => void;
  onHoldEnd: () => void;
}) {
  const g = useRef<{ x: number; y: number; v: number; axis: "x" | "y" | null; timer: number | null; holding: boolean; moved: boolean; last: number } | null>(null);

  const down = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const st = { x: e.clientX, y: e.clientY, v: value, axis: null as "x" | "y" | null, timer: null as number | null, holding: false, moved: false, last: index };
    st.timer = window.setTimeout(() => { if (g.current === st && !st.moved) { st.holding = true; onHoldStart(); } }, HOLD_MS);
    g.current = st;
  };
  const move = (e: React.PointerEvent) => {
    const st = g.current;
    if (!st || st.holding) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.axis) {
      st.axis = lockAxis(dx, dy);
      if (!st.axis) return;
      st.moved = true;
      if (st.timer !== null) window.clearTimeout(st.timer);
    }
    if (st.axis === "y") {
      const v = dragValue(st.v, dy, slices);
      if (v !== value) onChange(v);
    } else {
      // horizontal: which key is under the pointer now (keys carry data-step)
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-step]");
      const to = el ? Number(el.getAttribute("data-step")) : NaN;
      if (Number.isFinite(to) && to !== st.last) {
        // a fast drag can jump over keys: paint every one between the last key and this one
        for (const k of paintRange(st.last, to, 1024)) onPaint(st.v, k);
        st.last = to;
      }
    }
  };
  const up = () => {
    const st = g.current;
    g.current = null;
    if (!st) return;
    if (st.timer !== null) window.clearTimeout(st.timer);
    if (st.holding) onHoldEnd();
    else if (!st.moved) onSelect();
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); onChange(dragValue(value, -AXIS_LOCK_PX * 2, slices)); }
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); onChange(dragValue(value, AXIS_LOCK_PX * 2, slices)); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onChange(-1); }
  };

  return (
    <div className="flex select-none flex-col items-center gap-1" data-step={index}>
      <span aria-hidden="true" className="font-mono text-[10px] font-bold text-soft">{String(position).padStart(2, "0")}</span>
      <i aria-hidden="true" className="hw-lamp" data-on={playing || undefined} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={`Pas ${position}`}
        aria-valuemin={-1}
        aria-valuemax={slices - 1}
        aria-valuenow={value}
        aria-valuetext={value < 0 ? "silence" : `tranche ${value + 1}`}
        className="hw-key flex h-[52px] w-full min-w-[30px] cursor-ns-resize touch-none flex-col items-center justify-center"
        style={{ outline: selected ? `2px solid ${color}` : undefined }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <span className={`hw-screen px-1 font-mono text-[14px] font-bold leading-[1.3] ${value < 0 ? "text-soft" : "text-led"}`}>{sliceLabel(value)}</span>
      </div>
    </div>
  );
}
