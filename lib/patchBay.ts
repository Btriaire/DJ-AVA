// The patch bay of the Rhythm Links: nine sources on the left, eight targets on the right, a cable per link.
// Everything the drawing needs, as plain functions: where each jack sits, the curve of a cable, how a link looks (thickness, dashes, opacity).
import type { RhythmRoute, RhythmSource, RouteKind } from "./audio/rhythmBus";

export const SOURCES: { id: RhythmSource; label: string; hint: string }[] = [
  { id: "drums", label: "Batterie", hint: "Chaque coup de la batterie du morceau" },
  { id: "bass", label: "Basse", hint: "Chaque note de la basse du morceau" },
  { id: "voice", label: "Voix", hint: "La voix : ses attaques" },
  { id: "kick", label: "Kick", hint: "Les grosses caisses" },
  { id: "snare", label: "Snare", hint: "Les caisses claires" },
  { id: "hat", label: "Hat", hint: "Les charlestons" },
  { id: "beat", label: "Temps", hint: "Chaque temps du tempo" },
  { id: "bar", label: "Mesure", hint: "Le premier temps de chaque mesure" },
  { id: "phrase8", label: "Phrases", hint: "Toutes les 8 mesures" },
];

export interface PatchTarget { id: string; label: string; kind: RouteKind; hue: number; melodic: boolean; rhythmic: boolean; hint: string }
export const TARGETS: PatchTarget[] = [
  { id: "synth", label: "Synthèse", kind: "synth", hue: 205, melodic: true, rhythmic: false, hint: "Joue les notes détectées sur un synthé" },
  { id: "drum", label: "Boîte", kind: "drum", hue: 75, melodic: false, rhythmic: true, hint: "Déclenche une voix de la boîte à rythmes" },
  { id: "sampler", label: "Sampleur", kind: "sampler", hue: 320, melodic: true, rhythmic: true, hint: "Déclenche le sampleur" },
  { id: "filter", label: "Filtre", kind: "filter", hue: 265, melodic: false, rhythmic: false, hint: "Ouvre et ferme un filtre" },
  { id: "duck", label: "Pompe", kind: "stemduck", hue: 25, melodic: false, rhythmic: true, hint: "Fait pomper un stem" },
  { id: "sfx", label: "Effets", kind: "sfx", hue: 155, melodic: false, rhythmic: true, hint: "Déclenche un effet sonore" },
  { id: "keys", label: "Clavier DJ", kind: "keypad", hue: 350, melodic: false, rhythmic: true, hint: "Joue une touche du clavier DJ" },
  { id: "presets", label: "Presets", kind: "rackpreset", hue: 110, melodic: false, rhythmic: false, hint: "Change de réglage d'un module" },
];

// the vertical middle of jack i of n in a column of the given height (jacks share the height evenly)
export function anchorY(i: number, n: number, height: number): number {
  if (!(n > 0) || !(height > 0)) return 0;
  const k = Math.max(0, Math.min(n - 1, Math.round(Number.isFinite(i) ? i : 0)));
  return ((k + 0.5) * height) / n;
}

// the cable: a smooth S from the source jack to the target jack
export function cablePath(x0: number, y0: number, x1: number, y1: number): string {
  const dx = Math.max(40, Math.abs(x1 - x0) * 0.5);
  return `M ${x0} ${y0} C ${x0 + dx} ${y0}, ${x1 - dx} ${y1}, ${x1} ${y1}`;
}

export const GRIDS: { value: number | undefined; label: string; dash: string }[] = [
  { value: 1, label: "1/4", dash: "" },
  { value: 2, label: "1/8", dash: "8 4" },
  { value: 4, label: "1/16", dash: "2 4" },
];

// how a link looks: thickness is its intensity, dashes its grid, opacity its probability, grey and faint when muted
export function cableStyle(r: Pick<RhythmRoute, "amount" | "grid" | "prob" | "on">): { width: number; dash: string; opacity: number; muted: boolean } {
  const amount = Math.max(0, Math.min(1, Number.isFinite(r.amount) ? r.amount : 0));
  const prob = r.prob === undefined ? 1 : Math.max(0, Math.min(1, r.prob));
  const g = GRIDS.find((x) => x.value === r.grid);
  return { width: 1 + amount * 5, dash: g?.dash ?? "", opacity: r.on === false ? 0.25 : 0.35 + 0.65 * prob, muted: r.on === false };
}

export function sourceIndex(r: Pick<RhythmRoute, "source">): number {
  return SOURCES.findIndex((s) => s.id === r.source);
}

export function targetIndex(r: Pick<RhythmRoute, "kind">): number {
  const i = TARGETS.findIndex((t) => t.kind === r.kind);
  return i >= 0 ? i : r.kind === "synth2" || r.kind === "plugin" ? 0 : r.kind === "pad" ? 2 : r.kind === "duck" ? 4 : r.kind === "djknob" || r.kind === "stemfilter" ? 3 : r.kind === "keyfx" ? 5 : r.kind === "rack" ? 7 : -1;
}

// a link that cannot work is never made: a melodic source on a rhythmic-only target is fine (it triggers), but no source reaches itself, and duplicates are refused
export function canLink(routes: RhythmRoute[], source: RhythmSource, target: PatchTarget): boolean {
  return !routes.some((r) => r.source === source && targetIndex(r) === TARGETS.indexOf(target) && r.on !== false);
}

export const PATTERNS = ["", "x.", "x..", "x..."]; // the four MOTIF positions: every step, every other, every third, every fourth
export function patternIndex(p: string | undefined): number {
  const i = PATTERNS.indexOf(p ?? "");
  return i >= 0 ? i : 0;
}
