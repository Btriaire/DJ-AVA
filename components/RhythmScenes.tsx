"use client";

import { useState } from "react";
import { askYes } from "@/lib/ask";
import { HwButton } from "./hw/HwButton";
import { HwLcd } from "./hw/HwLcd";

interface RhythmScenesProps {
  side: "A" | "B";
  scenes: string[];
  active: number;
  total: number;
  allOn: boolean;
  onLoad: (name: string) => void;
  onSave: (name: string) => void;
  onDelete: (name: string) => void;
  onToggleAll: () => void;
}

export function RhythmScenes(props: RhythmScenesProps) {
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState("");

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" aria-label={`Scènes du deck ${props.side}`} role="group">
      <HwLcd cols={14} label={`Deck ${props.side}`} lines={[`DECK ${props.side}`, props.total > 0 ? `${String(props.active).padStart(2,"0")}/${String(props.total).padStart(2,"0")} LIENS` : "AUCUN LIEN"]} />
      {props.total > 0 && <HwButton label={props.allOn ? "Tout couper" : "Tout réactiver"} on={!props.allOn} onClick={props.onToggleAll} />}
      {props.scenes.map((s) => (
        <HwButton key={s} label={s} on={deleting} color={deleting ? "oklch(0.75 0.18 25)" : undefined} onClick={async () => { if (!deleting) props.onLoad(s); else if (await askYes(`Supprimer la scène « ${s} » ?`)) props.onDelete(s); }} title={deleting ? "Supprimer cette scène" : "Charger cette scène"} />
      ))}
      {props.scenes.length > 0 && <HwButton label="Suppr." on={deleting} color="oklch(0.75 0.18 25)" onClick={() => setDeleting(!deleting)} title="Allumé : un clic sur une scène la supprime" />}
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() !== "" && props.total > 0 && (props.onSave(name.trim()), setName(""))} placeholder="Nom de scène" aria-label={`Nom de la nouvelle scène du deck ${props.side}`} maxLength={24} className="prep-input px-2 text-[12px] w-[130px]" />
      <HwButton label="Enregistrer" disabled={name.trim() === "" || props.total === 0} onClick={() => { props.onSave(name.trim()); setName(""); }} title="Garde les liaisons de ce deck sous ce nom" />
    </div>
  );
}
