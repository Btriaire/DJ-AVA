"use client";

// A push button, lit while the function is on.
export function HwButton({ label, on = false, onClick, color, disabled = false, title }: { label: string; on?: boolean; onClick: () => void; color?: string; disabled?: boolean; title?: string }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} title={title} onClick={onClick} className="hw-btn select-none px-2.5" style={color ? { ["--led" as string]: color } : undefined}>
      {label}
    </button>
  );
}
