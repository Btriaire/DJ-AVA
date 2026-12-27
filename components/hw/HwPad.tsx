"use client";

export type PadGlow = "off" | "hit" | "accent";

// A pad as on a sampler: its colour says what it holds, a lamp on it says where the playback is,
// its face says what it is. Pressing it is a hit (down and up are reported).
export function HwPad({ label, sub, hue, glow = "off", playing = false, selected = false, ariaLabel, onDown, onUp }: {
  label: string;
  sub?: string;
  hue: number;
  glow?: PadGlow;
  playing?: boolean;
  selected?: boolean;
  ariaLabel: string;
  onDown: () => void;
  onUp?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={glow !== "off"}
      onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); onDown(); }}
      onPointerUp={() => onUp?.()}
      onPointerCancel={() => onUp?.()}
      data-lit={glow === "off" ? undefined : glow}
      className="hw-pad3 flex aspect-square w-full min-w-[56px] touch-none select-none flex-col items-center justify-center active:brightness-125"
      style={{ ["--rgb" as string]: `oklch(0.8 0.15 ${hue})`, outline: selected ? "2px solid var(--sk-ink)" : undefined, outlineOffset: 2 }}
    >
      <i aria-hidden="true" className="hw-lamp absolute inset-x-0 top-1.5 mx-auto" data-on={playing || undefined} />
      <span className="text-[12px] font-bold leading-none">{label}</span>
      {sub && <span className="mt-1 font-mono text-[11px] font-bold leading-none">{sub}</span>}
    </button>
  );
}
