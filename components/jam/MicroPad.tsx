"use client";

import { useEffect, useState } from "react";

export function MicroPad({ label, info, title, color, on = false, onPress }: { label: string; info: string; title: string; color: string; on?: boolean; onPress: () => void }) {
  const [hit, setHit] = useState(false);

  useEffect(() => {
    if (!hit) return;
    const timer = setTimeout(() => setHit(false), 120);
    return () => clearTimeout(timer);
  }, [hit]);

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={title}
      title={title}
      onPointerDown={() => {
        setHit(true);
        onPress();
      }}
      onClick={(e) => {
        if (e.detail === 0) {
          setHit(true);
          onPress();
        }
      }}
      className={`hw-pad flex h-12 min-w-0 select-none touch-none flex-col items-center justify-center px-1 text-center leading-tight ${on || hit ? "hw-pad-hit" : "hw-pad-loaded"}`}
      style={{ ["--rgb" as string]: color }}
    >
      <span className="w-full truncate text-[11px] font-bold">{label}</span>
      <span className="w-full truncate text-[10px] font-bold">{info}</span>
    </button>
  );
}
