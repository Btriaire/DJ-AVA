"use client";
import { useEffect, useState } from "react";
import { Deck } from "@/lib/audio/Deck";
import { CUE_LABELS } from "@/lib/deckCues";
import { PerfPad } from "./PerfPad";
import { HoldButton } from "./HoldButton";

export function DeckHotCues({ deck, color, onChange }: { deck: Deck; color: string; onChange: () => void }) {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), 2500);
    return () => window.clearTimeout(id);
  }, [note]);
  const fmt = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="hw-cap">Repères</span>
        <button
          type="button"
          className="hw-btn px-2"
          disabled={!deck.audioBuffer || !deck.hotCues.includes(null)}
          title="Écoute le morceau et pose les repères libres : 1 entrée, 2 drop, 3 pause, 4 sortie. Les tiens ne bougent pas, et tous sont gardés pour la prochaine fois."
          onClick={() => {
            const n = deck.autoHotCues();
            setNote(n ? `${n} posé${n > 1 ? "s" : ""}` : "Rien de net");
            onChange();
          }}
        >
          {note ?? "Poser seuls"}
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1">
            <PerfPad
              label={String(i + 1)}
              sub={deck.hotCues[i] != null ? fmt(deck.hotCues[i]!) : CUE_LABELS[i]}
              color={color}
              height={48}
              active={false}
              lit={deck.hotCues[i] != null}
              disabled={!deck.name}
              title={`Repère ${i+1} : tape pour poser ou aller au repère, maintiens la croix pour l'effacer`}
              onDown={() => {
                if (deck.hotCues[i] == null) deck.setHotCue(i);
                else deck.gotoHotCue(i);
                onChange();
              }}
            />
            {deck.hotCues[i] != null && (
              <HoldButton
                label="effacer"
                title={`Maintiens pour effacer le repère ${i+1}`}
                holdMs={600}
                onConfirm={() => {
                  deck.clearHotCue(i);
                  onChange();
                }}
                className="hw-btn w-full px-1"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
