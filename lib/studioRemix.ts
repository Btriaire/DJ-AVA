// Pure helpers for AVA Music Studio Remix & AudioCraft span / punch-out behavior.
export type RemixScope = "whole" | "passage";
export type RemixIntensity = "subtle" | "balanced" | "strong" | "radical";

export interface RemixRecipe {
  id: string;
  name: string;
  desc: string;
  parts: string[];
  defaultIntensity: RemixIntensity;
}

export const REMIX_RECIPES: readonly RemixRecipe[] = [
  { id: "decor", name: "Nouveau décor, même voix", desc: "Garde la vraie voix et refait tous les instruments.", parts: ["drums", "bass", "other"], defaultIntensity: "balanced" },
  { id: "club", name: "Version Club / Dub", desc: "Renforce batterie et basse en gardant voix et ambiance.", parts: ["drums", "bass"], defaultIntensity: "strong" },
  { id: "drums", name: "Nouvelle batterie", desc: "Seule la batterie change.", parts: ["drums"], defaultIntensity: "strong" },
  { id: "melody", name: "Nouvelle mélodie", desc: "Refait les synthés et guitares, garde le rythme.", parts: ["other"], defaultIntensity: "strong" },
  { id: "acoustic", name: "Épuré / Acoustique", desc: "Réinvente l'accompagnement de façon plus libre et douce.", parts: ["drums", "bass", "other"], defaultIntensity: "radical" },
  { id: "full", name: "Tout remixer", desc: "Refait le morceau entier dans le nouveau style.", parts: [], defaultIntensity: "balanced" },
];

// Calibrated for ACE-Step 1.5 turbo (8 shifted steps): 0.36=3 steps, 0.24=4 steps, 0.14=5 steps, 0.08=6 steps.
export const REMIX_INTENSITIES: readonly { id: RemixIntensity; label: string; strength: number; hint: string }[] = [
  { id: "subtle", label: "Subtil", strength: 0.36, hint: "Très proche de l'original" },
  { id: "balanced", label: "Équilibré", strength: 0.24, hint: "Style bien marqué, structure gardée" },
  { id: "strong", label: "Fort", strength: 0.14, hint: "Transformation nette" },
  { id: "radical", label: "Radical", strength: 0.08, hint: "Réinterprétation très libre" },
];

export function strengthOfIntensity(id: RemixIntensity): number {
  const found = REMIX_INTENSITIES.find((i) => i.id === id);
  return found ? found.strength : 0.24;
}

export function resolveRemixSpan(
  scope: RemixScope,
  total: number,
  cycle: { a: number; b: number } | null,
  maxSec = 360
): { from: number; to: number; len: number; isPartial: boolean } {
  let from: number;
  let rawLen: number;
  if (scope === "passage" && cycle && cycle.b > cycle.a) {
    from = Math.max(0, cycle.a);
    rawLen = Math.min(maxSec, Math.floor(cycle.b - from));
  } else {
    from = 0;
    rawLen = Math.min(maxSec, Math.floor(Math.max(0, total)));
  }
  const len = Math.max(0, rawLen);
  const to = from + len;
  const isPartial = from > 0.5 || to < total - 0.5;
  return { from, to, len, isPartial };
}

export function shouldPunchTrack(
  trackStart: number,
  trackDuration: number,
  placedAt: number,
  placedDuration: number,
  wantPunch: boolean
): boolean {
  if (!wantPunch || trackDuration <= 0 || placedDuration <= 0) return false;
  const coversAll = placedAt <= trackStart + 0.5 && placedAt + placedDuration >= trackStart + trackDuration - 0.5;
  return !coversAll;
}

export function resolveCraftTarget(
  mode: "replace" | "layer" | "follow",
  head: number,
  total: number,
  cycle: { a: number; b: number } | null,
  seconds: number,
  fillPassage: boolean
): { atPos: number; targetLen: number | undefined; punchPassage: boolean; spanEnd: number } {
  if (mode === "follow") {
    return { atPos: head, targetLen: undefined, punchPassage: false, spanEnd: Math.min(total, head + seconds) };
  }
  if (cycle && cycle.b > cycle.a) {
    const atPos = cycle.a;
    const spanLen = cycle.b - cycle.a;
    const targetLen = fillPassage && spanLen > seconds + 0.5 ? spanLen : undefined;
    const spanEnd = atPos + (targetLen ?? seconds);
    return { atPos, targetLen, punchPassage: mode === "replace", spanEnd };
  }
  const atPos = fillPassage ? 0 : Math.max(0, Math.min(head, Math.max(0, total - 1)));
  const spanLen = Math.max(seconds, total - atPos);
  const targetLen = fillPassage && spanLen > seconds + 0.5 ? spanLen : undefined;
  const spanEnd = Math.min(total, atPos + (targetLen ?? seconds));
  return { atPos, targetLen, punchPassage: mode === "replace", spanEnd };
}

export function selfTest(): void {
  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(`studioRemix: ${msg}`);
  };

  const whole = resolveRemixSpan("whole", 295, { a: 30, b: 45 });
  assert(whole.from === 0 && whole.to === 295 && whole.len === 295 && !whole.isPartial, "whole ignores cycle");

  const passage = resolveRemixSpan("passage", 295, { a: 30, b: 45 });
  assert(passage.from === 30 && passage.to === 45 && passage.len === 15 && passage.isPartial, "passage uses cycle");

  const capped = resolveRemixSpan("whole", 400, null);
  assert(capped.from === 0 && capped.to === 360 && capped.len === 360 && capped.isPartial, "maxSec cap");

  assert(shouldPunchTrack(0, 295, 30, 15, true), "punch partial replacement on full track");
  assert(!shouldPunchTrack(0, 295, 0, 295, true), "mute full-track replacement");
  assert(!shouldPunchTrack(30, 15, 30, 15, true), "mute stem covering same passage");
  assert(!shouldPunchTrack(0, 295, 30, 15, false), "respects wantPunch=false");

  const cFillAll = resolveCraftTarget("replace", 40, 295, null, 15, true);
  assert(cFillAll.atPos === 0 && cFillAll.targetLen === 295 && cFillAll.punchPassage && cFillAll.spanEnd === 295, "craft fill whole song");

  const cSpot = resolveCraftTarget("replace", 40, 295, null, 15, false);
  assert(cSpot.atPos === 40 && cSpot.targetLen === undefined && cSpot.punchPassage && cSpot.spanEnd === 55, "craft spot punch");

  const cCycle = resolveCraftTarget("replace", 0, 295, { a: 20, b: 80 }, 15, true);
  assert(cCycle.atPos === 20 && cCycle.targetLen === 60 && cCycle.punchPassage && cCycle.spanEnd === 80, "craft cycle tile");

  assert(strengthOfIntensity("balanced") === 0.24 && strengthOfIntensity("radical") === 0.08, "intensity mapping");
}
