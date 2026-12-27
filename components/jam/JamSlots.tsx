"use client";
import { useReducer } from "react";
import type { MouseEvent } from "react";

export function JamSlots({ m, color }: { m: { slotNames: () => (string | null)[]; saveSlot: (i: number) => void; loadSlot: (i: number) => void; clearSlot: (i: number) => void; armedSlot: () => number | null }; color: string }) {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const slotNames = m.slotNames();
  const armed = m.armedSlot();

  const handleClick = (i: number, e: MouseEvent<HTMLButtonElement>) => {
    if (e.altKey) m.clearSlot(i);
    else if (e.shiftKey) m.saveSlot(i);
    else if (slotNames[i] === null) m.saveSlot(i);
    else m.loadSlot(i);
    bump();
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="hw-cap">Scènes</div>
      <div className="flex gap-1">
        {["A", "B", "C", "D"].map((label, i) => {
          const isEmpty = slotNames[i] === null;
          const isArmed = armed === i;
          return (
            <button
              key={label}
              type="button"
              className={`hw-btn w-9 ${isEmpty ? "border-dashed" : "hw-btn-on"} ${isArmed ? "animate-pulse motion-reduce:animate-none" : ""}`}
              style={{ ["--led" as string]: color }}
              onClick={e => handleClick(i, e)}
              title={isEmpty ? `Enregistrer la scène ${label}` : `Rappeler la scène ${label} (à la mesure)`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div className="text-[10px] text-soft">Clic : enregistrer (vide) ou rappeler · Maj+clic : remplacer · Alt+clic : effacer</div>
    </div>
  );
}
