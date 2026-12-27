import type { KeyboardEvent, PointerEvent } from "react";

// A pad that works while it is held, with the mouse, a finger or the keyboard.
export function hold(set: (on: boolean) => void, on: boolean) {
  const key = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";
  return {
    "aria-pressed": on,
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); set(true); },
    onPointerUp: () => set(false),
    onPointerCancel: () => set(false),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (key(e)) { e.preventDefault(); if (!e.repeat) set(true); } },
    onKeyUp: (e: KeyboardEvent<HTMLElement>) => { if (key(e)) { e.preventDefault(); set(false); } },
    onBlur: () => { if (on) set(false); },
  };
}
