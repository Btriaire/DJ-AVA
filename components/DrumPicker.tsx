"use client";

import { useState } from "react";
import { HwButton } from "./hw/HwButton";

export function DrumPicker(p: {
  kits: { id: string; label: string }[];
  kit: string;
  onKit: (id: string) => void;
  patterns: { id: string; name: string; from: "machine" | "beatlab" }[];
  pattern: string | null;
  onPattern: (id: string) => void;
  color: string;
}) {
  const [open, setOpen] = useState(false);
  const machinePatterns = p.patterns.filter((pt) => pt.from === "machine");
  const beatlabPatterns = p.patterns.filter((pt) => pt.from === "beatlab");

  return (
    <div className="flex flex-col gap-2">
      <div>
        <div className="hw-cap">
          Kit
        </div>
        <div className="flex flex-wrap gap-1.5">
          {p.kits.map((k) => (
            <HwButton
              key={k.id}
              label={k.label}
              on={p.kit === k.id}
              color={p.color}
              onClick={() => p.onKit(k.id)}
              title={`Kit ${k.label}`}
            />
          ))}
        </div>
      </div>
      <div>
        <div className="hw-cap">
          Motif
        </div>
        <div className="flex-wrap gap-1.5 flex">
          {machinePatterns.map((pt) => (
            <HwButton
              key={pt.id}
              label={pt.name}
              on={p.pattern === pt.id}
              color={p.color}
              onClick={() => p.onPattern(pt.id)}
              title={pt.name}
            />
          ))}
          <HwButton
            label={open ? "Bibliothèque -" : `Bibliothèque + (${beatlabPatterns.length})`}
            on={open}
            color={p.color}
            onClick={() => setOpen((o) => !o)}
            title="Les motifs du Beat Lab : house, trap, afro, jungle..."
          />
        </div>
        {open && (
          <div className="flex-wrap gap-1.5 flex max-h-[180px] overflow-y-auto pr-1">
            {beatlabPatterns.map((pt) => (
              <HwButton
                key={pt.id}
                label={pt.name}
                on={p.pattern === pt.id}
                color={p.color}
                onClick={() => p.onPattern(pt.id)}
                title={pt.name}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
