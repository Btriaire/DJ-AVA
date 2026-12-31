// A guitar of lib/audio/guitarModel.ts as the notes a synthesizer plays: made once, kept while it is used.
import type { Patch } from "../vstModels";
import { GUITARS, guitarTakes, type GuitarSpec } from "./guitarModel";
import { realSound } from "./realSounds";
import type { Sound, Zone } from "./vstCuts";

export const guitarOf = (p: Pick<Patch, "gtr">): GuitarSpec => GUITARS.find((g) => g.id === p.gtr) ?? GUITARS[0];
const LEVEL = 8; // decibels: measured, a recording is then as loud as the oscillators it replaces
// a real recording takes the place of the oscillators, loops included; without the disk they play
export const asReal = (p: Patch, s: Sound | null): Patch => (p.real ? { ...p, sampleOn: s ? 1 : 0, loop: !!s?.loop, trim: s ? LEVEL : p.trim } : s && s === realSound(p) ? { ...p, trim: p.trim + LEVEL } : p);
const kept = new Map<string, Sound>(), near = (x: number, step: number) => Math.round(x / step) * step;
export function guitarSound(p: Pick<Patch, "real" | "gtr" | "gtrAmp" | "gtrPick" | "gtrMute" | "gtrHand" | "gtrHard">): Sound | null {
  const real = realSound(p); if (real) return real;
  if (!p.gtr) return null; const g = guitarOf(p), o = { pickup: Math.min(g.pickups.length - 1, Math.round(p.gtrPick)), pick: near(0.05 + 0.25 * p.gtrHand, 0.025), mute: near(p.gtrMute, 0.1), hard: near(p.gtrHard, 0.1), amp: p.gtrAmp };
  const key = `${g.id}|${Object.values(o).join("|")}`, had = kept.get(key); if (had) { kept.delete(key); kept.set(key, had); return had; }
  const [first, ...rest] = guitarTakes(g, o).map((t): Zone => ({ ...t, rate: 32000, hold: null })), s: Sound = { ...first, more: rest, name: `${g.maker} ${g.name}`, loop: false };
  kept.set(key, s); if (kept.size > 4) kept.delete(kept.keys().next().value!); return s; // ponytail: about 80 ms on the page's thread when a knob stops, a worker if it is ever felt
}
