"use client";

export function CalmPill({ score }: { score: number | null }) {
  if (score === null) {
    return null;
  }

  let niveau: string;
  let couleur: string;

  if (score >= 75) {
    niveau = "calme";
    couleur = "oklch(0.85 0.14 195)";
  } else if (score >= 50) {
    niveau = "moyen";
    couleur = "oklch(0.86 0.14 85)";
  } else {
    niveau = "vif";
    couleur = "oklch(0.8 0.02 250)";
  }

  return (
    <span
      className="hw-tag"
      style={{ borderColor: couleur }}
      title={`Calme estimé ${score} sur 100 d'après la lecture des stems : batterie peu active, pistes régulières, peu de sauts de volume. Un titre calme convient à Sérénité et Acoustique.`}
    >
      {niveau} {score}
    </span>
  );
}
