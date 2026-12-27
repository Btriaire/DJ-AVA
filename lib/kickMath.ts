// The kick designer of Ravebench (Guillaume Monet, MIT): its knobs, its presets, and the patterns the kick plays.
import { SHAPES, type Shape } from "./acidMath";
const exp = (lo: number, hi: number) => (p: number) => lo * Math.pow(hi / lo, p);
const ms = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`), pct = (v: number) => `${Math.round(v * 100)} %`;
export const KICK_KNOBS = {
  pitch: { name: "Claque", def: 0.45, val: exp(1.5, 16), fmt: (v: number) => `×${v.toFixed(1)}` },
  sweep: { name: "Plongée", def: 0.3, val: exp(0.004, 0.09), fmt: ms },
  bend: { name: "Descente", def: 0.25, val: (p: number) => p, fmt: (v: number) => `-${(v * 12).toFixed(1)} dt` },
  length: { name: "Longueur", def: 0.35, val: exp(0.12, 1.6), fmt: ms },
  zaag: { name: "Scie", def: 0, val: (p: number) => p, fmt: pct },
  drive: { name: "Saturation", def: 0.65, val: (p: number) => p, fmt: pct },
  tone: { name: "Couleur", def: 0.45, val: exp(300, 3200), fmt: (v: number) => `${Math.round(v)} Hz` },
  bite: { name: "Mordant", def: 0.45, val: (p: number) => p * 14, fmt: (v: number) => `+${v.toFixed(1)} dB` },
  click: { name: "Clic", def: 0.4, val: (p: number) => p, fmt: pct },
  top: { name: "Attaque", def: 0.6, val: (p: number) => p, fmt: pct },
} as const;
export type KickKnob = keyof typeof KICK_KNOBS;
export const KICK_IDS = Object.keys(KICK_KNOBS) as KickKnob[];
export type KickKnobs = Record<KickKnob, number>;
export interface KickPreset { id: string; name: string; note: number; shape: Shape; v: KickKnobs }
const BASE = 41; // F2: the tail of the presets, before their own tuning
const P = (id: string, name: string, tune: number, shape: Shape, a: number[]): KickPreset => ({ id, name, note: BASE + tune, shape, v: Object.fromEntries(KICK_IDS.map((k, i) => [k, a[i]])) as KickKnobs });
//                                                 pitch sweep bend length zaag drive tone bite click top
export const KICKS: KickPreset[] = [
  P("tr909", "909", -8, "soft", [0.47, 0.52, 0.05, 0.5, 0, 0.1, 0.3, 0.1, 0.3, 0.2]),
  P("dark", "Sombre", -12, "soft", [0.3, 0.74, 0.1, 0.62, 0, 0.45, 0.25, 0.2, 0.3, 0.35]),
  P("clipped", "909 écrêtée", 0, "hard", [0.45, 0.5, 0.08, 0.42, 0, 1, 0.5, 0.5, 0.5, 0.4]),
  P("industrial", "Industriel", 0, "crush", [0.4, 0.3, 0.2, 0.4, 0.2, 0.7, 0.5, 0.5, 0.5, 0.5]),
  P("hall", "Hangar", -7, "soft", [0.4, 0.35, 0.12, 0.75, 0, 0.7, 0.35, 0.4, 0.3, 0.3]),
  P("doef", "Doef", -2, "hard", [0.38, 0.32, 0.2, 0.55, 0, 0.8, 0.3, 0.55, 0.3, 0.35]),
  P("early", "Rave 92", 5, "soft", [0.3, 0.35, 0.1, 0.62, 0, 0.3, 0.3, 0.25, 0.25, 0.3]),
  P("rotterdam", "Rotterdam", 2, "tube", [0.35, 0.3, 0.15, 0.38, 0, 0.78, 0.42, 0.5, 0.35, 0.45]),
  P("frenchcore", "Frenchcore", 0, "hard", [0.6, 0.15, 0.2, 0.36, 0.25, 0.7, 0.65, 0.6, 0.9, 1]),
  P("raw", "Raw", 0, "hard", [0.5, 0.25, 0.75, 0.45, 0.45, 0.6, 0.35, 0.6, 0.7, 0.85]),
  P("uptempo", "Uptempo", 0, "hard", [0.55, 0.2, 0.3, 0.5, 0.7, 0.55, 0.58, 0.65, 0.8, 0.9]),
  P("terror", "Terreur", 7, "hard", [0.75, 0.12, 0.1, 0.08, 0.1, 0.95, 0.55, 0.7, 0.8, 0.6]),
];
export const BEATS: [string, string][] = [
  ["Quatre temps", "x...x...x...x..."], ["Appuyé", "x...x...x...x.x."], ["Galop", "x..xx..xx..xx..x"], ["Cassé", "x.....x...x..x.."], ["Berlin cassé", "x..x..x...x..x.."], ["Contretemps", "x.x.x.x.x.x.x.x."], ["Mi-temps", "x.......x......."],
];
export const beatOf = (t: string): boolean[] => [...t].map((c) => c === "x");
export const NOTE_NAMES = ["do", "do#", "ré", "ré#", "mi", "fa", "fa#", "sol", "sol#", "la", "la#", "si"];
// the tail tuned to the root of the song, as near as it can to where the preset sounds best
export function tuneTo(note: number, pc: number | undefined): number {
  if (pc === undefined) return note;
  let d = (((pc - note) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return note + d;
}
export const shapeOf = (x: unknown): Shape | null => SHAPES.find((s) => s[0] === x)?.[0] ?? null;

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`kickMath: ${what}`); };
  must(KICKS.every((k) => KICK_IDS.every((id) => k.v[id] >= 0 && k.v[id] <= 1)), "presets are complete");
  must(BEATS.every(([, t]) => t.length === 16 && t[0] === "x"), "patterns are one bar and start on it");
  must(tuneTo(41, 5) === 41 && tuneTo(41, 9) === 45 && tuneTo(41, 0) === 36 && tuneTo(33, 8) === 32 && tuneTo(41, undefined) === 41, "tuning");
}
