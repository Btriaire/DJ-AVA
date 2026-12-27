"use client";
import { HwButton } from "./HwButton";

// A row of lamp buttons where one is lit: the hardware version of a segmented choice. Same props as the old JamSeg, so a panel can swap it in.
export function HwSeg<T extends string>({ label, options, value, onChange, color }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; color?: string }) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <span className="hw-cap">{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map(([v, text]) => <HwButton key={v} label={text} on={value === v} color={color} onClick={() => onChange(v)} />)}
      </div>
    </div>
  );
}
