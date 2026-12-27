import { useState } from "react";
import { FxUnit } from "./FxUnit";
import { RetouchPanel } from "./RetouchPanel";
import { FXRack, DECK_FX } from "@/lib/audio/FXRack";
import { STEM_FX } from "@/lib/audio/fxTypes";
import { Retouch } from "@/lib/audio/Retouch";
import type { Deck } from "@/lib/audio/Deck";
import { stemLabel } from "./RackGuideBlock";

export function FxSection({ deck, rack, retouch, color, dsp, storageKey, unit = true, rackOpen = false }: { deck?: Deck; rack: FXRack; retouch: Retouch; color: string; dsp: React.ReactNode; storageKey?: string; unit?: boolean; rackOpen?: boolean }) {
  // until a button is pressed, the rack shows by itself as soon as one of its modules is on
  const [picked, setOpen] = useState<"" | "retouch" | "dsp" | null>(null);
  const open = picked ?? (rackOpen ? "dsp" : "");
  const [target, setTarget] = useState(-1); // -1 = the whole deck, i = stem i (each stem has its own DJ FX)
  const stemRack = deck && target >= 0 ? deck.stemFxRack(target) : null;
  const unitRack = stemRack ?? rack;
  if (!unit) return <>{dsp}</>; // the Effets module is closed: only the rack modules that are on

  return (
    <div className="flex flex-col gap-2">
      {deck && deck.stemNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="hw-cap w-20 shrink-0">Sur quoi</span>
          {[-1, ...deck.stemNames.map((_, i) => i)].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={target === c}
              onClick={() => setTarget(c)}
              className={`hw-btn px-2 ${target === c ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: color }}
              title={c < 0 ? "Les effets DJ sur tout le deck" : "Les effets DJ sur ce stem seul (les autres restent secs)"}
            >
              {c < 0 ? "Tout le morceau" : stemLabel(deck.stemNames[c])}
            </button>
          ))}
          {target >= 0 && !deck.stemsActive && <span className="text-[10px] text-warn">Active les stems pour entendre l&apos;effet sur ce stem.</span>}
        </div>
      )}
      <FxUnit key={target} rack={unitRack} ids={stemRack ? STEM_FX : DECK_FX} color={color} storageKey={storageKey && (target < 0 ? storageKey : `${storageKey}.stem${target}`)} />
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={`hw-btn px-2.5 ${open === "retouch" || !retouch.isNeutral() ? "hw-btn-on" : ""}`}
          aria-expanded={open === "retouch"} style={{ ["--led" as string]: color }}
          title="Presets de correction du son ; le bouton Original compare avec le son d'origine"
          onClick={() => setOpen(open === "retouch" ? "" : "retouch")}
        >
          Retouche
        </button>
        <button
          type="button"
          className={`hw-btn px-2.5 ${open === "dsp" ? "hw-btn-on" : ""}`}
          aria-expanded={open === "dsp"} style={{ ["--led" as string]: color }}
          title="Rack DSP : chaîne de modules studio détaillés"
          onClick={() => setOpen(open === "dsp" ? "" : "dsp")}
        >
          Rack DSP
        </button>
      </div>
      {open === "retouch" && <RetouchPanel retouch={retouch} color={color} />}
      {open === "dsp" && dsp}
    </div>
  );
}
