"use client";

import { HwLcd } from "../../hw/HwLcd";
import { HwArrow } from "../../hw/HwFrame";
import { HwButton } from "../../hw/HwButton";

export function RecipeSelector({
  chains,
  index,
  onIndex,
  previewing,
  onPreview,
  onApply,
  busy,
  color,
}: {
  chains: { id: string; label: string; hint: string; voice: boolean }[];
  index: number;
  onIndex: (i: number) => void;
  previewing: boolean;
  onPreview: () => void;
  onApply: () => void;
  busy: boolean;
  color: string;
}) {
  if (chains.length === 0) return null;

  const chain = chains[index];
  const prev = () => onIndex((index - 1 + chains.length) % chains.length);
  const next = () => onIndex((index + 1) % chains.length);

  const lines = [
    `${index + 1}/${chains.length} ${chain.label}`.toUpperCase().slice(0, 30),
    chain.hint.slice(0, 30),
    chain.hint.length > 30
      ? chain.hint.slice(30, 60)
      : chain.voice
        ? "Pour la voix"
        : "Pour tout son",
  ];

  return (
    <div className="flex flex-col gap-1.5">
      <span
        className="hw-cap"
        style={{ color: "var(--sk-soft)" }}
      >
        Recettes
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <HwArrow dir={-1} onClick={prev} label="Recette précédente" />
        <HwLcd lines={lines} cols={30} label="Recette choisie" />
        <HwArrow dir={1} onClick={next} label="Recette suivante" />
        <select
          aria-label="Choisir une recette"
          value={index}
          onChange={(e) => onIndex(Number(e.target.value))}
          className="hw-btn px-2"
        >
          {chains.map((c, i) => (
            <option key={c.id} value={i}>
              {c.label}
            </option>
          ))}
        </select>
        <HwButton
          label={previewing ? "Arrêter" : "Écouter"}
          on={previewing}
          onClick={onPreview}
          disabled={busy}
          color={color}
          title="Écoute la recette sans l'appliquer"
        />
        <HwButton
          label="Appliquer la recette"
          onClick={onApply}
          disabled={busy}
          color={color}
          title="Applique la recette (sur la sélection, ou sur tout le son)"
        />
      </div>
    </div>
  );
}
