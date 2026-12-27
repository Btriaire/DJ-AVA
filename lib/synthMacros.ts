// The three macros of the Synth. Each is one knob that sets several of the sound's own controls together, so a single gesture changes the
// character; the controls stay where they were put and can still be touched one by one afterwards.
//   TIMBRE   (default 0.55): the tone, and how rich the chords are (triad, seventh, ninth)
//   MOUVEMENT(default 0.35): how loose (human), how short each note (gate), how fast (1/8 or 1/16), whether it breathes on the kicks (pump)
//   ESPACE   (default 0):    width, echo and release together: the distance
// At their defaults the macros give exactly the Synth's own defaults, so touching nothing changes nothing.
export type MacroKind = "timbre" | "motion" | "space";
export const MACRO_DEFAULT: Record<MacroKind, number> = { timbre: 0.55, motion: 0.35, space: 0 };
export const MACRO_LABEL: Record<MacroKind, string> = { timbre: "Timbre", motion: "Mouvement", space: "Espace" };
export const MACRO_DRIVES: Record<MacroKind, string> = { timbre: "ton, richesse des accords", motion: "souplesse, durée des notes, vitesse, pompe", space: "largeur, écho, relâche" };

export type SynthMacroParams = Partial<{ tone: number; color: "triad" | "seventh" | "ninth"; human: number; gateLen: number; rate: 0.5 | 0.25; pumpOn: boolean; width: number; echo: number; release: number }>;

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

export function macroParams(kind: MacroKind, value: number): SynthMacroParams {
  const v = clamp01(value);
  if (kind === "timbre") return { tone: v, color: v < 0.6 ? "triad" : v < 0.85 ? "seventh" : "ninth" };
  if (kind === "motion") return { human: v, gateLen: v <= 0.35 ? 0.9 : 0.9 - ((v - 0.35) / 0.65) * 0.45, rate: v < 0.2 ? 0.5 : 0.25, pumpOn: v >= 0.7 };
  return { width: v, echo: 0.6 * v, release: 2.5 * v * v };
}
