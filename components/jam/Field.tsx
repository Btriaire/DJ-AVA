"use client";
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

// A live picture. With onMove it is also a pad for one finger: x and y go from 0 to 1, up is more, and the arrows work too.
export function Field({ label, x = 0, y = 0, height = 170, onMove, draw }: { label: string; x?: number; y?: number; height?: number; onMove?: (x: number, y: number) => void; draw: (c: CanvasRenderingContext2D, w: number, h: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { // the panel renders again a few times per second: each time the picture is redrawn
    const el = ref.current, c = el?.getContext("2d"); if (!el || !c) return;
    const k = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight; if (!w) return;
    if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) { el.width = Math.round(w * k); el.height = Math.round(h * k); }
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); draw(c, w, h);
  });
  if (!onMove) return <canvas ref={ref} className="mu-field" style={{ height }} role="img" aria-label={label} />;
  const go = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(), on = (v: number) => Math.max(0, Math.min(1, v)); onMove(on((e.clientX - b.left) / b.width), on(1 - (e.clientY - b.top) / b.height)); };
  const key = (e: KeyboardEvent) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, number[]>)[e.key]; if (d) { e.preventDefault(); onMove(Math.max(0, Math.min(1, x + d[0] * 0.05)), Math.max(0, Math.min(1, y + d[1] * 0.05))); } };
  return <canvas ref={ref} className="mu-field" data-touch style={{ height }} role="application" tabIndex={0} aria-label={label} onKeyDown={key} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); go(e); }} onPointerMove={(e) => { if (e.buttons) go(e); }} />;
}
