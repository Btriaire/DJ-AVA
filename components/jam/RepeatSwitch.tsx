"use client";
// Répétition des appuis : un pad maintenu se répète sur la grille 
export function RepeatSwitch({ on, onChange, color, label = "Répéter" }: { on: boolean; onChange: (v: boolean) => void; color?: string; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title="Un pad maintenu se répète sur la grille tant qu'on le tient"
      onClick={() => onChange(!on)}
      className="hw-btn px-3"
      style={color ? { ["--led" as string]: color } : undefined}
    >
      {label}
    </button>
  );
}
