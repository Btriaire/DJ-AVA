"use client";
import type { CSSProperties } from "react";

interface Props {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  onRelease?: () => void; // fired when the user lets go — used by the spring-back Scratch slider
  label: string; // what it sets, for screen readers
  vertical?: boolean;
  className?: string;
  led?: string; // colour of the painted line and of the two lamps, which light up on the side the cap leans to
  neutral?: number; // rest position, printed on the panel (the lamps default to the middle)
}

// a photographed fader (app/faders.css); with a colour, it also gets its two lamps
export function Fader({ value, min, max, step = 0.01, onChange, onRelease, label, vertical, className, led, neutral }: Props) {
  const mid = neutral ?? (min + max) / 2, eps = (max - min) * 0.015;
  const style = { "--cap-ink": led, "--fd-rest": (mid - min) / (max - min) } as CSSProperties;
  const input = (
    <input
      type="range" min={min} max={max} step={step} value={value} aria-label={label} style={style}
      onChange={(e) => onChange(parseFloat(e.target.value))} onPointerUp={onRelease} onPointerCancel={onRelease}
      className={`dj-fader ${vertical ? "dj-fader-v" : ""} ${neutral === undefined ? "" : "fd-rest"} ${!led ? className ?? "" : vertical ? "h-full" : "w-full"}`}
    />
  );
  if (!led) return input;
  return (
    <div className={`dj-fader-wrap ${className ?? ""}`} data-up={vertical || undefined}>
      {input}
      <span className="dj-fader-voyant" style={{ color: led }} data-on={value < mid - eps || undefined} />
      <span className="dj-fader-voyant" style={{ color: led }} data-on={value > mid + eps || undefined} />
    </div>
  );
}
