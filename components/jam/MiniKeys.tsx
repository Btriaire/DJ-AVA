"use client";
import { useRef } from "react";

export const NAMES = ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
const BLACK = new Set([1, 3, 6, 8, 10]);

// A small piano to try a sound: press to play, drag across to glide over the keys. Each key is a button (focus and Enter or Space play it too).
export function MiniKeys({ from, octaves = 2, onNote, color = "oklch(0.78 0.14 300)", label }: { from: number; octaves?: number; onNote: (midi: number) => void; color?: string; label: string }) {
  const last = useRef<number | null>(null);
  const keys = Array.from({ length: octaves * 12 + 1 }, (_, i) => from + i);
  const whites = keys.filter((m) => !BLACK.has(m % 12));
  const wPct = 100 / whites.length;
  const play = (m: number) => { if (last.current !== m) { last.current = m; onNote(m); } };
  const at = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-midi]");
    const m = el ? Number(el.getAttribute("data-midi")) : NaN;
    return Number.isFinite(m) ? m : null;
  };

  return (
    <div
      role="group"
      aria-label={label}
      className="relative h-[74px] w-full min-w-[280px] touch-none select-none overflow-hidden rounded"
      style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}
      onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); const m = at(e); if (m !== null) play(m); }}
      onPointerMove={(e) => { if (e.buttons) { const m = at(e); if (m !== null) play(m); } }}
      onPointerUp={() => { last.current = null; }}
      onPointerCancel={() => { last.current = null; }}
    >
      {whites.map((m, i) => (
        <button
          key={m}
          type="button"
          data-midi={m}
          aria-label={`${NAMES[m % 12]} ${Math.floor(m / 12) - 1}`}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onNote(m); } }}
          className="absolute top-0 h-full rounded-b-[3px] active:brightness-90"
          style={{ left: `${i * wPct}%`, width: `calc(${wPct}% - 1px)`, background: "linear-gradient(180deg, oklch(0.93 0.01 90), oklch(0.82 0.01 90))", boxShadow: "inset 0 -3px 0 oklch(0.6 0.01 90)" }}
        >
          {m % 12 === 0 && <span aria-hidden="true" className="absolute bottom-1 left-0 right-0 text-[10px] font-bold text-on">C{Math.floor(m / 12) - 1}</span>}
        </button>
      ))}
      {keys.filter((m) => BLACK.has(m % 12)).map((m) => {
        const prevWhite = whites.indexOf(m - 1);
        return (
          <button
            key={m}
            type="button"
            data-midi={m}
            aria-label={`${NAMES[m % 12]} ${Math.floor(m / 12) - 1}`}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onNote(m); } }}
            className="absolute top-0 z-10 h-[58%] rounded-b-[2px] active:brightness-150"
            style={{ left: `${(prevWhite + 1) * wPct - wPct * 0.3}%`, width: `${wPct * 0.6}%`, background: `linear-gradient(180deg, oklch(0.3 0.008 250), oklch(0.14 0.005 250))`, boxShadow: `inset 0 -2px 0 ${color}, 0 2px 3px oklch(0 0 0 / 0.6)` }}
          />
        );
      })}
    </div>
  );
}
