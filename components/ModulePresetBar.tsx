"use client";
import { useState } from "react";
import { askText, askYes } from "@/lib/ask";
import type { DJEngine } from "@/lib/audio/engine";
import { applyAny, deleteModulePreset, getModulePreset, listModulePresets, saveModulePreset, snapshotAny, type PresetModuleId } from "@/lib/modulePresets";

// save the whole module under a name, recall it, delete it; the rhythm links use the same presets
export function ModulePresetBar({ engine, id, label, onApplied }: { engine: DJEngine; id: "djsynth" | "supersampler" | "djkeys"; label: string; onApplied?: () => void }) {
  const [, bump] = useState(0);
  const deck = engine.deckA;
  const sel = "hw-btn px-2";
  const names = listModulePresets(id);
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Préréglages ${label}`}>
      <select aria-label={`Préréglages ${label}`} className={sel} value="" onChange={(e) => {
        const p = getModulePreset(id, e.target.value);
        if (p) { applyAny(engine, deck.rack, id as PresetModuleId, p, 80); bump((n) => n + 1); setTimeout(() => onApplied?.(), 150); }
      }}>
        <option value="">Préréglages…</option>
        {names.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <button type="button" className="hw-btn px-2" onClick={async () => {
        const name = await askText(`Nom du préréglage de ${label}`);
        if (!name) return;
        saveModulePreset(id, name, snapshotAny(engine, deck.rack, id));
        bump((n) => n + 1);
      }}>Enregistrer</button>
      <select aria-label="Supprimer un préréglage" className={sel} value="" onChange={async (e) => {
        const name = e.target.value;
        if (!name || !(await askYes(`Supprimer « ${name} » ?`))) return;
        deleteModulePreset(id, name);
        bump((n) => n + 1);
      }}>
        <option value="">Suppr…</option>
        {names.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </div>
  );
}
