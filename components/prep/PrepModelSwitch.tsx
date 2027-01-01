"use client";

import { useSyncExternalStore } from "react";
import { getPrepModel, getPrepStore, setPrepModel, setPrepStore, subscribePrep, type PrepModel } from "@/lib/stemPrep";

const CHOICES: { id: PrepModel; label: string; title: string }[] = [
  { id: "htdemucs", label: "4p Rapide", title: "Batterie, basse, voix, autres : le plus rapide en MLX FP16" },
  { id: "htdemucs_ft", label: "4p Studio HD", title: "Ensemble fine-tuned 4 modèles (meilleure séparation voix/instruments, plus lent)" },
  { id: "fission", label: "4p Fission", title: "Stem Fission de Meta, sur ce Mac : 4 pistes, compter une fois et demie la durée du morceau" },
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

// how much room the next stems take on the disk, for a song of five minutes (remembered; each song keeps its own)
export function PrepStoreSwitch({ compact = false }: { compact?: boolean }) {
  const model = useSyncExternalStore(subscribePrep, getPrepModel, () => "htdemucs_6s" as PrepModel);
  const store = useSyncExternalStore(subscribePrep, getPrepStore, () => "light" as const);
  const tracks = model === "htdemucs_6s" ? 6 : 4;
  const mb = (rate: number) => Math.round((tracks * 300 * rate) / 1e6 / 10) * 10;
  const lightMo = mb(32000);
  const fullMo = mb(176400);
  const STORES = [
    { id: "light" as const, label: `Léger · ${lightMo} Mo`, title: `MP3 256 kbit/s : environ ${lightMo} Mo pour un titre de 5 min` },
    { id: "full" as const, label: `Sans perte · ${fullMo} Mo`, title: `WAV, qualité intacte : environ ${fullMo} Mo pour un titre de 5 min` },
  ];
  return (
    <div role="radiogroup" aria-label="Place des stems sur le disque" className="prep-seg">
      {STORES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={store === c.id}
          onClick={() => setPrepStore(c.id)}
          title={c.title}
          className={compact ? "!px-2" : ""}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
