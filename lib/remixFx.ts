// The transitions between two scenes of the Remix, as pure data: eight styles, how each plays out around the boundary (in beats, 0 = the boundary),
// and which one the analysis would pick for two scenes. The audio is in lib/audio/remix.ts; the numbers follow the review (Chinoix) and are checked in remixFxTest.ts.
import type { Role } from "./remixStyles";

export type TransStyle = "auto" | "fade" | "filter" | "echo" | "brake" | "roll" | "reverb" | "rise" | "cut";
export interface TransSpec { style: TransStyle; beats: number } // beats 0 = the style's own length
export const TRANS_STYLES: { id: TransStyle; label: string; hint: string }[] = [
  { id: "auto", label: "Auto", hint: "Choisi selon les deux scènes et la voix à la frontière" },
  { id: "fade", label: "Fondu", hint: "Les deux scènes se mélangent, en équi-puissance : le plus doux" },
  { id: "filter", label: "Filtre", hint: "Le son se ferme (passe-bas) avant la frontière et se rouvre après" },
  { id: "echo", label: "Écho", hint: "Le dernier instant s'envole en échos au tempo, la nouvelle scène arrive dessous" },
  { id: "brake", label: "Frein", hint: "Arrêt de vinyle sur la fin de la scène, reprise sur la nouvelle" },
  { id: "roll", label: "Roll", hint: "La fin est répétée de plus en plus vite (jamais sur la voix)" },
  { id: "reverb", label: "Réverb", hint: "La scène se noie dans une grande salle, la nouvelle en sort" },
  { id: "rise", label: "Montée", hint: "Un riser monte vers la frontière, puis relâche" },
  { id: "cut", label: "Coupe", hint: "Coupe nette puis un court silence : seulement là où la voix se tait" },
];
export const TRANS_BEATS = [1, 2, 4, 8, 16];
export const BEATS_LABEL: Record<number, string> = { 1: "1 temps", 2: "2 temps", 4: "1 mesure", 8: "2 mesures", 16: "4 mesures" };

const OWN: Record<TransStyle, number> = { auto: 4, fade: 4, filter: 4, echo: 2, brake: 1, roll: 2, reverb: 4, rise: 8, cut: 0.5 };
export const ownBeats = (style: TransStyle): number => OWN[style];

export interface FxCall { fx: "echoout" | "brake" | "roll" | "wash" | "rise"; stems: "all" | "nodrums" | "novoice" | "other"; wet: number }
export interface TransFrame { fx: FxCall[]; filter: number | null; duck: number } // filter: the stems' filter position (-1 closed .. 0 open), null = untouched; duck: 1 = nothing, lower = all stems under that factor

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, p)));
export const clampBeats = (style: TransStyle, n: number): number => {
  const b = n > 0 ? n : ownBeats(style);
  return style === "brake" ? Math.min(b, 1) : style === "reverb" ? Math.min(b, 8) : style === "cut" ? Math.min(b, 1) : b;
};

// how far before the boundary the style starts and how far after it ends, in beats
export function span(style: TransStyle, beats: number): { pre: number; post: number } {
  const D = clampBeats(style, beats);
  switch (style) {
    case "fade": return { pre: 0.5 * D, post: 0.5 * D };
    case "filter": return { pre: 0.4 * D, post: D / 32 + 0.6 * D };
    case "echo": return { pre: 0.125 * D, post: 0.5 * D };
    case "brake": return { pre: 0.8 * D, post: 0.2 * D };
    case "roll": return { pre: 0.9 * D, post: 0.1 * D };
    case "reverb": return { pre: 0.25 * D, post: D };
    case "rise": return { pre: 0.8 * D, post: 0.2 * D };
    case "cut": return { pre: 0.06, post: D };
    default: return { pre: 0, post: 0 };
  }
}

// seconds of overlap between the old place and the new one when the playhead jumps
export function overlapSec(style: TransStyle, beats: number, beatSec: number): number {
  if (style === "fade") return Math.max(0.3, Math.min(3, clampBeats(style, beats) * beatSec));
  if (style === "cut") return 0.01;
  return 0.04;
}

// what the transition does t beats from the boundary (negative = before it)
export function frameAt(style: TransStyle, beats: number, t: number): TransFrame {
  const D = clampBeats(style, beats);
  const { pre, post } = span(style, beats);
  const none: TransFrame = { fx: [], filter: null, duck: 1 };
  if (t < -pre || t > post || style === "auto" || style === "fade") return none;
  switch (style) {
    case "filter": {
      const closeT = 0.4 * D, hold = D / 32;
      if (t < 0) return { ...none, filter: -0.9 * ease((t + closeT) / closeT) };
      if (t < hold) return { ...none, filter: -0.9 };
      return { ...none, filter: -0.9 * (1 - ease((t - hold) / (0.6 * D))) };
    }
    case "echo": return { ...none, fx: [{ fx: "echoout", stems: "nodrums", wet: 1 }] };
    case "brake": return { ...none, fx: [{ fx: "brake", stems: "all", wet: 1 }] };
    case "roll": return { ...none, fx: [{ fx: "roll", stems: "novoice", wet: 1 }] };
    case "reverb": return { ...none, fx: [{ fx: "wash", stems: "all", wet: 1 }] };
    case "rise": return { ...none, fx: [{ fx: "rise", stems: "other", wet: 1 }] };
    case "cut": return { ...none, duck: t < 0 ? 1 - 0.88 * ease((t + 0.06) / 0.06) : 0.12 + 0.88 * ease((t - 0.25 * D) / (0.75 * D)) };
  }
  return none;
}

// the style the analysis would pick for two scenes, as the review's table says
export function suggest(from: Role | null, to: Role, o: { voiceAtEnd: boolean; restNearby: boolean }): TransSpec {
  const mk = (style: TransStyle, beats = ownBeats(style)): TransSpec => ({ style, beats });
  const safe = (s: TransSpec): TransSpec => (o.voiceAtEnd && !o.restNearby && (s.style === "cut" || s.style === "brake" || s.style === "roll") ? mk("reverb", 4) : s); // never a dry cut, a brake or a roll in the middle of a word
  if (to === "outro") return mk("reverb", 8);
  if (from === null) return mk("fade", 4);
  if (from === "intro") return o.voiceAtEnd ? mk("fade", 2) : mk("filter", 4);
  if (to === "build") return o.voiceAtEnd && !o.restNearby ? mk("filter", 4) : mk("rise", 4);
  if (to === "drop") {
    if (from === "build") return o.restNearby || !o.voiceAtEnd ? mk("cut") : mk("reverb", 4);
    if (from === "drop") return mk("fade", 2);
    return o.voiceAtEnd ? mk("rise", 8) : mk("roll", 2);
  }
  if (from === "drop") return to === "break" ? (o.voiceAtEnd ? mk("reverb", 4) : mk("filter", 4)) : o.restNearby ? mk("cut") : mk("filter", 4);
  if (from === to) return safe(o.restNearby ? mk("cut") : o.voiceAtEnd ? mk("reverb", 2) : mk("fade", 2));
  return mk("fade", 4);
}
