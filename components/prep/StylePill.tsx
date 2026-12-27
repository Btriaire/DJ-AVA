"use client";
import { STYLES, type RecipeId } from "@/lib/remixStyles";

export function StylePill({ best }: { best: { id: RecipeId; score: number }[] }) {
  if (best.length === 0) {
    return null;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1" title="Styles de remix qui conviennent à ce titre, estimés d'après sa lecture Remix : tempo, batterie, voix, basse.">
      {best.map((b) => {
        const label = STYLES.find((s) => s.id === b.id)?.label ?? b.id;
        return (
          <span key={b.id} className="hw-tag" style={{ borderColor: "oklch(0.75 0.12 85)" }}>
            {label} {b.score}
          </span>
        );
      })}
    </span>
  );
}
