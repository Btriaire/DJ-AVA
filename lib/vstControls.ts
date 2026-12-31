// Every setting of the 33 synthesizers: how far its knob goes, on which curve, how its value reads, and what it does, in French.
import type { Patch } from "./vstModels";
import type { WaveTableId } from "./vstPresets";

export type NumKey = { [K in keyof Patch]-?: Patch[K] extends number ? K : never }[keyof Patch];
export interface Control { min: number; max: number; curve?: "log" | "square"; step?: number; say: (v: number) => string; fr: string }

const pct = (v: number) => `${Math.round(v * 100)} %`;
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 9950 ? 0 : 1)} kHz` : `${Math.round(v)} Hz`);
const sec = (v: number) => (v < 0.9995 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`);
const signed = (unit: string, digits = 0) => (v: number) => `${v > 0.004 ? "+" : ""}${v.toFixed(digits)} ${unit}`;
const part = (fr: string): Control => ({ min: 0, max: 1, say: pct, fr });
const time = (min: number, max: number, fr: string): Control => ({ min, max, curve: "log", say: sec, fr });

export const CONTROLS: Partial<Record<NumKey, Control>> = {
  // what vibrates
  mix: part("Volume des deux oscillateurs ensemble"), morph: part("Dosage entre l'oscillateur A et l'oscillateur B"), morphY: part("Deuxième dimension du son"),
  octave: { min: -2, max: 2, step: 1, say: signed("oct"), fr: "Octave" }, tune: { min: -12, max: 12, curve: undefined, say: signed("demi-tons", 1), fr: "Accord, en demi-tons" },
  semi: { min: -12, max: 12, step: 1, say: signed("demi-tons"), fr: "Écart de l'oscillateur B, en demi-tons" }, unison: { min: 1, max: 7, step: 1, say: (v) => `${v} voix`, fr: "Nombre d'oscillateurs empilés" },
  detune: { min: 0, max: 45, say: (v) => `${Math.round(v)} cents`, fr: "Désaccord entre les oscillateurs : plus large, plus épais" }, drift: { min: 0, max: 14, say: (v) => `${v.toFixed(1)} cents`, fr: "Vieillissement : les oscillateurs flottent" },
  glide: { min: 0, max: 0.6, curve: "square", say: sec, fr: "Glissement d'une note à l'autre" }, subLevel: part("Oscillateur une octave plus bas"), noiseLevel: part("Souffle"), width: part("Largeur stéréo"),
  pwm: { min: 0.05, max: 0.95, say: pct, fr: "Largeur de l'onde carrée" }, pwmMod: { min: 0, max: 0.45, say: pct, fr: "Mouvement de la largeur de l'onde carrée" }, sync: part("Synchro : l'onde se déchire"), ring: part("Modulation en anneau : métallique"), xmod: part("L'enveloppe et B font trembler A"),
  scan: part("L'enveloppe parcourt la table d'ondes"), grain: part("Nuage de grains"), twin: part("Second synthé, une octave plus haut"), tine: part("Petit marteau du piano électrique"),
  mouth: { min: 0.8, max: 1.35, say: (v) => (v < 0.93 ? "homme grave" : v < 1.07 ? "homme" : v < 1.22 ? "femme" : "enfant"), fr: "Taille de la bouche : à gauche un homme grave, à droite un enfant" }, singers: { min: 1, max: 3, step: 1, say: (v) => ["une voix", "deux voix", "un groupe"][v - 1], fr: "Nombre de chanteurs par note" },
  vowel: { min: 0, max: 1, say: (v) => ["ou", "o", "a", "é", "i"][Math.round(v * 4)], fr: "Voyelle du chœur" }, breath: part("Souffle dans la voix"), tape: part("Usure de la bande : la hauteur flotte"),
  fmRatio: { min: 0.5, max: 7, say: (v) => `× ${v.toFixed(2)}`, fr: "Rapport de fréquence : entier, juste ; entre deux, métallique" }, fmIndex: { min: 0, max: 1000, curve: "square", say: (v) => String(Math.round(v)), fr: "Force de la modulation : plus fort, plus brillant" },
  fmDecay: time(0.04, 1.6, "Durée de la brillance de l'attaque"), percussion: part("Percussion à l'attaque"), damping: { min: 0.06, max: 0.9, say: pct, fr: "Étouffement de la corde" }, brightness: { min: 0.1, max: 1, say: pct, fr: "Brillance de l'attaque" },
  gtrPick: { min: 0, max: 2, step: 1, say: (v) => `micro ${v + 1}`, fr: "Micro de la guitare" }, gtrMute: part("La paume étouffe les cordes"), gtrHand: part("Où la main frappe : près du chevalet, sec ; vers le manche, rond"), gtrHard: part("Du doigt au médiator dur"),
  // the filter
  cutoff: { min: 40, max: 18000, curve: "log", say: hz, fr: "Ouverture du filtre : à gauche sombre, à droite brillant" }, resonance: { min: 0.5, max: 18, curve: "square", say: (v) => v.toFixed(1), fr: "Résonance : le filtre siffle" },
  envDepth: { min: 0, max: 12000, curve: "square", say: hz, fr: "L'enveloppe ouvre le filtre à chaque note" }, track: part("Le filtre suit le clavier"), hpf: { min: 0, max: 600, curve: "square", say: hz, fr: "Coupe les graves" }, drive: part("Saturation"), accent: { min: 0, max: 1.6, say: pct, fr: "Force des pas accentués" },
  // the envelopes
  attack: time(0.001, 4, "Attaque : le temps que met le son à arriver"), decay: time(0.02, 6, "Chute après l'attaque"), sustain: part("Niveau tenu"), release: time(0.02, 8, "Relâchement : le temps que met le son à s'éteindre"),
  aDecay: time(0.02, 6, "Volume : chute après l'attaque"), aSustain: part("Volume : niveau tenu"), fAttack: time(0.001, 4, "Filtre : attaque"), fDecay: time(0.02, 6, "Filtre : chute"), fSustain: part("Filtre : niveau tenu"),
  // the slow oscillator
  lfoRate: { min: 0.05, max: 20, curve: "log", say: (v) => `${v < 10 ? v.toFixed(2) : v.toFixed(0)} Hz`, fr: "Vitesse du balancement (LFO)" }, lfoDepth: part("Force du balancement (LFO)"), toCut: part("Le LFO ouvre et ferme le filtre"), toPitch: part("Le LFO fait vibrer la hauteur"), toAmp: part("Trémolo : le LFO fait battre le volume"),
  toPan: part("Le LFO promène le son de gauche à droite"), toMorph: part("Le LFO fait bouger la forme d'onde"),
  // the room
  chorus: part("Chorus : élargit et double le son"), delay: part("Écho calé sur le tempo"), echoBeats: { min: 0.25, max: 1.5, step: 0.25, say: (v) => ({ 0.25: "1/16", 0.5: "1/8", 0.75: "3/16", 1: "1/4", 1.25: "5/16", 1.5: "3/8" })[v] ?? `${v} t.`, fr: "Durée de l'écho" }, reverb: part("Réverbération"),
  sidechain: part("Pompage : le son s'efface à chaque grosse caisse"), volume: { min: 0, max: 1.2, say: pct, fr: "Volume" }, comp: part("Graves gardés quand le filtre siffle"), swing: { min: 0, max: 0.6, say: pct, fr: "Swing des pas" },
  eqLow: { min: -12, max: 12, say: signed("dB"), fr: "Graves" }, eqMid: { min: -12, max: 12, say: signed("dB"), fr: "Médiums" }, eqHigh: { min: -12, max: 12, say: signed("dB"), fr: "Aigus" },
};

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const FX8: [NumKey, string][] = [["chorus", "Chorus"], ["delay", "Écho"], ["reverb", "Réverb"]], ENDS: [NumKey, string][] = [["attack", "Attaque"], ["release", "Relâche"]];
const SYNTH: [NumKey, string][] = [["cutoff", "Ouverture"], ["resonance", "Résonance"], ["envDepth", "Enveloppe"], ...ENDS, ...FX8];
const VOICE: [NumKey, string][] = [["vowel", "Voyelle"], ["mouth", "Bouche"], ["breath", "Souffle"], ...ENDS, ...FX8];
const GUITAR: [NumKey, string][] = [["gtrPick", "Micro"], ["gtrMute", "Paume"], ["gtrHand", "Main"], ["drive", "Saturation"], ["cutoff", "Ouverture"], ...FX8];
// the eight knobs one really turns: those of the short front, and of the MIDI keyboard
export const knobsOf = (p: Patch, sampled: boolean): [NumKey, string][] => (sampled ? SYNTH : p.gtr ? GUITAR : p.src === "choir" ? VOICE : SYNTH);
export const controlOf = (k: NumKey): Control => CONTROLS[k] ?? part(String(k));
// what the knob shows: an envelope left to follow another one shows where it really is
export function shown(p: Patch, k: NumKey): number {
  const v = p[k]; if (v >= 0 || !/^[af](Attack|Decay|Sustain)$/.test(k)) return v;
  return k === "fAttack" ? Math.min(0.4, p.attack) : k === "fSustain" ? p.sustain * 0.45 : k === "aSustain" ? p.sustain : p.decay;
}
export function toNorm(k: NumKey, v: number): number {
  const c = controlOf(k), x = clamp(v, c.min, c.max); if (c.curve === "log") return Math.log(x / c.min) / Math.log(c.max / c.min);
  const n = (x - c.min) / (c.max - c.min); return c.curve === "square" ? Math.sqrt(n) : n;
}
export function fromNorm(k: NumKey, n: number): number {
  const c = controlOf(k), x = clamp(n, 0, 1), v = c.curve === "log" ? c.min * (c.max / c.min) ** x : c.min + (c.max - c.min) * (c.curve === "square" ? x * x : x);
  return c.step ? Math.round(v / c.step) * c.step : v;
}

export const WAVE_NAME: Record<WaveTableId, string> = { saw: "Dent de scie", supersaw: "Scies empilées", square: "Carrée", triangle: "Triangle", bell: "Cloche", formant: "Voix", organ: "Orgue", metallic: "Métal" };
// Two waves are mixed. A panel with a switch per wave lights the ones that sound; a third one lit takes the place of the older.
type Two = Pick<Patch, "wave" | "waveB" | "morph">;
export const wavesOn = (p: Two): WaveTableId[] => [...new Set([...(p.morph < 0.98 ? [p.wave] : []), ...(p.morph > 0.02 ? [p.waveB] : [])])];
export function toggleWave(p: Two, w: WaveTableId): Two {
  const on = wavesOn(p), next = on.includes(w) ? on.filter((x) => x !== w) : [...on, w].slice(-2); if (!next.length) return { wave: w, waveB: w, morph: 0 }; // one wave at least
  return next.length === 1 ? { wave: next[0], waveB: next[0], morph: 0 } : { wave: next[0], waveB: next[1], morph: p.morph > 0.02 && p.morph < 0.98 ? p.morph : 0.5 };
}

// a value typed on a knob: « 1,2k », « 250 ms », « -3 ». Without a unit, the one the knob shows now
export function typedValue(text: string, shows: string): number | null {
  const m = /^\s*([+\-−]?\s*\d*(?:[.,]\d+)?)\s*(%|k(?:hz)?|hz|ms|s)?/i.exec(text), x = m ? parseFloat(m[1].replace(/\s/g, "").replace("−", "-").replace(",", ".")) : NaN; if (!m || !Number.isFinite(x)) return null;
  const unit = (m[2] ?? /(%|khz|ms)/i.exec(shows)?.[1] ?? "").toLowerCase();
  if (!m[2] && unit === "khz" && x >= 25) return x; // « 880 » while it shows 18 kHz: hertz
  return x * (unit === "%" ? 0.01 : unit[0] === "k" ? 1000 : unit === "ms" ? 0.001 : 1);
}

export function selfTest(): void {
  for (const [t, now, want] of [["1,2k", "300 Hz", 1200], ["880", "18 kHz", 880], ["2.5", "18 kHz", 2500], ["250", "120 ms", 0.25], ["2 s", "120 ms", 2], ["-3", "+1.0 dB", -3], ["40", "20 %", 0.4], ["440 Hz", "1.2 kHz", 440], ["abc", "1", null]] as const) { const got = typedValue(t, now); if (got === null ? want !== null : want === null || Math.abs(got - want) > 1e-9) throw new Error(`vstControls: typed ${t}`); }
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`vstControls: ${m}`); };
  for (const k of Object.keys(CONTROLS) as NumKey[]) {
    const c = controlOf(k); ok(c.max > c.min && !!c.fr && !!c.say(c.min), k);
    for (const n of [0, 0.25, 0.5, 1]) { const v = fromNorm(k, n); ok(v >= c.min - 1e-9 && v <= c.max + 1e-9 && (c.step ? true : Math.abs(toNorm(k, v) - n) < 1e-6), `${k}: there and back ${n} -> ${v} -> ${toNorm(k, v)}`); }
    ok(toNorm(k, -1e9) === 0 && Math.abs(toNorm(k, 1e9) - 1) < 1e-9 && fromNorm(k, -3) === fromNorm(k, 0) && fromNorm(k, 7) === fromNorm(k, 1), `${k}: beyond its ends`);
  }
  const saw: Two = { wave: "saw", waveB: "square", morph: 0 }, both = toggleWave(saw, "square"); ok(wavesOn(saw).join() === "saw" && wavesOn(both).join() === "saw,square", "a second wave joins the first");
  ok(wavesOn(toggleWave(both, "saw")).join() === "square" && wavesOn(toggleWave(both, "triangle")).join() === "square,triangle" && wavesOn(toggleWave(saw, "saw")).join() === "saw", "off, a third one, never silent");
}
