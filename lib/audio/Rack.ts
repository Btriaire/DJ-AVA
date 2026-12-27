// Per-deck serial DSP rack. A reorderable chain of insert modules — each with a
// power (bypass) switch, a dry/wet mix, and its own parameters — plus 4 assignable
// macro knobs and save/recall presets. Sits as one insert in the deck's signal
// path. The channel strip (EQ, filter, crowd, auto-tune) stays separate; this is
// the studio effects rack.
//
// Creative effects (shimmer, glitch, wavefold, ringmod, gate, auto-wah, resonator,
// robot) are built on Tone.js nodes, bridged into the native graph through plain
// `fxIn`/`fxOut` GainNodes (`Tone.connect`). The classic utilities (comp, drive,
// crush, delay, reverb, limiter) stay hand-written. Two effects (voyelle formant,
// voice isolator) are native mid-side / formant filters with no Tone equivalent.

import { onModuleGate } from "./moduleGate";
import * as Tone from "tone";
import { buildEq, eqQ, type EqBuilt } from "./eqModule";

export type RackModuleId =
  | "isolator"
  | "eq"
  | "autotune"
  | "comp"
  | "drive"
  | "wavefold"
  | "crush"
  | "ringmod"
  | "voyelle"
  | "autowah"
  | "resonator"
  | "gate"
  | "glitch"
  | "shimmer"
  | "delay"
  | "reverb"
  | "loudness"
  | "surround"
  | "exciter"
  | "transient"
  | "multiband"
  | "xymatrix"
  | "phaser";

export interface RackParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  def: number;
  fmt?: (v: number) => string;
  choices?: readonly string[]; // whole values shown as buttons instead of a knob
}

export interface RackModuleDef {
  id: RackModuleId;
  label: string;
  title: string;
  params: RackParamDef[];
  flags?: { key: string; label: string }[]; // boolean toggles (e.g. delay ping-pong)
  sync?: { key: string; kind: "time" | "rate" }; // the param that follows the "div" (musical time) param
}

// musical times for the synced modules, in beats (0 = free, the knob rules)
export const RACK_DIVS: { label: string; beats: number }[] = [
  { label: "Libre", beats: 0 }, { label: "1/16", beats: 0.25 }, { label: "1/8", beats: 0.5 }, { label: "1/8 pointé", beats: 0.75 },
  { label: "1/4", beats: 1 }, { label: "1/2", beats: 2 }, { label: "1 mesure", beats: 4 }, { label: "2 mesures", beats: 8 },
];
const divParam = (def: number): RackParamDef => ({ key: "div", label: "Temps", min: 0, max: RACK_DIVS.length - 1, def, fmt: (v) => RACK_DIVS[Math.round(v)]?.label ?? "" });
// the value a synced param takes at this tempo, clamped to its range (null = free)
export function divValue(def: RackModuleDef, div: number, bpm: number): number | null {
  const beats = RACK_DIVS[Math.round(div)]?.beats ?? 0;
  const p = def.sync && def.params.find((q) => q.key === def.sync!.key);
  if (!beats || !p || !(bpm > 0)) return null;
  const sec = (beats * 60) / bpm;
  const v = def.sync!.kind === "time" ? sec : 1 / sec;
  return Math.min(p.max, Math.max(p.min, v));
}

// dosage an effect takes when it is switched on at 0 %: switching on is always heard
export const START_MIX: Record<string, number> = {
  isolator: 1, autotune: 1, comp: 1, drive: 0.6, wavefold: 0.5, crush: 0.6, ringmod: 0.5, voyelle: 0.8, autowah: 0.8,
  resonator: 0.5, gate: 1, glitch: 0.6, shimmer: 0.35, delay: 0.3, reverb: 0.35, loudness: 1, surround: 1, exciter: 0.5,
  transient: 1, multiband: 1, xymatrix: 1, phaser: 0.7,
};

const hz = (v: number) => `${v.toFixed(2)} Hz`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const ms = (v: number) => `${Math.round(v * 1000)} ms`;
const hzr = (v: number) => `${Math.round(v)} Hz`;
const dbr = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)} dB`;
// VOYELLE: vowel sets as [F1, F2, F3] formant frequencies (adult voice, Hz)
export const VOWEL_SETS: { name: string; vowels: { label: string; f: [number, number, number] }[] }[] = [
  { name: "Classique", vowels: [
    { label: "A", f: [800, 1150, 2800] }, { label: "E", f: [400, 1600, 2700] }, { label: "I", f: [350, 1700, 2700] },
    { label: "O", f: [450, 800, 2830] }, { label: "U", f: [325, 700, 2530] },
  ] },
  { name: "Français", vowels: [
    { label: "A", f: [750, 1300, 2500] }, { label: "È", f: [550, 1750, 2500] }, { label: "É", f: [400, 2000, 2550] },
    { label: "I", f: [280, 2250, 2900] }, { label: "U", f: [280, 1750, 2150] }, { label: "Eu", f: [380, 1500, 2300] },
    { label: "Œu", f: [550, 1450, 2450] }, { label: "O", f: [400, 750, 2400] }, { label: "Ou", f: [300, 750, 2300] },
    { label: "An", f: [650, 1050, 2500] },
  ] },
  { name: "Chœur", vowels: [
    { label: "Ou", f: [350, 800, 2700] }, { label: "Oh", f: [450, 850, 2600] }, { label: "Ah", f: [850, 1250, 2800] },
    { label: "Eh", f: [550, 1900, 2700] }, { label: "II", f: [300, 2300, 3100] },
  ] },
  { name: "Talk-box", vowels: [
    { label: "Ou", f: [300, 750, 2300] }, { label: "Wa", f: [650, 1000, 2500] }, { label: "A", f: [850, 1250, 2700] },
    { label: "Ya", f: [600, 1900, 2700] }, { label: "I", f: [300, 2250, 3000] },
  ] },
  { name: "Nasales", vowels: [
    { label: "M", f: [250, 1100, 2500] }, { label: "N", f: [250, 1700, 2600] }, { label: "Ng", f: [250, 1400, 2400] },
    { label: "An", f: [650, 1050, 2500] }, { label: "On", f: [450, 800, 2500] },
  ] },
];
const vowelSet = (v: number) => VOWEL_SETS[Math.max(0, Math.min(VOWEL_SETS.length - 1, Math.round(v)))];
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const choice = (key: string, label: string, choices: readonly string[], def: number): RackParamDef => ({ key, label, min: 0, max: choices.length - 1, def, choices, fmt: (v) => choices[Math.max(0, Math.min(choices.length - 1, Math.round(v)))] });
// a frequency with the note it sings: 220 Hz = A3
const noteOf = (f: number) => { const m = Math.round(69 + 12 * Math.log2(f / 440)); return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1} · ${Math.round(f)} Hz`; };
const around = (zero: number) => (v: number) => { const x = Math.round(((v - zero) / (v > zero ? 1 - zero : zero)) * 100); return `${x > 0 ? "+" : ""}${x}%`; };
// the shapes of DRIVE (see DRIVE_SHAPES)
export const DRIVE_TYPES = ["Bande", "Lampe", "Transistor", "Fuzz"];
// GATE patterns: x = open, . = shut, one character per step of TEMPS
export const GATE_PATTERNS: { name: string; steps: string }[] = [
  { name: "Droit", steps: "x" }, { name: "Trance", steps: "x.xxx.xxx.xx.xx." }, { name: "3-3-2", steps: "x..x..x." },
  { name: "Galop", steps: "x.xx" }, { name: "Contretemps", steps: "..x." }, { name: "Breakbeat", steps: "x..x.xx.x.x..xx." },
];
// pitch-class sets for the auto-tune module (chromatic / major / minor)
const AUTOTUNE_SCALES: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
];

// XY Matrix: each axis can independently drive one of these targets — pick
// what X and Y do from the pad itself, like an assignable macro controller.
export const XY_TARGETS = ["Filtre", "Résonance", "Mix", "Echo", "Bitcrush", "Stutter"] as const;
const xyTargetLabel = (v: number) => XY_TARGETS[Math.max(0, Math.min(XY_TARGETS.length - 1, Math.round(v)))];

// XY Matrix: when an axis is assigned "Filtre", pick which kind it sweeps —
// each axis has its own filter node, so X and Y can run two different filter
// types at once (e.g. X = low-pass, Y = high-pass, like a DJ isolator pad).
export const XY_FILTER_TYPES = ["Passe-bas", "Passe-haut", "Passe-bande", "Coupe-bande"] as const;
const XY_FILTER_BIQUAD: BiquadFilterType[] = ["lowpass", "highpass", "bandpass", "notch"];
const xyFilterTypeLabel = (v: number) =>
  XY_FILTER_TYPES[Math.max(0, Math.min(XY_FILTER_TYPES.length - 1, Math.round(v)))];

// 15-band 2/3-octave graphic EQ — ISO standard centre frequencies, one gain fader each.
// Shared by the engine and the panel (fader labels + response curve).
export const EQ_FREQS = [25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000];
const eqLabel = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${f}`);

// UI-facing definitions: drive the rack panel. Engine reads `def` for defaults.
export const RACK_MODULES: RackModuleDef[] = [
  // EQ is pinned first in the chain and rendered as an always-visible panel
  // above the DSP pedalboard (not a reorderable/collapsible card).
  {
    id: "eq",
    label: "EQ",
    title: "Égaliseur graphique 15 bandes — une courbe interactive, la réponse réelle du filtre et un spectre avant/après",
    params: [
      ...EQ_FREQS.map((f, i) => ({
        key: `g${i}`,
        label: eqLabel(f),
        min: -18,
        max: 18,
        def: 0,
        fmt: dbr,
      })),
      {
        key: "q",
        label: "Largeur",
        min: 0,
        max: 1,
        def: 0.62,
        fmt: (v) => `${((2 / Math.LN2) * Math.asinh(1 / (2 * eqQ(v)))).toFixed(2)} oct`,
      },
    ],
    flags: [{ key: "auto", label: "Auto gain" }],
  },
  {
    id: "isolator",
    label: "Iso voix",
    title: "Isolateur de voix — garde le centre · Karaoke retire la voix, Graves y garde le kick et la basse",
    params: [
      { key: "focus", label: "Focus", min: 0, max: 1, def: 0.7, fmt: pct },
      { key: "bass", label: "Graves", min: 0, max: 1, def: 0.8, fmt: pct },
    ],
    flags: [{ key: "karaoke", label: "Karaoke" }],
  },
  {
    id: "autotune",
    label: "Auto-tune",
    title: "Auto-Tune — correction de hauteur monophonique (brille sur une voix seule · solo le stem Voix)",
    params: [
      { key: "amount", label: "Dose", min: 0, max: 1, def: 1, fmt: pct },
      { key: "retune", label: "Glisse", min: 0, max: 1, def: 0.2, fmt: pct },
      choice("key", "Tonalité", NOTE_NAMES, 0),
      choice("scale", "Gamme", ["Toutes les notes", "Majeur", "Mineur"], 0),
    ],
  },
  {
    id: "comp",
    label: "Comp",
    title: "Compresseur — colle et donne du punch",
    params: [
      { key: "thresh", label: "Seuil", min: -60, max: 0, def: -24, fmt: dbr },
      { key: "ratio", label: "Ratio", min: 1, max: 20, def: 4, fmt: (v) => `${v.toFixed(1)}:1` },
      { key: "gain", label: "Gain", min: 0, max: 24, def: 0, fmt: (v) => `+${Math.round(v)} dB` },
      { key: "attack", label: "Attaque", min: 0.0005, max: 0.08, def: 0.004, fmt: (v) => `${(v * 1000).toFixed(1)} ms` },
      { key: "release", label: "Retour", min: 0.03, max: 0.8, def: 0.18, fmt: ms },
      { key: "keep", label: "Kick libre", min: 0, max: 1, def: 0.25, fmt: pct },
    ],
  },
  {
    id: "drive",
    label: "Drive",
    title: "Saturation analogique — chaleur et grain",
    params: [
      choice("type", "Type", DRIVE_TYPES, 0),
      { key: "drive", label: "Drive", min: 0, max: 1, def: 0.4, fmt: pct },
      { key: "tone", label: "Tone", min: 0, max: 1, def: 0.6, fmt: pct },
    ],
  },
  {
    id: "wavefold",
    label: "Wavefold",
    title: "Repli d'onde (Tchebychev) — harmoniques riches et métalliques",
    params: [
      { key: "fold", label: "Pli", min: 0, max: 1, def: 0.4, fmt: pct },
      { key: "sym", label: "Asymétrie", min: 0, max: 1, def: 0, fmt: pct },
      { key: "tone", label: "Tone", min: 0, max: 1, def: 0.6, fmt: pct },
    ],
  },
  {
    id: "crush",
    label: "Crush · Robot",
    title: "Bitcrusher et voix robot : son lo-fi qui grésille, ou voix de robot quand Robot monte",
    params: [
      { key: "bits", label: "Grain", min: 1, max: 8, def: 4, fmt: (v) => `${Math.round(v)} bit` },
      { key: "down", label: "Lo-fi", min: 1, max: 32, def: 6, fmt: (v) => `${Math.round(48 / v)} kHz` },
      { key: "robot", label: "Robot", min: 0, max: 1, def: 0, fmt: pct },
      { key: "shift", label: "Décalage", min: -500, max: 500, def: 0, fmt: hzr },
      { key: "tone", label: "Médium", min: 200, max: 4000, def: 1200, fmt: hzr },
      { key: "buzz", label: "Timbre", min: 25, max: 200, def: 70, fmt: hzr },
    ],
  },
  {
    id: "ringmod",
    label: "Ringmod",
    title: "Décalage de fréquence — métallique / cloche / alien",
    params: [
      choice("mode", "Mode", ["Décalage", "Anneau"], 0),
      { key: "freq", label: "Fréq", min: -1000, max: 1000, def: 200, fmt: hzr },
      { key: "depth", label: "Dosage", min: 0, max: 1, def: 1, fmt: pct },
    ],
  },
  {
    id: "voyelle",
    label: "Voyelle",
    title: "Filtre de formant — fait « parler » le son : jeux de voyelles (classique, français, chœur, talk-box, nasales), taille de voix, balayage auto",
    params: [
      choice("set", "Jeu", VOWEL_SETS.map((v) => v.name), 0),
      { key: "morph", label: "Voyelle", min: 0, max: 1, def: 0.3, fmt: (v) => `${Math.round(v * 100)}%` },
      { key: "size", label: "Voix", min: 0.7, max: 1.4, def: 1, fmt: (v) => (v < 0.9 ? "grave" : v > 1.12 ? "aiguë" : "normale") },
      { key: "auto", label: "Auto", min: 0, max: 6, def: 0, fmt: (v) => (v < 0.05 ? "off" : `${v.toFixed(1)} Hz`) },
      { key: "reso", label: "Réso", min: 1, max: 20, def: 8, fmt: (v) => v.toFixed(0) },
      { key: "air", label: "Consonnes", min: 0, max: 1, def: 0.3, fmt: pct },
      divParam(0),
    ],
    sync: { key: "auto", kind: "rate" },
  },
  {
    id: "autowah",
    label: "Auto-wah",
    title: "Auto-wah — filtre qui suit le volume du son",
    params: [
      { key: "base", label: "Base", min: 50, max: 600, def: 120, fmt: hzr },
      { key: "sens", label: "Sensib.", min: -40, max: 0, def: -20, fmt: dbr },
      { key: "q", label: "Réso", min: 0.5, max: 10, def: 4, fmt: (v) => v.toFixed(1) },
      { key: "oct", label: "Ouverture", min: 1, max: 7, def: 5, fmt: (v) => `${v.toFixed(1)} oct` },
    ],
  },
  {
    id: "resonator",
    label: "Réso · Peigne",
    title: "Résonateur et filtre à peigne : le son chante sur une note, ou balaie comme un jet quand Mouvement monte",
    params: [
      choice("chord", "Accord", ["Note", "Quinte", "Majeur", "Mineur", "Octave"], 0),
      { key: "tune", label: "Note", min: 50, max: 1000, def: 220, fmt: noteOf },
      { key: "reso", label: "Réso", min: 0, max: 0.95, def: 0.8, fmt: pct },
      { key: "damp", label: "Douceur", min: 0, max: 1, def: 0.2, fmt: pct },
      { key: "move", label: "Mouvement", min: 0, max: 1, def: 0, fmt: pct },
      { key: "rate", label: "Vitesse", min: 0.05, max: 8, def: 0.5, fmt: hz },
      divParam(0),
    ],
    sync: { key: "rate", kind: "rate" },
  },
  {
    id: "gate",
    label: "Gate",
    title: "Trance gate — hachage rythmique on/off, synchronisable au BPM",
    params: [
      choice("pattern", "Motif", GATE_PATTERNS.map((p) => p.name), 0),
      { key: "rate", label: "Vitesse", min: 0.5, max: 16, def: 8, fmt: hz },
      { key: "depth", label: "Profond.", min: 0, max: 1, def: 1, fmt: pct },
      { key: "width", label: "Longueur", min: 0.1, max: 1, def: 0.5, fmt: pct },
      { key: "smooth", label: "Douceur", min: 0, max: 1, def: 0.05, fmt: pct },
      divParam(1),
    ],
    sync: { key: "rate", kind: "rate" },
  },
  {
    id: "glitch",
    label: "Glitch",
    title: "Stutter / bégaiement — Repeat fige un morceau de son en boucle · Hasard le fait tout seul de temps en temps",
    params: [
      { key: "time", label: "Temps", min: 0.02, max: 0.5, def: 0.12, fmt: ms },
      { key: "fb", label: "Retour", min: 0, max: 0.95, def: 0.4, fmt: pct },
      { key: "chance", label: "Hasard", min: 0, max: 1, def: 0, fmt: pct },
      divParam(1),
    ],
    flags: [{ key: "repeat", label: "Repeat" }, { key: "reverse", label: "À l'envers" }],
    sync: { key: "time", kind: "time" },
  },
  {
    id: "shimmer",
    label: "Shimmer",
    title: "Octave shimmer — nappe éthérée à l'octave supérieure",
    params: [
      { key: "decay", label: "Taille", min: 1, max: 8, def: 4, fmt: (v) => `${v.toFixed(1)} s` },
      { key: "shimmer", label: "Shimmer", min: 0, max: 0.9, def: 0.5, fmt: pct },
      { key: "tone", label: "Brillance", min: 0, max: 1, def: 0.7, fmt: pct },
    ],
  },
  {
    id: "delay",
    label: "Delay",
    title: "Delay / ping-pong — écho synchronisable",
    params: [
      { key: "time", label: "Temps", min: 0.02, max: 1.2, def: 0.38, fmt: ms },
      { key: "fb", label: "Retour", min: 0, max: 0.95, def: 0.55, fmt: pct },
      { key: "tone", label: "Brillance", min: 0, max: 1, def: 0.75, fmt: pct },
      { key: "low", label: "Coupe-bas", min: 20, max: 800, def: 120, fmt: hzr },
      { key: "duck", label: "S'efface", min: 0, max: 1, def: 0, fmt: pct },
      divParam(3),
    ],
    flags: [{ key: "pingpong", label: "Ping" }],
    sync: { key: "time", kind: "time" },
  },
  {
    id: "reverb",
    label: "Reverb",
    title: "Reverb à convolution — espace et profondeur",
    params: [
      { key: "decay", label: "Taille", min: 0.3, max: 6, def: 3, fmt: (v) => `${v.toFixed(1)} s` },
      { key: "pre", label: "Recul", min: 0, max: 0.15, def: 0.015, fmt: ms },
      { key: "tone", label: "Brillance", min: 0, max: 1, def: 0.6, fmt: pct },
      { key: "low", label: "Coupe-bas", min: 20, max: 800, def: 150, fmt: hzr },
      { key: "duck", label: "S'efface", min: 0, max: 1, def: 0, fmt: pct },
    ],
  },
  {
    id: "loudness",
    label: "Loudness · Limiteur",
    title: "Plus fort et plus dense sans saturer ; Cible à 0 = simple limiteur de sécurité",
    params: [
      { key: "target", label: "Cible", min: 0, max: 1, def: 0.5, fmt: (v) => (v < 0.02 ? "limiteur" : `${Math.round(-14 + v * 8)} LUFS`) },
      { key: "punch", label: "Punch", min: 0, max: 1, def: 0.5, fmt: pct },
      { key: "ceil", label: "Plafond", min: -12, max: 0, def: -1, fmt: (v) => `${v.toFixed(1)} dB` },
    ],
  },
  {
    id: "surround",
    label: "Surround",
    title: "Élargisseur stéréo M/S — de mono à super-large",
    params: [
      { key: "width", label: "Largeur", min: 0, max: 2, def: 1.5, fmt: (v) => `${Math.round(v * 100)}%` },
      { key: "depth", label: "Recul centre", min: 0, max: 1, def: 0, fmt: pct },
      { key: "space", label: "Espace", min: 0, max: 1, def: 0.2, fmt: pct },
      { key: "bass", label: "Graves centrés", min: 0, max: 300, def: 120, fmt: (v) => (v < 25 ? "off" : `< ${Math.round(v)} Hz`) },
    ],
  },
  {
    id: "exciter",
    label: "Exciter",
    title: "Excitatrice harmonique — enrichit les hautes fréquences par saturation douce",
    params: [
      { key: "harm", label: "Harm.", min: 0, max: 1, def: 0.5, fmt: pct },
      { key: "freq", label: "Fréq", min: 2000, max: 12000, def: 4000, fmt: hzr },
      { key: "bass", label: "Basses", min: 0, max: 1, def: 0, fmt: pct },
    ],
  },
  {
    id: "transient",
    label: "Transient",
    title: "Modeleur de transitoires — renforce l'attaque et façonne le sustain",
    params: [
      { key: "attack", label: "Attaque", min: 0, max: 1, def: 0.5, fmt: around(0.25) },
      { key: "sustain", label: "Sustain", min: 0, max: 1, def: 0.3, fmt: around(0.5) },
    ],
  },
  {
    id: "multiband",
    label: "Multi-band",
    title: "Compresseur 3 bandes — grave · médium · aigu indépendants",
    params: [
      { key: "lo", label: "Grave", min: 0, max: 1, def: 0.4, fmt: pct },
      { key: "mid", label: "Médium", min: 0, max: 1, def: 0.3, fmt: pct },
      { key: "hi", label: "Aigu", min: 0, max: 1, def: 0.5, fmt: pct },
      { key: "gLo", label: "Niv. grave", min: -12, max: 12, def: 0, fmt: dbr },
      { key: "gMid", label: "Niv. médium", min: -12, max: 12, def: 0, fmt: dbr },
      { key: "gHi", label: "Niv. aigu", min: -12, max: 12, def: 0, fmt: dbr },
    ],
  },
  {
    id: "xymatrix",
    label: "XY matrix",
    title: "Pad tactile 2D géant — assigne librement quel effet chaque axe contrôle",
    params: [
      { key: "x", label: "X", min: 0, max: 1, def: 0.5, fmt: pct },
      { key: "y", label: "Y", min: 0, max: 1, def: 0.8, fmt: pct },
      { key: "xTarget", label: "Effet X", min: 0, max: XY_TARGETS.length - 1, def: 0, fmt: xyTargetLabel },
      { key: "yTarget", label: "Effet Y", min: 0, max: XY_TARGETS.length - 1, def: 2, fmt: xyTargetLabel },
      { key: "xFilterType", label: "Filtre X", min: 0, max: XY_FILTER_TYPES.length - 1, def: 0, fmt: xyFilterTypeLabel },
      { key: "yFilterType", label: "Filtre Y", min: 0, max: XY_FILTER_TYPES.length - 1, def: 1, fmt: xyFilterTypeLabel },
    ],
  },
  {
    id: "phaser",
    label: "Phaser",
    title: "Phaser : le son tourne et se creuse en vagues, calé sur le tempo",
    params: [
      choice("stages", "Creux", ["2", "3", "5"], 1),
      { key: "rate", label: "Vitesse", min: 0.1, max: 8, def: 0.5, fmt: (v) => `${v.toFixed(2)} Hz` },
      { key: "depth", label: "Profondeur", min: 0, max: 1, def: 0.6, fmt: pct },
      { key: "fb", label: "Retour", min: 0, max: 0.9, def: 0.5, fmt: pct },
      { key: "width", label: "Stéréo", min: 0, max: 1, def: 0.5, fmt: pct },
      divParam(6),
    ],
    sync: { key: "rate", kind: "rate" },
  },
];

export const RACK_DEF = new Map(RACK_MODULES.map((m) => [m.id, m]));
const DEFAULT_ORDER: RackModuleId[] = RACK_MODULES.map((m) => m.id);

// one assignable macro: a knob value (0..1) mapped onto a set of module params
export interface MacroTarget {
  id: RackModuleId;
  key: string;
}
// one editable EQ curve: the deck EQ (curve -1) or the EQ of one stem (curve i)
export interface EqView {
  getGain(i: number): number;
  setGain(i: number, db: number): void;
  getQ(): number;
  isOn(): boolean;
  response(freqs: Float32Array, out: Float32Array): void;
  readonly spectrumBins: number;
  spectrum(which: "pre" | "post", arr: Uint8Array<ArrayBuffer>): void;
}

export interface RackPreset {
  stemEq?: (number[] | null)[]; // per-stem EQ band gains
  order: RackModuleId[];
  modules: Record<string, { on: boolean; mix: number; params: Record<string, number>; flags?: Record<string, boolean>; target?: number }>;
  macros: { value: number; targets: MacroTarget[] }[];
}

// internal: the live nodes + a param/flag applier for one module type
interface BuiltModule {
  fxIn: AudioNode;
  fxOut: AudioNode;
  onParam: (key: string, v: number) => void;
  onFlag?: (key: string, on: boolean) => void;
  eq?: EqBuilt;
  settle?: number; // seconds before the effect sounds (its delay lines are empty): the fade waits, else the late start clicks
  latency?: number; // seconds the effect lags the direct sound: the direct sound waits for it while the module is on
  beat?: (beat: number | null, bpm: number) => void; // position on the beat grid
  meter?: () => RackMeter | null;
  live?: (on: boolean) => void;
}
// what a dynamics module is doing right now: gain change per band in dB, and for LOUDNESS the lift and the loudness it reaches
export interface RackMeter { gr: number[]; up?: number; lufs?: number }

// effects that keep the wave in step with the direct sound: a plain crossfade holds the level (the equal-power one adds 3 dB halfway)
const IN_STEP = new Set<RackModuleId>(["isolator", "autotune", "comp", "drive", "wavefold", "crush", "gate", "loudness", "surround", "exciter", "transient", "multiband", "xymatrix", "phaser"]);

class RackSlot {
  readonly id: RackModuleId;
  readonly input: GainNode;
  readonly output: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private built: BuiltModule | null = null;
  private late: GainNode | null = null; // the direct sound, held back by the latency of the effect
  private ctx: AudioContext;
  on = false;
  // every module starts at 0% intensity — the "INT" fader must be raised by
  // hand before an enabled effect is audible, no exceptions. (EQ is the one
  // module that overrides this to 1 in the constructor below: its bands
  // default to flat/0dB, so 0% mix would make raising a band do nothing.)
  mix = 0;
  target = -1; // stem index this effect is aimed at (-1 = the whole deck)
  params: Record<string, number> = {};
  flags: Record<string, boolean> = {};
  // Web Audio is a *pull* graph: while the wet branch reaches the output, the
  // effect (often a heavy convolver reverb / pitch-shifter / Tone.js node) is
  // rendered every quantum even when fully bypassed. We keep the wet branch
  // disconnected whenever the slot is off, so an idle module costs zero CPU,
  // and reconnect it just before fading back in. With ~15 modules × 2 decks
  // this is the single biggest CPU saving in the app.
  private wetLive = false;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: AudioContext, id: RackModuleId) {
    this.id = id;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0; // a gain is born at 1: the first switch-on let a full-level click through
    this.ctx = ctx;

    this.input.connect(this.dry);
    this.dry.connect(this.output);
    // NB: wet -> output is wired lazily (setWetLive) — the slot starts off, so
    // the effect stays idle and unpulled until it is first enabled.

    // the graphic EQ behaves like real hardware — always inline in the signal
    // path at full intensity, not an optional bypassable FX pedal. Flat bands
    // (0 dB, the default) are already transparent, so this doesn't add any
    // sound — it just means moving a band fader is audible immediately,
    // instead of being silently masked by a 0% INT mix.
    const def = RACK_DEF.get(id)!;
    for (const p of def.params) this.params[p.key] = p.def;
    for (const f of def.flags ?? []) this.flags[f.key] = false;

    if (id === "eq") {
      this.ensureBuilt();
      this.on = true;
      this.mix = 1;
      this.setWetLive(true); // Constructor bypasses setOn, so must connect wet branch manually
    }
    this.refresh();
  }

  // Build the module's DSP the first time it is switched on (most modules are never
  // used): saves its nodes and buffers. The stored params and flags are pushed into it.
  private ensureBuilt(): BuiltModule {
    if (this.built) return this.built;
    priming = true;
    const b = buildModule(this.ctx, this.id);
    for (const [k, v] of Object.entries(this.params)) b.onParam(k, v);
    for (const [k, v] of Object.entries(this.flags)) b.onFlag?.(k, v);
    priming = false;
    this.input.connect(b.fxIn);
    b.fxOut.connect(this.wet);
    if (b.latency) {
      const d = this.ctx.createDelay(0.1);
      d.delayTime.value = b.latency;
      this.late = this.ctx.createGain();
      this.late.gain.value = 0;
      this.input.connect(d);
      d.connect(this.late);
      this.late.connect(this.output);
    }
    this.built = b;
    return b;
  }

  // connect / disconnect the wet branch from the output. Disconnecting it lets
  // the browser skip the effect's DSP entirely (nothing pulls it), so a
  // bypassed module is free.
  private setWetLive(live: boolean) {
    if (live === this.wetLive) return;
    try {
      if (live) this.wet.connect(this.output);
      else this.wet.disconnect(this.output);
    } catch {
      /* already in the desired state */
    }
    this.wetLive = live;
  }

  // Dry/wet crossfade (constant perceived level at mix 50%: see IN_STEP), applied
  // through short time-constants so toggling bypass / turning MIX never clicks.
  private refresh(wait = 0) {
    const c = this.input.context;
    const t = c.currentTime + wait;
    const m = this.on ? this.mix : 0;
    const step = IN_STEP.has(this.id);
    const wet = step ? m : Math.sin((m * Math.PI) / 2);
    const dry = step ? 1 - m : Math.cos((m * Math.PI) / 2);
    const late = !!this.late && this.on;
    this.wet.gain.setTargetAtTime(wet, t, 0.012);
    this.dry.gain.setTargetAtTime(late ? 0 : dry, t, 0.012);
    this.late?.gain.setTargetAtTime(late ? dry : 0, t, 0.012);
  }
  setOn(on: boolean) {
    this.on = on;
    if (on && this.mix < 0.01) this.mix = START_MIX[this.id] ?? 0.5; // switching on is always heard
    if (on) {
      const fresh = !this.wetLive;
      this.ensureBuilt();
      // reconnect the wet branch *before* the fade so the ramp is heard
      if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; }
      this.setWetLive(true);
      this.built?.live?.(true);
      this.refresh(fresh ? this.built?.settle ?? this.built?.latency ?? 0 : 0);
    } else {
      // fade out first, then idle the effect once the wet gain has reached ~0
      this.refresh();
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => {
        this.idleTimer = null;
        if (!this.on) { this.setWetLive(false); this.built?.live?.(false); }
      }, 120);
    }
  }
  setMix(v: number) {
    this.mix = Math.min(1, Math.max(0, v));
    this.refresh();
  }
  setParam(key: string, v: number) {
    this.params[key] = v;
    this.built?.onParam(key, v);
  }
  setFlag(key: string, on: boolean) {
    this.flags[key] = on;
    this.built?.onFlag?.(key, on);
  }

  beat(b: number | null, bpm: number) {
    if (this.on) this.built?.beat?.(b, bpm);
  }
  meter(): RackMeter | null {
    return this.on ? this.built?.meter?.() ?? null : null;
  }

  eqResponse(freqs: Float32Array, out: Float32Array) {
    this.built?.eq?.response(freqs, out);
  }

  eqAnalyser(which: "pre" | "post"): AnalyserNode | null {
    return this.built?.eq ? this.built.eq[which] : null;
  }
}

export class Rack {
  readonly input: GainNode;
  readonly output: GainNode;
  private ctx: AudioContext;
  private dcBlock: BiquadFilterNode; // kill DC offset before the rack output
  private scope: AnalyserNode; // taps the rack output for the panel spectrum
  private levelBuf: Uint8Array<ArrayBuffer>;
  private slots = new Map<RackModuleId, RackSlot>();
  // one insert point per stem: the deck wires stemOut[i] -> input and output -> its stem bus;
  // the effects aimed at stem i sit in between (in rack order), the rest stay on the whole deck
  private stemIns: { input: GainNode; output: GainNode }[] = [];
  private stemEqs: (EqBuilt | null)[] = []; // per-stem 15-band EQ, built on first use, first in its stem's chain
  private stemEqGains: number[][] = [];
  private stemEqTails: GainNode[] = []; // what each stem EQ feeds (rewired freely; the EQ's own analyser stays connected)
  private stemsLive = 0; // stems playing right now (0 = the full mix plays, every effect is on the whole deck)
  private bpm = 0;
  order: RackModuleId[] = [...DEFAULT_ORDER];
  macros: { value: number; targets: MacroTarget[] }[] = [
    { value: 0, targets: [] },
    { value: 0, targets: [] },
    { value: 0, targets: [] },
    { value: 0, targets: [] },
  ];

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dcBlock = ctx.createBiquadFilter();
    this.dcBlock.type = "highpass";
    this.dcBlock.frequency.value = 18;
    this.dcBlock.connect(this.output);
    this.scope = ctx.createAnalyser();
    this.scope.fftSize = 1024;
    this.scope.smoothingTimeConstant = 0.8;
    this.output.connect(this.scope);
    this.levelBuf = new Uint8Array(new ArrayBuffer(this.scope.fftSize));
    for (const id of DEFAULT_ORDER) this.slots.set(id, new RackSlot(ctx, id));
    for (const id of DEFAULT_ORDER) onModuleGate(id, (open) => this.setSlotOpen(id, open), this.life.signal);
    this.rewire();
  }

  // fill `arr` with the current magnitude spectrum of the rack output
  get spectrumBins(): number {
    return this.scope.frequencyBinCount;
  }
  getSpectrum(arr: Uint8Array<ArrayBuffer>): void {
    this.scope.getByteFrequencyData(arr);
  }

  // read-only state accessors for the UI
  isOn(id: RackModuleId): boolean {
    return this.closedOn.get(id) ?? !!this.slots.get(id)?.on;
  }
  getMix(id: RackModuleId): number {
    return this.slots.get(id)?.mix ?? 1;
  }
  getParam(id: RackModuleId, key: string): number {
    return this.slots.get(id)?.params[key] ?? 0;
  }
  getFlag(id: RackModuleId, key: string): boolean {
    return !!this.slots.get(id)?.flags[key];
  }
  // peak level 0..1 from the rack output (time-domain), for VU meters
  getLevel(): number {
    this.scope.getByteTimeDomainData(this.levelBuf);
    let peak = 0;
    for (const v of this.levelBuf) {
      const a = Math.abs(v - 128) / 128;
      if (a > peak) peak = a;
    }
    return peak;
  }
  isMacroTarget(i: number, target: MacroTarget): boolean {
    return !!this.macros[i]?.targets.some((t) => t.id === target.id && t.key === target.key);
  }

  // (re)connect the slots in `order`: input -> slot0 -> ... -> dcBlock -> output, except the
  // slots aimed at a playing stem, which chain inside that stem's insert point instead.
  // Wrapped in a short output fade so reordering never pops.
  private rewire() {
    const t = this.ctx.currentTime;
    const outs = [this.output, ...this.stemIns.map((x) => x.output)];
    for (const o of outs) {
      o.gain.cancelScheduledValues(t);
      o.gain.setTargetAtTime(0, t, 0.004);
    }
    this.input.disconnect();
    for (const x of this.stemIns) x.input.disconnect();
    for (const t of this.stemEqTails) t?.disconnect();
    for (const s of this.slots.values()) s.output.disconnect();
    let prev: AudioNode = this.input;
    const stemPrev: AudioNode[] = this.stemIns.map((x, i) => {
      const eq = this.stemEqs[i];
      if (!eq) return x.input;
      x.input.connect(eq.fxIn);
      return this.stemEqTails[i];
    });
    for (const id of this.order) {
      const s = this.slots.get(id)!;
      const w = this.placeOf(s);
      if (w < 0) {
        prev.connect(s.input);
        prev = s.output;
      } else {
        stemPrev[w].connect(s.input);
        stemPrev[w] = s.output;
      }
    }
    prev.connect(this.dcBlock);
    this.stemIns.forEach((x, i) => stemPrev[i].connect(x.output));
    for (const o of outs) o.gain.setTargetAtTime(1, t + 0.02, 0.004);
  }

  // where a slot plays: its stem when that stem is playing, else the whole deck (-1)
  private placeOf(s: RackSlot): number {
    return s.target >= 0 && s.target < this.stemsLive && this.stemIns[s.target] ? s.target : -1;
  }

  stemInsert(i: number): { input: GainNode; output: GainNode } {
    while (this.stemIns.length <= i) {
      const x = { input: this.ctx.createGain(), output: this.ctx.createGain() };
      x.input.connect(x.output);
      this.stemIns.push(x);
    }
    return this.stemIns[i];
  }
  // the EQ of stem i, built on first use (flat, so building it changes nothing audible)
  private stemEq(i: number): EqBuilt {
    let eq = this.stemEqs[i];
    if (!eq) {
      this.stemInsert(i);
      eq = buildEq(this.ctx, EQ_FREQS); // no auto gain: a cut on a stem must stay a cut
      this.stemEqs[i] = eq;
      this.stemEqTails[i] = this.ctx.createGain();
      eq.fxOut.connect(this.stemEqTails[i]);
      this.stemEqGains[i] = EQ_FREQS.map(() => 0);
      this.rewire();
    }
    return eq;
  }
  // curve -1 = the deck EQ (goes through setParam, so REC automation records it), i = stem i
  eqView(curve: number): EqView {
    if (curve < 0) {
      return {
        getGain: (i) => this.getParam("eq", `g${i}`),
        setGain: (i, db) => this.setParam("eq", `g${i}`, db),
        getQ: () => this.getParam("eq", "q"),
        isOn: () => this.isOn("eq"),
        response: (f, o) => this.eqResponse(f, o),
        spectrumBins: this.eqSpectrumBins,
        spectrum: (w, a) => this.getEqSpectrum(w, a),
      };
    }
    const eq = () => this.stemEq(curve);
    return {
      getGain: (i) => this.stemEqGains[curve]?.[i] ?? 0,
      setGain: (i, db) => {
        eq().onParam(`g${i}`, db);
        this.stemEqGains[curve][i] = Math.max(-18, Math.min(18, db));
      },
      getQ: () => this.getParam("eq", "q"),
      isOn: () => true,
      response: (f, o) => eq().response(f, o),
      spectrumBins: 1024,
      spectrum: (w, a) => eq()[w].getByteFrequencyData(a),
    };
  }
  // stems whose EQ is not flat (for the panel badges)
  stemEqUsed(i: number): boolean {
    return !!this.stemEqGains[i]?.some((g) => Math.abs(g) > 0.05);
  }

  // the deck tells how many stems play (0 = the full mix): aimed effects move in or out of the stems
  setStemsLive(n: number) {
    if (n === this.stemsLive) return;
    this.stemsLive = n;
    this.rewire();
  }
  getTarget(id: RackModuleId): number {
    return this.slots.get(id)?.target ?? -1;
  }
  // aim one effect at stem i (-1 = the whole deck)
  setTarget(id: RackModuleId, i: number) {
    const s = this.slots.get(id);
    if (!s || s.id === "eq" || s.target === i) return;
    s.target = i;
    this.rewire();
  }
  get hasTargets(): boolean {
    for (const s of this.slots.values()) if (s.target >= 0) return true;
    return false;
  }
  clearTargets() {
    if (!this.hasTargets) return;
    for (const s of this.slots.values()) s.target = -1;
    this.rewire();
  }

  // the synced modules follow the deck tempo: polled, a tempo change re-times them
  // `beat` = position in beats on the grid (null = stopped or no grid): gate, phaser, comb and glitch fall on the beat
  setClock(bpm: () => number, beat: () => number | null = () => null) {
    this.beatNow = beat;
    clearInterval(this.clockTimer);
    this.clockTimer = setInterval(() => {
      const b = bpm();
      if (b > 0 && Math.abs(b - this.bpm) > 0.05) this.setTempo(b);
      const p = beat();
      for (const s of this.slots.values()) s.beat(p, this.bpm);
    }, 250);
  }
  private beatNow: () => number | null = () => null;
  private clockTimer: ReturnType<typeof setInterval> | undefined;
  private life = new AbortController();
  dispose() { clearInterval(this.clockTimer); this.life.abort(); }
  getMeter(id: RackModuleId): RackMeter | null {
    return this.slots.get(id)?.meter() ?? null;
  }
  setTempo(bpm: number) {
    this.bpm = bpm;
    for (const id of this.slots.keys()) this.applyDiv(id);
  }
  private applyDiv(id: RackModuleId) {
    const def = RACK_DEF.get(id);
    const s = this.slots.get(id);
    if (!def?.sync || !s) return;
    const v = divValue(def, s.params.div ?? 0, this.bpm);
    if (v !== null) s.setParam(def.sync.key, v);
  }

  // a module closed in the picker is bypassed; its on/off is kept here and comes back when it is reopened
  private closedOn = new Map<RackModuleId, boolean>();
  private setSlotOpen(id: RackModuleId, open: boolean): void {
    const s = this.slots.get(id);
    if (!s) return;
    if (!open) {
      if (!this.closedOn.has(id)) { this.closedOn.set(id, s.on); s.setOn(false); }
    } else if (this.closedOn.has(id)) {
      const was = this.closedOn.get(id);
      this.closedOn.delete(id);
      if (was) s.setOn(true);
    }
  }
  setEnabled(id: RackModuleId, on: boolean) {
    if (this.closedOn.has(id)) { this.closedOn.set(id, on); return; }
    const s = this.slots.get(id);
    s?.setOn(on);
    if (on) s?.beat(this.beatNow(), this.bpm); // on the beat from the first step
  }
  setMix(id: RackModuleId, v: number) {
    this.slots.get(id)?.setMix(v);
  }
  setParam(id: RackModuleId, key: string, v: number) {
    this.slots.get(id)?.setParam(key, v);
    if (key === "div") this.applyDiv(id);
  }
  setFlag(id: RackModuleId, key: string, on: boolean) {
    this.slots.get(id)?.setFlag(key, on);
  }

  eqResponse(freqs: Float32Array, out: Float32Array): void {
    this.slots.get("eq")?.eqResponse(freqs, out);
  }

  get eqSpectrumBins(): number {
    const a = this.slots.get("eq")?.eqAnalyser("post");
    return a ? a.frequencyBinCount : 0;
  }

  getEqSpectrum(which: "pre" | "post", arr: Uint8Array<ArrayBuffer>): void {
    const a = this.slots.get("eq")?.eqAnalyser(which);
    a?.getByteFrequencyData(arr);
  }

  // move a module up (-1) or down (+1) the chain
  move(id: RackModuleId, dir: -1 | 1) {
    const i = this.order.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this.order.length) return;
    [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    this.rewire();
  }
  setOrder(order: RackModuleId[]) {
    const valid = order.filter((id) => this.slots.has(id));
    for (const id of DEFAULT_ORDER) if (!valid.includes(id)) valid.push(id);
    this.order = valid;
    this.rewire();
  }

  // ---- macros: each macro value 0..1 maps onto every assigned param's range ----
  setMacro(i: number, value: number) {
    const m = this.macros[i];
    if (!m) return;
    m.value = Math.min(1, Math.max(0, value));
    for (const t of m.targets) {
      const def = RACK_DEF.get(t.id)?.params.find((p) => p.key === t.key);
      if (!def) continue;
      this.setParam(t.id, t.key, def.min + (def.max - def.min) * m.value);
    }
  }
  toggleMacroTarget(i: number, target: MacroTarget) {
    const m = this.macros[i];
    if (!m) return;
    const idx = m.targets.findIndex((t) => t.id === target.id && t.key === target.key);
    if (idx >= 0) m.targets.splice(idx, 1);
    else m.targets.push(target);
  }

  // ---- presets ----
  export(): RackPreset {
    const modules: RackPreset["modules"] = {};
    for (const [id, s] of this.slots) {
      modules[id] = { on: this.closedOn.get(id) ?? s.on, mix: s.mix, params: { ...s.params }, flags: { ...s.flags }, target: s.target };
    }
    return {
      stemEq: this.stemEqGains.map((g) => (g && g.some((x) => Math.abs(x) > 0.05) ? [...g] : null)),
      order: [...this.order],
      modules,
      macros: this.macros.map((m) => ({ value: m.value, targets: m.targets.map((t) => ({ ...t })) })),
    };
  }
  import(p: RackPreset | undefined | null) {
    if (!p) return;
    if (Array.isArray(p.order)) this.setOrder(p.order);
    if (Array.isArray(p.stemEq)) {
      p.stemEq.forEach((g, i) => {
        if (!g && !this.stemEqs[i]) return;
        const v = this.eqView(i);
        EQ_FREQS.forEach((_, b) => v.setGain(b, g?.[b] ?? 0));
      });
    }
    if (p.modules) {
      for (const [id, m] of Object.entries(p.modules)) {
        const slot = this.slots.get(id as RackModuleId);
        if (!slot) continue;
        const def = RACK_DEF.get(id as RackModuleId)!;
        for (const pd of def.params) {
          const v = m.params?.[pd.key];
          slot.setParam(pd.key, typeof v === "number" ? v : pd.def);
        }
        for (const f of def.flags ?? []) slot.setFlag(f.key, !!m.flags?.[f.key]);
        slot.setMix(typeof m.mix === "number" ? m.mix : 1);
        this.setEnabled(id as RackModuleId, !!m.on);
        slot.target = typeof m.target === "number" ? m.target : -1;
        this.applyDiv(id as RackModuleId);
      }
      this.rewire();
    }
    if (Array.isArray(p.macros)) {
      for (let i = 0; i < this.macros.length; i++) {
        const src = p.macros[i];
        if (!src) continue;
        this.macros[i] = {
          value: typeof src.value === "number" ? src.value : 0,
          targets: Array.isArray(src.targets) ? src.targets.map((t) => ({ ...t })) : [],
        };
      }
    }
  }
}

// load the auto-tune AudioWorklet once per context (shared with the deck's loader;
// addModule is idempotent for the same URL)
const worklets = new WeakMap<BaseAudioContext, Map<string, Promise<void>>>();
function ensureWorklet(c: AudioContext, url: string): Promise<void> {
  const m = worklets.get(c) ?? new Map<string, Promise<void>>();
  worklets.set(c, m);
  let p = m.get(url);
  if (!p) {
    p = c.audioWorklet.addModule(url);
    m.set(url, p);
  }
  return p;
}
const ensureAutotuneWorklet = (c: AudioContext) => ensureWorklet(c, "/autotune-worklet.js");

// true while a module is being built: its first values are set at once (no sweep from the node defaults to the real settings)
let priming = false;

interface KernelNode { fxIn: GainNode; fxOut: GainNode; key?: GainNode; set: (k: string, v: number) => void; beat: (b: number | null, bpm: number) => void; meter: () => RackMeter | null }
// one processor of rack-worklet.js between two gains; the sound passes straight through until it is loaded
function kernel(c: AudioContext, name: string, opt: Record<string, unknown> = {}, sidechain = false): KernelNode {
  const fxIn = c.createGain();
  const fxOut = c.createGain();
  const bridge = c.createGain();
  const key = sidechain ? c.createGain() : undefined;
  fxIn.connect(bridge);
  bridge.connect(fxOut);
  const values: Record<string, number> = {};
  let node: AudioWorkletNode | null = null;
  let last: RackMeter | null = null;
  let clock: { beat: number | null; bpm: number; at: number } | null = null;
  ensureWorklet(c, "/rack-worklet.js").then(() => {
    node = new AudioWorkletNode(c, name, { numberOfInputs: sidechain ? 2 : 1, channelCount: 2, channelCountMode: "explicit", outputChannelCount: [2], processorOptions: { ...opt, init: values } });
    node.port.onmessage = (e) => { last = e.data as RackMeter; };
    if (clock) node.port.postMessage(clock);
    fxIn.connect(node);
    key?.connect(node, 0, 1);
    node.connect(fxOut);
    bridge.gain.value = 0;
  }).catch((e) => console.error(`[rack ${name}]`, e));
  return {
    fxIn, fxOut, key,
    set: (k, v) => { values[k] = v; node?.port.postMessage({ set: { [k]: v } }); },
    beat: (beat, bpm) => { clock = { beat, bpm, at: c.currentTime }; node?.port.postMessage(clock); },
    meter: () => last,
  };
}

// distortion shapes of DRIVE, for a signal already multiplied by the drive amount
export const DRIVE_SHAPES: ((u: number) => number)[] = [
  (u) => Math.tanh(u),
  (u) => (u > 0 ? Math.tanh(u * 0.8) / 0.8 : Math.tanh(u * 1.6) / 1.6), // the two halves bend differently: even harmonics, rounder
  (u) => u / Math.pow(1 + Math.pow(Math.abs(u), 5), 0.2), // clean, then a hard edge
  (u) => (u > 0 ? 1 - Math.exp(-3 * u) : -0.65 * (1 - Math.exp(4 * u))) * (1 + 0.15 * Math.sin(3 * u)),
];
export const driveGain = (v: number) => (1 + v * 2) * (1 + v * v * 30);
export const foldShape = (u: number) => Math.sin((u * Math.PI) / 2);
export const foldGain = (v: number) => 1 + 24 * Math.pow(v, 1.7);

// gain that brings a shaped sound back to its level before the shaper, for a sound of `rms` with the peaky spread of music
export function shapeMakeup(fn: (u: number) => number, gain: number, bias = 0, rms = 0.09): number {
  let w = 0, m = 0, p = 0;
  for (let i = -400; i <= 400; i++) {
    const x = (i / 400) * 0.8, q = Math.exp((-Math.abs(x) * Math.SQRT2) / rms), y = fn(gain * x + bias);
    w += q; m += q * y; p += q * y * y;
  }
  return rms / Math.sqrt(Math.max(1e-9, p / w - (m / w) ** 2));
}

// waveshaper whose curve covers ±range: the amount is a plain gain in front of it, so turning it glides and never clicks
function shaperUnit(c: AudioContext, range: number) {
  const input = c.createGain();
  const shaper = c.createWaveShaper();
  const output = c.createGain();
  const offset = c.createConstantSource();
  shaper.oversample = "4x";
  offset.offset.value = 0;
  offset.start();
  offset.connect(shaper);
  input.connect(shaper);
  shaper.connect(output);
  let fn = foldShape, g = 1, b = 0;
  type At = (p: AudioParam, v: number, tc?: number) => void;
  const level = (at: At) => at(output.gain, shapeMakeup(fn, g, b));
  return {
    input, output,
    shape: (f: (u: number) => number) => { fn = f; shaper.curve = Float32Array.from({ length: 16385 }, (_, i) => f((i / 8192 - 1) * range)); },
    gain: (v: number, at: At) => { g = v; at(input.gain, v / range); level(at); },
    bias: (v: number, at: At) => { b = v; at(offset.offset, v / range); level(at); },
  };
}

// room: early reflections, then a tail whose highs die first; always the same level, so SIZE is not a volume knob
export function roomImpulse(rate: number, sec: number, tone: number, rand: () => number = Math.random): Float32Array<ArrayBuffer>[] {
  const len = Math.max(64, Math.floor(rate * sec));
  return [0, 1].map((ch) => {
    const d = new Float32Array(new ArrayBuffer(len * 4)), fall = Math.pow(0.001, 1 / len), rise = rate * Math.min(0.02, sec * 0.05);
    const open = 1500 * Math.pow(10, tone), shut = open * 0.12; // cutoff at the start and at the end of the tail
    let env = 1, lp = 0, a = 1, e = 0;
    for (let i = 0; i < len; i++) {
      if (i % 64 === 0) a = 1 - Math.exp((-2 * Math.PI * open * Math.pow(shut / open, i / len)) / rate);
      lp += ((rand() * 2 - 1) - lp) * a;
      d[i] = lp * env * Math.min(1, i / rise);
      env *= fall;
    }
    for (let k = 0; k < 7; k++) { const i = Math.floor(rate * Math.min(sec * 0.4, 0.004 + 0.0065 * k * (1 + 0.23 * ((k * 7 + ch * 3) % 5)))); d[i] += (k % 2 ? -1 : 1) * 0.9 * Math.pow(0.78, k); }
    for (const x of d) e += x * x;
    const g = Math.pow(10, (8.2 * tone - 10) / 20) / Math.sqrt(e); // music is mostly lows: a dark room would come out louder
    for (let i = 0; i < len; i++) d[i] *= g;
    return d;
  });
}
function irReverb(c: AudioContext, at: (p: AudioParam, v: number, tc?: number) => void) {
  const conv = c.createConvolver();
  const output = c.createGain();
  conv.normalize = false;
  conv.connect(output);
  const p = { decay: 3, tone: 0.6 };
  let timer: ReturnType<typeof setTimeout> | null = null;
  let first = true;
  const build = () => {
    const data = roomImpulse(c.sampleRate, p.decay, p.tone);
    const buf = c.createBuffer(2, data[0].length, c.sampleRate);
    data.forEach((d, i) => buf.copyToChannel(d, i));
    conv.buffer = buf;
  };
  return {
    input: conv, output,
    set: (k: "decay" | "tone", v: number) => {
      if (p[k] === v && !first) return;
      p[k] = v;
      if (first) { first = false; queueMicrotask(build); return; }
      if (priming) return;
      // the room is rebuilt once the knob rests, behind a short dip: swapping it under a sounding tail clicks
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        at(output.gain, 0, 0.012);
        timer = setTimeout(() => { timer = null; build(); at(output.gain, 1, 0.012); }, 60);
      }, 110);
    },
  };
}

// the 3 formants of a vowel position (0..1) in a set, scaled by the voice size
export function formantsAt(F: [number, number, number][], morph: number, size: number): number[] {
  const x = Math.min(0.9999, Math.max(0, morph)) * (F.length - 1), i = Math.floor(x), b = F[Math.min(F.length - 1, i + 1)];
  return F[i].map((f, k) => (f + (b[k] - f) * (x - i)) * size);
}
export const sideGain = (width: number) => (width <= 1 ? width : 1 + (width - 1) * 3); // 100 % = untouched
const SHAPER_LAG = 192; // samples a 4x oversampled WaveShaper holds the sound back in Chromium (measured by rack-bench)
const divBeats = (v: number) => RACK_DIVS[Math.round(v)]?.beats ?? 0;

// ---- per-type DSP graph builders ----
function buildModule(c: AudioContext, id: RackModuleId): BuiltModule {
  // smooth a native AudioParam toward a value (anti-zipper)
  const at = (p: AudioParam, v: number, tc = 0.02) => { if (priming) p.value = v; else p.setTargetAtTime(v, c.currentTime, tc); };

  switch (id) {
    case "eq": {
      const eq = buildEq(c, EQ_FREQS);
      return { fxIn: eq.fxIn, fxOut: eq.fxOut, onParam: eq.onParam, onFlag: eq.onFlag, eq };
    }
    case "autotune": {
      // monophonic pitch-correction worklet. Loads async; until ready, a dry
      // passthrough keeps audio flowing, then we crossfade into the corrected node.
      const fxIn = c.createGain();
      const fxOut = c.createGain();
      const bridge = c.createGain(); // dry passthrough while the worklet loads
      fxIn.connect(bridge);
      bridge.connect(fxOut);
      let node: AudioWorkletNode | null = null;
      let key = 0;
      let scale = 0;
      let amount = 1;
      let retune = 0.2;
      const pushScale = () => {
        if (!node) return;
        const k = ((Math.round(key) % 12) + 12) % 12;
        const set = AUTOTUNE_SCALES[Math.max(0, Math.min(2, Math.round(scale)))];
        node.port.postMessage({ type: "scale", classes: set.map((d) => (d + k) % 12) });
      };
      ensureAutotuneWorklet(c)
        .then(() => {
          node = new AudioWorkletNode(c, "autotune", {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          const amp = node.parameters.get("amount");
          if (amp) amp.value = amount;
          const ret = node.parameters.get("retune");
          if (ret) ret.value = retune;
          fxIn.connect(node);
          node.connect(fxOut);
          bridge.gain.setTargetAtTime(0, c.currentTime, 0.01); // fade out the dry passthrough
          pushScale();
        })
        .catch((e) => console.error("[rack autotune]", e));
      return {
        fxIn,
        fxOut,
        latency: 0.015, // half a grain
        onParam: (k, v) => {
          if (k === "amount") {
            amount = v;
            const amp = node?.parameters.get("amount");
            if (amp) amp.value = v;
          } else if (k === "retune") {
            retune = v;
            const ret = node?.parameters.get("retune");
            if (ret) ret.value = v;
          } else if (k === "key") {
            key = v;
            pushScale();
          } else if (k === "scale") {
            scale = v;
            pushScale();
          }
        },
      };
    }
    case "comp": {
      const k = kernel(c, "rack-dyn", { mode: "comp" });
      return { ...k, onParam: (key, v) => k.set(key, v) };
    }
    case "drive": {
      const sh = shaperUnit(c, 100);
      const tone = c.createBiquadFilter();
      tone.type = "lowpass";
      const dc = c.createBiquadFilter();
      dc.type = "highpass";
      dc.frequency.value = 15; // DC blocker: LAMPE and FUZZ are asymmetric
      sh.output.connect(tone);
      tone.connect(dc);
      let drive = 0.4, type = -1;
      return {
        fxIn: sh.input,
        fxOut: dc,
        latency: SHAPER_LAG / c.sampleRate,
        onParam: (key, v) => {
          if (key === "tone") at(tone.frequency, 600 * Math.pow(30, v)); // 600 Hz .. 18 kHz
          else if (key === "drive" || key === "type") {
            if (key === "drive") drive = v;
            else if (Math.round(v) !== type) sh.shape(DRIVE_SHAPES[(type = Math.round(v))]);
            sh.gain(driveGain(drive), at);
          }
        },
      };
    }
    case "wavefold": {
      // a sine folder: past the crest the wave folds back, once, twice... smoothly along the whole knob
      const sh = shaperUnit(c, 30);
      sh.shape(foldShape);
      const tone = c.createBiquadFilter();
      tone.type = "lowpass";
      const dc = c.createBiquadFilter();
      dc.type = "highpass";
      dc.frequency.value = 18;
      sh.output.connect(tone);
      tone.connect(dc);
      return {
        fxIn: sh.input,
        fxOut: dc,
        latency: SHAPER_LAG / c.sampleRate,
        onParam: (k, v) => {
          if (k === "fold") sh.gain(foldGain(v), at);
          else if (k === "sym") sh.bias(v * 0.9, at);
          else if (k === "tone") at(tone.frequency, 600 * Math.pow(30, v));
        },
      };
    }
    case "crush": {
      const fxIn = c.createGain();
      const crushed = c.createGain();
      const plain = c.createGain();
      const robot = c.createGain();
      const shifter = new Tone.FrequencyShifter({ frequency: 0, wet: 1 });
      const band = c.createBiquadFilter();
      const buzz = c.createGain(); // the robot: the voice is multiplied by a low buzz
      const osc = c.createOscillator();
      const fxOut = c.createGain();
      band.type = "bandpass";
      band.Q.value = 0.8;
      buzz.gain.value = 0;
      osc.type = "triangle";
      osc.start();
      osc.connect(buzz.gain);
      fxIn.connect(crushed); // bridge until the worklet is loaded
      let hold: AudioWorkletNode | null = null;
      const want = { bits: 5, down: 6 };
      const push = () => { for (const k of ["bits", "down"] as const) hold?.parameters.get(k)!.setTargetAtTime(want[k], c.currentTime, 0.02); };
      ensureWorklet(c, "/crush-worklet.js").then(() => {
        hold = new AudioWorkletNode(c, "crush", { channelCount: 2, channelCountMode: "explicit", outputChannelCount: [2] });
        for (const k of ["bits", "down"] as const) hold.parameters.get(k)!.value = want[k];
        fxIn.disconnect(crushed);
        fxIn.connect(hold);
        hold.connect(crushed);
      }).catch((e) => console.error("[rack crush]", e));
      crushed.connect(plain);
      Tone.connect(crushed, shifter);
      shifter.connect(band);
      band.connect(buzz);
      buzz.connect(robot);
      plain.connect(fxOut);
      robot.connect(fxOut);
      return {
        fxIn,
        fxOut,
        onParam: (k, v) => {
          if (k === "bits") { want.bits = v + 1; push(); }
          else if (k === "down") { want.down = Math.max(1, v); push(); }
          else if (k === "robot") { at(plain.gain, Math.cos((v * Math.PI) / 2)); at(robot.gain, 3.4 * Math.sin((v * Math.PI) / 2)); }
          else if (k === "shift") shifter.frequency.rampTo(v, 0.03);
          else if (k === "tone") at(band.frequency, v);
          else if (k === "buzz") at(osc.frequency, v);
        },
      };
    }
    case "ringmod": {
      // two ways to bend the frequencies: all shifted by the same amount, or multiplied by a tone (the classic ring)
      const fxIn = c.createGain();
      const fxOut = c.createGain();
      const wet = c.createGain();
      const dry = c.createGain();
      const shiftOut = c.createGain();
      const ring = c.createGain();
      const ringOut = c.createGain();
      const osc = c.createOscillator();
      ring.gain.value = 0;
      osc.start();
      osc.connect(ring.gain);
      const shifter = new Tone.FrequencyShifter({ frequency: 200, wet: 1 });
      Tone.connect(fxIn, shifter);
      Tone.connect(shifter, shiftOut);
      fxIn.connect(ring);
      ring.connect(ringOut);
      shiftOut.connect(wet);
      ringOut.connect(wet);
      fxIn.connect(dry);
      wet.connect(fxOut);
      dry.connect(fxOut);
      return {
        fxIn,
        fxOut,
        onParam: (k, v) => {
          if (k === "freq") { shifter.frequency.rampTo(v, 0.03); at(osc.frequency, Math.abs(v)); }
          else if (k === "depth") { at(wet.gain, Math.sin((v * Math.PI) / 2)); at(dry.gain, Math.cos((v * Math.PI) / 2)); }
          else if (k === "mode") { at(shiftOut.gain, v < 0.5 ? 1 : 0); at(ringOut.gain, v < 0.5 ? 0 : 1.41); }
        },
      };
    }
    case "voyelle": {
      // 3 parallel formant bandpasses morphing across the vowels of the chosen set;
      // "size" scales every formant (lower = bigger/deeper voice), "auto" sweeps the
      // morph back and forth on its own, "air" lets the consonants through above the formants
      const fxIn = c.createGain();
      const fxOut = c.createGain();
      const formants = c.createGain();
      const air = c.createBiquadFilter();
      const airGain = c.createGain();
      air.type = "highpass";
      air.frequency.value = 4500;
      fxIn.connect(air);
      air.connect(airGain);
      airGain.connect(fxOut);
      formants.connect(fxOut);
      let F = VOWEL_SETS[0].vowels.map((v) => v.f);
      let morph = 0.3;
      let size = 1;
      let auto = 0;
      let live = true;
      let sweep: ReturnType<typeof setInterval> | null = null;
      const bands = [0, 1, 2].map((i) => {
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        const bg = c.createGain();
        bg.gain.value = i === 0 ? 1 : i === 1 ? 0.95 : 0.8; // formant balance (F1>F2>F3)
        fxIn.connect(bp);
        bp.connect(bg);
        bg.connect(formants);
        return bp;
      });
      const setMorph = (m: number) => formantsAt(F, m, size).forEach((f, k) => at(bands[k].frequency, Math.min(c.sampleRate / 2 - 100, f)));
      const restart = () => {
        if (sweep) clearInterval(sweep);
        sweep = null;
        if (auto < 0.05 || !live) return setMorph(morph);
        const t0 = performance.now();
        // ponytail: JS timer at 30 Hz drives the sweep; an AudioParam LFO per band if it ever sounds steppy
        sweep = setInterval(() => {
          const phase = (((performance.now() - t0) / 1000) * auto) % 1;
          setMorph(phase < 0.5 ? phase * 2 : 2 - phase * 2); // triangle: first vowel → last → first
        }, 33);
      };
      setMorph(morph);
      return {
        fxIn,
        fxOut,
        live: (on) => { live = on; restart(); }, // no timer while the module is off
        onParam: (k, v) => {
          if (k === "morph") morph = v;
          else if (k === "set") F = vowelSet(v).vowels.map((x) => x.f);
          else if (k === "size") size = v;
          else if (k === "air") at(airGain.gain, v * 1.6);
          else if (k === "reso") { bands.forEach((b) => at(b.Q, v)); at(formants.gain, 2.5 * Math.pow(v / 8, 0.38)); } // narrower bands carry less: level kept
          else if (k === "auto") { if (v !== auto) { auto = v; restart(); } return; }
          if (!sweep) setMorph(morph);
        },
      };
    }
    case "autowah": {
      const fxIn = c.createGain();
      const fxOut = c.createGain();
      const wah = new Tone.AutoWah({ baseFrequency: 120, octaves: 5, sensitivity: -20, Q: 4, wet: 1 });
      Tone.connect(fxIn, wah);
      Tone.connect(wah, fxOut);
      return {
        fxIn,
        fxOut,
        onParam: (k, v) => {
          if (k === "base") wah.baseFrequency = v;
          else if (k === "sens") wah.sensitivity = v;
          else if (k === "oct") wah.octaves = v;
          else if (k === "q") { wah.Q.rampTo(v, 0.05); at(fxOut.gain, Math.pow(10, -(0.85 * v - 1.5) / 20)); } // the resonance adds level: taken back
        },
      };
    }
    case "resonator": {
      const k = kernel(c, "rack-comb");
      return { ...k, onParam: (key, v) => k.set(key === "div" ? "beats" : key, key === "div" ? divBeats(v) : v) };
    }
    case "gate": {
      const k = kernel(c, "rack-gate", { patterns: GATE_PATTERNS.map((p) => p.steps) });
      return { ...k, onParam: (key, v) => k.set(key === "div" ? "beats" : key, key === "div" ? divBeats(v) : v) };
    }
    case "glitch": {
      const k = kernel(c, "rack-glitch");
      return {
        ...k,
        onParam: (key, v) => k.set(key === "div" ? "beats" : key, key === "div" ? divBeats(v) : v),
        onFlag: (key, on) => k.set(key, on ? 1 : 0),
      };
    }
    case "shimmer": {
      // the reverb of the sound itself and of its octave above; SHIMMER goes from one to the other, then feeds the octave back
      const fxIn = c.createGain();
      const plain = c.createGain();
      const octave = c.createGain();
      const shift = new Tone.PitchShift({ pitch: 12, feedback: 0.5, wet: 1 });
      const room = irReverb(c, at);
      fxIn.connect(plain);
      plain.connect(room.input);
      Tone.connect(fxIn, shift);
      Tone.connect(shift, octave);
      octave.connect(room.input);
      return {
        fxIn,
        fxOut: room.output,
        onParam: (k, v) => {
          if (k === "decay" || k === "tone") room.set(k, v);
          else if (k === "shimmer") {
            at(plain.gain, Math.cos(Math.min(1, v * 2) * Math.PI / 2));
            at(octave.gain, 1.1 * Math.sin(Math.min(1, v * 2) * Math.PI / 2));
            shift.feedback.rampTo(Math.max(0, Math.min(0.6, (v - 0.3))), 0.05); // capped so the octave doesn't build into a squeal
          }
        },
      };
    }
    case "delay": {
      // stereo delay; PING sends the sound to the left only, then each echo crosses to the other side
      const fxIn = c.createGain();
      fxIn.channelCount = 2;
      fxIn.channelCountMode = "explicit";
      fxIn.channelInterpretation = "speakers";
      const split = c.createChannelSplitter(2);
      const merge = c.createChannelMerger(2);
      const duck = kernel(c, "rack-duck", {}, true);
      const side = [0, 1].map((ch) => {
        const d = c.createDelay(2);
        const lp = c.createBiquadFilter(); // each echo is a little darker and thinner than the one before, like a tape
        const hp = c.createBiquadFilter();
        lp.type = "lowpass";
        hp.type = "highpass";
        lp.Q.value = hp.Q.value = -3; // no bump at the cutoff: the loop can never grow
        const straight = c.createGain(); // its own side of the input
        const both = c.createGain(); // left only: both sides of the input, for PING
        const same = c.createGain();
        const cross = c.createGain();
        cross.gain.value = both.gain.value = 0;
        split.connect(straight, ch);
        straight.connect(d);
        if (!ch) { split.connect(both, 0); split.connect(both, 1); both.connect(d); }
        d.connect(lp);
        lp.connect(hp);
        d.connect(merge, 0, ch);
        hp.connect(same);
        hp.connect(cross);
        same.connect(d);
        return { d, lp, hp, straight, both, same, cross };
      });
      side[0].cross.connect(side[1].d);
      side[1].cross.connect(side[0].d);
      fxIn.connect(split);
      merge.connect(duck.fxIn);
      fxIn.connect(duck.key!);
      let ping = false;
      let fb = 0.55;
      const route = () => {
        for (const [i, s] of side.entries()) {
          at(s.straight.gain, ping ? 0 : 1);
          at(s.both.gain, ping && !i ? 0.75 : 0);
          at(s.same.gain, ping ? 0 : fb);
          at(s.cross.gain, ping ? fb : 0);
        }
      };
      return {
        fxIn,
        fxOut: duck.fxOut,
        onParam: (k, v) => {
          if (k === "time") side.forEach((s) => at(s.d.delayTime, v, 0.03));
          else if (k === "fb") { fb = v; route(); }
          else if (k === "tone") side.forEach((s) => at(s.lp.frequency, 900 * Math.pow(20, v)));
          else if (k === "low") side.forEach((s) => at(s.hp.frequency, v));
          else if (k === "duck") duck.set("duck", v);
        },
        onFlag: (k, on) => {
          if (k === "pingpong") { ping = on; route(); }
        },
      };
    }
    case "reverb": {
      const fxIn = c.createGain();
      const pre = c.createDelay(0.25);
      const hp = c.createBiquadFilter(); // the bass stays out of the room: no mud
      hp.type = "highpass";
      const room = irReverb(c, at);
      const duck = kernel(c, "rack-duck", {}, true);
      fxIn.connect(pre);
      pre.connect(hp);
      hp.connect(room.input);
      room.output.connect(duck.fxIn);
      fxIn.connect(duck.key!);
      return {
        fxIn,
        fxOut: duck.fxOut,
        onParam: (k, v) => {
          if (k === "decay" || k === "tone") room.set(k, v);
          else if (k === "pre") at(pre.delayTime, v);
          else if (k === "low") at(hp.frequency, v);
          else if (k === "duck") duck.set("duck", v);
        },
      };
    }
    case "isolator": {
      // mid-side: keep the centre (vocal) or, in KARAOKE, the sides (vocal removed)
      const fxIn = c.createGain();
      fxIn.channelCount = 2;
      fxIn.channelCountMode = "explicit";
      fxIn.channelInterpretation = "speakers";
      const fxOut = c.createGain();
      const split = c.createChannelSplitter(2);
      const lG = c.createGain();
      const rG = c.createGain();
      const midL = c.createGain();
      midL.gain.value = 0.5;
      const midR = c.createGain();
      midR.gain.value = 0.5;
      const mid = c.createGain();
      const sideL = c.createGain();
      sideL.gain.value = 0.5;
      const sideR = c.createGain();
      sideR.gain.value = -0.5;
      const side = c.createGain();
      fxIn.connect(split);
      split.connect(lG, 0);
      split.connect(rG, 1);
      lG.connect(midL);
      rG.connect(midR);
      midL.connect(mid);
      midR.connect(mid);
      lG.connect(sideL);
      rG.connect(sideR);
      sideL.connect(side);
      sideR.connect(side);
      const bp = c.createBiquadFilter(); // high-pass: the bass and kick leave, the voice stays
      bp.type = "highpass";
      const bass = c.createBiquadFilter(); // KARAOKE: the kick and the bass live in the centre too, the lows of the centre stay
      bass.type = "lowpass";
      bass.frequency.value = 160;
      const bassGain = c.createGain();
      bassGain.gain.value = 0;
      let curBass = 0.8;
      mid.connect(bass);
      bass.connect(bassGain);
      bassGain.connect(fxOut);
      bp.frequency.value = 310;
      bp.Q.value = 0.7;
      const bpTop = c.createBiquadFilter();
      bpTop.type = "lowpass";
      bpTop.frequency.value = 6200;
      mid.connect(bp);
      bp.connect(bpTop);
      const keepGain = c.createGain(); // bandpassed centre (vocal kept)
      const sideKill = c.createGain(); // sides (vocal removed)
      sideKill.gain.value = 0;
      bpTop.connect(keepGain);
      keepGain.connect(fxOut);
      side.connect(sideKill);
      sideKill.connect(fxOut);
      let karaoke = false;
      let curFocus = 0.7;
      const apply = () => {
        if (karaoke) {
          at(keepGain.gain, 0, 0.01);
          at(sideKill.gain, 2, 0.01);
          at(bassGain.gain, curBass, 0.01);
        } else {
          at(keepGain.gain, 0.95 + curFocus * 0.15, 0.01);
          at(sideKill.gain, 0, 0.01);
          at(bassGain.gain, 0, 0.01);
        }
      };
      apply();
      return {
        fxIn,
        fxOut,
        onParam: (k, v) => {
          if (k === "focus") {
            curFocus = v;
            at(bp.frequency, 100 + v * 300);
            at(bpTop.frequency, 9000 - v * 4000);
            apply();
          } else if (k === "bass") {
            curBass = v;
            apply();
          }
        },
        onFlag: (k, on) => {
          if (k === "karaoke") {
            karaoke = on;
            apply();
          }
        },
      };
    }
    case "loudness": {
      const k = kernel(c, "rack-dyn", { mode: "loud" });
      return { ...k, latency: 0.0015, onParam: (key, v) => k.set(key, v) }; // 1.5 ms of look-ahead
    }
    case "surround": {
      // M-S stereo widener. BASS keeps the lows in the middle; SPACE adds a delayed copy of the centre on one side
      // and its opposite on the other, so it opens even a mono sound and vanishes when summed back to mono
      const fxIn = c.createGain();
      fxIn.channelCount = 2;
      fxIn.channelCountMode = "explicit";
      fxIn.channelInterpretation = "speakers";
      const fxOut = c.createGain();
      const split = c.createChannelSplitter(2);
      const merge = c.createChannelMerger(2);
      const G = (v: number) => { const g = c.createGain(); g.gain.value = v; return g; };
      const mid = G(1), sideIn = G(1), sideOut = G(1), neg = G(-1), width = G(1), lowSide = G(0), space = G(0);
      const parts = [[0, 0.5, 0.5], [1, 0.5, -0.5]] as const;
      for (const [ch, m, s] of parts) { const a = G(m), b = G(s); split.connect(a, ch); split.connect(b, ch); a.connect(mid); b.connect(sideIn); }
      fxIn.connect(split);
      // low = side below the cutoff; taking it off the side leaves the rest untouched
      const low = c.createBiquadFilter();
      low.type = "lowpass";
      low.Q.value = -3;
      sideIn.connect(width);
      sideIn.connect(low);
      low.connect(lowSide);
      lowSide.connect(width);
      width.connect(sideOut);
      const d = c.createDelay(0.05);
      d.delayTime.value = 0.013;
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 350;
      mid.connect(d);
      d.connect(hp);
      hp.connect(space);
      space.connect(sideOut);
      const midOut = G(1);
      mid.connect(midOut);
      midOut.connect(merge, 0, 0);
      midOut.connect(merge, 0, 1);
      sideOut.connect(merge, 0, 0);
      sideOut.connect(neg);
      neg.connect(merge, 0, 1);
      merge.connect(fxOut);
      return {
        fxIn, fxOut,
        settle: 0.016,
        onParam: (k, v) => {
          if (k === "width") at(width.gain, sideGain(v));
          else if (k === "depth") at(midOut.gain, 1 - v * 0.5);
          else if (k === "bass") { at(low.frequency, Math.max(20, v)); at(lowSide.gain, v < 25 ? 0 : -1); }
          else if (k === "space") at(space.gain, v * 0.6);
        },
      };
    }
    case "exciter": {
      // the sound passes untouched; only the harmonics made from its top (and from its bass, for small speakers) are added
      const fxIn = c.createGain();
      const fxOut = c.createGain();
      const through = c.createDelay(0.05); // the sound waits for its harmonics: a hit stays one hit
      through.delayTime.value = SHAPER_LAG / c.sampleRate;
      fxIn.connect(through);
      through.connect(fxOut);
      const layer = (type: BiquadFilterType, f: number, out: (n: AudioNode) => AudioNode) => {
        const pick = c.createBiquadFilter();
        pick.type = type;
        pick.frequency.value = f;
        const drive = c.createGain();
        const shaper = c.createWaveShaper();
        shaper.oversample = "4x";
        shaper.curve = Float32Array.from({ length: 2048 }, (_, i) => { const x = (i / 2047) * 2 - 1; return Math.tanh(4 * x + 0.5) - Math.tanh(0.5) - x * 2.2; }); // most of the original taken off: harmonics stay
        const gain = c.createGain();
        gain.gain.value = 0;
        fxIn.connect(pick);
        pick.connect(drive);
        drive.connect(shaper);
        out(shaper).connect(gain);
        gain.connect(fxOut);
        return { pick, drive, gain };
      };
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      const top = layer("highpass", 4000, (n) => n.connect(hp));
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 220;
      bp.Q.value = 0.6;
      const bass = layer("lowpass", 110, (n) => n.connect(bp));
      return {
        fxIn, fxOut,
        latency: SHAPER_LAG / c.sampleRate,
        onParam: (k, v) => {
          if (k === "harm") { at(top.drive.gain, 1 + v * 5); at(top.gain.gain, v * 1.8); }
          else if (k === "freq") { at(top.pick.frequency, v); at(hp.frequency, v); }
          else if (k === "bass") { at(bass.drive.gain, 1 + v * 3); at(bass.gain.gain, v * 1.4); }
        },
      };
    }
    case "transient": {
      const k = kernel(c, "rack-dyn", { mode: "transient" });
      return { ...k, onParam: (key, v) => k.set(key, v) };
    }
    case "multiband": {
      const k = kernel(c, "rack-dyn", { mode: "multi" });
      return { ...k, onParam: (key, v) => k.set(key, v) };
    }
    case "xymatrix": {
      // 2D touch pad, now a genuinely independent multi-effect DSP: each axis
      // picks ANY of 6 targets (see XY_TARGETS) — Filtre, Résonance, Mix,
      // Echo, Bitcrush or Stutter — and drives it directly from the pad
      // position. X and Y each get their OWN full set of effect chains, all
      // gated to zero except whichever one that axis currently has assigned,
      // so e.g. X can run a low-pass filter while Y independently runs an
      // echo, both live and controllable at once — a real dual-effect pad,
      // not a single fixed effect with two knobs.
      const fxIn = c.createGain();
      const dryGain = c.createGain();
      const wetGain = c.createGain();
      const fxOut = c.createGain();
      fxIn.connect(dryGain);
      dryGain.connect(fxOut);
      wetGain.connect(fxOut);
      dryGain.gain.value = 1;
      wetGain.gain.value = 0;

      type Chain = {
        filt: BiquadFilterNode; filtGate: GainNode;
        delay: DelayNode; fb: GainNode; echoGate: GainNode;
        crush: WaveShaperNode; crushGate: GainNode;
        stutDelay: DelayNode; stutFb: GainNode; stutGate: GainNode;
      };
      const makeChain = (defaultFilterType: BiquadFilterType): Chain => {
        const filt = c.createBiquadFilter();
        filt.type = defaultFilterType;
        filt.frequency.value = 200;
        const filtGate = c.createGain();
        filtGate.gain.value = 0;
        fxIn.connect(filt);
        filt.connect(filtGate);
        filtGate.connect(wetGain);

        // Echo: delay + feedback, position drives time and repeat count together
        const delay = c.createDelay(1);
        delay.delayTime.value = 0.25;
        const fb = c.createGain();
        fb.gain.value = 0.3;
        const echoGate = c.createGain();
        echoGate.gain.value = 0;
        fxIn.connect(delay);
        delay.connect(fb);
        fb.connect(delay);
        delay.connect(echoGate);
        echoGate.connect(wetGain);

        // Bitcrush: waveshaper quantizing the signal to fewer amplitude steps
        const crush = c.createWaveShaper();
        const crushGate = c.createGain();
        crushGate.gain.value = 0;
        fxIn.connect(crush);
        crush.connect(crushGate);
        crushGate.connect(wetGain);

        // Stutter: short delay + high feedback — a rhythmic repeat/glitch,
        // position drives the repeat rate from fast/robotic to slow/echoey —
        // the "loop with lots of variation" the pad's Stutter target gives you.
        const stutDelay = c.createDelay(0.25);
        stutDelay.delayTime.value = 0.06;
        const stutFb = c.createGain();
        stutFb.gain.value = 0.75;
        const stutGate = c.createGain();
        stutGate.gain.value = 0;
        fxIn.connect(stutDelay);
        stutDelay.connect(stutFb);
        stutFb.connect(stutDelay);
        stutDelay.connect(stutGate);
        stutGate.connect(wetGain);

        return { filt, filtGate, delay, fb, echoGate, crush, crushGate, stutDelay, stutFb, stutGate };
      };
      const X = makeChain("lowpass");
      const Y = makeChain("highpass");

      const setCrushAmount = (ws: WaveShaperNode, amt: number) => {
        // amt 0 = transparent, 1 = heavily quantized/crushed
        const n = 256;
        const curve = new Float32Array(n);
        const levels = Math.max(3, Math.round(64 - amt * 60));
        for (let i = 0; i < n; i++) {
          const xv = (i / (n - 1)) * 2 - 1;
          curve[i] = Math.round(xv * levels) / levels;
        }
        ws.curve = curve;
      };
      setCrushAmount(X.crush, 0);
      setCrushAmount(Y.crush, 0);

      let xPos = 0.5;
      let yPos = 0;
      let xTarget = 0; // Filtre
      let yTarget = 2; // Mix
      const freqFor = (pos: number) => Math.max(20, Math.min(20000, 200 * Math.pow(80, pos)));
      // Non-linear response curve: gentle/wide in the middle of the pad, then
      // rapidly steepens toward each edge — so the last bit of travel near an
      // extreme packs a much bigger, more dramatic change than the same
      // physical distance near the centre. Endpoints and the midpoint (0, 0.5,
      // 1) stay put; only the "feel" between them is reshaped. gamma > 1
      // widens the calm middle zone and sharpens the edges (2.4 ≈ noticeably
      // "tighter steps, stronger effect" without the ends feeling twitchy).
      const GAMMA = 2.4;
      const curve = (pos: number) => {
        const t = pos - 0.5;
        return 0.5 + Math.sign(t) * Math.pow(Math.abs(t) * 2, GAMMA) / 2;
      };

      // open on each axis the gate of its effect, shut the others; with no axis on Mix the effects play in full
      const updateGates = () => {
        for (const [ch, target] of [[X, xTarget], [Y, yTarget]] as const) {
          at(ch.filtGate.gain, target === 0 ? 1 : 0);
          at(ch.echoGate.gain, target === 3 ? 1 : 0);
          at(ch.crushGate.gain, target === 4 ? 1 : 0);
          at(ch.stutGate.gain, target === 5 ? 1 : 0);
        }
        if (xTarget !== 2 && yTarget !== 2) {
          const added = [xTarget, yTarget].every((q) => q === 1 || q === 3); // an echo alone comes on top of the sound, it does not replace it
          at(wetGain.gain, [xTarget, yTarget].every((q) => q === 0 || q === 4 || q === 5) ? 0.7 : 1);
          at(dryGain.gain, added ? 1 : 0);
        }
      };
      updateGates();

      const applyTarget = (target: number, rawPos: number, axis: "x" | "y") => {
        const ch = axis === "x" ? X : Y;
        const pos = curve(rawPos); // shape the response — the pad's dot still tracks your finger 1:1
        if (target === 0) {
          // Filtre: sweep 200Hz → 16kHz (logarithmic), through this axis's own filter/type
          at(ch.filt.frequency, freqFor(pos));
        } else if (target === 1) {
          // Résonance: filter Q, 1 → 30 — shared, applies to whichever filter(s) are active
          at(X.filt.Q, 1 + pos * 29);
          at(Y.filt.Q, 1 + pos * 29);
        } else if (target === 2) {
          // Mix: wet/dry blend (0 = dry only)
          at(wetGain.gain, pos);
          at(dryGain.gain, 1 - pos);
        } else if (target === 3) {
          // Echo: position drives delay time (30ms→630ms) and repeat count together
          at(ch.delay.delayTime, 0.03 + pos * 0.6);
          at(ch.fb.gain, pos * 0.75);
        } else if (target === 4) {
          // Bitcrush: position drives how heavily quantized the signal is
          setCrushAmount(ch.crush, pos);
        } else if (target === 5) {
          // Stutter: position drives the repeat rate, fast/robotic → slow/echoey
          at(ch.stutDelay.delayTime, 0.015 + pos * 0.2);
          at(ch.stutFb.gain, 0.55 + pos * 0.35);
        }
      };
      return {
        fxIn, fxOut,
        onParam: (k, v) => {
          if (k === "x") {
            xPos = v;
            applyTarget(xTarget, v, "x");
          } else if (k === "y") {
            yPos = v;
            applyTarget(yTarget, v, "y");
          } else if (k === "xTarget") {
            xTarget = Math.round(v);
            updateGates();
            applyTarget(xTarget, xPos, "x");
          } else if (k === "yTarget") {
            yTarget = Math.round(v);
            updateGates();
            applyTarget(yTarget, yPos, "y");
          } else if (k === "xFilterType") {
            X.filt.type = XY_FILTER_BIQUAD[Math.round(v)];
          } else if (k === "yFilterType") {
            Y.filt.type = XY_FILTER_BIQUAD[Math.round(v)];
          }
        },
      };
    }
    case "phaser": {
      const k = kernel(c, "rack-phaser");
      return { ...k, onParam: (key, v) => k.set(key === "div" ? "beats" : key, key === "div" ? divBeats(v) : v) };
    }
    default:
      throw new Error(`unknown rack module: ${id}`);
  }
}

// musical times: 1/8 pointé at 120 BPM is 0.375 s, a 1/16 gate at 120 BPM chops 8 times a second, free returns null
export function rackDivTest(): void {
  const delay = RACK_DEF.get("delay")!;
  const gate = RACK_DEF.get("gate")!;
  if (Math.abs((divValue(delay, 3, 120) ?? 0) - 0.375) > 1e-9) throw new Error("rack div delay");
  if (Math.abs((divValue(gate, 1, 120) ?? 0) - 8) > 1e-9) throw new Error("rack div gate");
  if (divValue(delay, 0, 120) !== null || divValue(delay, 3, 0) !== null) throw new Error("rack div free");
  if (divValue(delay, 7, 60) !== 1.2) throw new Error("rack div clamp");
}
