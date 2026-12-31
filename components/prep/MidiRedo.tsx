"use client";

import { useMemo } from "react";
import { HwButton } from "../hw/HwButton";
import { loadLibrary } from "@/lib/library";
import type { MidiEntry } from "@/lib/midiPrep";
import { toRedo } from "@/lib/midiRedo";
import { prepareAll, usePrepRun } from "@/lib/prepAll";
import { NOTES_REV } from "@/lib/stemNotesPure";

// The songs converted with an older reading, redone by the queue of « Tout préparer »: it shows its progress, stops, and goes on in every view.
export function MidiRedo({ list }: { list: readonly MidiEntry[] }) {
  const todo = useMemo(() => toRedo(list, loadLibrary().tracks, NOTES_REV).map((x) => x.track), [list]);
  const run = usePrepRun(), going = run.running && run.items.some((it) => it.steps.midi === "wait" || it.steps.midi === "run");
  if (!todo.length) return null;
  const n = todo.length, s = n > 1 ? "s" : "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="flex-1 text-[12px] text-soft">
        {n} morceau{n > 1 ? "x" : ""} converti{s} avec une lecture plus ancienne : notes trop longues, sans nuances, premier temps parfois faux.
      </p>
      <HwButton label={going ? "En cours…" : n > 1 ? `Refaire les ${n}` : "Refaire ce morceau"} title="Une demi-minute environ par morceau, dans la file de Préparation" disabled={going} onClick={() => void prepareAll(todo, ["midi"], true)} />
    </div>
  );
}
