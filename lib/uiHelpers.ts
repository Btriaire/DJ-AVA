export async function copyText(text: string): Promise<boolean> {
  if (typeof document === "undefined") {
    return false;
  }

  if (typeof navigator !== "undefined" && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to execCommand
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "absolute";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  let success = false;
  try {
    success = document.execCommand("copy");
  } catch {
    success = false;
  } finally {
    document.body.removeChild(textarea);
  }

  return success;
}

export function pickDifferentStyle<T extends { key: string }>(
  items: readonly T[],
  currentKey: string,
  rng: () => number = Math.random
): T {
  const filtered = items.filter((item) => item.key !== currentKey);
  const pool = filtered.length > 0 ? filtered : items;

  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[index];
}

export function clampHead(at: number, duration: number): number {
  if (!Number.isFinite(at) || !Number.isFinite(duration) || duration <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(at, Math.max(0, duration - 0.1)));
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }

  if (target.isContentEditable) {
    return true;
  }

  if (target.closest('[contenteditable="true"]')) {
    return true;
  }

  return false;
}

export interface ShortcutItem {
  keys: string;
  label: string;
}

export interface ShortcutSection {
  id: "global" | "studio" | "radio" | "sets";
  title: string;
  items: readonly ShortcutItem[];
}

export const SHORTCUT_SECTIONS: readonly ShortcutSection[] = [
  {
    id: "global",
    title: "Navigation globale",
    items: [
      { keys: "Alt + 1..8", label: "Changer de vue (Console, Explorer, Radio-AVA, Platines, Sets, Préparation, Atelier, AVA Studio)" },
      { keys: "?", label: "Afficher/fermer cette aide" },
      { keys: "Échap", label: "Fermer un menu ou annuler un zoom" }
    ]
  },
  {
    id: "studio",
    title: "AVA Music Studio",
    items: [
      { keys: "Espace", label: "Lire / Arrêter" },
      { keys: ", / .", label: "Reculer / Avancer d'une mesure" },
      { keys: "L", label: "Boucler le passage sélectionné" },
      { keys: "K", label: "Activer / couper le Métronome (Clic)" },
      { keys: "R", label: "Démarrer / arrêter la prise Micro" },
      { keys: "A", label: "Afficher / masquer l'Automation volume" },
      { keys: "T", label: "Scinder la piste sélectionnée à la tête" },
      { keys: "[ / ]", label: "Définir le début / la fin du passage" },
      { keys: "⌘Z / ⇧⌘Z", label: "Annuler / Rétablir (12 niveaux)" },
      { keys: "Maj + clic", label: "Sélectionner toute la section (sur un repère)" },
      { keys: "Flèches ←/→", label: "Déplacer une piste libre sélectionnée" }
    ]
  },
  {
    id: "radio",
    title: "Radio-AVA",
    items: [
      { keys: "Entrée", label: "Lancer la proposition du copilote (dans le Copilote)" },
      { keys: "⌘↵ / Ctrl+↵", label: "Lancer la radio en mode expert" }
    ]
  },
  {
    id: "sets",
    title: "Sets DJ",
    items: [
      { keys: "Échap", label: "Effacer la recherche ou fermer les menus" },
      { keys: "Glisser-déposer", label: "Réordonner les titres ou déposer vers un set" }
    ]
  }
];

export function selfTest(): void {
  const items = [
    { key: "a", value: 1 },
    { key: "b", value: 2 },
    { key: "c", value: 3 }
  ];

  const picked = pickDifferentStyle(items, "a", () => 0.5);
  if (picked.key === "a") {
    throw new Error("pickDifferentStyle should exclude currentKey");
  }

  const pickedFallback = pickDifferentStyle([{ key: "only" }], "only", () => 0.5);
  if (pickedFallback.key !== "only") {
    throw new Error("pickDifferentStyle fallback failed");
  }

  const clampedNormal = clampHead(1.5, 10);
  if (clampedNormal !== 1.5) {
    throw new Error("clampHead normal case failed");
  }

  const clampedShort = clampHead(0.05, 0.05);
  if (clampedShort !== 0) {
    throw new Error("clampHead short duration failed");
  }

  const clampedNaN = clampHead(NaN, 10);
  if (clampedNaN !== 0) {
    throw new Error("clampHead NaN failed");
  }

  const clampedNegative = clampHead(10, -1);
  if (clampedNegative !== 0) {
    throw new Error("clampHead negative duration failed");
  }

  if (SHORTCUT_SECTIONS.length === 0) {
    throw new Error("SHORTCUT_SECTIONS should not be empty");
  }
}
