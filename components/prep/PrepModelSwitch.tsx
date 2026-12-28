"use client";

import { useSyncExternalStore } from "react";
import { getPrepModel, setPrepModel, subscribePrep, type PrepModel } from "@/lib/stemPrep";

const CHOICES: { id: PrepModel; label: string; title: string }[] = [
  { id: "htdemucs", label: "4p Rapide", title: "Batterie, basse, voix, autres : le plus rapide en MLX FP16" },
  { id: "htdemucs_ft", label: "4p Studio HD", title: "Ensemble fine-tuned 4 modèles (meilleure séparation voix/instruments, plus lent)" },
  { id: "htdemucs_6s", label: "6 pistes", title: "Batterie, basse, voix, guitare, piano, autres" },
];

// 4 or 6 tracks for the next stems preparations (remembered; songs already prepared keep their stems)
export function PrepModelSwitch({ compact = false }: { compact?: boolean }) {
  const model = useSyncExternalStore(subscribePrep, getPrepModel, () => "htdemucs_6s" as PrepModel);
  return (
    <div role="radiogroup" aria-label="Nombre de pistes des stems préparés" className="prep-seg">
      {CHOICES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={model === c.id}
          onClick={() => setPrepModel(c.id)}
          title={c.title}
          className={compact ? "!px-2" : ""}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
