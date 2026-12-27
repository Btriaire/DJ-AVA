"use client";

import type { Recipe, Intensity } from "@/lib/rhythmRecipes";
import { HwButton } from "./hw/HwButton";
import { HwSeg } from "./hw/HwSeg";

interface RhythmRecipesProps {
  recipes: Recipe[];
  recipe: string;
  onRecipe: (id: string) => void;
  intensity: Intensity;
  onIntensity: (i: Intensity) => void;
  has: { A: boolean; B: boolean };
  onApply: (side: "A" | "B") => void;
  onRemove: (side: "A" | "B") => void;
}

export function RhythmRecipes(props: RhythmRecipesProps) {
  const { recipes, recipe, onRecipe, intensity, onIntensity, has, onApply, onRemove } = props;
  const selectedRecipe = recipes.find(r => r.id === recipe);

  return (
    <section
      aria-label="Recettes"
      style={{
        background: "var(--sk-front)",
        border: "1px solid var(--sk-rim)",
        boxShadow: "inset 0 1px 0 oklch(1 0 0 / 0.1)"
      }}
      className="flex flex-col gap-2 rounded-md p-2.5"
    >
      <span className="hw-cap">
        Recettes · le morceau transformé
      </span>
      <HwSeg
        label="Recette"
        options={recipes.map(r => [r.id, r.label] as const)}
        value={recipe}
        onChange={onRecipe}
      />
      <p className="text-[11px] text-soft">
        {selectedRecipe?.hint} Il faut les stems du deck.
      </p>
      <HwSeg
        label="Intensité"
        options={[["light","Léger"],["medium","Moyen"],["strong","Fort"]] as const}
        value={intensity as Intensity}
        onChange={(v) => onIntensity(v as Intensity)}
      />
      <div className="flex flex-wrap gap-1.5">
        {(["A", "B"] as const).map(side => (
          <span key={side} className="contents">
            <HwButton
              label={has[side] ? `Mettre à jour · deck ${side}` : `Ajouter au deck ${side}`}
              on={has[side]}
              onClick={() => onApply(side)}
            />
            {has[side] && (
              <HwButton
                label={`Retirer du deck ${side}`}
                onClick={() => onRemove(side)}
              />
            )}
          </span>
        ))}
      </div>
    </section>
  );
}
