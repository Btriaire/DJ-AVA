"use client";
import type { ReactNode } from "react";
import { HwKnob, type KnobSkin } from "./HwKnob";

// The shell shared by the instrument-style modules (Sérénité, Acoustique…): a faceplate, a name, zones printed on it, knobs that
// write their value under them, a display, tabs. The look is in app/technic.css.
export function HwFrame({ label, children }: { label: string; children: ReactNode }) {
  return <section className="hw-panel flex flex-col gap-2.5 p-2.5" aria-label={label}>{children}</section>;
}

// the name (on the aluminium plate already when the module is in the rack), then whatever the module puts there
export function HwTop({ title, children }: { title: string; children: ReactNode }) {
  return <header className="flex flex-wrap items-center gap-x-4 gap-y-2"><h3 className="hw-title">{title}</h3>{children}</header>;
}

export function HwGroup({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="hw-group flex min-w-0 flex-col gap-2 p-2">
      <span className="hw-cap">{title}</span>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2 has-[>button]:gap-x-1.5">{children}</div>
      {note && <div className="text-[11px] text-soft">{note}</div>}
    </div>
  );
}

// a knob with its value written under it, on a small display
export function HwDial({ label, value, min = 0, max = 1, def, fmt, skin, onChange, detents, size, color }: { label: string; value: number; min?: number; max?: number; def?: number; fmt: (v: number) => string; skin?: KnobSkin; onChange: (v: number) => void; detents?: number; size?: number; color?: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <HwKnob label={label} skin={skin} size={size} value={value} min={min} max={max} defaultValue={def} format={fmt} onChange={onChange} detents={detents} color={color} quiet />
      <span className="hw-screen px-1.5 font-mono text-[11px] font-bold tabular-nums text-led">{fmt(value)}</span>
    </div>
  );
}

export function HwArrow({ dir, onClick, label }: { dir: -1 | 1; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="hw-key grid w-7 place-items-center">
      <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d={dir < 0 ? "M10 1 L2 7 L10 13 Z" : "M2 1 L10 7 L2 13 Z"} fill="currentColor" /></svg>
    </button>
  );
}

// a display: black glass, with a fine grid when it shows a curve
export function HwCrt({ children, height = 96, graticule = true }: { children: ReactNode; height?: number; graticule?: boolean }) {
  return <div className="hw-screen relative overflow-hidden text-led" data-grid={graticule || undefined} style={{ height }}>{children}</div>;
}

export function HwTabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
      {tabs.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)} className={`hw-btn px-4 ${value === id ? "hw-btn-on" : ""}`}>{name}</button>)}
    </div>
  );
}
