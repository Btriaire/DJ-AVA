"use client";

export function LevelPicker({ label, names, index, onChange }: { label: string; names: string[]; index: number; onChange: (i: number) => void }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="hw-cap">{label}</div>
      <div className="flex gap-[2px]">
        {names.map((name, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={i === index}
            onClick={() => onChange(i)}
            className={`hw-btn flex items-center justify-center px-2 ${i === index ? "hw-btn-on" : ""}`}
           
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
