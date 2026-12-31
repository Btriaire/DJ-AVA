// The sounds of the instruments: across 33 instruments, Arturia/Depeche Mode/FL/Logic-inspired virtual synthesizers + Camelot 24-key scale, chord voicings & user preset bank.
import type { Amp, GuitarId } from "./audio/guitarModel";
import { VOICE_ROWS } from "./vstVoices";
import { DM_SOUNDS, DM_STEPS, dmYear } from "./vstDepeche";

export type VstKind =
  | "serum"
  | "juno"
  | "moog"
  | "alchemy"
  | "tb303"
  | "fm8"
  | "organ"
  | "pluck"
  | "prophet"
  | "obxa"
  | "cs80"
  | "solina"
  | "arp2600"
  | "stage73"
  | "ms20"
  | "buchla"
  | "jupiter8"
  | "synclavier"
  | "emulator"
  | "mellotron"
  | "pigments"
  | "wavestation"
  | "ppgwave"
  | "basildon"
  | "hansa"
  | "violator"
  | "subtractor"
  | "malstrom"
  | "thor"
  | "nnxt"
  | "europa"
  | "grain"
  | "humana"
  | "sh101"
  | "sys100"
  | "vp330"
  | "d50"
  | "jd800"
  | "jp8000"
  | "gtrelec"
  | "gtrfolk"
  | "gtrbass"
  | "strings";
export type WaveTableId = "saw" | "supersaw" | "square" | "triangle" | "bell" | "formant" | "organ" | "metallic";
export type FilterMode = "lowpass" | "bandpass" | "highpass";
export type ArpMode = "off" | "up" | "down" | "updown" | "chord" | "random";
export type ArpRate = "1/4" | "1/8" | "1/16" | "3/16";
export type LfoTarget = "cutoff" | "pitch" | "amp" | "pan" | "morph";
export type LeslieMode = "off" | "slow" | "fast";
export type ChordVoicing = "triad" | "seventh" | "ninth" | "power" | "octave";
export type PatternPresetId = string;
export type Drawbars9 = [number, number, number, number, number, number, number, number, number];

// What the instrument itself is made of. Each of the 33 has its own (lib/vstModels.ts); a sound may change a part of it: a rail instead of
// a pipe, a spring instead of a hall. All of it is optional in a sound, so the sounds saved before still open.
export interface Voicing {
  src: "va" | "table" | "spectral" | "vector" | "ppg" | "fm" | "additive" | "organ" | "choir" | "bowed" | "metal" | "string"; // what vibrates
  flt: "ladder" | "diode" | "ota" | "sem" | "ms20" | "lpg"; // Moog, 303, Roland/Prophet, Oberheim, Korg, Buchla
  space: "hall" | "plate" | "room" | "hansa" | "spring" | "gated" | "shimmer";
  chorusKind: "juno" | "ensemble" | "wide";
  driveKind: "tube" | "fold" | "bit8" | "bit12";
  metal: "pipe" | "rail" | "anvil" | "gong" | "glass" | "sheet" | "hammer" | "chain" | "spring";
  lfoShape: "sine" | "triangle" | "square" | "saw" | "random";
  mono: boolean;
  subSquare: boolean;
  drift: number; // cents: how far the oscillators wander
  width: number; // 0 mono .. 1 wide
  track: number; // how far the filter follows the keyboard
  comp: number; // how much of the lows the resonance leaves
  tape: number; // the reel: wow, flutter, slow start
  hpf: number; // Hz
  echoBeats: number;
  lfoBeats: number; // 0: the LFO runs at lfoRate; otherwise one turn in that many beats
  toCut: number; // how far the LFO moves each thing (lfoDepth and lfoTarget when absent): on a real panel each has its own slider
  toPitch: number;
  toAmp: number;
  toPan: number;
  toMorph: number;
  pwm: number;
  pwmMod: number;
  sync: number;
  ring: number;
  xmod: number;
  semi: number; // oscillator B, in semitones
  vowel: number; // 0 ou, 0.25 o, 0.5 a, 0.75 e, 1 i
  breath: number;
  mouth: number; // the size of the head: 0.85 a deep man, 1 a man, 1.15 a woman, 1.28 a child
  singers: number; // 1 alone .. 3 a group on each note
  say: "" | "m" | "n" | "l" | "b" | "d" | "t" | "h" | "s"; // the consonant before the vowel
  vowelFrom: number; // the vowel it starts from (« ou-a », « i-a »), -1: none
  vowelTime: number; // seconds from one to the other
  scan: number; // how far the envelope walks through the PPG waves
  tine: number; // the small hammer of an electric piano
  fAttack: number; // the filter's own envelope; the one of the sound when absent
  fDecay: number;
  fSustain: number;
  aDecay: number; // the volume's own envelope, when it differs (the 303 closes its filter, not its volume)
  aSustain: number;
  mix: number; // how loud the two oscillators are together; morph shares it between them
  tune: number; // semitones
  accent: number; // how hard an accented step bites
  perc2: boolean; // organ: the second harmonic instead of the third
  percSlow: boolean;
  twin: number; // a second synthesizer playing along, an octave up
  real: string; // a real recorded instrument of the sound disk (lib/audio/realSounds.ts); the oscillators play when it is not there
  gtr: GuitarId | ""; // a real guitar by physical model (lib/audio/guitarModel.ts) instead of the oscillators
  gtrAmp: Amp;
  gtrPick: number; // which pickup
  gtrMute: number; // the palm on the strings
  gtrHand: number; // where they are struck: 0 at the bridge, 1 over the hole
  gtrHard: number; // a finger or a hard pick
  grain: number; // how much of the sound is a cloud of short puffs of its waves
}

export interface VstParams extends Partial<Voicing> {
  as?: VstKind; // the instrument this sound was made for, when another one plays it
  trim?: number; // decibels: what makes this sound as loud as the others (lib/vstTrim.ts)
  wave: WaveTableId;
  waveB: WaveTableId;
  morph: number;
  morphY: number;
  unison: number;
  detune: number;
  subLevel: number;
  noiseLevel: number;
  octave: number;
  glide: number;
  filterMode: FilterMode;
  cutoff: number;
  resonance: number;
  envDepth: number;
  drive: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  lfoRate: number;
  lfoDepth: number;
  lfoTarget: LfoTarget;
  chorus: number;
  delay: number;
  reverb: number;
  sidechain: number;
  volume: number;
  arpMode: ArpMode;
  arpRate: ArpRate;
  swing: number;
  chordVoicing: ChordVoicing;
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  // FM-8 operator controls
  fmRatio: number;
  fmIndex: number;
  fmDecay: number;
  // Hammond B3 Organ drawbars & rotary
  drawbars: Drawbars9;
  leslie: LeslieMode;
  percussion: number;
  // Pluck & Harp Karplus-Strong controls
  damping: number;
  brightness: number;
}

export interface VstPreset {
  id: string;
  vst: VstKind;
  name: string;
  category: string;
  params: VstParams;
}

export const ALL_VSTS: readonly VstKind[] = [
  "serum",
  "juno",
  "moog",
  "alchemy",
  "tb303",
  "fm8",
  "organ",
  "pluck",
  "prophet",
  "obxa",
  "cs80",
  "solina",
  "arp2600",
  "stage73",
  "ms20",
  "buchla",
  "jupiter8",
  "synclavier",
  "emulator",
  "mellotron",
  "pigments",
  "wavestation",
  "ppgwave",
  "basildon",
  "hansa",
  "violator",
  "subtractor",
  "malstrom",
  "thor",
  "nnxt",
  "europa",
  "grain",
  "humana",
  "sh101",
  "sys100",
  "vp330",
  "d50",
  "jd800",
  "jp8000",
  "gtrelec",
  "gtrfolk",
  "gtrbass",
  "strings",
];

export const VST_META: Record<VstKind, { title: string; subtitle: string; accent: string; badge: string; era: string; lcd: string }> = {
  serum: {
    title: "Serum X",
    subtitle: "Wavetable & Supersaw · Chassis Titane 90s",
    accent: "oklch(0.80 0.14 205)",
    badge: "WAVETABLE",
    era: "1996 CYBER RACK",
    lcd: "OLED CYAN",
  },
  juno: {
    title: "Juno-106 Pro (Jun-6 V)",
    subtitle: "Polyphonique Analogique & Chorus BBD · Style Roland 1984",
    accent: "oklch(0.68 0.20 25)",
    badge: "JUNO 1984",
    era: "1984 ROLAND",
    lcd: "LED ROUGE",
  },
  moog: {
    title: "Mini V / Sub-37 Moog",
    subtitle: "Basse & Lead Mono Ladder · Boîtier Noyer & Bakélite",
    accent: "oklch(0.80 0.16 70)",
    badge: "MOOG LADDER",
    era: "1978 WALNUT",
    lcd: "AMBRE VINTAGE",
  },
  alchemy: {
    title: "Alchemy Spectral",
    subtitle: "Morphing Spectral 2D X/Y & Shimmer · Workstation 90s",
    accent: "oklch(0.76 0.16 260)",
    badge: "WORKSTATION",
    era: "1994 CHAMPAGNE",
    lcd: "LCD BLEU COBALT",
  },
  tb303: {
    title: "Acid V / TB-303 Pro",
    subtitle: "Ligne Acide Diode-Ladder, Accent & Slide · Boîtier Argent 1982",
    accent: "oklch(0.84 0.19 102)",
    badge: "ACID 1982",
    era: "1982 SILVER BOX",
    lcd: "LED ACID",
  },
  fm8: {
    title: "DX7 V / Sytrus FM-8",
    subtitle: "Synthèse FM 2-Opérateurs · Membrane Turquoise & LCD Vert 1983",
    accent: "oklch(0.78 0.15 162)",
    badge: "DX7 FM 1983",
    era: "1983 YAMAHA",
    lcd: "DOT-MATRIX VERT",
  },
  organ: {
    title: "B-3 V Hammond Pro",
    subtitle: "Orgue 9 Tirettes Harmoniques & Rotary Leslie · Console Acajou",
    accent: "oklch(0.79 0.15 55)",
    badge: "B-3 CONSOLE",
    era: "1974 MAHOGANY",
    lcd: "TUBE VU AMBRE",
  },
  pluck: {
    title: "CMI / Sakura Pluck",
    subtitle: "Modélisation Physique Cordes & Sampler · Fairlight CRT 1981",
    accent: "oklch(0.80 0.17 145)",
    badge: "FAIRLIGHT CRT",
    era: "1981 BEIGE CRT",
    lcd: "PHOSPHORE VERT",
  },
  prophet: {
    title: "Prophet-5 V",
    subtitle: "Polyphonique Analogique 5 Voix & Poly-Mod · Sequential Noyer 1978",
    accent: "oklch(0.70 0.21 28)",
    badge: "PROPHET-5",
    era: "1978 SEQUENTIAL",
    lcd: "7-SEG ROUGE",
  },
  obxa: {
    title: "OB-Xa V",
    subtitle: "Polyphonique Cuivres 80s & Unison Stéréo · Oberheim Rayures Bleues 1981",
    accent: "oklch(0.72 0.18 242)",
    badge: "OBERHEIM 81",
    era: "1981 BLUE STRIPE",
    lcd: "BLEU OBERHEIM",
  },
  cs80: {
    title: "CS-80 V",
    subtitle: "Flagship Vangelis, Cuivres Expressifs & Ring-Mod · Bronze Tolex 1977",
    accent: "oklch(0.78 0.17 48)",
    badge: "YAMAHA CS-80",
    era: "1977 BRONZE",
    lcd: "ORANGE ANALOG",
  },
  solina: {
    title: "Solina & Mellotron V",
    subtitle: "Ensemble Cordes BBD Triple-Chorus & Chœurs Bande · Teck 1974",
    accent: "oklch(0.82 0.13 85)",
    badge: "SOLINA TAPE",
    era: "1974 TEAK BBD",
    lcd: "CRÈME ANALOG",
  },
  arp2600: {
    title: "ARP 2600 V",
    subtitle: "Semi-Modulaire Patch & S&H · Noir & Orange 1971",
    accent: "oklch(0.75 0.20 42)",
    badge: "ARP 2600",
    era: "1971 SEMI-MOD",
    lcd: "ORANGE PATCH",
  },
  stage73: {
    title: "Stage-73 & Piano V",
    subtitle: "Fender Rhodes, Wurlitzer & Piano Club · Tolex & Chrome 1975",
    accent: "oklch(0.84 0.10 82)",
    badge: "STAGE-73 EP",
    era: "1975 CHROME",
    lcd: "TUBE CHROME",
  },
  ms20: {
    title: "MS-20 V",
    subtitle: "Double Filtre Résonant HP+LP Korg · Patch-Bay 1978",
    accent: "oklch(0.78 0.17 15)",
    badge: "KORG MS-20",
    era: "1978 PATCHBAY",
    lcd: "ROUGE KORG",
  },
  buchla: {
    title: "Buchla Easel V",
    subtitle: "Wavefolder West-Coast & Low-Pass Gate · Bleu Cobalt & Jaune 1973",
    accent: "oklch(0.84 0.18 98)",
    badge: "WEST COAST",
    era: "1973 BUCHLA",
    lcd: "BANANA LED",
  },
  jupiter8: {
    title: "JUP-8 V (Jupiter-8)",
    subtitle: "Polyphonique 8 Voix Roland & Cross-Mod · Alu & Touches Orange/Bleu 1981",
    accent: "oklch(0.75 0.19 42)",
    badge: "ROLAND JUP-8",
    era: "1981 JUPITER",
    lcd: "7-SEG ROUGE",
  },
  synclavier: {
    title: "Synclavier V",
    subtitle: "Synthèse Additive + FM NED · Aluminium Champagne & Bois 1980",
    accent: "oklch(0.70 0.21 24)",
    badge: "SYNCLAVIER II",
    era: "1980 NED DIGITAL",
    lcd: "LED CRAMOISI",
  },
  emulator: {
    title: "Emulator II V",
    subtitle: "Sampler 12-Bit & Filtre Analogique · Bleu Ardoise & Disquettes 5.25\" 1984",
    accent: "oklch(0.78 0.17 152)",
    badge: "E-MU 12-BIT",
    era: "1984 FLOPPY",
    lcd: "LCD VERT 16x2",
  },
  mellotron: {
    title: "Mellotron M400 V",
    subtitle: "Lecteur de Bandes Magnétiques 3 Pistes · Cabinet Ivoire 1970",
    accent: "oklch(0.72 0.18 22)",
    badge: "TAPE M400",
    era: "1970 ANALOG TAPE",
    lcd: "VU BANDE",
  },
  pigments: {
    title: "Pigments Polychrome V",
    subtitle: "Synthé Hybride Wavetable & Granulaire · Châssis Obsidienne & Macros",
    accent: "oklch(0.79 0.18 320)",
    badge: "POLYCHROME",
    era: "ARTURIA MODERN",
    lcd: "OLED NEON",
  },
  wavestation: {
    title: "Wavestation / Prophet VS",
    subtitle: "Synthèse Vectorielle 4 Coins A/B/C/D · Rack Noir & Or 1990",
    accent: "oklch(0.80 0.14 176)",
    badge: "VECTOR 4D",
    era: "1990 VECTOR",
    lcd: "DOT-MATRIX",
  },
  ppgwave: {
    title: "PPG Wave 2.2 V · DM",
    subtitle: "Wavetables 8-Bit Allemandes & Filtre Analogique · Bleu Prusse 1982",
    accent: "oklch(0.76 0.17 240)",
    badge: "PPG WAVE 2.2",
    era: "1982 BERLIN",
    lcd: "LED ROUGE WT",
  },
  basildon: {
    title: "DM-101 Basildon Analog V",
    subtitle: "System-100M / Pro-One · Hooks Speak & Spell à Memento Mori 1981–2023",
    accent: "oklch(0.68 0.22 22)",
    badge: "DM-101",
    era: "1981–23 BASILDON",
    lcd: "VIOLATOR LED",
  },
  hansa: {
    title: "Hansa Industrial Clang V",
    subtitle: "Percussions Métalliques, Enclumes & Rails Fairlight · Hansa Berlin 1983",
    accent: "oklch(0.84 0.18 88)",
    badge: "HANSA BERLIN",
    era: "1983 INDUSTRIAL",
    lcd: "AMBRE METAL",
  },
  violator: {
    title: "Violator Dark Choir & Strings V",
    subtitle: "Chœurs Gothiques, Nappes M1 / D-50 & Cordes · Édition Rose Noire 1990",
    accent: "oklch(0.74 0.18 250)",
    badge: "VIOLATOR 90",
    era: "1990 GOTHIC",
    lcd: "D-50 BLEU GLACE",
  },
  subtractor: { title: "Subtractor", subtitle: "Synthé polyphonique du rack Reason · Bleu canard sur alu brossé", accent: "oklch(0.72 0.09 210)", badge: "SUBTRACTIVE", era: "2000 RACK", lcd: "PATCH" },
  malstrom: { title: "Malström", subtitle: "Synthèse par table de grains · Vert, boutons jaunes et bleus", accent: "oklch(0.78 0.15 145)", badge: "GRAINTABLE", era: "2002 RACK", lcd: "GRAINTABLE" },
  thor: { title: "Thor", subtitle: "Synthé polysonique semi-modulaire · Trois oscillateurs au choix, matrice et 16 pas", accent: "oklch(0.78 0.16 55)", badge: "POLYSONIC", era: "2007 RACK", lcd: "PROGRAMMER" },
  nnxt: { title: "NN-XT", subtitle: "Échantillonneur multi-couches · Vert olive et grand écran bleu", accent: "oklch(0.82 0.11 195)", badge: "SAMPLER", era: "2002 RACK", lcd: "KEY MAP" },
  europa: { title: "Europa", subtitle: "Synthé à formes mouvantes · Rouge vif, filtre spectral et harmoniques", accent: "oklch(0.7 0.21 28)", badge: "SHAPESHIFTING", era: "2017 RACK", lcd: "WAVE" },
  grain: { title: "Grain", subtitle: "Manipulateur d'échantillons par grains · Bleu pâle et crème", accent: "oklch(0.76 0.1 225)", badge: "GRANULAR", era: "2018 RACK", lcd: "SAMPLE" },
  sh101: { title: "SH-101", subtitle: "Synthé mono gris · un oscillateur, un sous-oscillateur", accent: "oklch(0.8 0.02 250)", badge: "ROLAND", era: "1982 MONO", lcd: "MONO SYNTH" },
  sys100: { title: "System-100M", subtitle: "Modulaire à câbles · synchro, anneau, hasard", accent: "oklch(0.78 0.12 60)", badge: "ROLAND", era: "1979 MODULAR", lcd: "PATCH CORDS" },
  vp330: { title: "VP-330 Vocoder Plus", subtitle: "Chœurs et cordes à ensemble", accent: "oklch(0.8 0.13 65)", badge: "ROLAND", era: "1979 CHOIR", lcd: "HUMAN VOICE" },
  d50: { title: "D-50", subtitle: "Numérique · quatre sons mêlés au joystick", accent: "oklch(0.82 0.1 200)", badge: "ROLAND", era: "1987 DIGITAL", lcd: "LINEAR SYNTH" },
  jd800: { title: "JD-800", subtitle: "Un curseur par réglage · brillant des années 90", accent: "oklch(0.84 0.11 175)", badge: "ROLAND", era: "1991 DIGITAL", lcd: "FOUR TONES" },
  jp8000: { title: "JP-8000", subtitle: "Scies empilées · trance et hoover", accent: "oklch(0.8 0.1 250)", badge: "ROLAND", era: "1996 VIRTUAL", lcd: "SUPER SAW" },
  gtrelec: { title: "Guitares électriques", subtitle: "Sept guitares, six amplis · cordes modélisées", accent: "oklch(0.78 0.14 55)", badge: "GUITAR", era: "1950-1965", lcd: "STRINGS" },
  gtrfolk: { title: "Guitares acoustiques", subtitle: "Folk, jumbo, nylon, résonateur · cordes modélisées", accent: "oklch(0.8 0.1 75)", badge: "GUITAR", era: "1931-1970", lcd: "STRINGS" },
  gtrbass: { title: "Basses", subtitle: "Trois basses électriques et une contrebasse", accent: "oklch(0.76 0.13 35)", badge: "BASS", era: "1957-1976", lcd: "STRINGS" },
  strings: { title: "Cordes d'orchestre", subtitle: "Violons, altos, violoncelles, contrebasses et grand orchestre · vrais enregistrements", accent: "oklch(0.83 0.13 205)", badge: "STRINGS", era: "ORCHESTRA", lcd: "REAL STRINGS" },
  humana: { title: "Humana", subtitle: "Ensemble de voix · Parchemin et laiton", accent: "oklch(0.8 0.08 75)", badge: "VOCAL", era: "2016 RACK", lcd: "VOICES" },
};

export const BASE_PARAMS: VstParams = {
  wave: "saw",
  waveB: "supersaw",
  morph: 0.35,
  morphY: 0.5,
  unison: 2,
  detune: 12,
  subLevel: 0.2,
  noiseLevel: 0,
  octave: 0,
  glide: 0,
  filterMode: "lowpass",
  cutoff: 2400,
  resonance: 3.5,
  envDepth: 2200,
  drive: 0.12,
  attack: 0.01,
  decay: 0.3,
  sustain: 0.65,
  release: 0.4,
  lfoRate: 3.5,
  lfoDepth: 0,
  lfoTarget: "cutoff",
  chorus: 0.2,
  delay: 0.15,
  reverb: 0.2,
  sidechain: 0.25,
  volume: 0.85,
  arpMode: "off",
  arpRate: "1/8",
  swing: 0,
  chordVoicing: "seventh",
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  fmRatio: 2,
  fmIndex: 260,
  fmDecay: 0.28,
  drawbars: [8, 8, 8, 0, 0, 0, 0, 0, 0],
  leslie: "slow",
  percussion: 0.35,
  damping: 0.22,
  brightness: 0.72,
};

// Where the panel of each instrument stands when a sound says nothing: a Juno has one oscillator per voice, a harp has no sub-oscillator.
const OFF = { subLevel: 0, unison: 1, detune: 0, chorus: 0, delay: 0 };
const STRUNG: Partial<VstParams> = { ...OFF, cutoff: 16000, resonance: 0.6, envDepth: 0, drive: 0, attack: 0.001, decay: 1, sustain: 1, release: 0.22, lfoDepth: 0, reverb: 0.12, noiseLevel: 0 };
const VST_BASE: Record<VstKind, Partial<VstParams>> = {
  serum: {}, alchemy: { subLevel: 0 }, pigments: { subLevel: 0 }, wavestation: { subLevel: 0, unison: 1 }, ppgwave: { subLevel: 0, resonance: 2 },
  juno: { unison: 1, detune: 0, chorus: 0.55, delay: 0 }, jupiter8: { subLevel: 0, unison: 1, delay: 0 }, prophet: { subLevel: 0, unison: 1, chorus: 0 }, obxa: { subLevel: 0, chorus: 0 }, cs80: { subLevel: 0, delay: 0 }, solina: { ...OFF, chorus: 0.8, resonance: 1, envDepth: 0 },
  moog: { ...OFF, detune: 8, subLevel: 0.25, reverb: 0.06 }, tb303: { ...OFF, reverb: 0.05, morph: 0 }, arp2600: { ...OFF, detune: 6 }, ms20: { ...OFF, detune: 6, reverb: 0.1 }, buchla: { ...OFF, resonance: 1 }, basildon: { subLevel: 0, unison: 1, detune: 7, chorus: 0, delay: 0 },
  fm8: { ...OFF, detune: 4, resonance: 1 }, stage73: { ...OFF, resonance: 1, chorus: 0.15, fmRatio: 1, fmIndex: 110, fmDecay: 0.5 }, synclavier: { ...OFF, resonance: 1 }, organ: { ...OFF, resonance: 1, envDepth: 0 }, pluck: { ...OFF, resonance: 1 },
  emulator: { subLevel: 0, unison: 1, detune: 6, chorus: 0, delay: 0 }, mellotron: { ...OFF, detune: 6, resonance: 1, envDepth: 0, noiseLevel: 0.012 }, hansa: { ...OFF, resonance: 1, attack: 0.002 }, violator: { subLevel: 0, unison: 1, delay: 0, resonance: 1.2 },
  subtractor: { ...OFF, detune: 5, resonance: 2 }, malstrom: { subLevel: 0, unison: 1, chorus: 0, resonance: 2 }, thor: { subLevel: 0, unison: 1, detune: 6, chorus: 0 }, nnxt: { ...OFF, resonance: 1, envDepth: 600 },
  europa: { subLevel: 0, unison: 3, detune: 16, chorus: 0 }, grain: { subLevel: 0, unison: 1, chorus: 0, resonance: 1 }, humana: { ...OFF, detune: 9, resonance: 1, envDepth: 200, reverb: 0.5 },
  sh101: { ...OFF, subLevel: 0.4, morph: 0.5, wave: "square", waveB: "saw", reverb: 0.05 }, sys100: { ...OFF, detune: 6, reverb: 0.12, waveB: "saw" }, vp330: { ...OFF, wave: "formant", waveB: "saw", morph: 0.3, chorus: 0.8, resonance: 1, envDepth: 0, reverb: 0.3 },
  d50: { ...OFF, resonance: 1, chorus: 0.35, reverb: 0.4, envDepth: 600 }, jd800: { subLevel: 0, unison: 2, detune: 8, chorus: 0.3, delay: 0, reverb: 0.25 }, jp8000: { subLevel: 0, unison: 7, detune: 20, chorus: 0.2, delay: 0.1, wave: "supersaw", waveB: "square", morph: 0.15 },
  gtrelec: STRUNG, gtrfolk: { ...STRUNG, reverb: 0.16 }, gtrbass: { ...STRUNG, reverb: 0.03 },
  strings: { ...OFF, wave: "saw", waveB: "saw", morph: 0.5, unison: 3, detune: 14, cutoff: 14000, resonance: 0.6, envDepth: 0, attack: 0.06, decay: 0.5, sustain: 1, release: 0.7, reverb: 0.28, noiseLevel: 0, lfoRate: 5.2, lfoDepth: 0 },
};
const mk = (id: string, vst: VstKind, name: string, category: string, patch: Partial<VstParams>): VstPreset => ({
  id,
  vst,
  name,
  category,
  params: { ...BASE_PARAMS, ...VST_BASE[vst], ...patch },
});

export const VST_PRESETS: readonly VstPreset[] = [
  // ---- SERUM X (8) ----
  mk("serum-supersaw", "serum", "Hyper Supersaw", "Lead", { wave: "supersaw", waveB: "saw", morph: 0.35, unison: 5, detune: 28, cutoff: 7800, resonance: 2.5, envDepth: 2600, drive: 0.18, attack: 0.008, decay: 0.25, sustain: 0.8, release: 0.45, chorus: 0.35, delay: 0.22, reverb: 0.32, sidechain: 0.45, eqHigh: 2 }),
  mk("serum-future-bass", "serum", "Future Bass Chord", "Chord", { wave: "supersaw", waveB: "square", morph: 0.45, unison: 4, detune: 22, cutoff: 1400, resonance: 5.5, envDepth: 5200, attack: 0.015, decay: 0.38, sustain: 0.45, release: 0.35, lfoRate: 5.5, lfoDepth: 0.35, chorus: 0.3, reverb: 0.38, sidechain: 0.72, arpMode: "chord", chordVoicing: "ninth" }),
  mk("serum-wobble", "serum", "Dubstep Wobble", "Bass", { wave: "metallic", waveB: "square", morph: 0.6, unison: 3, detune: 16, subLevel: 0.65, octave: -1, cutoff: 420, resonance: 10.5, envDepth: 2800, drive: 0.62, lfoRate: 4.2, lfoDepth: 0.85, lfoTarget: "cutoff", chorus: 0.1, delay: 0.12, reverb: 0.15, sidechain: 0.35, eqLow: 3 }),
  mk("serum-melodic-pluck", "serum", "Melodic Techno Pluck", "Pluck", { wave: "saw", waveB: "bell", morph: 0.3, unison: 3, detune: 14, cutoff: 650, resonance: 4.5, envDepth: 5800, attack: 0.004, decay: 0.18, sustain: 0.08, release: 0.28, delay: 0.48, reverb: 0.35, sidechain: 0.4, arpMode: "up", arpRate: "1/16" }),
  mk("serum-glass-bell", "serum", "Glass Bell Arp", "Bell", { wave: "bell", waveB: "triangle", morph: 0.35, unison: 2, detune: 9, octave: 1, cutoff: 9500, resonance: 2, envDepth: 1200, attack: 0.003, decay: 0.42, sustain: 0.15, release: 0.9, chorus: 0.3, delay: 0.42, reverb: 0.55, arpMode: "updown", arpRate: "1/8" }),
  mk("serum-cyber-lead", "serum", "Cyber Formant Lead", "Lead", { sync: 0.3, wave: "formant", waveB: "metallic", morph: 0.5, unison: 3, detune: 18, glide: 0.08, cutoff: 3400, resonance: 7.5, envDepth: 3200, drive: 0.42, attack: 0.006, decay: 0.2, sustain: 0.75, release: 0.25, delay: 0.32, reverb: 0.25 }),
  mk("serum-deep-reese", "serum", "Deep Reese", "Bass", { wave: "saw", waveB: "supersaw", morph: 0.5, unison: 4, detune: 32, subLevel: 0.7, octave: -1, glide: 0.14, cutoff: 580, resonance: 4.2, envDepth: 900, drive: 0.35, attack: 0.04, decay: 0.4, sustain: 0.85, release: 0.5, chorus: 0.4, sidechain: 0.5, eqLow: 4 }),
  mk("serum-rave-stab", "serum", "Rave Hoover Stab", "Stab", { lfoTarget: "morph", wave: "supersaw", waveB: "organ", morph: 0.4, unison: 5, detune: 38, cutoff: 4200, resonance: 5, envDepth: 4200, drive: 0.55, attack: 0.004, decay: 0.14, sustain: 0.15, release: 0.18, delay: 0.35, reverb: 0.42, arpMode: "chord", chordVoicing: "power" }),

  // ---- JUNO-106 PRO (8) ----
  mk("juno-80s-brass", "juno", "80s Analog Brass", "Brass", { wave: "saw", waveB: "square", morph: 0.25, unison: 2, detune: 11, subLevel: 0.25, cutoff: 1450, resonance: 3.5, envDepth: 3600, attack: 0.045, decay: 0.35, sustain: 0.72, release: 0.35, chorus: 0.65, delay: 0.18, reverb: 0.35 }),
  mk("juno-lush-pad", "juno", "Lush Juno Pad", "Pad", { wave: "saw", waveB: "triangle", morph: 0.4, unison: 3, detune: 16, subLevel: 0.3, cutoff: 1900, resonance: 2.2, envDepth: 1200, attack: 0.55, decay: 0.8, sustain: 0.85, release: 1.4, chorus: 0.85, delay: 0.25, reverb: 0.55, sidechain: 0.4 }),
  mk("juno-synthwave-bass", "juno", "Synthwave Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.35, unison: 2, detune: 8, subLevel: 0.6, octave: -1, cutoff: 780, resonance: 5, envDepth: 2800, drive: 0.25, attack: 0.004, decay: 0.18, sustain: 0.35, release: 0.16, chorus: 0.45, arpRate: "1/16" }),
  mk("juno-italo-pluck", "juno", "Italo Disco Pluck", "Pluck", { wave: "square", waveB: "saw", morph: 0.5, unison: 2, detune: 10, cutoff: 1100, resonance: 4, envDepth: 4200, attack: 0.003, decay: 0.16, sustain: 0.1, release: 0.22, chorus: 0.7, delay: 0.38, reverb: 0.28, arpMode: "up", arpRate: "1/8" }),
  mk("juno-dream-strings", "juno", "Dreamy Strings", "Strings", { wave: "supersaw", waveB: "triangle", morph: 0.35, unison: 4, detune: 19, cutoff: 3200, resonance: 1.8, envDepth: 900, attack: 0.45, decay: 0.6, sustain: 0.9, release: 1.2, chorus: 0.9, reverb: 0.52 }),
  mk("juno-house-organ", "juno", "House Organ Stab", "Stab", { wave: "organ", waveB: "square", morph: 0.3, unison: 2, detune: 7, subLevel: 0.35, cutoff: 3800, resonance: 2.8, envDepth: 2200, attack: 0.004, decay: 0.14, sustain: 0.2, release: 0.15, chorus: 0.55, delay: 0.3, reverb: 0.32, arpMode: "chord" }),
  mk("juno-warm-keys", "juno", "Warm Poly Keys", "Keys", { wave: "triangle", waveB: "saw", morph: 0.3, unison: 2, detune: 6, cutoff: 2600, resonance: 2, envDepth: 1900, attack: 0.008, decay: 0.45, sustain: 0.4, release: 0.55, chorus: 0.6, delay: 0.22, reverb: 0.38 }),
  mk("juno-midnight-arp", "juno", "Midnight Arp", "Arp", { wave: "saw", waveB: "square", morph: 0.4, unison: 2, detune: 12, cutoff: 1300, resonance: 6, envDepth: 3800, attack: 0.005, decay: 0.19, sustain: 0.18, release: 0.25, chorus: 0.75, delay: 0.45, reverb: 0.35, arpMode: "updown", arpRate: "1/16" }),
  mk("juno-dm-enjoy-pad", "juno", "DM · Enjoy Silence Pad", "Pad", { wave: "saw", waveB: "square", morph: 0.35, pwmMod: 0.2, subLevel: 0.15, cutoff: 1500, resonance: 1.6, envDepth: 900, attack: 0.9, decay: 1.2, sustain: 0.9, release: 2, chorus: 0.8, reverb: 0.55, delay: 0 }),
  mk("juno-dm-not-tonight", "juno", "DM · But Not Tonight Arp", "Arp", { wave: "square", waveB: "saw", morph: 0.2, cutoff: 2600, resonance: 4, envDepth: 2200, attack: 0.002, decay: 0.24, sustain: 0.3, release: 0.16, arpMode: "updown", arpRate: "1/16", chorus: 0.5, delay: 0.2, reverb: 0.3, subLevel: 0 }),
  mk("juno-dm-route66", "juno", "DM · Route 66 Synthpop", "Bass", { wave: "saw", waveB: "square", morph: 0.3, subLevel: 0.6, octave: -1, cutoff: 520, resonance: 5, envDepth: 1600, attack: 0.002, decay: 0.24, sustain: 0.4, release: 0.12, chorus: 0.3, delay: 0, reverb: 0.08, eqLow: 2 }),

  // ---- SUB-37 MOOG (8) ----
  mk("moog-sub-punch", "moog", "Moog Sub Punch", "Bass", { wave: "saw", waveB: "triangle", morph: 0.3, unison: 1, detune: 6, subLevel: 0.85, octave: -1, glide: 0.03, cutoff: 420, resonance: 4.5, envDepth: 2400, drive: 0.42, attack: 0.003, decay: 0.22, sustain: 0.45, release: 0.14, chorus: 0, delay: 0, reverb: 0.04, sidechain: 0.55, eqLow: 4 }),
  mk("moog-rolling-techno", "moog", "Rolling Techno Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.4, unison: 2, detune: 9, subLevel: 0.7, octave: -1, glide: 0.02, cutoff: 520, resonance: 6.5, envDepth: 3200, drive: 0.55, attack: 0.002, decay: 0.13, sustain: 0.18, release: 0.1, sidechain: 0.65, arpRate: "1/16", eqLow: 3 }),
  mk("moog-funky-slap", "moog", "Funky Slap Mono", "Bass", { wave: "square", waveB: "saw", morph: 0.45, unison: 1, subLevel: 0.5, octave: -1, glide: 0.06, cutoff: 680, resonance: 8.5, envDepth: 4800, drive: 0.35, attack: 0.003, decay: 0.15, sustain: 0.22, release: 0.12, chorus: 0.15 }),
  mk("moog-acid-glide", "moog", "Acid Glide 37", "Acid", { wave: "saw", waveB: "square", morph: 0.25, unison: 1, subLevel: 0.35, octave: -1, glide: 0.14, cutoff: 480, resonance: 13.5, envDepth: 5500, drive: 0.68, attack: 0.003, decay: 0.19, sustain: 0.12, release: 0.15, delay: 0.28, reverb: 0.18 }),
  mk("moog-berlin-rumble", "moog", "Dark Berlin Rumble", "Sub", { wave: "triangle", waveB: "saw", morph: 0.25, unison: 2, detune: 14, subLevel: 0.95, octave: -2, cutoff: 260, resonance: 5.5, envDepth: 850, drive: 0.6, attack: 0.015, decay: 0.35, sustain: 0.7, release: 0.3, reverb: 0.28, sidechain: 0.75, eqLow: 5 }),
  mk("moog-italo-octave", "moog", "Italo Octave Drive", "Bass", { wave: "saw", waveB: "saw", morph: 0.5, unison: 2, detune: 10, subLevel: 0.6, octave: -1, cutoff: 950, resonance: 5, envDepth: 3400, drive: 0.4, attack: 0.003, decay: 0.16, sustain: 0.25, release: 0.12, chorus: 0.2, arpMode: "up", arpRate: "1/16" }),
  mk("moog-electro-lead", "moog", "Electro Saw Lead", "Lead", { morph: 0.4, waveB: "square", wave: "saw", unison: 2, detune: 15, glide: 0.11, cutoff: 3400, resonance: 6, envDepth: 2800, drive: 0.48, attack: 0.006, decay: 0.25, sustain: 0.75, release: 0.25, delay: 0.32, reverb: 0.22 }),
  mk("moog-deep-house-sub", "moog", "Deep House Sub", "Sub", { wave: "triangle", waveB: "organ", morph: 0.25, unison: 1, subLevel: 0.9, octave: -1, cutoff: 340, resonance: 2.5, envDepth: 1400, drive: 0.22, attack: 0.005, decay: 0.28, sustain: 0.4, release: 0.2, sidechain: 0.5, eqLow: 4 }),

  // ---- ALCHEMY PAD (8) ----
  mk("alchemy-shimmer", "alchemy", "Ethereal Shimmer", "Pad", { wave: "bell", waveB: "supersaw", morph: 0.55, morphY: 0.8, unison: 4, detune: 24, cutoff: 4200, resonance: 2.2, envDepth: 1400, attack: 0.85, decay: 1.1, sustain: 0.88, release: 2.4, lfoRate: 0.45, lfoDepth: 0.25, lfoTarget: "pan", chorus: 0.65, delay: 0.48, reverb: 0.82, sidechain: 0.35 }),
  mk("alchemy-cinematic", "alchemy", "Cinematic Swell", "Swell", { wave: "supersaw", waveB: "formant", morph: 0.5, morphY: 0.6, unison: 5, detune: 26, subLevel: 0.45, cutoff: 1400, resonance: 3.5, envDepth: 3600, attack: 1.4, decay: 1.2, sustain: 0.9, release: 2.2, chorus: 0.55, delay: 0.35, reverb: 0.78 }),
  mk("alchemy-cathedral", "alchemy", "Cathedral Organ Pad", "Choir", { wave: "organ", waveB: "formant", morph: 0.6, morphY: 0.7, unison: 4, detune: 18, cutoff: 2600, resonance: 2, envDepth: 800, attack: 0.65, decay: 0.8, sustain: 0.92, release: 2.6, chorus: 0.6, delay: 0.3, reverb: 0.88 }),
  mk("alchemy-dark-drone", "alchemy", "Dark Techno Drone", "Drone", { wave: "metallic", waveB: "saw", morph: 0.45, morphY: 0.3, unison: 4, detune: 34, subLevel: 0.65, octave: -1, cutoff: 750, resonance: 7, envDepth: 1100, drive: 0.38, attack: 0.7, decay: 1.0, sustain: 0.85, release: 1.8, lfoRate: 0.3, lfoDepth: 0.45, reverb: 0.72, sidechain: 0.5 }),
  mk("alchemy-lofi-tape", "alchemy", "Lo-Fi Tape Cloud", "Texture", { wave: "triangle", waveB: "formant", morph: 0.4, morphY: 0.4, unison: 3, detune: 22, cutoff: 1600, resonance: 3, envDepth: 600, drive: 0.28, attack: 0.35, decay: 0.7, sustain: 0.75, release: 1.4, lfoRate: 1.6, lfoDepth: 0.2, lfoTarget: "pitch", chorus: 0.75, delay: 0.4, reverb: 0.62 }),
  mk("alchemy-cosmic-choir", "alchemy", "Cosmic Choir", "Choir", { wave: "formant", waveB: "bell", morph: 0.45, morphY: 0.75, unison: 4, detune: 20, cutoff: 3400, resonance: 4.5, envDepth: 1200, attack: 0.75, decay: 0.9, sustain: 0.88, release: 2.1, chorus: 0.7, delay: 0.38, reverb: 0.84 }),
  mk("alchemy-crystal-cloud", "alchemy", "Crystal Pluck Cloud", "Pluck", { wave: "bell", waveB: "metallic", morph: 0.35, morphY: 0.85, unison: 3, detune: 15, octave: 1, cutoff: 6400, resonance: 3, envDepth: 2800, attack: 0.015, decay: 0.45, sustain: 0.2, release: 1.9, chorus: 0.45, delay: 0.62, reverb: 0.78, arpMode: "random", arpRate: "1/8" }),
  mk("alchemy-sunset", "alchemy", "Sunset Horizon", "Pad", { wave: "saw", waveB: "bell", morph: 0.38, morphY: 0.65, unison: 4, detune: 18, subLevel: 0.35, cutoff: 2400, resonance: 2.5, envDepth: 1600, attack: 0.6, decay: 0.9, sustain: 0.85, release: 1.8, chorus: 0.68, delay: 0.42, reverb: 0.72, sidechain: 0.35 }),

  // ---- TB-303 ACID PRO (8) ----
  mk("tb303-rave-squelch", "tb303", "Rave Squelch 303", "Acid", { wave: "saw", waveB: "square", morph: 0, unison: 1, subLevel: 0.25, octave: -1, glide: 0.09, cutoff: 340, resonance: 15.5, envDepth: 5600, drive: 0.62, attack: 0.002, decay: 0.22, sustain: 0.08, release: 0.11, delay: 0.32, reverb: 0.18, sidechain: 0.45, arpRate: "1/16", eqLow: 3, eqHigh: 3 }),
  mk("tb303-detroit-square", "tb303", "Detroit Square Acid", "Acid", { wave: "square", waveB: "saw", morph: 0, unison: 1, subLevel: 0.35, octave: -1, glide: 0.11, cutoff: 420, resonance: 13.5, envDepth: 4800, drive: 0.52, attack: 0.002, decay: 0.28, sustain: 0.12, release: 0.14, delay: 0.38, reverb: 0.22, arpRate: "1/16", eqLow: 4 }),
  mk("tb303-warehouse-scream", "tb303", "Warehouse Scream", "Hard", { wave: "saw", waveB: "saw", morph: 0, unison: 1, octave: -1, glide: 0.14, cutoff: 580, resonance: 17.5, envDepth: 7200, drive: 0.88, attack: 0.002, decay: 0.19, sustain: 0.1, release: 0.09, delay: 0.25, reverb: 0.24, sidechain: 0.55, eqMid: 3, eqHigh: 4 }),
  mk("tb303-psy-goa", "tb303", "Liquid Goa Psy", "Psy", { wave: "saw", waveB: "square", morph: 0.15, unison: 1, octave: 0, glide: 0.07, cutoff: 650, resonance: 16, envDepth: 6400, drive: 0.55, attack: 0.002, decay: 0.14, sustain: 0.06, release: 0.08, lfoRate: 6, lfoDepth: 0.35, delay: 0.48, reverb: 0.3, arpRate: "1/16" }),
  mk("tb303-hypno-sub", "tb303", "Hypnotic Sub 303", "Deep", { wave: "square", waveB: "triangle", morph: 0.2, unison: 1, subLevel: 0.7, octave: -1, glide: 0.05, cutoff: 260, resonance: 10.5, envDepth: 2800, drive: 0.38, attack: 0.003, decay: 0.32, sustain: 0.18, release: 0.15, sidechain: 0.6, eqLow: 5 }),
  mk("tb303-minimal-pluck", "tb303", "Minimal Berlin Pluck", "Minimal", { wave: "saw", waveB: "saw", morph: 0, unison: 1, octave: -1, glide: 0.04, cutoff: 480, resonance: 11.5, envDepth: 3900, drive: 0.28, attack: 0.002, decay: 0.11, sustain: 0.04, release: 0.07, delay: 0.42, reverb: 0.2, arpRate: "1/16" }),
  mk("tb303-overdrive-fuzz", "tb303", "Fuzzbox Hardcore", "Hard", { wave: "square", waveB: "metallic", morph: 0.2, unison: 1, octave: -1, glide: 0.12, cutoff: 720, resonance: 15, envDepth: 5800, drive: 0.95, attack: 0.002, decay: 0.24, sustain: 0.2, release: 0.12, reverb: 0.18, eqLow: 3, eqMid: 4 }),
  mk("tb303-electro-bubble", "tb303", "Electro Bubble", "Electro", { wave: "saw", waveB: "square", morph: 0.3, unison: 1, octave: 0, glide: 0.08, cutoff: 520, resonance: 14, envDepth: 5100, drive: 0.42, attack: 0.002, decay: 0.17, sustain: 0.08, release: 0.12, chorus: 0.25, delay: 0.35, arpMode: "up", arpRate: "1/16" }),

  // ---- SYTRUS FM-8 (8) ----
  mk("fm8-uk-donk", "fm8", "UK Garage Donk", "Bass", { fmRatio: 2, fmIndex: 620, fmDecay: 0.14, octave: -1, cutoff: 4800, resonance: 2.5, envDepth: 1800, drive: 0.32, attack: 0.002, decay: 0.22, sustain: 0.15, release: 0.14, sidechain: 0.55, eqLow: 4 }),
  mk("fm8-growl-bass", "fm8", "Neuro FM Growl", "Bass", { fmRatio: 1.5, fmIndex: 880, fmDecay: 0.45, subLevel: 0.65, octave: -1, glide: 0.09, cutoff: 1400, resonance: 7.5, envDepth: 3200, drive: 0.72, lfoRate: 3.5, lfoDepth: 0.65, chorus: 0.25, sidechain: 0.5, eqMid: 3 }),
  mk("fm8-dx-epiano", "fm8", "Crystal E-Piano", "Keys", { fmRatio: 1, fmIndex: 280, fmDecay: 0.55, cutoff: 7600, resonance: 1.2, envDepth: 800, attack: 0.003, decay: 0.75, sustain: 0.28, release: 0.65, chorus: 0.48, delay: 0.22, reverb: 0.38 }),
  mk("fm8-house-organ", "fm8", "M1 FM House Bass", "Organ", { fmRatio: 3, fmIndex: 440, fmDecay: 0.12, subLevel: 0.45, octave: -1, cutoff: 5200, resonance: 2, envDepth: 1400, attack: 0.002, decay: 0.2, sustain: 0.22, release: 0.14, chorus: 0.3, delay: 0.18, reverb: 0.2, sidechain: 0.45 }),
  mk("fm8-glass-bell", "fm8", "Tubular FM Bell", "Bell", { fmRatio: 3.5, fmIndex: 520, fmDecay: 0.9, octave: 1, cutoff: 11000, resonance: 1.5, envDepth: 600, attack: 0.002, decay: 1.1, sustain: 0.1, release: 1.4, chorus: 0.35, delay: 0.45, reverb: 0.62 }),
  mk("fm8-metallic-stab", "fm8", "Techno Metal Stab", "Stab", { fmRatio: 5, fmIndex: 760, fmDecay: 0.16, cutoff: 3800, resonance: 5.5, envDepth: 3200, drive: 0.45, attack: 0.002, decay: 0.18, sustain: 0.08, release: 0.25, delay: 0.45, reverb: 0.48, arpMode: "chord" }),
  mk("fm8-cyber-pluck", "fm8", "Sytrus Cyber Pluck", "Pluck", { fmRatio: 2, fmIndex: 490, fmDecay: 0.1, cutoff: 6400, resonance: 3, envDepth: 2200, attack: 0.002, decay: 0.16, sustain: 0.08, release: 0.24, delay: 0.38, reverb: 0.32, arpMode: "up", arpRate: "1/16" }),
  mk("fm8-deep-sub", "fm8", "Warm FM Sub", "Sub", { fmRatio: 1, fmIndex: 190, fmDecay: 0.18, subLevel: 0.75, octave: -1, cutoff: 900, resonance: 2, envDepth: 1100, drive: 0.25, attack: 0.004, decay: 0.32, sustain: 0.55, release: 0.18, sidechain: 0.6, eqLow: 5 }),

  // ---- HAMMOND B3 PRO (8) ----
  mk("organ-house-m1", "organ", "Classic House Organ", "House", { drawbars: [8, 0, 8, 8, 0, 0, 0, 0, 0], leslie: "slow", percussion: 0.65, cutoff: 6800, resonance: 1.4, drive: 0.22, attack: 0.004, decay: 0.18, sustain: 0.45, release: 0.18, chorus: 0.35, delay: 0.25, reverb: 0.28, sidechain: 0.45 }),
  mk("organ-gospel-full", "organ", "Full Gospel B3", "Gospel", { drawbars: [8, 8, 8, 8, 6, 8, 4, 6, 8], leslie: "fast", percussion: 0.45, cutoff: 8200, resonance: 1.5, drive: 0.38, attack: 0.008, decay: 0.3, sustain: 0.9, release: 0.32, chorus: 0.4, reverb: 0.45 }),
  mk("organ-jazz-888", "organ", "Jimmy Jazz 888", "Jazz", { drawbars: [8, 8, 8, 0, 0, 0, 0, 0, 0], leslie: "slow", percussion: 0.75, cutoff: 5400, resonance: 1.2, drive: 0.2, attack: 0.005, decay: 0.25, sustain: 0.85, release: 0.25, chorus: 0.25, reverb: 0.35 }),
  mk("organ-reggae-skank", "organ", "Reggae Dub Bubble", "Dub", { drawbars: [8, 0, 8, 4, 0, 4, 0, 0, 0], leslie: "slow", percussion: 0.55, cutoff: 4200, resonance: 2.2, drive: 0.18, attack: 0.004, decay: 0.14, sustain: 0.2, release: 0.12, delay: 0.58, reverb: 0.42 }),
  mk("organ-rock-drive", "organ", "Overdrive Rock B3", "Rock", { drawbars: [8, 8, 8, 6, 4, 6, 2, 4, 6], leslie: "fast", percussion: 0.35, cutoff: 6400, resonance: 2.5, drive: 0.72, attack: 0.006, decay: 0.3, sustain: 0.92, release: 0.28, reverb: 0.35, eqMid: 3 }),
  mk("organ-funk-clav", "organ", "Percussive Clav", "Funk", { drawbars: [0, 0, 8, 6, 8, 4, 6, 4, 2], leslie: "off", percussion: 0.9, cutoff: 5800, resonance: 4.5, envDepth: 2800, drive: 0.32, attack: 0.002, decay: 0.15, sustain: 0.12, release: 0.1, chorus: 0.2, eqHigh: 3 }),
  mk("organ-soul-swell", "organ", "Warm Soul Swell", "Soul", { drawbars: [8, 6, 8, 4, 0, 2, 0, 0, 0], leslie: "slow", percussion: 0.2, cutoff: 4600, resonance: 1.4, drive: 0.25, attack: 0.22, decay: 0.5, sustain: 0.9, release: 0.65, chorus: 0.45, reverb: 0.52 }),
  mk("organ-deep-chords", "organ", "Deep Tech Chords", "Tech", { drawbars: [8, 4, 8, 6, 2, 0, 0, 0, 0], leslie: "slow", percussion: 0.4, cutoff: 1800, resonance: 3.2, envDepth: 2200, drive: 0.28, attack: 0.005, decay: 0.24, sustain: 0.35, release: 0.3, delay: 0.45, reverb: 0.48, sidechain: 0.5, arpMode: "chord" }),

  // ---- PLUCK & HARP PRO (8) ----
  mk("pluck-celestial-harp", "pluck", "Celestial Harp", "Harp", { decay: 2.2, sustain: 0.55, damping: 0.16, brightness: 0.78, cutoff: 9500, resonance: 1.4, attack: 0.002, release: 1.4, chorus: 0.35, delay: 0.42, reverb: 0.62, arpMode: "up", arpRate: "1/16" }),
  mk("pluck-sakura-koto", "pluck", "Sakura Koto", "Ethnic", { decay: 1.4, sustain: 0.45, damping: 0.28, brightness: 0.92, cutoff: 8800, resonance: 2.2, drive: 0.14, attack: 0.002, release: 0.65, delay: 0.36, reverb: 0.45, eqHigh: 2 }),
  mk("pluck-nylon-guitar", "pluck", "Nylon Acoustic", "Guitar", { decay: 1.6, sustain: 0.5, release: 0.3, damping: 0.32, brightness: 0.58, cutoff: 5400, resonance: 1.5, attack: 0.003, chorus: 0.22, delay: 0.2, reverb: 0.38, eqLow: 2 }),
  mk("pluck-afro-kalimba", "pluck", "Afro House Kalimba", "Mallet", { damping: 0.42, brightness: 0.62, octave: 1, cutoff: 4800, resonance: 2.5, attack: 0.002, decay: 0.42, sustain: 0.08, release: 0.45, delay: 0.48, reverb: 0.42, sidechain: 0.35, arpMode: "updown", arpRate: "1/8" }),
  mk("pluck-wood-marimba", "pluck", "Deep Marimba", "Mallet", { damping: 0.52, brightness: 0.42, cutoff: 3200, resonance: 1.8, attack: 0.002, decay: 0.35, sustain: 0.06, release: 0.32, delay: 0.34, reverb: 0.36, eqLow: 3 }),
  mk("pluck-steel-sitar", "pluck", "Metallic Sitar", "Ethnic", { decay: 1.8, sustain: 0.5, damping: 0.2, brightness: 0.96, cutoff: 10500, resonance: 4.5, drive: 0.28, attack: 0.002, release: 0.95, chorus: 0.3, delay: 0.45, reverb: 0.55 }),
  mk("pluck-pizzicato", "pluck", "Club Pizzicato", "Strings", { damping: 0.62, brightness: 0.68, cutoff: 6200, resonance: 2, attack: 0.002, decay: 0.24, sustain: 0.05, release: 0.25, chorus: 0.28, delay: 0.32, reverb: 0.4, sidechain: 0.4 }),
  mk("pluck-sub-string", "pluck", "Plucked Upright Sub", "Bass", { decay: 1, sustain: 0.5, release: 0.16, damping: 0.38, brightness: 0.35, octave: -1, cutoff: 1800, resonance: 2.2, drive: 0.2, attack: 0.003, reverb: 0.18, sidechain: 0.5, eqLow: 5 }),

  // ---- PROPHET-5 V (8 — Arturia Sequential 1978, Dr Falken) ----
  mk("prophet-blade-brass", "prophet", "Blade Brass", "Brass", { wave: "saw", waveB: "square", morph: 0.3, unison: 3, detune: 15, subLevel: 0.4, glide: 0.05, cutoff: 2500, resonance: 6, envDepth: 3000, drive: 0.4, attack: 0.02, decay: 0.4, sustain: 0.6, release: 0.5, chorus: 0.3, delay: 0.15, reverb: 0.32, sidechain: 0.2 }),
  mk("prophet-sync-lead", "prophet", "Prophet Sync Lead", "Lead", { sync: 0.55, wave: "saw", waveB: "saw", morph: 0.3, unison: 2, detune: 8, octave: 1, cutoff: 4200, resonance: 8, envDepth: 4000, drive: 0.5, attack: 0.005, decay: 0.2, sustain: 0.8, release: 0.3, delay: 0.25, reverb: 0.3 }),
  mk("prophet-warm-poly", "prophet", "Warm Poly Keys", "Keys", { wave: "supersaw", waveB: "triangle", morph: 0.45, unison: 4, detune: 12, subLevel: 0.3, cutoff: 1800, resonance: 3, envDepth: 2000, drive: 0.2, attack: 0.04, decay: 0.5, sustain: 0.7, release: 0.8, chorus: 0.5, delay: 0.15, reverb: 0.42 }),
  mk("prophet-analog-strings", "prophet", "Analog Strings P5", "Strings", { wave: "saw", waveB: "supersaw", morph: 0.35, unison: 5, detune: 20, cutoff: 1400, resonance: 2, envDepth: 1500, attack: 0.35, decay: 0.8, sustain: 0.9, release: 1.5, chorus: 0.7, reverb: 0.6 }),
  mk("prophet-funk-bass", "prophet", "Sequential Funk Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.55, unison: 1, subLevel: 0.8, octave: -1, glide: 0.03, cutoff: 780, resonance: 5.5, envDepth: 2600, drive: 0.55, attack: 0.008, decay: 0.28, sustain: 0.4, release: 0.18, sidechain: 0.45, eqLow: 4 }),
  mk("prophet-poly-mod", "prophet", "Poly Mod Bells", "Keys", { xmod: 0.22, wave: "triangle", waveB: "triangle", semi: 12, morph: 0.1, unison: 3, detune: 12, cutoff: 3100, resonance: 4, envDepth: 3400, drive: 0.25, attack: 0.012, decay: 0.55, sustain: 0.45, release: 0.75, chorus: 0.4, delay: 0.28, reverb: 0.38 }),
  mk("prophet-velvet-pad", "prophet", "Velvet Pad 1978", "Pad", { wave: "supersaw", waveB: "triangle", morph: 0.65, unison: 5, detune: 24, cutoff: 1500, resonance: 2, envDepth: 1100, attack: 0.75, decay: 1.0, sustain: 0.92, release: 2.0, chorus: 0.78, reverb: 0.72 }),
  mk("prophet-retro-stab", "prophet", "80s Prophet Stab", "Stab", { wave: "saw", waveB: "square", morph: 0.5, unison: 3, detune: 14, subLevel: 0.3, cutoff: 2100, resonance: 7, envDepth: 4200, drive: 0.48, attack: 0.006, decay: 0.22, sustain: 0.2, release: 0.35, delay: 0.32, reverb: 0.42, arpMode: "chord" }),
  mk("prophet-dm-world-eyes", "prophet", "DM · World in My Eyes", "Bass", { wave: "saw", waveB: "square", morph: 0.4, detune: 9, subLevel: 0, octave: -1, cutoff: 420, resonance: 6, envDepth: 1700, attack: 0.002, decay: 0.28, sustain: 0.35, release: 0.14, fDecay: 0.2, fSustain: 0.1, drive: 0.26, chorus: 0, delay: 0, reverb: 0.06, sidechain: 0.5, eqLow: 3 }),
  mk("prophet-dm-clean-drone", "prophet", "DM · Clean Analog Drone", "Pad", { wave: "triangle", waveB: "saw", morph: 0.3, xmod: 0.03, detune: 7, cutoff: 1100, resonance: 2, envDepth: 500, attack: 1.4, decay: 1.5, sustain: 0.95, release: 2.4, chorus: 0.4, reverb: 0.6, lfoTarget: "cutoff", lfoRate: 0.1, lfoDepth: 0.25 }),

  // ---- OB-XA V (8 — Arturia Oberheim 1981) ----
  mk("obxa-jump-brass", "obxa", "Jump 1984 Brass", "Brass", { wave: "saw", waveB: "supersaw", morph: 0.45, unison: 4, detune: 18, subLevel: 0.35, cutoff: 4200, resonance: 4.5, envDepth: 3800, drive: 0.38, attack: 0.012, decay: 0.38, sustain: 0.72, release: 0.35, chorus: 0.42, delay: 0.15, reverb: 0.36, eqHigh: 2 }),
  mk("obxa-stereo-poly", "obxa", "80s Stereo Poly", "Keys", { wave: "supersaw", waveB: "square", morph: 0.4, unison: 4, detune: 22, cutoff: 2800, resonance: 3.2, envDepth: 2600, drive: 0.22, attack: 0.018, decay: 0.45, sustain: 0.65, release: 0.6, chorus: 0.62, delay: 0.25, reverb: 0.42 }),
  mk("obxa-detuned-pad", "obxa", "Detuned OB Pad", "Pad", { wave: "supersaw", waveB: "saw", morph: 0.55, unison: 5, detune: 30, cutoff: 1850, resonance: 2.8, envDepth: 1600, attack: 0.65, decay: 0.9, sustain: 0.88, release: 1.8, chorus: 0.75, reverb: 0.68, sidechain: 0.35 }),
  mk("obxa-oberheim-bass", "obxa", "Oberheim Fat Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.5, unison: 2, detune: 11, subLevel: 0.75, octave: -1, cutoff: 640, resonance: 5.5, envDepth: 3200, drive: 0.48, attack: 0.004, decay: 0.22, sustain: 0.35, release: 0.16, sidechain: 0.55, eqLow: 4 }),
  mk("obxa-synthpop-lead", "obxa", "DM · Solo synthpop 1984", "Lead", { wave: "square", waveB: "saw", morph: 0.45, unison: 3, detune: 15, glide: 0.07, cutoff: 3600, resonance: 5, envDepth: 2800, drive: 0.32, attack: 0.006, decay: 0.24, sustain: 0.75, release: 0.28, chorus: 0.45, delay: 0.38, reverb: 0.34 }),
  mk("obxa-lush-strings", "obxa", "OB-Xa Lush Strings", "Strings", { wave: "supersaw", waveB: "triangle", morph: 0.38, unison: 5, detune: 24, cutoff: 2900, resonance: 1.8, envDepth: 1100, attack: 0.5, decay: 0.7, sustain: 0.9, release: 1.4, chorus: 0.82, reverb: 0.58 }),
  mk("obxa-sub-brass", "obxa", "Dark Sub Brass", "Brass", { wave: "saw", waveB: "saw", morph: 0.3, unison: 3, detune: 16, subLevel: 0.65, octave: -1, cutoff: 1100, resonance: 4, envDepth: 3400, drive: 0.42, attack: 0.045, decay: 0.42, sustain: 0.65, release: 0.45, reverb: 0.44 }),
  mk("obxa-arp-wave", "obxa", "Arpeggio New Wave", "Arp", { wave: "saw", waveB: "square", morph: 0.35, unison: 3, detune: 14, cutoff: 1400, resonance: 6, envDepth: 4200, attack: 0.004, decay: 0.16, sustain: 0.15, release: 0.22, chorus: 0.52, delay: 0.42, reverb: 0.32, arpMode: "up", arpRate: "1/16" }),
  mk("obxa-dm-everything", "obxa", "DM · Everything Counts", "Brass", { wave: "saw", waveB: "square", morph: 0.35, unison: 2, detune: 12, cutoff: 1900, resonance: 2, envDepth: 2600, attack: 0.018, decay: 0.4, sustain: 0.6, release: 0.3, chorus: 0.25, reverb: 0.3, delay: 0 }),
  mk("obxa-dm-shake-pad", "obxa", "DM · Shake Disease Pad", "Pad", { wave: "saw", waveB: "triangle", morph: 0.35, unison: 3, detune: 15, cutoff: 1500, resonance: 1.6, envDepth: 700, attack: 0.8, decay: 1, sustain: 0.9, release: 1.5, chorus: 0.4, reverb: 0.6, eqHigh: 1 }),
  mk("obxa-dm-black-str", "obxa", "DM · Black Celebration", "Strings", { wave: "saw", waveB: "saw", morph: 0.5, unison: 3, detune: 20, cutoff: 2600, resonance: 1.4, envDepth: 900, attack: 0.3, decay: 0.8, sustain: 0.82, release: 1.2, hpf: 130, chorus: 0.4, reverb: 0.5 }),

  // ---- CS-80 V (8 — Arturia Yamaha Vangelis 1977) ----
  mk("cs80-vangelis-brass", "cs80", "Vangelis Blade Brass", "Brass", { wave: "saw", waveB: "supersaw", morph: 0.48, unison: 4, detune: 19, subLevel: 0.35, glide: 0.09, cutoff: 1250, resonance: 3.8, envDepth: 4600, drive: 0.28, attack: 0.22, decay: 0.75, sustain: 0.78, release: 1.6, lfoRate: 4.8, lfoDepth: 0.18, lfoTarget: "pitch", chorus: 0.45, delay: 0.36, reverb: 0.82 }),
  mk("cs80-blade-lead", "cs80", "Blade Runner Lead", "Lead", { wave: "saw", waveB: "formant", morph: 0.38, unison: 3, detune: 14, glide: 0.14, cutoff: 2200, resonance: 4.5, envDepth: 3400, drive: 0.34, attack: 0.08, decay: 0.5, sustain: 0.82, release: 1.2, lfoRate: 5.2, lfoDepth: 0.22, lfoTarget: "pitch", delay: 0.42, reverb: 0.76 }),
  mk("cs80-ring-bell", "cs80", "CS-80 Ring Mod Bell", "Bell", { ring: 0.85, semi: 8.6, wave: "triangle", waveB: "square", morph: 0.1, unison: 2, detune: 10, octave: 1, cutoff: 8200, resonance: 3.5, envDepth: 2200, attack: 0.005, decay: 0.65, sustain: 0.22, release: 1.4, delay: 0.48, reverb: 0.68 }),
  mk("cs80-horizon", "cs80", "Sweeping Horizon", "Pad", { wave: "supersaw", waveB: "formant", morph: 0.52, unison: 5, detune: 26, cutoff: 950, resonance: 3.2, envDepth: 3200, attack: 1.1, decay: 1.2, sustain: 0.88, release: 2.4, chorus: 0.58, delay: 0.35, reverb: 0.86 }),
  mk("cs80-strings", "cs80", "Aftertouch Strings", "Strings", { wave: "saw", waveB: "triangle", morph: 0.42, unison: 4, detune: 17, cutoff: 2600, resonance: 2.2, envDepth: 1400, attack: 0.42, decay: 0.8, sustain: 0.9, release: 1.6, chorus: 0.62, reverb: 0.72 }),
  mk("cs80-cosmic-harp", "cs80", "Cosmic Ribbon Harp", "Pluck", { wave: "bell", waveB: "saw", morph: 0.35, unison: 3, detune: 12, cutoff: 4800, resonance: 3, envDepth: 3600, attack: 0.008, decay: 0.42, sustain: 0.14, release: 1.3, delay: 0.55, reverb: 0.74, arpMode: "updown", arpRate: "1/8" }),
  mk("cs80-dystopia", "cs80", "Dark Dystopia Bass", "Bass", { wave: "saw", waveB: "metallic", morph: 0.45, unison: 3, detune: 24, subLevel: 0.75, octave: -1, glide: 0.1, cutoff: 540, resonance: 6.5, envDepth: 1900, drive: 0.58, attack: 0.06, decay: 0.5, sustain: 0.8, release: 0.8, reverb: 0.52, sidechain: 0.45 }),
  mk("cs80-warm-ribbon", "cs80", "Warm Ribbon Pad", "Pad", { wave: "triangle", waveB: "saw", morph: 0.45, unison: 4, detune: 20, cutoff: 1950, resonance: 2.4, envDepth: 1200, attack: 0.55, decay: 0.9, sustain: 0.86, release: 1.9, lfoRate: 1.2, lfoDepth: 0.25, lfoTarget: "pan", chorus: 0.6, reverb: 0.78 }),

  // ---- SOLINA & MELLOTRON V (8 — Arturia Vintage String Ensemble & Tape 1974) ----
  mk("solina-ensemble", "solina", "Solina String Ensemble", "Strings", { wave: "supersaw", waveB: "saw", morph: 0.5, unison: 5, detune: 26, cutoff: 3400, resonance: 1.6, envDepth: 800, attack: 0.32, decay: 0.6, sustain: 0.94, release: 1.35, chorus: 0.95, delay: 0.22, reverb: 0.58 }),
  mk("solina-cello", "solina", "Solina Vintage Cello", "Strings", { wave: "saw", waveB: "triangle", morph: 0.35, unison: 3, detune: 16, subLevel: 0.45, octave: -1, cutoff: 1650, resonance: 2.2, envDepth: 750, attack: 0.28, decay: 0.55, sustain: 0.9, release: 1.1, chorus: 0.82, reverb: 0.52 }),
  mk("solina-tape-choir", "solina", "Mellotron M400 Choir", "Choir", { src: "choir", vowel: 0.36, breath: 0.2, tape: 0.8, detune: 22, cutoff: 2400, resonance: 3.5, envDepth: 650, drive: 0.24, attack: 0.45, decay: 0.7, sustain: 0.92, release: 1.5, lfoRate: 2.4, lfoDepth: 0.14, lfoTarget: "pitch", chorus: 0.65, reverb: 0.74 }),
  mk("solina-strawberry-flute", "solina", "Strawberry Tape Flute", "Flute", { wave: "triangle", waveB: "triangle", morph: 0, unison: 1, noiseLevel: 0.1, tape: 0.8, cutoff: 1500, track: 0.8, detune: 12, octave: 1, resonance: 2.8, envDepth: 550, drive: 0.22, attack: 0.12, decay: 0.4, sustain: 0.85, release: 0.7, lfoRate: 4.5, lfoDepth: 0.16, lfoTarget: "pitch", chorus: 0.45, delay: 0.32, reverb: 0.55 }),
  mk("solina-tape-brass", "solina", "Vintage Tape Brass", "Brass", { wave: "saw", waveB: "formant", morph: 0.38, unison: 4, detune: 18, cutoff: 2100, resonance: 3, envDepth: 1800, drive: 0.3, attack: 0.14, decay: 0.5, sustain: 0.82, release: 0.85, chorus: 0.72, reverb: 0.52 }),
  mk("solina-violin", "solina", "Ethereal Violin BBD", "Strings", { wave: "supersaw", waveB: "formant", morph: 0.35, unison: 4, detune: 20, octave: 1, cutoff: 4600, resonance: 1.8, envDepth: 900, attack: 0.38, decay: 0.65, sustain: 0.92, release: 1.45, chorus: 0.92, reverb: 0.68 }),
  mk("solina-lofi-strings", "solina", "Lo-Fi Mellotron Tape", "Texture", { tape: 1, wave: "saw", waveB: "triangle", morph: 0.48, unison: 3, detune: 28, cutoff: 1450, resonance: 2.5, envDepth: 600, drive: 0.36, attack: 0.28, decay: 0.6, sustain: 0.84, release: 1.2, lfoRate: 1.8, lfoDepth: 0.24, lfoTarget: "pitch", chorus: 0.78, delay: 0.35, reverb: 0.62 }),
  mk("solina-contrabass", "solina", "Solina Deep Contrabass", "Bass", { wave: "saw", waveB: "organ", morph: 0.3, unison: 3, detune: 14, subLevel: 0.72, octave: -1, cutoff: 880, resonance: 2.2, envDepth: 650, attack: 0.18, decay: 0.45, sustain: 0.88, release: 0.9, chorus: 0.75, reverb: 0.4, eqLow: 4 }),

  // ---- ARP 2600 V (8 — Arturia 1971 Semi-Modular) ----
  mk("arp2600-tangerine", "arp2600", "Tangerine Seq 2600", "Seq", { wave: "saw", waveB: "square", morph: 0.42, unison: 2, detune: 11, subLevel: 0.4, cutoff: 1450, resonance: 6.5, envDepth: 4200, drive: 0.32, attack: 0.004, decay: 0.19, sustain: 0.25, release: 0.22, delay: 0.44, reverb: 0.35, arpMode: "up", arpRate: "1/16" }),
  mk("arp2600-edgar-lead", "arp2600", "Frankenstein Lead", "Lead", { sync: 0.3, morph: 0.35, wave: "saw", waveB: "supersaw", unison: 3, detune: 16, glide: 0.11, cutoff: 3800, resonance: 7, envDepth: 3400, drive: 0.52, attack: 0.006, decay: 0.25, sustain: 0.8, release: 0.28, delay: 0.28, reverb: 0.26 }),
  mk("arp2600-r2d2", "arp2600", "R2-D2 Modular Zap", "FX", { ring: 0.6, semi: 5.3, lfoShape: "random", wave: "metallic", waveB: "bell", morph: 0.65, unison: 1, octave: 1, cutoff: 5400, resonance: 12, envDepth: 5800, lfoRate: 11, lfoDepth: 0.75, lfoTarget: "pitch", attack: 0.002, decay: 0.14, sustain: 0.1, release: 0.2, delay: 0.5, reverb: 0.45 }),
  mk("arp2600-sh-bass", "arp2600", "Sample & Hold Bass", "Bass", { lfoShape: "random", wave: "square", waveB: "saw", morph: 0.35, unison: 2, detune: 8, subLevel: 0.75, octave: -1, cutoff: 620, resonance: 8.5, envDepth: 3600, drive: 0.48, lfoRate: 6.5, lfoDepth: 0.55, lfoTarget: "cutoff", attack: 0.003, decay: 0.2, sustain: 0.3, release: 0.14, sidechain: 0.5, eqLow: 4 }),
  mk("arp2600-brass", "arp2600", "Modular Brass 1971", "Brass", { wave: "saw", waveB: "saw", morph: 0.4, unison: 3, detune: 14, subLevel: 0.3, cutoff: 1800, resonance: 4.5, envDepth: 3200, drive: 0.28, attack: 0.04, decay: 0.4, sustain: 0.7, release: 0.42, chorus: 0.3, reverb: 0.38 }),
  mk("arp2600-space-laser", "arp2600", "Space Laser Pluck", "Pluck", { fDecay: 0.09, fSustain: 0, xmod: 0.3, wave: "triangle", waveB: "metallic", morph: 0.5, unison: 2, detune: 10, cutoff: 4200, resonance: 10, envDepth: 6200, attack: 0.002, decay: 0.16, sustain: 0.05, release: 0.32, delay: 0.52, reverb: 0.5 }),
  mk("arp2600-electro-funk", "arp2600", "Electro Patch Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.48, unison: 1, subLevel: 0.65, octave: -1, glide: 0.06, cutoff: 760, resonance: 7, envDepth: 4400, drive: 0.44, attack: 0.003, decay: 0.17, sustain: 0.22, release: 0.12 }),
  mk("arp2600-dark-drone", "arp2600", "2600 Dark Drone", "Drone", { wave: "formant", waveB: "metallic", morph: 0.55, unison: 4, detune: 28, subLevel: 0.7, octave: -1, cutoff: 820, resonance: 6, envDepth: 1200, drive: 0.42, attack: 0.65, decay: 1.0, sustain: 0.88, release: 1.9, lfoRate: 0.4, lfoDepth: 0.35, reverb: 0.72 }),
  mk("arp-dm-photographic", "arp2600", "DM · Photographic 81 Seq", "Seq", { wave: "saw", waveB: "square", morph: 0.25, cutoff: 520, resonance: 8, envDepth: 2600, attack: 0.002, decay: 0.15, sustain: 0.1, release: 0.08, fDecay: 0.12, fSustain: 0.02, delay: 0.12, reverb: 0.16, chorus: 0, octave: -1, arpMode: "up", arpRate: "1/16" }),
  mk("arp-dm-tora-lead", "arp2600", "DM · Tora! Tora! Lead", "Lead", { wave: "square", waveB: "saw", morph: 0.3, sync: 0.3, cutoff: 2400, resonance: 5, envDepth: 2600, attack: 0.003, decay: 0.24, sustain: 0.75, release: 0.1, glide: 0.04, drive: 0.24, chorus: 0, delay: 0.18, reverb: 0.26 }),
  mk("arp-dm-clarke-bass", "arp2600", "DM · Vince Clarke Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.45, detune: 6, subLevel: 0.4, octave: -1, cutoff: 340, resonance: 9, envDepth: 2200, attack: 0.002, decay: 0.16, sustain: 0.18, release: 0.08, fDecay: 0.13, fSustain: 0.03, drive: 0.3, chorus: 0, delay: 0, reverb: 0.06, sidechain: 0.4, eqLow: 2 }),

  // ---- STAGE-73 & PIANO V (8 — Arturia Rhodes / Wurlitzer / Grand) ----
  mk("stage73-suitcase", "stage73", "Suitcase 73 Stereo", "EP", { fmRatio: 1, fmIndex: 95, fmDecay: 0.7, tine: 0.55, decay: 1.5, sustain: 0.24, wave: "triangle", waveB: "bell", morph: 0.36, unison: 2, detune: 5, cutoff: 4200, resonance: 1.4, envDepth: 1600, drive: 0.16, attack: 0.003, release: 0.68, lfoRate: 3.8, lfoDepth: 0.52, lfoTarget: "pan", chorus: 0.35, delay: 0.2, reverb: 0.42 }),
  mk("stage73-wurli", "stage73", "Wurlitzer 200A Bark", "EP", { fmRatio: 2, fmIndex: 150, fmDecay: 0.3, tine: 0.12, decay: 0.9, sustain: 0.22, unison: 1, cutoff: 3400, resonance: 2.2, envDepth: 2200, drive: 0.46, attack: 0.003, release: 0.42, lfoRate: 5.4, lfoDepth: 0.38, lfoTarget: "amp", reverb: 0.3, eqMid: 3 }),
  mk("stage73-lofi-dusty", "stage73", "Lo-Fi Dusty Rhodes", "LoFi", { fmRatio: 1, fmIndex: 80, fmDecay: 0.5, tine: 0.35, tape: 0.5, driveKind: "bit12", decay: 1.1, sustain: 0.22, noiseLevel: 0.015, wave: "triangle", waveB: "bell", morph: 0.28, unison: 2, detune: 11, cutoff: 1850, resonance: 1.8, envDepth: 900, drive: 0.32, attack: 0.006, release: 0.55, lfoRate: 1.8, lfoDepth: 0.18, lfoTarget: "pitch", chorus: 0.55, delay: 0.32, reverb: 0.52 }),
  mk("stage73-house-m1", "stage73", "Club House Piano", "Piano", { src: "string", damping: 0.16, brightness: 1, cutoff: 9000, driveKind: "bit12", decay: 0.7, sustain: 0.5, resonance: 1.6, envDepth: 2600, drive: 0.22, attack: 0.002, release: 0.35, chorus: 0.32, delay: 0.24, reverb: 0.38, sidechain: 0.45, eqHigh: 3 }),
  mk("stage73-gospel", "stage73", "Gospel Grand Piano", "Piano", { src: "string", damping: 0.08, brightness: 0.86, decay: 1.8, sustain: 0.7, release: 0.35, cutoff: 6400, resonance: 1.3, envDepth: 2100, drive: 0.12, attack: 0.003, chorus: 0.28, reverb: 0.52 }),
  mk("stage73-neosoul", "stage73", "Neo-Soul Bell EP", "EP", { fmRatio: 1, fmIndex: 120, fmDecay: 0.6, tine: 0.9, decay: 1.4, sustain: 0.22, wave: "bell", waveB: "triangle", morph: 0.58, unison: 2, detune: 8, cutoff: 5800, resonance: 1.6, envDepth: 1400, attack: 0.003, release: 0.9, lfoRate: 2.8, lfoDepth: 0.6, lfoTarget: "pan", chorus: 0.45, delay: 0.3, reverb: 0.48 }),
  mk("stage73-clavinet", "stage73", "Funky Clavinet D6", "Funk", { src: "string", damping: 0.36, brightness: 1, cutoff: 3200, resonance: 4, envDepth: 3800, hpf: 160, decay: 0.4, sustain: 0.4, release: 0.05, unison: 1, drive: 0.38, attack: 0.002, eqMid: 3, eqHigh: 3 }),
  mk("stage73-felt", "stage73", "Dreamy Felt Piano", "Calm", { src: "string", damping: 0.2, brightness: 0.24, cutoff: 1800, decay: 1.6, sustain: 0.6, release: 0.6, noiseLevel: 0.008, resonance: 1.1, envDepth: 700, chorus: 0.35, reverb: 0.68 }),

  // ---- MS-20 V (8 — Arturia Korg 1978 Dual-Filter Screamer) ----
  mk("ms20-da-funk", "ms20", "Da Funk Acid Lead", "Acid", { wave: "saw", waveB: "square", morph: 0.35, unison: 1, subLevel: 0.45, octave: -1, glide: 0.08, cutoff: 460, resonance: 14.5, envDepth: 5600, drive: 0.76, attack: 0.002, decay: 0.22, sustain: 0.2, release: 0.14, delay: 0.22, reverb: 0.16, eqLow: 3, eqMid: 3 }),
  mk("ms20-screaming", "ms20", "Screaming Dual Filter", "Lead", { ring: 0.25, wave: "saw", waveB: "metallic", morph: 0.42, unison: 2, detune: 12, glide: 0.09, cutoff: 1200, resonance: 16.5, envDepth: 6400, drive: 0.85, attack: 0.003, decay: 0.28, sustain: 0.55, release: 0.24, delay: 0.34, reverb: 0.25 }),
  mk("ms20-industrial", "ms20", "Korg Industrial Bass", "Bass", { wave: "square", waveB: "metallic", morph: 0.5, unison: 2, detune: 14, subLevel: 0.75, octave: -1, cutoff: 520, resonance: 11.5, envDepth: 4200, drive: 0.9, attack: 0.002, decay: 0.18, sustain: 0.3, release: 0.14, sidechain: 0.6, eqLow: 4 }),
  mk("ms20-self-osc", "ms20", "Self-Osc Zap Percussion", "FX", { fDecay: 0.08, fSustain: 0, noiseLevel: 0.12, wave: "triangle", waveB: "saw", morph: 0.2, unison: 1, cutoff: 380, resonance: 17.5, envDepth: 7400, drive: 0.5, attack: 0.002, decay: 0.12, sustain: 0.04, release: 0.12, delay: 0.42, reverb: 0.32 }),
  mk("ms20-electro-bass", "ms20", "Electro Funk MS-20", "Bass", { wave: "saw", waveB: "square", morph: 0.45, unison: 1, subLevel: 0.65, octave: -1, glide: 0.04, cutoff: 640, resonance: 9, envDepth: 4800, drive: 0.52, attack: 0.002, decay: 0.16, sustain: 0.18, release: 0.12, arpRate: "1/16" }),
  mk("ms20-siren", "ms20", "Techno Patch Siren", "Lead", { lfoShape: "triangle", wave: "saw", waveB: "square", morph: 0.5, unison: 2, detune: 18, glide: 0.18, cutoff: 2600, resonance: 12.5, envDepth: 3400, drive: 0.72, lfoRate: 6.2, lfoDepth: 0.65, lfoTarget: "pitch", delay: 0.48, reverb: 0.42 }),
  mk("ms20-grit-pluck", "ms20", "Grit Analog Pluck", "Pluck", { wave: "square", waveB: "saw", morph: 0.3, unison: 2, detune: 10, cutoff: 780, resonance: 10.5, envDepth: 5200, drive: 0.58, attack: 0.002, decay: 0.14, sustain: 0.08, release: 0.18, delay: 0.38, reverb: 0.28, arpMode: "up", arpRate: "1/16" }),
  mk("ms20-sub-growl", "ms20", "MS-20 Sub Growl", "Sub", { wave: "saw", waveB: "triangle", morph: 0.25, unison: 1, subLevel: 0.9, octave: -1, cutoff: 320, resonance: 9.5, envDepth: 2200, drive: 0.68, attack: 0.004, decay: 0.3, sustain: 0.55, release: 0.18, sidechain: 0.65, eqLow: 5 }),
  mk("ms20-dm-barrel-acid", "ms20", "DM · Barrel of a Gun", "Acid", { wave: "saw", waveB: "metallic", morph: 0.2, octave: -1, cutoff: 420, resonance: 11, envDepth: 3200, attack: 0.002, decay: 0.3, sustain: 0.3, release: 0.1, drive: 0.7, lfoShape: "random", lfoBeats: 0.25, lfoDepth: 0.4, lfoTarget: "cutoff", chorus: 0, delay: 0, reverb: 0.12, sidechain: 0.5, eqLow: 3 }),
  mk("ms20-dm-rush-scream", "ms20", "DM · Rush 93 Screamer", "Lead", { wave: "square", waveB: "saw", morph: 0.4, ring: 0.2, cutoff: 2200, resonance: 13, envDepth: 4200, attack: 0.002, decay: 0.24, sustain: 0.8, release: 0.1, glide: 0.05, drive: 0.8, chorus: 0, delay: 0.14, reverb: 0.24, eqMid: 3 }),

  // ---- BUCHLA EASEL V (8 — Arturia 1973 West-Coast Wavefolder + LPG) ----
  mk("buchla-bongo", "buchla", "West Coast Bongo", "Perc", { xmod: 0.12, semi: 3.4, octave: -1, wave: "triangle", waveB: "bell", morph: 0.35, unison: 1, cutoff: 2800, resonance: 3.5, envDepth: 4600, drive: 0.62, attack: 0.002, decay: 0.16, sustain: 0.04, release: 0.18, delay: 0.36, reverb: 0.34 }),
  mk("buchla-wavefold-pluck", "buchla", "Wavefold LPG Pluck", "Pluck", { wave: "triangle", waveB: "metallic", morph: 0.48, unison: 2, detune: 9, cutoff: 3400, resonance: 2.8, envDepth: 5200, drive: 0.78, attack: 0.002, decay: 0.24, sustain: 0.08, release: 0.36, delay: 0.45, reverb: 0.45, arpMode: "updown", arpRate: "1/16" }),
  mk("buchla-krell", "buchla", "Buchla Krell Arp", "Arp", { xmod: 0.3, semi: 9, wave: "bell", waveB: "triangle", morph: 0.5, unison: 2, detune: 12, cutoff: 4200, resonance: 4.5, envDepth: 4800, drive: 0.54, lfoRate: 3.2, lfoDepth: 0.42, lfoTarget: "pan", attack: 0.004, decay: 0.28, sustain: 0.12, release: 0.55, delay: 0.55, reverb: 0.58, arpMode: "random", arpRate: "1/8" }),
  mk("buchla-liquid-metal", "buchla", "Liquid Metal Fold", "Lead", { wave: "triangle", waveB: "metallic", morph: 0.62, unison: 3, detune: 16, glide: 0.08, cutoff: 3800, resonance: 5, envDepth: 3400, drive: 0.88, attack: 0.008, decay: 0.35, sustain: 0.55, release: 0.45, chorus: 0.38, delay: 0.38, reverb: 0.48 }),
  mk("buchla-fold-bass", "buchla", "Deep Folding Bass", "Bass", { wave: "triangle", waveB: "saw", morph: 0.32, unison: 1, subLevel: 0.75, octave: -1, cutoff: 980, resonance: 4.5, envDepth: 3600, drive: 0.84, attack: 0.003, decay: 0.24, sustain: 0.3, release: 0.18, sidechain: 0.55, eqLow: 4 }),
  mk("buchla-bell", "buchla", "Harmonic Fold Bell", "Bell", { xmod: 0.45, semi: 14.2, wave: "bell", waveB: "triangle", morph: 0.42, unison: 2, detune: 8, octave: 1, cutoff: 8600, resonance: 2, envDepth: 1800, drive: 0.45, attack: 0.002, decay: 0.65, sustain: 0.12, release: 1.25, delay: 0.48, reverb: 0.66 }),
  mk("buchla-marimba", "buchla", "Organic LPG Marimba", "Mallet", { wave: "triangle", waveB: "organ", morph: 0.28, unison: 1, cutoff: 2600, resonance: 2.2, envDepth: 3200, drive: 0.36, attack: 0.002, decay: 0.22, sustain: 0.05, release: 0.26, delay: 0.34, reverb: 0.42 }),
  mk("buchla-pulser", "buchla", "Cosmic Pulser Pad", "Pad", { wave: "triangle", waveB: "formant", morph: 0.55, unison: 4, detune: 22, cutoff: 2400, resonance: 3.2, envDepth: 2200, drive: 0.66, attack: 0.42, decay: 0.85, sustain: 0.78, release: 1.6, lfoRate: 2.2, lfoDepth: 0.45, lfoTarget: "cutoff", chorus: 0.52, delay: 0.46, reverb: 0.72 }),

  // ---- JUP-8 V / ROLAND JUPITER-8 (8 — Arturia 1981, Dr Falken) ----
  mk("jup8-poly-brass", "jupiter8", "Jupiter Poly Brass", "Brass", { wave: "saw", waveB: "supersaw", morph: 0.42, unison: 4, detune: 14, subLevel: 0.28, cutoff: 2600, resonance: 5.5, envDepth: 3200, drive: 0.18, attack: 0.025, decay: 0.35, sustain: 0.68, release: 0.42, chorus: 0.52, reverb: 0.36, eqMid: 3 }),
  mk("jup8-duran-arp", "jupiter8", "Rio 1982 Arp", "Arp", { wave: "square", waveB: "saw", morph: 0.35, unison: 2, detune: 10, cutoff: 3800, resonance: 6.5, envDepth: 3600, attack: 0.004, decay: 0.18, sustain: 0.25, release: 0.24, delay: 0.42, reverb: 0.28, arpMode: "up", arpRate: "1/16", eqHigh: 2 }),
  mk("jup8-thriller-pad", "jupiter8", "Thriller Lush Pad", "Pad", { wave: "supersaw", waveB: "triangle", morph: 0.48, unison: 5, detune: 22, cutoff: 1450, resonance: 3.2, envDepth: 1400, attack: 0.65, decay: 1.1, sustain: 0.88, release: 1.7, chorus: 0.78, reverb: 0.68, eqLow: 2 }),
  mk("jup8-crossmod-lead", "jupiter8", "Cross-Mod Lead", "Lead", { xmod: 0.3, semi: 7, wave: "saw", waveB: "metallic", morph: 0.52, unison: 3, detune: 15, glide: 0.08, cutoff: 3200, resonance: 8.5, envDepth: 2800, drive: 0.36, lfoRate: 4.5, lfoDepth: 0.35, lfoTarget: "cutoff", delay: 0.32, reverb: 0.38 }),
  mk("jup8-supersaw-strings", "jupiter8", "80s Giant Strings", "Strings", { wave: "supersaw", waveB: "saw", morph: 0.5, unison: 5, detune: 28, cutoff: 2400, resonance: 2.2, envDepth: 1200, attack: 0.45, decay: 0.9, sustain: 0.86, release: 1.8, chorus: 0.85, reverb: 0.72, eqMid: 3 }),
  mk("jup8-punchy-poly", "jupiter8", "Punchy Poly Stab", "Stab", { wave: "square", waveB: "saw", morph: 0.45, unison: 3, detune: 11, cutoff: 3400, resonance: 6, envDepth: 3800, drive: 0.34, attack: 0.004, decay: 0.16, sustain: 0.32, release: 0.22, delay: 0.28, reverb: 0.25, arpMode: "chord", eqHigh: 3 }),
  mk("jup8-sub-bass", "jupiter8", "Jupiter Deep Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.3, unison: 2, detune: 8, subLevel: 0.82, octave: -1, cutoff: 760, resonance: 4.2, envDepth: 2400, drive: 0.28, attack: 0.006, decay: 0.24, sustain: 0.45, release: 0.18, sidechain: 0.5, eqLow: 5 }),
  mk("jup8-cosmic-bells", "jupiter8", "Cosmic Sync Bells", "Bell", { xmod: 0.5, wave: "triangle", waveB: "square", semi: 19, morph: 0.05, unison: 2, detune: 9, octave: 1, cutoff: 8200, resonance: 4.5, envDepth: 2600, attack: 0.002, decay: 0.72, sustain: 0.12, release: 1.3, delay: 0.52, reverb: 0.75, eqHigh: 4 }),
  mk("jup8-dm-leave-poly", "jupiter8", "DM · Leave Silence Poly", "Keys", { wave: "saw", waveB: "square", morph: 0.4, unison: 1, detune: 9, cutoff: 2000, resonance: 3, envDepth: 1700, attack: 0.02, decay: 0.7, sustain: 0.5, release: 0.6, chorus: 0.35, reverb: 0.4, delay: 0.06 }),
  mk("jup8-dm-sun-rain", "jupiter8", "DM · Sun & Rainfall Pad", "Pad", { wave: "saw", waveB: "square", morph: 0.4, pwmMod: 0.2, unison: 2, detune: 14, cutoff: 1400, resonance: 1.8, envDepth: 900, attack: 1.2, decay: 1.4, sustain: 0.9, release: 2.2, fAttack: 1.8, chorus: 0.55, reverb: 0.7 }),
  mk("jup8-dm-see-you", "jupiter8", "DM · See You 82 Brass", "Brass", { wave: "saw", waveB: "saw", morph: 0.5, unison: 1, detune: 14, cutoff: 1500, resonance: 2.4, envDepth: 2600, attack: 0.025, decay: 0.45, sustain: 0.55, release: 0.3, chorus: 0.3, reverb: 0.3, delay: 0 }),

  // ---- SYNCLAVIER V / NED SYNCLAVIER II (8 — Arturia 1980 Additive + FM) ----
  mk("sync-beatit-gong", "synclavier", "Beat It 1982 Gong", "Perc", { drawbars: [8, 6, 4, 8, 5, 7, 3, 6, 4], fmRatio: 2.5, fmIndex: 760, fmDecay: 0.45, cutoff: 6400, resonance: 5.5, envDepth: 3400, attack: 0.002, decay: 1.3, sustain: 0.05, release: 1.9, delay: 0.32, reverb: 0.78, eqMid: 2 }),
  mk("sync-crystal-bell", "synclavier", "Crystal NED Bell", "Bell", { drawbars: [4, 2, 8, 6, 0, 8, 2, 7, 8], fmRatio: 3.5, fmIndex: 520, fmDecay: 0.65, octave: 1, cutoff: 10500, resonance: 2.2, envDepth: 1600, attack: 0.002, decay: 0.75, sustain: 0.1, release: 1.4, chorus: 0.35, delay: 0.42, reverb: 0.66, eqHigh: 4 }),
  mk("sync-genesis-pad", "synclavier", "Genesis Metallic Pad", "Pad", { drawbars: [8, 4, 6, 5, 7, 4, 5, 3, 2], fmRatio: 2, fmIndex: 310, fmDecay: 0.9, cutoff: 3400, resonance: 4.2, envDepth: 1800, attack: 0.85, decay: 1.2, sustain: 0.84, release: 2.2, chorus: 0.68, reverb: 0.84 }),
  mk("sync-additive-brass", "synclavier", "Additive FM Brass", "Brass", { drawbars: [8, 7, 8, 6, 5, 4, 3, 2, 1], fmRatio: 1, fmIndex: 420, fmDecay: 0.28, cutoff: 3200, resonance: 3.5, envDepth: 2600, attack: 0.035, decay: 0.4, sustain: 0.72, release: 0.45, chorus: 0.38, reverb: 0.44, eqMid: 3 }),
  mk("sync-glass-harp", "synclavier", "Digital Glass Harp", "Pluck", { drawbars: [2, 0, 8, 7, 4, 6, 0, 5, 4], fmRatio: 3, fmIndex: 380, fmDecay: 0.16, cutoff: 9200, resonance: 2, envDepth: 2200, attack: 0.002, decay: 0.42, sustain: 0.12, release: 0.95, delay: 0.48, reverb: 0.62, arpMode: "up", arpRate: "1/16" }),
  mk("sync-digital-choir", "synclavier", "NED Digital Choir", "Choir", { drawbars: [6, 8, 7, 4, 6, 2, 4, 2, 0], fmRatio: 1, fmIndex: 180, fmDecay: 0.8, cutoff: 2800, resonance: 3.2, envDepth: 900, attack: 0.55, decay: 0.9, sustain: 0.88, release: 1.7, chorus: 0.65, reverb: 0.78 }),
  mk("sync-cinema-swell", "synclavier", "80s Cinema Swell", "Swell", { drawbars: [8, 6, 8, 5, 4, 6, 3, 5, 6], fmRatio: 1.5, fmIndex: 460, fmDecay: 1.2, cutoff: 1800, resonance: 3.8, envDepth: 4200, attack: 1.25, decay: 1.1, sustain: 0.86, release: 2.3, delay: 0.38, reverb: 0.86 }),
  mk("sync-fm-bass", "synclavier", "Crisp Synclavier Bass", "Bass", { drawbars: [8, 5, 8, 3, 0, 2, 0, 0, 0], fmRatio: 2, fmIndex: 580, fmDecay: 0.14, subLevel: 0.65, octave: -1, cutoff: 2200, resonance: 3, envDepth: 2200, drive: 0.26, attack: 0.002, decay: 0.22, sustain: 0.28, release: 0.16, sidechain: 0.5, eqLow: 4 }),
  mk("sync-dm-strangelove", "synclavier", "DM · Strangelove Brass", "Brass", { drawbars: [0, 0, 8, 7, 6, 5, 3, 3, 1], fmRatio: 1, fmIndex: 260, fmDecay: 0.5, cutoff: 3200, resonance: 1.4, envDepth: 2200, attack: 0.02, decay: 0.5, sustain: 0.6, release: 0.24, chorus: 0.2, reverb: 0.34, delay: 0.06 }),
  mk("sync-dm-sacred-gong", "synclavier", "DM · Sacred Berlin Gong", "Perc", { src: "metal", metal: "gong", octave: -1, fmRatio: 3.2, fmIndex: 700, fmDecay: 0.5, cutoff: 7000, resonance: 1, envDepth: 0, attack: 0.002, decay: 1.6, sustain: 1, release: 2.2, reverb: 0.7, delay: 0.1 }),
  mk("sync-dm-behind-wheel", "synclavier", "DM · Behind the Wheel FM", "Lead", { drawbars: [0, 0, 8, 4, 4, 2, 0, 0, 0], fmRatio: 1.5, fmIndex: 260, fmDecay: 0.25, cutoff: 4200, resonance: 1.6, envDepth: 1800, attack: 0.004, decay: 0.4, sustain: 0.55, release: 0.25, chorus: 0.3, delay: 0.24, reverb: 0.34 }),
  mk("sync-dm-nothing-arp", "synclavier", "DM · Nothing Digital Arp", "Arp", { drawbars: [0, 0, 7, 5, 3, 4, 0, 0, 2], fmRatio: 2.5, fmIndex: 300, fmDecay: 0.2, cutoff: 5200, resonance: 1.6, envDepth: 1800, attack: 0.002, decay: 0.22, sustain: 0.2, release: 0.16, arpMode: "up", arpRate: "1/16", delay: 0.3, reverb: 0.36 }),

  // ---- EMULATOR II V / E-MU 12-BIT SAMPLER (8 — Arturia 1984) ----
  mk("emu-depeche-pluck", "emulator", "DM · Pincé 12 bits 1984", "Pluck", { src: "string", damping: 0.3, brightness: 0.85, cutoff: 5200, resonance: 2, envDepth: 2400, drive: 0.3, attack: 0.002, decay: 0.6, sustain: 0.5, release: 0.3, chorus: 0.3, delay: 0.38, reverb: 0.36, arpMode: "up", arpRate: "1/16" }),
  mk("emu-shakuhachi", "emulator", "Shakuhachi Air Flute", "Flute", { wave: "triangle", waveB: "triangle", morph: 0, unison: 1, octave: 1, noiseLevel: 0.34, cutoff: 1900, resonance: 5, envDepth: 1500, drive: 0.12, attack: 0.05, decay: 0.3, sustain: 0.72, release: 0.4, fDecay: 0.14, fSustain: 0.25, lfoRate: 5, lfoDepth: 0.16, lfoTarget: "pitch", track: 0.9, delay: 0.3, reverb: 0.6 }),
  mk("emu-marcato", "emulator", "Marcato 12-Bit Strings", "Strings", { src: "bowed", unison: 1, detune: 10, cutoff: 4600, resonance: 1, envDepth: 2200, drive: 0.18, attack: 0.035, decay: 0.35, sustain: 0.72, release: 0.35, hpf: 110, chorus: 0.3, chorusKind: "ensemble", reverb: 0.42 }),
  mk("emu-80s-choir", "emulator", "Emulator II Choir", "Choir", { src: "choir", vowel: 0.46, breath: 0.24, detune: 14, cutoff: 5200, resonance: 1, envDepth: 0, drive: 0.12, attack: 0.22, decay: 0.7, sustain: 0.92, release: 1.1, chorus: 0.4, chorusKind: "ensemble", reverb: 0.6 }),
  mk("emu-orch-hit", "emulator", "84 Orchestra Hit", "Stab", { src: "bowed", detune: 40, noiseLevel: 0.12, cutoff: 3800, resonance: 1.5, envDepth: 5200, drive: 0.42, attack: 0.003, decay: 0.34, sustain: 0.1, release: 0.3, delay: 0.12, reverb: 0.5, space: "gated", arpMode: "chord", chordVoicing: "power" }),
  mk("emu-tears-brass", "emulator", "Tears Analog Brass", "Brass", { wave: "saw", waveB: "formant", morph: 0.35, unison: 3, detune: 15, cutoff: 2100, resonance: 4, envDepth: 3200, drive: 0.42, attack: 0.04, decay: 0.42, sustain: 0.72, release: 0.52, chorus: 0.55, reverb: 0.52 }),
  mk("emu-lofi-bass", "emulator", "Gritty 12-Bit Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.4, unison: 1, subLevel: 0.6, octave: -1, cutoff: 460, resonance: 5, envDepth: 1900, drive: 0.5, attack: 0.002, decay: 0.2, sustain: 0.34, release: 0.12, fDecay: 0.14, fSustain: 0.08, reverb: 0.05, delay: 0, chorus: 0, sidechain: 0.48, eqLow: 3 }),
  mk("emu-dusty-pad", "emulator", "Floppy Disk Pad", "Pad", { src: "choir", vowel: 0.16, breath: 0.4, detune: 20, cutoff: 2600, resonance: 1.4, envDepth: 700, drive: 0.4, driveKind: "bit8", attack: 0.7, decay: 1, sustain: 0.85, release: 1.7, chorus: 0.6, reverb: 0.66, lfoTarget: "cutoff", lfoRate: 0.18, lfoDepth: 0.2 }),
  mk("emu-dm-stripped-eng", "emulator", "DM · Moteur au ralenti 1986", "Bass", { wave: "saw", waveB: "metallic", morph: 0.45, unison: 1, detune: 14, subLevel: 0.7, noiseLevel: 0.3, octave: -2, cutoff: 300, resonance: 4, envDepth: 500, drive: 0.62, attack: 0.03, decay: 0.4, sustain: 0.85, release: 0.3, lfoShape: "saw", lfoRate: 9.5, lfoDepth: 0.62, lfoTarget: "amp", delay: 0, chorus: 0, reverb: 0.24, space: "hansa", sidechain: 0.3, eqLow: 3 }),
  mk("emu-dm-whip-hit", "emulator", "DM · Coup de fouet 1984", "Perc", { wave: "triangle", waveB: "triangle", morph: 0, unison: 1, noiseLevel: 1, cutoff: 700, resonance: 6, envDepth: 9000, drive: 0.4, attack: 0.012, decay: 0.07, sustain: 0, release: 0.09, fAttack: 0.045, fDecay: 0.06, fSustain: 0, track: 0.6, delay: 0.1, reverb: 0.36, space: "gated", eqHigh: 3 }),
  mk("emu-dm-blasphemous", "emulator", "DM · Blasphemous Choir 1984", "Choir", { src: "choir", vowel: 0.3, breath: 0.16, detune: 12, octave: -1, subLevel: 0.12, cutoff: 3400, resonance: 1.2, envDepth: 500, drive: 0.22, attack: 0.4, decay: 0.8, sustain: 0.92, release: 1.6, chorus: 0.35, chorusKind: "ensemble", reverb: 0.72, space: "hansa" }),
  mk("emu-dm-lust-pluck", "emulator", "DM · Question of Lust 1986", "Pluck", { src: "fm", fmRatio: 3, fmIndex: 210, fmDecay: 0.18, tine: 0.3, cutoff: 5200, resonance: 1.2, envDepth: 1200, attack: 0.002, decay: 0.5, sustain: 0.12, release: 0.4, chorus: 0.25, delay: 0.24, reverb: 0.5 }),
  mk("emu-dm-shawm", "emulator", "DM · Hautbois d'Everything Counts", "Lead", { src: "choir", vowel: 0.78, breath: 0.05, detune: 3, cutoff: 6800, resonance: 1.6, envDepth: 900, drive: 0.24, attack: 0.018, decay: 0.2, sustain: 0.85, release: 0.12, hpf: 260, chorus: 0.12, delay: 0.16, reverb: 0.3 }),
  mk("emu-dm-breath-pad", "emulator", "DM · Nappe qui respire 1987", "Pad", { src: "choir", vowel: 0.06, breath: 1, detune: 10, cutoff: 1500, resonance: 3, envDepth: 1400, attack: 0.9, decay: 1.2, sustain: 0.7, release: 1.6, fAttack: 1.1, fDecay: 1.4, fSustain: 0.2, lfoTarget: "amp", lfoBeats: 4, lfoDepth: 0.55, reverb: 0.6, chorus: 0.2 }),
  mk("emu-dm-pimpf-choir", "emulator", "DM · Chœur de Pimpf 1987", "Choir", { src: "choir", vowel: 0.52, breath: 0.1, detune: 9, cutoff: 7200, resonance: 1, envDepth: 0, attack: 0.09, decay: 0.5, sustain: 0.9, release: 0.9, chorus: 0.2, reverb: 0.7, space: "hall", eqMid: 1 }),
  mk("emu-dm-cello", "emulator", "DM · Violoncelles de Little 15", "Strings", { src: "bowed", detune: 5, octave: -1, cutoff: 2600, resonance: 1, envDepth: 900, attack: 0.12, decay: 0.5, sustain: 0.85, release: 0.5, hpf: 60, chorus: 0.12, chorusKind: "ensemble", reverb: 0.45, space: "hall" }),
  mk("emu-dm-heartbeat", "emulator", "DM · Battement de Somebody 1984", "Perc", { src: "metal", metal: "hammer", octave: -2, fmIndex: 80, fmDecay: 1.2, cutoff: 260, resonance: 1.5, envDepth: 120, subLevel: 0.5, attack: 0.004, decay: 0.4, sustain: 1, release: 0.2, reverb: 0.16, space: "room", delay: 0, chorus: 0, eqLow: 4 }),
  mk("emu-dm-piano-mist", "emulator", "DM · Piano dans la brume", "Keys", { src: "string", damping: 0.12, brightness: 0.55, cutoff: 3600, resonance: 1, envDepth: 900, attack: 0.002, decay: 1.2, sustain: 0.7, release: 0.5, drive: 0.1, reverb: 0.55, space: "hansa", delay: 0.08, chorus: 0.12 }),
  mk("emu-dm-flute-loop", "emulator", "DM · Orgue de barbarie 1983", "Keys", { src: "organ", drawbars: [0, 0, 6, 7, 0, 5, 0, 0, 3], percussion: 0.2, leslie: "off", cutoff: 4200, resonance: 1.5, envDepth: 0, drive: 0.35, attack: 0.02, decay: 0.2, sustain: 0.9, release: 0.1, noiseLevel: 0.05, chorus: 0.3, reverb: 0.3, tape: 0.5 }),

  // ---- MELLOTRON M400 V (8 — Arturia 1970 Analog Tape) ----
  mk("mello-flute", "mellotron", "Strawberry Fields Flute", "Flute", { src: "va", wave: "triangle", waveB: "triangle", morph: 0, noiseLevel: 0.12, breath: 0.4, cutoff: 1500, resonance: 1.6, envDepth: 900, track: 0.8, attack: 0.06, unison: 1, detune: 9, octave: 1, drive: 0.2, decay: 0.4, sustain: 0.86, release: 0.65, delay: 0.28, reverb: 0.58 }),
  mk("mello-3violins", "mellotron", "M400 3-Violins Tape", "Strings", { src: "bowed", detune: 10, cutoff: 3200, attack: 0.09, release: 0.35, resonance: 2.2, envDepth: 650, drive: 0.28, decay: 0.6, sustain: 0.92, reverb: 0.62 }),
  mk("mello-gothic-choir", "mellotron", "Gothic Mixed Choir", "Choir", { src: "choir", vowel: 0.4, breath: 0.24, detune: 12, cutoff: 2800, resonance: 1, attack: 0.12, release: 0.5, envDepth: 550, drive: 0.26, decay: 0.75, sustain: 0.92, reverb: 0.78 }),
  mk("mello-cello", "mellotron", "Warm Tape Cello", "Strings", { src: "bowed", detune: 5, cutoff: 1900, attack: 0.12, release: 0.4, octave: -1, resonance: 2.2, envDepth: 600, drive: 0.24, decay: 0.5, sustain: 0.9, reverb: 0.52, eqLow: 3 }),
  mk("mello-brass", "mellotron", "MkII Tape Brass", "Brass", { src: "va", wave: "saw", waveB: "formant", morph: 0.3, unison: 1, detune: 9, cutoff: 1100, envDepth: 1900, attack: 0.05, release: 0.25, resonance: 3, drive: 0.32, decay: 0.45, sustain: 0.84, reverb: 0.54 }),
  mk("mello-chamberlin", "mellotron", "Chamberlin Organ", "Organ", { src: "organ", drawbars: [0, 0, 8, 6, 0, 4, 0, 0, 2], percussion: 0.1, leslie: "off", cutoff: 3000, attack: 0.03, release: 0.15, resonance: 2, envDepth: 500, drive: 0.22, decay: 0.35, sustain: 0.88, reverb: 0.5 }),
  mk("mello-lofi-pad", "mellotron", "Worn Tape Dream", "Pad", { src: "bowed", detune: 22, cutoff: 1100, attack: 0.5, noiseLevel: 0.03, resonance: 2.6, envDepth: 750, drive: 0.36, decay: 0.85, sustain: 0.85, release: 1.7, chorus: 0.72, delay: 0.35, reverb: 0.76 }),
  mk("mello-vibra", "mellotron", "Vintage Tape Vibes", "Mallet", { src: "fm", fmRatio: 4, fmIndex: 70, fmDecay: 0.16, cutoff: 4800, decay: 1.6, sustain: 0.1, resonance: 1.8, envDepth: 1200, drive: 0.18, attack: 0.005, release: 1.1, lfoRate: 5.2, lfoDepth: 0.32, lfoTarget: "amp", reverb: 0.58 }),

  // ---- PIGMENTS POLYCHROME V (8 — Arturia Modern Flagship) ----
  mk("pig-festival-saw", "pigments", "Festival Polychrome Saw", "Lead", { wave: "supersaw", waveB: "bell", morph: 0.35, unison: 5, detune: 30, subLevel: 0.35, cutoff: 8400, resonance: 2.8, envDepth: 3200, drive: 0.24, attack: 0.006, decay: 0.25, sustain: 0.84, release: 0.55, chorus: 0.45, delay: 0.32, reverb: 0.48, sidechain: 0.55, eqHigh: 3 }),
  mk("pig-shimmer-pad", "pigments", "Polychrome Shimmer", "Pad", { wave: "bell", waveB: "supersaw", morph: 0.58, morphY: 0.82, unison: 5, detune: 26, cutoff: 4800, resonance: 2.5, envDepth: 1800, attack: 0.75, decay: 1.1, sustain: 0.9, release: 2.4, lfoRate: 0.6, lfoDepth: 0.3, lfoTarget: "pan", chorus: 0.68, delay: 0.52, reverb: 0.86, sidechain: 0.4 }),
  mk("pig-melodic-sub", "pigments", "Afterlife Melodic Bass", "Bass", { wave: "saw", waveB: "triangle", morph: 0.32, unison: 3, detune: 14, subLevel: 0.85, octave: -1, cutoff: 580, resonance: 5.5, envDepth: 2900, drive: 0.42, attack: 0.004, decay: 0.2, sustain: 0.28, release: 0.15, sidechain: 0.65, arpRate: "1/16", eqLow: 5 }),
  mk("pig-granular-vox", "pigments", "Granular Vocal Cloud", "Choir", { wave: "formant", waveB: "bell", morph: 0.52, unison: 4, detune: 22, cutoff: 3600, resonance: 4.2, envDepth: 1400, attack: 0.6, decay: 0.95, sustain: 0.88, release: 2.1, chorus: 0.65, delay: 0.48, reverb: 0.84 }),
  mk("pig-future-pluck", "pigments", "Modern Future Pluck", "Pluck", { wave: "saw", waveB: "metallic", morph: 0.38, unison: 3, detune: 16, cutoff: 720, resonance: 5, envDepth: 6200, drive: 0.26, attack: 0.002, decay: 0.17, sustain: 0.08, release: 0.3, delay: 0.46, reverb: 0.42, arpMode: "up", arpRate: "1/16" }),
  mk("pig-euphoric-stab", "pigments", "Euphoric Chord Stab", "Chord", { wave: "supersaw", waveB: "organ", morph: 0.42, unison: 4, detune: 24, cutoff: 2200, resonance: 4.5, envDepth: 4800, drive: 0.32, attack: 0.005, decay: 0.26, sustain: 0.3, release: 0.35, chorus: 0.5, delay: 0.38, reverb: 0.52, sidechain: 0.65, arpMode: "chord", chordVoicing: "ninth" }),
  mk("pig-cinema-lead", "pigments", "Cinematic Neon Lead", "Lead", { wave: "supersaw", waveB: "formant", morph: 0.46, unison: 4, detune: 18, glide: 0.1, cutoff: 4200, resonance: 5.5, envDepth: 3100, drive: 0.38, attack: 0.015, decay: 0.32, sustain: 0.82, release: 0.5, delay: 0.4, reverb: 0.58 }),
  mk("pig-glass-arp", "pigments", "Polychrome Glass Arp", "Arp", { wave: "bell", waveB: "metallic", morph: 0.45, unison: 3, detune: 12, octave: 1, cutoff: 9600, resonance: 3, envDepth: 2200, attack: 0.002, decay: 0.28, sustain: 0.12, release: 0.85, chorus: 0.45, delay: 0.54, reverb: 0.68, arpMode: "updown", arpRate: "1/16" }),

  // ---- WAVESTATION / PROPHET VS VECTOR V (8 — 1986–1990 4-Corner Vector) ----
  mk("wave-ski-jam", "wavestation", "Vector Ski Jam 1990", "Arp", { wave: "saw", waveB: "bell", morph: 0.65, morphY: 0.72, unison: 2, detune: 12, cutoff: 4400, resonance: 4.5, envDepth: 3600, attack: 0.004, decay: 0.22, sustain: 0.24, release: 0.45, chorus: 0.48, delay: 0.52, reverb: 0.55, arpMode: "up", arpRate: "1/16" }),
  mk("wave-glass-pad", "wavestation", "Evolving Glass Vector", "Pad", { wave: "bell", waveB: "formant", morph: 0.48, morphY: 0.78, unison: 3, detune: 16, cutoff: 4200, resonance: 2.4, envDepth: 1600, attack: 0.75, decay: 1.0, sustain: 0.88, release: 2.2, lfoRate: 0.55, lfoDepth: 0.35, lfoTarget: "cutoff", chorus: 0.62, delay: 0.48, reverb: 0.82 }),
  mk("wave-seq-90", "wavestation", "Wave Sequence 90s", "Seq", { wave: "metallic", waveB: "saw", morph: 0.72, morphY: 0.38, unison: 2, detune: 14, cutoff: 3200, resonance: 5.5, envDepth: 4200, attack: 0.005, decay: 0.2, sustain: 0.22, release: 0.35, delay: 0.5, reverb: 0.52, arpMode: "updown", arpRate: "1/8" }),
  mk("wave-jarre-sweep", "wavestation", "Oxygen Vector Sweep", "Swell", { wave: "saw", waveB: "formant", morph: 0.28, morphY: 0.62, unison: 4, detune: 22, cutoff: 1850, resonance: 6.5, envDepth: 3400, attack: 0.9, decay: 1.2, sustain: 0.85, release: 2.1, lfoRate: 0.42, lfoDepth: 0.55, lfoTarget: "cutoff", chorus: 0.7, delay: 0.56, reverb: 0.78 }),
  mk("wave-choir-morph", "wavestation", "Prophet VS Choir", "Choir", { wave: "formant", waveB: "bell", morph: 0.22, morphY: 0.25, unison: 3, detune: 18, cutoff: 2900, resonance: 3, envDepth: 1100, attack: 0.58, decay: 0.85, sustain: 0.9, release: 1.8, chorus: 0.65, reverb: 0.76 }),
  mk("wave-metal-bell", "wavestation", "Vector Metallic Bell", "Bell", { wave: "metallic", waveB: "bell", morph: 0.85, morphY: 0.25, unison: 2, detune: 10, octave: 1, cutoff: 8800, resonance: 3.2, envDepth: 2400, attack: 0.002, decay: 0.65, sustain: 0.14, release: 1.35, delay: 0.48, reverb: 0.68 }),
  mk("wave-scifi-horizon", "wavestation", "Sci-Fi Horizon 4D", "Pad", { wave: "saw", waveB: "metallic", morph: 0.55, morphY: 0.5, unison: 4, detune: 24, subLevel: 0.4, cutoff: 2200, resonance: 4, envDepth: 2200, attack: 1.05, decay: 1.1, sustain: 0.88, release: 2.4, chorus: 0.68, delay: 0.45, reverb: 0.85 }),
  mk("wave-vector-bass", "wavestation", "Prophet VS Digital Bass", "Bass", { wave: "saw", waveB: "metallic", morph: 0.35, morphY: 0.75, unison: 2, detune: 10, subLevel: 0.7, octave: -1, cutoff: 960, resonance: 5.5, envDepth: 3200, drive: 0.35, attack: 0.003, decay: 0.22, sustain: 0.34, release: 0.18, sidechain: 0.52, eqLow: 4 }),

  // ---- PPG WAVE 2.2 V — DEPECHE MODE 1981–1986 (16) ----
  mk("ppg-everything-counts", "ppgwave", "Everything Counts Lead", "Lead", { wave: "formant", morph: 0.34, scan: 0.22, unison: 2, detune: 7, cutoff: 6200, resonance: 2, envDepth: 1500, drive: 0.12, attack: 0.012, decay: 0.3, sustain: 0.82, release: 0.16, chorus: 0.2, delay: 0.16, reverb: 0.26 }),
  mk("ppg-stripped-bass", "ppgwave", "Stripped Dark Bass", "Bass", { wave: "square", morph: 0.18, scan: 0.35, unison: 2, detune: 6, subLevel: 0.7, octave: -1, cutoff: 420, resonance: 4, envDepth: 1500, drive: 0.3, attack: 0.002, decay: 0.24, sustain: 0.4, release: 0.14, fDecay: 0.18, fSustain: 0.12, chorus: 0, delay: 0, reverb: 0.12, sidechain: 0.48, eqLow: 3 }),
  mk("ppg-shake-bell", "ppgwave", "Shake the Disease Bell", "Bell", { wave: "bell", morph: 0.3, scan: 0.35, unison: 2, detune: 5, octave: 1, cutoff: 7600, resonance: 2, envDepth: 2400, drive: 0.08, attack: 0.002, decay: 0.9, sustain: 0.05, release: 1, fDecay: 0.5, delay: 0.32, reverb: 0.56 }),
  mk("ppg-black-celebration", "ppgwave", "Black Celebration Pad", "Pad", { wave: "supersaw", morph: 0.16, scan: 0.12, unison: 2, detune: 12, cutoff: 1500, resonance: 2.4, envDepth: 1100, drive: 0.1, attack: 0.9, decay: 1.2, sustain: 0.88, release: 1.9, fAttack: 1.3, lfoTarget: "morph", lfoRate: 0.11, lfoDepth: 0.32, chorus: 0.5, reverb: 0.72, octave: -1 }),
  mk("ppg-blasphemous", "ppgwave", "Blasphemous Metallic", "FX", { wave: "metallic", morph: 0.62, scan: 0.7, unison: 2, detune: 14, cutoff: 4200, resonance: 6, envDepth: 3800, drive: 0.4, attack: 0.002, decay: 0.3, sustain: 0.15, release: 0.35, lfoShape: "random", lfoBeats: 0.25, lfoTarget: "morph", lfoDepth: 0.4, delay: 0.3, reverb: 0.5, eqMid: 2 }),
  mk("ppg-windscreen", "ppgwave", "Fly on the Windscreen", "Lead", { wave: "saw", morph: 0.45, scan: 0.3, unison: 2, detune: 9, glide: 0.07, cutoff: 2600, resonance: 3.5, envDepth: 1700, drive: 0.18, attack: 0.02, decay: 0.4, sustain: 0.72, release: 0.4, lfoRate: 5.2, lfoDepth: 0.12, lfoTarget: "pitch", delay: 0.32, reverb: 0.5 }),
  mk("ppg-master-brass", "ppgwave", "Master & Servant Brass", "Brass", { wave: "saw", morph: 0.62, scan: 0.42, unison: 2, detune: 10, cutoff: 2400, resonance: 2.2, envDepth: 3000, drive: 0.26, attack: 0.018, decay: 0.32, sustain: 0.6, release: 0.2, chorus: 0.2, reverb: 0.36, eqMid: 2 }),
  mk("ppg-question-seq", "ppgwave", "Question of Time Seq", "Seq", { wave: "square", morph: 0.3, scan: 0.62, unison: 1, cutoff: 1500, resonance: 5, envDepth: 3600, drive: 0.24, attack: 0.002, decay: 0.13, sustain: 0.12, release: 0.09, fDecay: 0.11, fSustain: 0.04, delay: 0.26, reverb: 0.2, arpMode: "up", arpRate: "1/16" }),
  mk("ppg-new-life", "ppgwave", "New Life 1981 Arp", "Arp", { wave: "square", morph: 0.12, scan: 0.18, unison: 1, cutoff: 3200, resonance: 2.4, envDepth: 1800, drive: 0.04, attack: 0.002, decay: 0.16, sustain: 0.3, release: 0.1, chorus: 0.18, delay: 0.14, reverb: 0.16, arpMode: "up", arpRate: "1/8" }),
  mk("ppg-leave-silence", "ppgwave", "Leave in Silence Bell", "Bell", { wave: "organ", morph: 0.55, scan: 0.7, unison: 1, cutoff: 4800, resonance: 3, envDepth: 2600, drive: 0.05, attack: 0.002, decay: 0.7, sustain: 0.04, release: 0.9, fDecay: 0.4, delay: 0.2, reverb: 0.6 }),
  mk("ppg-see-you", "ppgwave", "See You 1982 Lead", "Lead", { wave: "organ", morph: 0.38, scan: 0.2, unison: 2, detune: 8, cutoff: 5200, resonance: 1.8, envDepth: 1000, drive: 0.06, attack: 0.008, decay: 0.3, sustain: 0.8, release: 0.18, chorus: 0.3, chorusKind: "juno", delay: 0.1, reverb: 0.24 }),
  mk("ppg-balance-right", "ppgwave", "Get the Balance Right", "Seq", { wave: "saw", morph: 0.3, scan: 0.55, unison: 1, octave: -1, subLevel: 0.35, cutoff: 900, resonance: 5.5, envDepth: 2400, drive: 0.22, attack: 0.002, decay: 0.15, sustain: 0.18, release: 0.08, delay: 0.16, reverb: 0.1, arpMode: "updown", arpRate: "1/16" }),
  mk("ppg-told-you-so", "ppgwave", "Told You So Brass", "Brass", { wave: "saw", morph: 0.5, scan: 0.5, unison: 2, detune: 14, cutoff: 1900, resonance: 2.4, envDepth: 2600, drive: 0.2, attack: 0.025, decay: 0.4, sustain: 0.55, release: 0.25, delay: 0.06, reverb: 0.34 }),
  mk("ppg-somebody", "ppgwave", "Somebody Piano Pad", "Keys", { wave: "triangle", morph: 0.1, scan: 0.35, unison: 2, detune: 5, cutoff: 2600, resonance: 1.2, envDepth: 1200, attack: 0.004, decay: 1.4, sustain: 0.3, release: 0.9, fDecay: 0.9, chorus: 0.25, reverb: 0.55, delay: 0.05 }),
  mk("ppg-question-lust", "ppgwave", "Question of Lust Pluck", "Pluck", { wave: "bell", morph: 0.12, scan: 0.5, unison: 1, cutoff: 3800, resonance: 2, envDepth: 2600, attack: 0.002, decay: 0.32, sustain: 0.06, release: 0.3, delay: 0.3, reverb: 0.4 }),
  mk("ppg-here-is-house", "ppgwave", "Here Is the House Pad", "Pad", { wave: "triangle", morph: 0.28, scan: 0.1, unison: 2, detune: 11, cutoff: 1900, resonance: 1.8, envDepth: 700, attack: 0.8, decay: 1, sustain: 0.9, release: 2, fAttack: 1.2, lfoTarget: "morph", lfoRate: 0.17, lfoDepth: 0.26, chorus: 0.45, reverb: 0.66 }),
  mk("ppg-oberkorn", "ppgwave", "Oberkorn 1982 · Nappe d'usine", "Pad", { wave: "metallic", morph: 0.18, scan: 0.08, unison: 2, detune: 16, octave: -1, cutoff: 700, resonance: 4, envDepth: 600, attack: 2, decay: 1.5, sustain: 0.9, release: 2.4, lfoTarget: "morph", lfoRate: 0.07, lfoDepth: 0.55, chorus: 0.3, delay: 0.2, reverb: 0.8, noiseLevel: 0.04 }),
  mk("ppg-nothing-to-fear", "ppgwave", "Nothing to Fear 1982 · Cristaux", "Arp", { wave: "bell", morph: 0.45, scan: 0.45, unison: 2, detune: 8, cutoff: 5200, resonance: 2.5, envDepth: 2200, attack: 0.002, decay: 0.24, sustain: 0.1, release: 0.3, chorus: 0.3, delay: 0.36, reverb: 0.44, arpMode: "updown", arpRate: "1/16" }),
  mk("ppg-any-second", "ppgwave", "Any Second Now · Nappe claire", "Pad", { wave: "organ", morph: 0.3, scan: 0.1, unison: 2, detune: 7, cutoff: 2800, resonance: 1.4, envDepth: 500, attack: 0.5, decay: 0.8, sustain: 0.88, release: 1.4, chorus: 0.5, chorusKind: "juno", reverb: 0.5, lfoTarget: "morph", lfoRate: 0.2, lfoDepth: 0.2 }),
  mk("ppg-landscape", "ppgwave", "The Landscape · Voix de verre 1983", "Choir", { wave: "supersaw", morph: 0.42, scan: 0.14, unison: 2, detune: 9, cutoff: 3600, resonance: 1.6, envDepth: 900, attack: 0.3, decay: 0.8, sustain: 0.86, release: 1.1, lfoTarget: "morph", lfoRate: 0.23, lfoDepth: 0.3, chorus: 0.35, reverb: 0.62 }),
  mk("ppg-dressed-black", "ppgwave", "Dressed in Black · Nappe noire 1986", "Pad", { wave: "saw", morph: 0.14, scan: 0.25, unison: 2, detune: 13, octave: -1, subLevel: 0.25, cutoff: 620, resonance: 3.4, envDepth: 1300, attack: 1.3, decay: 1.4, sustain: 0.86, release: 2.2, fAttack: 2, lfoTarget: "cutoff", lfoRate: 0.09, lfoDepth: 0.3, chorus: 0.4, reverb: 0.78 }),
  mk("ppg-world-nothing", "ppgwave", "World Full of Nothing · Boîte à musique", "Bell", { wave: "triangle", morph: 0.4, scan: 0.6, unison: 1, octave: 1, cutoff: 6400, resonance: 1.5, envDepth: 1600, attack: 0.002, decay: 0.45, sustain: 0.03, release: 0.6, delay: 0.26, reverb: 0.48, noiseLevel: 0.02 }),
  mk("ppg-new-dress", "ppgwave", "New Dress 1986 · Basse nerveuse", "Bass", { wave: "metallic", morph: 0.22, scan: 0.5, unison: 1, octave: -1, subLevel: 0.5, cutoff: 700, resonance: 5, envDepth: 2600, drive: 0.3, attack: 0.002, decay: 0.14, sustain: 0.16, release: 0.08, chorus: 0, delay: 0, reverb: 0.08, sidechain: 0.4, eqLow: 2 }),

  // ---- DM-101 BASILDON ANALOG V — DEPECHE MODE 1981–2023 (16) ----
  mk("dm-cant-get-enough", "basildon", "Just Can't Get Enough", "Lead", { wave: "square", waveB: "saw", morph: 0.3, pwm: 0.38, flt: "ota", cutoff: 5600, resonance: 1.6, envDepth: 1800, drive: 0.06, attack: 0.002, decay: 0.22, sustain: 0.7, release: 0.09, chorus: 0.1, delay: 0, reverb: 0.13, sidechain: 0 }),
  mk("dm-enjoy-strings", "basildon", "Enjoy the Silence Strings", "Strings", { src: "bowed", flt: "sem", detune: 14, cutoff: 3600, resonance: 1, envDepth: 700, attack: 0.5, decay: 0.8, sustain: 0.92, release: 1.5, hpf: 140, chorus: 0.7, chorusKind: "ensemble", reverb: 0.62, space: "hall" }),
  mk("dm-world-in-my-eyes", "basildon", "World in My Eyes Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.35, detune: 8, subLevel: 0.5, octave: -1, cutoff: 360, resonance: 5, envDepth: 1500, drive: 0.2, attack: 0.002, decay: 0.2, sustain: 0.3, release: 0.1, fDecay: 0.15, fSustain: 0.1, chorus: 0, delay: 0, reverb: 0.05, sidechain: 0.4, arpRate: "1/16", eqLow: 2 }),
  mk("dm-policy-truth", "basildon", "Policy of Truth Arp", "Arp", { wave: "saw", waveB: "square", morph: 0.4, detune: 9, cutoff: 1500, resonance: 6, envDepth: 3200, drive: 0.18, attack: 0.002, decay: 0.16, sustain: 0.18, release: 0.14, fDecay: 0.13, fSustain: 0.05, delay: 0.32, reverb: 0.24, arpMode: "updown", arpRate: "1/16" }),
  mk("dm-personal-jesus", "basildon", "Personal Jesus Dirty Riff", "Riff", { src: "string", flt: "sem", damping: 0.32, brightness: 0.95, octave: -1, cutoff: 3400, resonance: 1.5, envDepth: 1800, drive: 0.8, attack: 0.002, decay: 0.7, sustain: 0.7, release: 0.07, hpf: 70, chorus: 0, delay: 0.06, reverb: 0.16, space: "room", eqLow: 1, eqMid: 4 }),
  mk("dm-never-let-me", "basildon", "Never Let Me Down Lead", "Lead", { wave: "saw", waveB: "square", morph: 0.35, unison: 3, detune: 13, cutoff: 3600, resonance: 2.4, envDepth: 2200, drive: 0.32, attack: 0.008, decay: 0.3, sustain: 0.84, release: 0.35, chorus: 0.35, delay: 0.26, reverb: 0.46, space: "hall" }),
  mk("dm-behind-wheel", "basildon", "Behind the Wheel Seq", "Seq", { wave: "saw", waveB: "saw", morph: 0.5, detune: 13, subLevel: 0.45, octave: -1, cutoff: 480, resonance: 7.5, envDepth: 2500, drive: 0.3, attack: 0.002, decay: 0.2, sustain: 0.2, release: 0.12, fDecay: 0.17, fSustain: 0.04, delay: 0.26, reverb: 0.16, arpMode: "up", arpRate: "1/16" }),
  mk("dm-photographic", "basildon", "Photographic 1981 Mono", "Bass", { wave: "saw", waveB: "square", morph: 0.25, mono: true, subLevel: 0.3, octave: -1, cutoff: 400, resonance: 9, envDepth: 2700, drive: 0.22, attack: 0.002, decay: 0.14, sustain: 0.1, release: 0.07, fDecay: 0.11, fSustain: 0.02, chorus: 0, delay: 0.1, reverb: 0.05, space: "spring" }),
  mk("dm-dreaming-me", "basildon", "Dreaming of Me 81", "Lead", { wave: "square", waveB: "square", semi: 12, morph: 0.3, detune: 5, cutoff: 3000, resonance: 2.6, envDepth: 1200, drive: 0.08, attack: 0.004, decay: 0.3, sustain: 0.7, release: 0.16, lfoRate: 5.2, lfoDepth: 0.09, lfoTarget: "pitch", chorus: 0, delay: 0.14, reverb: 0.2, space: "spring" }),
  mk("dm-ice-machine", "basildon", "Ice Machine Seq", "Seq", { wave: "square", waveB: "saw", morph: 0.2, cutoff: 800, resonance: 12, envDepth: 3400, drive: 0.1, attack: 0.002, decay: 0.1, sustain: 0.05, release: 0.08, fDecay: 0.09, fSustain: 0, chorus: 0, delay: 0.3, reverb: 0.14, space: "spring", arpMode: "up", arpRate: "1/16" }),
  mk("dm-nothing", "basildon", "Nothing 1987 Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.5, detune: 7, subLevel: 0.55, octave: -1, cutoff: 440, resonance: 6, envDepth: 1600, drive: 0.36, attack: 0.002, decay: 0.22, sustain: 0.32, release: 0.1, fDecay: 0.17, fSustain: 0.08, chorus: 0, delay: 0, reverb: 0.08, sidechain: 0.5 }),
  mk("dm-little-15", "basildon", "Little 15 Strings", "Strings", { src: "bowed", flt: "sem", detune: 6, cutoff: 4800, resonance: 1, envDepth: 500, attack: 0.16, decay: 0.6, sustain: 0.88, release: 0.8, hpf: 160, chorus: 0.2, chorusKind: "ensemble", reverb: 0.5, space: "hall" }),
  mk("dm-blue-dress", "basildon", "Blue Dress Velvet Pad", "Pad", { wave: "triangle", waveB: "saw", morph: 0.35, unison: 3, detune: 14, cutoff: 850, resonance: 2, envDepth: 900, attack: 1.2, decay: 1, sustain: 0.9, release: 2.2, fAttack: 1.8, lfoRate: 0.12, lfoDepth: 0.3, lfoTarget: "cutoff", chorus: 0.5, reverb: 0.76, space: "hall" }),
  mk("dm-its-no-good", "basildon", "It's No Good Lead", "Lead", { wave: "square", waveB: "saw", morph: 0.5, unison: 2, detune: 10, cutoff: 1300, resonance: 7, envDepth: 2600, drive: 0.36, attack: 0.004, decay: 0.28, sustain: 0.5, release: 0.18, fDecay: 0.22, fSustain: 0.16, glide: 0.04, echoBeats: 0.5, delay: 0.22, reverb: 0.24 }),
  mk("dm-precious", "basildon", "Precious 2005 Arp", "Arp", { src: "table", wave: "bell", waveB: "triangle", morph: 0.45, detune: 6, cutoff: 3600, resonance: 2.4, envDepth: 2000, attack: 0.002, decay: 0.42, sustain: 0.1, release: 0.6, delay: 0.38, reverb: 0.44, arpMode: "updown", arpRate: "1/8" }),
  mk("dm-ghosts-again", "basildon", "Ghosts Again 2023 Lead", "Lead", { wave: "saw", waveB: "square", morph: 0.35, unison: 2, detune: 9, cutoff: 2600, resonance: 2.6, envDepth: 1500, drive: 0.22, attack: 0.01, decay: 0.4, sustain: 0.75, release: 0.35, chorus: 0.3, delay: 0.24, reverb: 0.42, space: "hall" }),
  mk("dm-sun-rainfall", "basildon", "The Sun & the Rainfall · Nappe 1982", "Pad", { wave: "square", waveB: "saw", morph: 0.3, pwmMod: 0.24, unison: 2, detune: 10, cutoff: 1300, resonance: 1.8, envDepth: 900, attack: 1.1, decay: 1, sustain: 0.86, release: 2, fAttack: 1.5, chorus: 0.7, chorusKind: "ensemble", delay: 0.12, reverb: 0.5 }),
  mk("dm-secret-garden", "basildon", "My Secret Garden · Nappe 1982", "Pad", { wave: "saw", waveB: "triangle", morph: 0.45, unison: 2, detune: 9, flt: "ota", cutoff: 1100, resonance: 3, envDepth: 1400, attack: 0.6, decay: 1.6, sustain: 0.7, release: 1.6, fAttack: 0.7, fDecay: 2, fSustain: 0.2, chorus: 0.55, chorusKind: "juno", reverb: 0.52 }),
  mk("dm-have-hold", "basildon", "To Have and to Hold · Nappe grave 1987", "Pad", { wave: "saw", waveB: "metallic", morph: 0.25, unison: 3, detune: 18, octave: -1, subLevel: 0.3, cutoff: 480, resonance: 3.5, envDepth: 700, drive: 0.3, attack: 1.4, decay: 1.4, sustain: 0.9, release: 2.4, fAttack: 2.4, lfoShape: "random", lfoRate: 0.6, lfoDepth: 0.14, lfoTarget: "cutoff", chorus: 0.3, reverb: 0.8, space: "hansa" }),
  mk("dm-pimpf-piano", "basildon", "Pimpf · Piano martelé 1987", "Keys", { src: "string", flt: "sem", damping: 0.14, brightness: 0.8, octave: -1, cutoff: 5200, resonance: 1, envDepth: 1800, attack: 0.002, decay: 1.4, sustain: 0.7, release: 0.35, drive: 0.12, chorus: 0.06, delay: 0, reverb: 0.5, space: "hall", eqLow: 2 }),
  mk("dm-dream-on", "basildon", "Dream On 2001 · Guitare hachée", "Pluck", { src: "string", flt: "sem", damping: 0.3, brightness: 0.9, cutoff: 7200, resonance: 1, envDepth: 1600, attack: 0.002, decay: 0.5, sustain: 0.6, release: 0.12, hpf: 120, chorus: 0, delay: 0.1, reverb: 0.18, space: "room" }),
  mk("dm-suffer-well", "basildon", "Suffer Well 2005 · Lead saturé", "Lead", { wave: "saw", waveB: "square", morph: 0.4, unison: 2, detune: 12, sync: 0.25, cutoff: 2800, resonance: 4, envDepth: 2400, drive: 0.62, attack: 0.004, decay: 0.3, sustain: 0.7, release: 0.18, glide: 0.03, delay: 0.16, reverb: 0.22, eqMid: 2 }),
  mk("dm-wagging-tongue", "basildon", "Wagging Tongue 2023 · Voix de robot", "Lead", { src: "ppg", wave: "supersaw", morph: 0.4, scan: 0.3, unison: 1, cutoff: 3400, resonance: 3, envDepth: 1400, drive: 0.14, attack: 0.006, decay: 0.3, sustain: 0.7, release: 0.14, lfoTarget: "morph", lfoBeats: 0.5, lfoDepth: 0.35, delay: 0.2, reverb: 0.24 }),
  mk("dm-heaven", "basildon", "Heaven 2013 · Orgue brumeux", "Keys", { src: "organ", drawbars: [6, 0, 8, 4, 0, 2, 0, 0, 0], percussion: 0, leslie: "slow", flt: "sem", cutoff: 1500, resonance: 1.4, envDepth: 0, drive: 0.3, attack: 0.03, decay: 0.3, sustain: 0.95, release: 0.35, reverb: 0.5, space: "hall", chorus: 0.1, delay: 0 }),
  mk("dm-any-second-arp", "basildon", "Vince Clarke 1981 · Arpège d'or", "Arp", { wave: "saw", waveB: "square", morph: 0.5, semi: 12, detune: 4, cutoff: 3400, resonance: 3, envDepth: 2400, attack: 0.002, decay: 0.14, sustain: 0.16, release: 0.08, chorus: 0.12, delay: 0.12, reverb: 0.1, arpMode: "updown", arpRate: "1/16" }),

  // ---- HANSA INDUSTRIAL CLANG V — BERLIN 1983–2009 (16) ----
  mk("hansa-people-clang", "hansa", "People Are People Clang", "Perc", { metal: "anvil", fmRatio: 2.76, fmIndex: 760, fmDecay: 0.3, cutoff: 9000, resonance: 1.4, envDepth: 4000, drive: 0.24, decay: 0.55, sustain: 1, release: 0.4, delay: 0.16, reverb: 0.42, eqMid: 2 }),
  mk("hansa-pipeline-rail", "hansa", "Pipeline Steel Rail", "Perc", { metal: "rail", fmRatio: 3.1, fmIndex: 720, fmDecay: 0.4, cutoff: 8200, resonance: 1.4, envDepth: 3000, drive: 0.12, decay: 0.7, sustain: 1, release: 0.8, delay: 0.3, reverb: 0.5 }),
  mk("hansa-anvil-hit", "hansa", "Hansa Foundry Anvil", "Hit", { metal: "anvil", octave: -1, fmRatio: 2.4, fmIndex: 1000, fmDecay: 0.2, cutoff: 7600, resonance: 1.8, envDepth: 5000, drive: 0.5, decay: 0.8, sustain: 1, release: 0.6, noiseLevel: 0, reverb: 0.5, eqLow: 2 }),
  mk("hansa-berlin-gong", "hansa", "Berlin Warehouse Gong", "Gong", { metal: "gong", octave: -1, fmRatio: 2.76, fmIndex: 620, fmDecay: 0.7, cutoff: 5200, resonance: 1, envDepth: 1800, drive: 0.12, decay: 1.4, sustain: 1, release: 2.1, reverb: 0.66 }),
  mk("hansa-glass-shard", "hansa", "Broken Glass Pluck", "Pluck", { metal: "glass", octave: 1, fmRatio: 3, fmIndex: 520, fmDecay: 0.3, cutoff: 12000, resonance: 1, envDepth: 1000, drive: 0.05, decay: 0.5, sustain: 1, release: 0.5, delay: 0.4, reverb: 0.5, arpMode: "up", arpRate: "1/16" }),
  mk("hansa-pipe-bass", "hansa", "Industrial Pipe Bass", "Bass", { metal: "pipe", octave: -1, fmRatio: 2, fmIndex: 420, fmDecay: 0.6, subLevel: 0.8, subSquare: true, cutoff: 900, resonance: 3, envDepth: 2600, drive: 0.42, decay: 0.5, sustain: 1, release: 0.14, chorus: 0, delay: 0, reverb: 0.16, sidechain: 0.55, eqLow: 4 }),
  mk("hansa-emax-choir", "hansa", "Emax Metallic Choir", "Choir", { src: "choir", driveKind: "bit12", vowel: 0.6, breath: 0.12, ring: 0, detune: 16, cutoff: 4600, resonance: 2, envDepth: 900, drive: 0.3, attack: 0.3, decay: 0.8, sustain: 0.88, release: 1.3, chorus: 0.4, reverb: 0.7 }),
  mk("hansa-factory-seq", "hansa", "Black Factory 16-Seq", "Seq", { metal: "pipe", fmRatio: 2.3, fmIndex: 700, fmDecay: 0.2, cutoff: 2200, resonance: 5, envDepth: 4200, drive: 0.4, decay: 0.16, sustain: 1, release: 0.12, delay: 0.3, reverb: 0.3, arpMode: "updown", arpRate: "1/16" }),
  mk("hansa-construction", "hansa", "Construction Metal Hit", "Hit", { metal: "sheet", fmRatio: 2.76, fmIndex: 900, fmDecay: 0.4, cutoff: 9000, resonance: 1, envDepth: 2000, drive: 0.32, decay: 0.4, sustain: 1, release: 0.35, reverb: 0.4, delay: 0.06 }),
  mk("hansa-two-minute", "hansa", "Two Minute Warning", "Perc", { metal: "chain", fmRatio: 2.76, fmIndex: 640, fmDecay: 0.2, cutoff: 11000, resonance: 1.2, envDepth: 1000, drive: 0.2, decay: 0.4, sustain: 1, release: 0.4, reverb: 0.34, delay: 0.1 }),
  mk("hansa-shame", "hansa", "Shame Brass Clang", "Brass", { metal: "pipe", octave: -1, fmRatio: 1.4, fmIndex: 820, fmDecay: 0.5, cutoff: 2600, resonance: 4, envDepth: 3200, fAttack: 0.05, drive: 0.56, driveKind: "fold", decay: 0.9, sustain: 1, release: 0.4, reverb: 0.5, delay: 0.12 }),
  mk("hansa-work-hard", "hansa", "Work Hard Hammer", "Perc", { metal: "hammer", fmRatio: 2.76, fmIndex: 1000, fmDecay: 0.2, cutoff: 10000, resonance: 1, envDepth: 2000, drive: 0.5, decay: 0.35, sustain: 1, release: 0.25, chorus: 0, reverb: 0.34, delay: 0, eqLow: 2 }),
  mk("hansa-lie-to-me", "hansa", "Lie to Me Dark Bass", "Bass", { src: "ppg", wave: "square", morph: 0.25, scan: 0.4, flt: "ladder", unison: 1, subLevel: 0.7, octave: -1, cutoff: 420, resonance: 6, envDepth: 1700, drive: 0.4, attack: 0.002, decay: 0.2, sustain: 0.36, release: 0.12, fDecay: 0.16, fSustain: 0.1, aSustain: 0.4, chorus: 0, delay: 0, reverb: 0.1, sidechain: 0.6 }),
  mk("hansa-something-do", "hansa", "Something to Do Seq", "Seq", { src: "va", driveKind: "bit12", wave: "square", waveB: "saw", morph: 0.4, flt: "ota", unison: 1, detune: 10, cutoff: 1400, resonance: 6, envDepth: 3000, drive: 0.3, attack: 0.002, decay: 0.13, sustain: 0.14, release: 0.08, aSustain: 0.16, delay: 0.2, reverb: 0.16, arpMode: "up", arpRate: "1/16" }),
  mk("hansa-fools", "hansa", "Fools Industrial Bell", "Bell", { metal: "gong", octave: 1, fmRatio: 3.2, fmIndex: 520, fmDecay: 0.3, cutoff: 8800, resonance: 1, envDepth: 1200, decay: 0.7, sustain: 1, release: 1.1, reverb: 0.52, delay: 0.24 }),
  mk("hansa-wrong-buzz", "hansa", "Wrong 2009 Saw Buzz", "Lead", { src: "va", wave: "saw", waveB: "square", morph: 0.3, sync: 0.5, flt: "ms20", unison: 2, detune: 14, cutoff: 1900, resonance: 6, envDepth: 3400, drive: 0.7, driveKind: "tube", attack: 0.004, decay: 0.4, sustain: 0.65, release: 0.12, aSustain: 0.8, chorus: 0, delay: 0.1, reverb: 0.2 }),
  mk("hansa-chains", "hansa", "Chaînes traînées 1984", "Perc", { metal: "chain", octave: -1, fmRatio: 2.4, fmIndex: 420, fmDecay: 0.5, cutoff: 7600, resonance: 1.4, envDepth: 1500, decay: 0.9, sustain: 1, release: 0.8, reverb: 0.56, delay: 0.18 }),
  mk("hansa-hubcap", "hansa", "Enjoliveur qui tourne 1987", "FX", { metal: "sheet", octave: 1, fmRatio: 2.76, fmIndex: 420, fmDecay: 0.6, cutoff: 6400, resonance: 2, envDepth: 0, decay: 2.6, sustain: 1, release: 2, lfoTarget: "amp", lfoRate: 6.4, lfoDepth: 0.7, reverb: 0.5 }),
  mk("hansa-flightcase", "hansa", "Flight-cases de Personal Jesus 1989", "Hit", { metal: "hammer", octave: -2, fmIndex: 420, fmDecay: 0.8, subLevel: 0.7, cutoff: 1500, resonance: 1.2, envDepth: 2600, drive: 0.4, decay: 0.55, sustain: 1, release: 0.3, chorus: 0, delay: 0, reverb: 0.3, space: "gated", eqLow: 5 }),
  mk("hansa-spring-box", "hansa", "Boîte à ressorts", "FX", { metal: "spring", fmIndex: 520, fmDecay: 0.5, cutoff: 5200, resonance: 2, envDepth: 1800, decay: 0.8, sustain: 1, release: 0.7, reverb: 0.5, space: "spring", delay: 0.2 }),
  mk("hansa-tubes", "hansa", "Tubes accordés", "Keys", { metal: "pipe", fmRatio: 2.76, fmIndex: 300, fmDecay: 0.7, cutoff: 6400, resonance: 1, envDepth: 800, decay: 0.9, sustain: 1, release: 0.9, chorus: 0.1, delay: 0.2, reverb: 0.5 }),
  mk("hansa-wall-pad", "hansa", "Nappe du Mur 1983", "Pad", { src: "spectral", wave: "metallic", waveB: "formant", morph: 0.4, morphY: 0.6, unison: 3, detune: 16, octave: -1, cutoff: 900, resonance: 3, envDepth: 900, attack: 1.5, decay: 1.4, sustain: 0.88, release: 2.4, aSustain: 0.88, fAttack: 2.2, lfoTarget: "morph", lfoRate: 0.1, lfoDepth: 0.5, chorus: 0.4, reverb: 0.8 }),
  mk("hansa-drone-pad", "hansa", "Bourdon de la salle 2", "Pad", { src: "vector", wave: "saw", morph: 0.7, morphY: 0.35, octave: -1, subLevel: 0.3, detune: 20, cutoff: 700, resonance: 2.4, envDepth: 500, drive: 0.24, attack: 2, decay: 1.5, sustain: 0.9, release: 2.6, aSustain: 0.9, lfoTarget: "morph", lfoRate: 0.06, lfoDepth: 0.6, chorus: 0.3, reverb: 0.84 }),
  mk("hansa-worker-choir", "hansa", "Chœur des ouvriers 1983", "Choir", { src: "choir", driveKind: "bit8", vowel: 0.22, breath: 0.14, octave: -1, detune: 18, cutoff: 2600, resonance: 1.4, envDepth: 600, drive: 0.3, attack: 0.12, decay: 0.5, sustain: 0.86, release: 0.7, aSustain: 0.86, chorus: 0.2, reverb: 0.66 }),

  // ---- VIOLATOR DARK CHOIR & STRINGS V — 1987–2005 (16) ----
  mk("vio-enjoy-choir", "violator", "Enjoy the Silence Choir", "Choir", { vowel: 0.44, breath: 0.16, detune: 13, cutoff: 5600, resonance: 1, envDepth: 0, attack: 0.28, decay: 0.8, sustain: 0.95, release: 1.4, chorus: 0.45, delay: 0.1, reverb: 0.68 }),
  mk("vio-waiting-night", "violator", "Waiting for the Night", "Arp", { src: "va", wave: "triangle", waveB: "saw", morph: 0.28, flt: "ladder", unison: 1, cutoff: 800, resonance: 5, envDepth: 1900, attack: 0.002, decay: 0.34, sustain: 0.08, release: 0.45, fDecay: 0.26, fSustain: 0.03, chorus: 0.12, chorusKind: "wide", delay: 0.42, reverb: 0.6, arpMode: "up", arpRate: "1/16" }),
  mk("vio-strangelove", "violator", "Strangelove Hook 87", "Lead", { src: "ppg", wave: "saw", morph: 0.6, scan: 0.45, unison: 2, detune: 8, cutoff: 3600, resonance: 2.4, envDepth: 2600, drive: 0.16, attack: 0.003, decay: 0.26, sustain: 0.42, release: 0.16, chorus: 0.2, chorusKind: "wide", delay: 0.22, reverb: 0.34 }),
  mk("vio-walking-shoes", "violator", "Walking in My Shoes Pad", "Pad", { src: "spectral", wave: "organ", waveB: "formant", morph: 0.4, morphY: 0.5, flt: "sem", unison: 3, detune: 12, subLevel: 0.2, cutoff: 1500, resonance: 1.8, envDepth: 900, drive: 0.24, attack: 0.55, decay: 0.9, sustain: 0.88, release: 1.8, chorus: 0.4, reverb: 0.74 }),
  mk("vio-in-your-room", "violator", "In Your Room Dark Swell", "Swell", { src: "va", wave: "saw", waveB: "saw", morph: 0.5, unison: 3, detune: 17, octave: -1, subLevel: 0.35, cutoff: 260, resonance: 3, envDepth: 3400, drive: 0.24, attack: 0.8, decay: 1.6, sustain: 0.85, release: 2.2, fAttack: 3.2, fDecay: 3, fSustain: 0.4, chorus: 0.4, delay: 0.24, reverb: 0.8 }),
  mk("vio-halo-strings", "violator", "Halo Symphonic Strings", "Strings", { src: "bowed", detune: 9, cutoff: 5600, resonance: 1, envDepth: 900, attack: 0.16, decay: 0.6, sustain: 0.88, release: 0.9, hpf: 120, chorus: 0.4, reverb: 0.56 }),
  mk("vio-clean-bass", "violator", "Clean Pulsing Sub", "Bass", { src: "string", flt: "sem", damping: 0.42, brightness: 0.42, octave: -1, subLevel: 0.45, cutoff: 900, resonance: 1.2, envDepth: 900, drive: 0.22, attack: 0.003, decay: 0.8, sustain: 0.7, release: 0.12, chorus: 0, delay: 0.2, reverb: 0.1, space: "room", sidechain: 0.4, eqLow: 3 }),
  mk("vio-barrel-grit", "violator", "Barrel of a Gun Grit", "Lead", { src: "va", wave: "metallic", waveB: "saw", morph: 0.45, flt: "ms20", unison: 2, detune: 16, glide: 0.06, cutoff: 1100, resonance: 7, envDepth: 2600, drive: 0.84, attack: 0.004, decay: 0.3, sustain: 0.7, release: 0.2, lfoShape: "random", lfoBeats: 0.25, lfoTarget: "cutoff", lfoDepth: 0.35, chorus: 0, delay: 0.2, reverb: 0.3, eqMid: 2 }),
  mk("vio-sweetest-perf", "violator", "Sweetest Perfection Pad", "Pad", { src: "bowed", detune: 24, octave: -1, cutoff: 1300, resonance: 2, envDepth: 1100, attack: 1.4, decay: 1, sustain: 0.9, release: 2.2, fAttack: 2.4, lfoTarget: "pitch", lfoRate: 0.21, lfoDepth: 0.16, chorus: 0.5, delay: 0.16, reverb: 0.78 }),
  mk("vio-happiest-girl", "violator", "Happiest Girl Arp", "Arp", { src: "va", wave: "saw", waveB: "square", morph: 0.4, flt: "ladder", unison: 1, cutoff: 1300, resonance: 7, envDepth: 2600, attack: 0.002, decay: 0.18, sustain: 0.12, release: 0.14, chorus: 0, delay: 0.36, reverb: 0.34, arpMode: "up", arpRate: "1/16" }),
  mk("vio-i-feel-you", "violator", "I Feel You 93 Grit", "Lead", { src: "string", flt: "sem", damping: 0.2, brightness: 1, octave: -1, cutoff: 3200, resonance: 1.6, envDepth: 1400, drive: 0.95, attack: 0.002, decay: 1, sustain: 0.9, release: 0.1, glide: 0.03, hpf: 80, chorus: 0, delay: 0.06, reverb: 0.22, space: "room", eqMid: 4 }),
  mk("vio-higher-love", "violator", "Higher Love Swell", "Swell", { src: "spectral", wave: "saw", waveB: "bell", morph: 0.35, morphY: 0.7, flt: "sem", unison: 3, detune: 15, cutoff: 420, resonance: 2.4, envDepth: 2400, attack: 1.8, decay: 1.5, sustain: 0.9, release: 2.6, fAttack: 3.6, lfoTarget: "morph", lfoRate: 0.09, lfoDepth: 0.4, chorus: 0.4, delay: 0.24, reverb: 0.86, space: "shimmer" }),
  mk("vio-rush-lead", "violator", "Rush 1993 Acid Lead", "Lead", { src: "va", wave: "saw", waveB: "square", morph: 0.2, sync: 0.4, flt: "diode", unison: 1, mono: true, cutoff: 900, resonance: 12, envDepth: 3600, drive: 0.62, attack: 0.002, decay: 0.24, sustain: 0.5, release: 0.08, glide: 0.04, chorus: 0, delay: 0.12, reverb: 0.16 }),
  mk("vio-home-strings", "violator", "Home 1997 Strings", "Strings", { src: "bowed", detune: 15, cutoff: 4200, resonance: 1, envDepth: 700, attack: 0.55, decay: 0.8, sustain: 0.9, release: 1.3, hpf: 100, chorus: 0.65, delay: 0.06, reverb: 0.66, space: "hall", eqHigh: 1 }),
  mk("vio-pain-used-to", "violator", "Pain That I'm Used To", "Bass", { src: "va", wave: "saw", waveB: "square", morph: 0.3, sync: 0.18, flt: "ms20", unison: 1, subLevel: 0.6, octave: -1, cutoff: 520, resonance: 4, envDepth: 1200, drive: 0.6, attack: 0.003, decay: 0.3, sustain: 0.6, release: 0.1, chorus: 0, delay: 0, reverb: 0.08, sidechain: 0.5, eqLow: 3 }),
  mk("vio-john-revelator", "violator", "John the Revelator Stab", "Stab", { src: "va", wave: "saw", waveB: "square", morph: 0.4, flt: "ms20", unison: 3, detune: 16, cutoff: 1500, resonance: 5, envDepth: 4200, drive: 0.55, attack: 0.002, decay: 0.16, sustain: 0.06, release: 0.1, chorus: 0, delay: 0.1, reverb: 0.26, space: "gated", eqMid: 2 }),
  mk("vio-enjoy-nappe", "violator", "Enjoy the Silence · Nappe 1990", "Pad", { src: "bowed", detune: 16, cutoff: 1900, resonance: 1.2, envDepth: 900, attack: 0.7, decay: 1, sustain: 0.92, release: 1.8, fAttack: 1.4, hpf: 90, chorus: 0.7, reverb: 0.7, space: "hall" }),
  mk("vio-world-nappe", "violator", "World in My Eyes · Nappe 1990", "Pad", { src: "va", wave: "square", waveB: "saw", morph: 0.35, pwmMod: 0.28, unison: 2, detune: 11, cutoff: 1100, resonance: 2, envDepth: 700, attack: 0.5, decay: 1, sustain: 0.88, release: 1.4, chorus: 0.55, chorusKind: "juno", delay: 0.18, reverb: 0.5 }),
  mk("vio-clean-nappe", "violator", "Clean · Nappe d'orgue 1990", "Pad", { src: "organ", drawbars: [4, 0, 8, 5, 0, 3, 0, 0, 1], percussion: 0, leslie: "slow", flt: "sem", cutoff: 1300, resonance: 1.4, envDepth: 0, attack: 0.6, decay: 0.8, sustain: 0.95, release: 1.6, lfoTarget: "cutoff", lfoRate: 0.12, lfoDepth: 0.2, chorus: 0.3, reverb: 0.72 }),
  mk("vio-interlude", "violator", "Interlude · Nappe suspendue", "Pad", { vowel: 0.1, breath: 0.6, detune: 22, octave: -1, cutoff: 1700, resonance: 2, envDepth: 900, attack: 1.8, decay: 1.2, sustain: 0.88, release: 2.6, fAttack: 2.6, lfoTarget: "morph", lfoRate: 0.08, lfoDepth: 0.4, chorus: 0.5, reverb: 0.86 }),
  mk("vio-one-caress", "violator", "One Caress · Quatuor 1993", "Strings", { src: "bowed", detune: 3, cutoff: 6200, resonance: 1, envDepth: 1400, attack: 0.07, decay: 0.4, sustain: 0.85, release: 0.45, hpf: 80, chorus: 0.05, delay: 0, reverb: 0.38, space: "room" }),
  mk("vio-condemnation", "violator", "Condemnation · Chœur gospel 1993", "Choir", { vowel: 0.58, breath: 0.12, detune: 24, cutoff: 7200, resonance: 1, envDepth: 0, attack: 0.1, decay: 0.5, sustain: 0.92, release: 0.8, chorus: 0.3, delay: 0, reverb: 0.6, space: "hall", eqMid: 1 }),
  mk("vio-judas", "violator", "Judas · Cornemuse 1993", "Lead", { src: "choir", vowel: 0.9, breath: 0.08, detune: 6, cutoff: 5600, resonance: 1.4, envDepth: 400, drive: 0.14, attack: 0.04, decay: 0.2, sustain: 0.95, release: 0.1, glide: 0.05, hpf: 220, chorus: 0.15, delay: 0.08, reverb: 0.56, space: "hall" }),
  mk("vio-insight", "violator", "Insight · Nappe étirée 1997", "Pad", { src: "vector", wave: "triangle", morph: 0.3, morphY: 0.75, unison: 1, detune: 14, flt: "sem", cutoff: 1400, resonance: 1.6, envDepth: 700, attack: 1.4, decay: 1, sustain: 0.9, release: 2.4, lfoTarget: "morph", lfoRate: 0.1, lfoDepth: 0.55, chorus: 0.35, delay: 0.26, reverb: 0.8, space: "shimmer" }),
  mk("vio-jazz-thieves", "violator", "Jazz Thieves · Brume 1997", "Pad", { src: "spectral", wave: "bell", waveB: "formant", morph: 0.5, morphY: 0.4, unison: 2, detune: 20, octave: -1, cutoff: 800, resonance: 2.2, envDepth: 500, noiseLevel: 0.06, attack: 2.2, decay: 1.4, sustain: 0.86, release: 2.8, lfoTarget: "cutoff", lfoRate: 0.07, lfoDepth: 0.35, tape: 0.4, chorus: 0.3, reverb: 0.88 }),
  mk("vio-peace", "violator", "Peace 2009 · Nappe analogique", "Pad", { src: "va", wave: "saw", waveB: "square", morph: 0.4, pwmMod: 0.18, unison: 3, detune: 13, flt: "ladder", cutoff: 900, resonance: 2.2, envDepth: 1200, attack: 0.9, decay: 1.2, sustain: 0.86, release: 2, fAttack: 1.4, chorus: 0.35, delay: 0.14, reverb: 0.6, space: "plate" }),
  mk("vio-cover-me", "violator", "Cover Me 2017 · Aurore", "Pad", { src: "spectral", wave: "triangle", waveB: "bell", morph: 0.3, morphY: 0.85, unison: 3, detune: 11, flt: "sem", cutoff: 2600, resonance: 1.2, envDepth: 900, attack: 1.6, decay: 1.2, sustain: 0.9, release: 3, lfoTarget: "morph", lfoRate: 0.13, lfoDepth: 0.4, chorus: 0.3, delay: 0.3, reverb: 0.9, space: "shimmer" }),
  mk("vio-speak-to-me", "violator", "Speak to Me 2023 · Bourdon", "Pad", { src: "va", wave: "saw", waveB: "triangle", morph: 0.4, unison: 3, detune: 22, octave: -1, subLevel: 0.4, flt: "ladder", cutoff: 340, resonance: 2.4, envDepth: 700, drive: 0.3, attack: 1.2, decay: 1.4, sustain: 0.92, release: 2.6, fAttack: 3, lfoTarget: "cutoff", lfoRate: 0.08, lfoDepth: 0.35, chorus: 0.3, reverb: 0.78, space: "hansa" }),
  ...VOICE_ROWS.map(([id, vst, name, category, patch]) => mk(id, vst, name, category, patch)),
mk("ppg-n01", "ppgwave", "Nappe de verre bleu", "Pad", { wave: "bell", morph: 0.4, scan: 0.2, cutoff: 2400, resonance: 2, envDepth: 900, attack: 0.6, decay: 1.2, sustain: 0.8, release: 1.4, chorus: 0.3, reverb: 0.5 }),
mk("ppg-n02", "ppgwave", "Éclat de givre", "Bell", { wave: "bell", morph: 0.7, scan: 0.5, octave: 1, cutoff: 5200, resonance: 3, envDepth: 1600, attack: 0.002, decay: 0.8, sustain: 0.1, release: 1.1, delay: 0.2, reverb: 0.6 }),
mk("ppg-n03", "ppgwave", "Lueur métallique", "Keys", { wave: "metallic", morph: 0.6, scan: 0.3, cutoff: 3200, resonance: 4, envDepth: 700, attack: 0.01, decay: 0.9, sustain: 0.4, release: 0.8, chorus: 0.2, eqMid: 1 }),
mk("ppg-n04", "ppgwave", "Sillage numérique", "Lead", { wave: "saw", morph: 0.3, scan: 0.7, octave: 0, cutoff: 4200, resonance: 5, envDepth: 1200, attack: 0.01, decay: 0.4, sustain: 0.7, release: 0.3, lfoRate: 5, lfoDepth: 0.2, lfoTarget: "pitch", delay: 0.15, reverb: 0.25 }),
mk("ppg-n05", "ppgwave", "Pluie de bits", "Pluck", { wave: "triangle", morph: 0.2, scan: 0.9, cutoff: 2800, resonance: 6, envDepth: 2000, attack: 0.001, decay: 0.3, sustain: 0.05, release: 0.4, chorus: 0.1, reverb: 0.3 }),
mk("ppg-n06", "ppgwave", "Balayage spectral", "Seq", { wave: "formant", morph: 0.8, scan: 0.6, cutoff: 1800, resonance: 7, envDepth: 500, attack: 0.02, decay: 0.5, sustain: 0.6, release: 0.6, lfoRate: 2.5, lfoDepth: 0.35, lfoTarget: "morph", arpMode: "up", arpRate: "1/16", delay: 0.2, reverb: 0.35 }),
mk("ppg-n07", "ppgwave", "Arpège cristallin", "Arp", { wave: "bell", morph: 0.5, scan: 0.4, octave: 1, cutoff: 6000, resonance: 3, envDepth: 1100, attack: 0.001, decay: 0.25, sustain: 0.2, release: 0.5, arpMode: "updown", arpRate: "1/8", chorus: 0.25, reverb: 0.4 }),
mk("ppg-n08", "ppgwave", "Mirage formant", "FX", { wave: "formant", morph: 0.9, scan: 0.8, noiseLevel: 0.2, cutoff: 1400, resonance: 9, envDepth: 2200, attack: 0.8, decay: 1.8, sustain: 0.3, release: 2.2, lfoRate: 0.3, lfoDepth: 0.5, lfoTarget: "morph", delay: 0.35, reverb: 0.7 }),
mk("ppg-n09", "ppgwave", "Cuivre fractal", "Brass", { wave: "saw", morph: 0.45, scan: 0.25, cutoff: 2600, resonance: 4, envDepth: 1000, attack: 0.05, decay: 0.7, sustain: 0.75, release: 0.6, drive: 0.25, chorus: 0.15, reverb: 0.3 }),
mk("ppg-n10", "ppgwave", "Voix de synthèse", "Choir", { wave: "organ", morph: 0.55, scan: 0.35, cutoff: 2100, resonance: 2, envDepth: 600, attack: 0.5, decay: 1.5, sustain: 0.85, release: 1.6, chorus: 0.45, reverb: 0.65 }),
mk("ppg-n11", "ppgwave", "Cordes pixellisées", "Strings", { wave: "saw", morph: 0.35, scan: 0.55, cutoff: 3000, resonance: 3, envDepth: 800, attack: 0.35, decay: 1.1, sustain: 0.8, release: 1.2, lfoRate: 4.5, lfoDepth: 0.15, lfoTarget: "amp", chorus: 0.35, reverb: 0.5 }),
mk("ppg-n12", "ppgwave", "Perle frappée", "Perc", { wave: "square", morph: 0.65, scan: 0.1, cutoff: 1500, resonance: 8, envDepth: 1800, attack: 0.001, decay: 0.15, sustain: 0.01, release: 0.2, drive: 0.3, reverb: 0.2 }),
mk("bas-n01", "basildon", "Gravité douce", "Bass", { wave: "square", waveB: "saw", morph: 0.3, unison: 2, sync: 0.2, glide: 0.04, flt: "ladder", octave: -1, subLevel: 0.4, cutoff: 800, resonance: 4, envDepth: 600, attack: 0.005, decay: 0.4, sustain: 0.6, release: 0.3, drive: 0.2, reverb: 0.1 }),
mk("bas-n02", "basildon", "Souffle de cuivre", "Brass", { wave: "saw", waveB: "square", morph: 0.5, unison: 2, sync: 0.1, glide: 0.02, flt: "ota", cutoff: 2200, resonance: 3, envDepth: 900, attack: 0.04, decay: 0.6, sustain: 0.7, release: 0.5, drive: 0.25, chorus: 0.15, reverb: 0.3 }),
mk("bas-n03", "basildon", "Nappe ondulante", "Pad", { wave: "triangle", waveB: "saw", morph: 0.6, unison: 3, sync: 0.05, glide: 0.01, flt: "sem", cutoff: 1800, resonance: 2.5, envDepth: 700, attack: 0.7, decay: 1.4, sustain: 0.8, release: 1.5, chorus: 0.4, reverb: 0.6 }),
mk("bas-n04", "basildon", "Trait lumineux", "Lead", { wave: "saw", waveB: "square", morph: 0.4, unison: 2, sync: 0.35, glide: 0.03, flt: "ladder", cutoff: 3500, resonance: 5, envDepth: 1100, attack: 0.01, decay: 0.3, sustain: 0.65, release: 0.25, lfoRate: 5.5, lfoDepth: 0.2, lfoTarget: "pitch", delay: 0.15, reverb: 0.25 }),
mk("bas-n05", "basildon", "Claviers de brume", "Keys", { wave: "organ", waveB: "triangle", morph: 0.25, unison: 1, sync: 0, glide: 0, flt: "ota", cutoff: 2600, resonance: 3.5, envDepth: 500, attack: 0.01, decay: 0.8, sustain: 0.35, release: 0.7, chorus: 0.2, eqMid: 1.5, reverb: 0.35 }),
mk("bas-n06", "basildon", "Pulsation ronde", "Pluck", { wave: "square", waveB: "saw", morph: 0.2, unison: 1, sync: 0.4, glide: 0, flt: "sem", cutoff: 2400, resonance: 6, envDepth: 1800, attack: 0.001, decay: 0.25, sustain: 0.05, release: 0.35, delay: 0.1, reverb: 0.25 }),
mk("bas-n07", "basildon", "Séquence torsadée", "Seq", { wave: "metallic", waveB: "square", morph: 0.7, unison: 2, sync: 0.25, glide: 0.01, flt: "ladder", cutoff: 1600, resonance: 7, envDepth: 600, attack: 0.02, decay: 0.45, sustain: 0.55, release: 0.4, lfoRate: 3.2, lfoDepth: 0.3, lfoTarget: "cutoff", arpMode: "up", arpRate: "1/16", reverb: 0.35 }),
mk("bas-n08", "basildon", "Arpège mécanique", "Arp", { wave: "bell", waveB: "triangle", morph: 0.55, unison: 2, sync: 0.3, glide: 0, flt: "ota", cutoff: 4200, resonance: 4, envDepth: 1000, attack: 0.001, decay: 0.2, sustain: 0.15, release: 0.4, arpMode: "updown", arpRate: "1/8", chorus: 0.2, reverb: 0.4 }),
mk("bas-n09", "basildon", "Voix d'onde", "Choir", { wave: "formant", waveB: "organ", morph: 0.75, unison: 3, sync: 0.1, glide: 0.02, flt: "sem", cutoff: 1700, resonance: 2, envDepth: 650, attack: 0.55, decay: 1.3, sustain: 0.8, release: 1.6, chorus: 0.45, reverb: 0.65 }),
mk("bas-n10", "basildon", "Cordes analogiques", "Strings", { wave: "saw", waveB: "triangle", morph: 0.35, unison: 3, sync: 0.15, glide: 0.01, flt: "ladder", cutoff: 2800, resonance: 3, envDepth: 750, attack: 0.3, decay: 1, sustain: 0.8, release: 1.2, lfoRate: 4, lfoDepth: 0.15, lfoTarget: "amp", chorus: 0.35, reverb: 0.55 }),
mk("bas-n11", "basildon", "Éclat de percussion", "Perc", { wave: "square", waveB: "metallic", morph: 0.8, unison: 1, sync: 0.5, glide: 0, flt: "ota", cutoff: 1200, resonance: 8, envDepth: 2000, attack: 0.001, decay: 0.12, sustain: 0.01, release: 0.15, drive: 0.3, reverb: 0.15 }),
mk("bas-n12", "basildon", "Météorite", "FX", { wave: "formant", waveB: "metallic", morph: 0.9, unison: 2, sync: 0.45, glide: 0.08, flt: "sem", cutoff: 1300, resonance: 10, envDepth: 2400, attack: 0.9, decay: 1.9, sustain: 0.25, release: 2.4, lfoRate: 0.25, lfoDepth: 0.55, lfoTarget: "morph", delay: 0.3, reverb: 0.75 }),
mk("han-n01", "hansa", "Cloche de tuyau", "Bell", { metal: "pipe", fmRatio: 2.5, fmIndex: 420, fmDecay: 0.8, sustain: 1, cutoff: 6000, resonance: 2, envDepth: 1200, attack: 0.001, decay: 0.9, release: 1.2, chorus: 0.2, reverb: 0.5 }),
mk("han-n02", "hansa", "Rail résonant", "Perc", { metal: "rail", fmRatio: 1.8, fmIndex: 300, fmDecay: 0.4, sustain: 1, cutoff: 3800, resonance: 4, envDepth: 900, attack: 0.001, decay: 0.35, release: 0.3, drive: 0.2, reverb: 0.25 }),
mk("han-n03", "hansa", "Enclume lointaine", "FX", { metal: "anvil", fmRatio: 0.7, fmIndex: 650, fmDecay: 1.3, sustain: 1, cutoff: 1400, resonance: 9, envDepth: 2200, attack: 0.6, decay: 1.6, release: 2, noiseLevel: 0.15, lfoRate: 0.4, lfoDepth: 0.45, lfoTarget: "cutoff", delay: 0.3, reverb: 0.7 }),
mk("han-n04", "hansa", "Gong de verre", "Bell", { metal: "glass", fmRatio: 3.2, fmIndex: 520, fmDecay: 0.6, sustain: 1, octave: 1, cutoff: 8000, resonance: 1.5, envDepth: 1400, attack: 0.001, decay: 0.7, release: 1, delay: 0.2, reverb: 0.6 }),
mk("han-n05", "hansa", "Feuille de métal", "Pluck", { metal: "sheet", fmRatio: 2.2, fmIndex: 260, fmDecay: 0.25, sustain: 1, cutoff: 3200, resonance: 5, envDepth: 1100, attack: 0.001, decay: 0.22, release: 0.25, chorus: 0.1, reverb: 0.3 }),
mk("han-n06", "hansa", "Marteau rapide", "Perc", { metal: "hammer", fmRatio: 1.2, fmIndex: 480, fmDecay: 0.18, sustain: 1, cutoff: 2500, resonance: 6, envDepth: 1600, attack: 0.001, decay: 0.18, release: 0.2, drive: 0.35, reverb: 0.15 }),
mk("han-n07", "hansa", "Chaîne tournante", "Seq", { metal: "chain", fmRatio: 4, fmIndex: 350, fmDecay: 0.5, sustain: 1, cutoff: 1900, resonance: 7, envDepth: 700, attack: 0.01, decay: 0.4, release: 0.4, lfoRate: 3.5, lfoDepth: 0.3, lfoTarget: "cutoff", arpMode: "up", arpRate: "1/16", delay: 0.15, reverb: 0.35 }),
mk("han-n08", "hansa", "Ressort suspendu", "Arp", { metal: "spring", fmRatio: 2.8, fmIndex: 400, fmDecay: 0.35, sustain: 1, cutoff: 4500, resonance: 4, envDepth: 1000, attack: 0.001, decay: 0.2, release: 0.35, arpMode: "updown", arpRate: "1/8", chorus: 0.2, reverb: 0.4 }),
mk("han-n09", "hansa", "Voile de gong", "Pad", { metal: "gong", fmRatio: 0.9, fmIndex: 700, fmDecay: 1.4, sustain: 1, cutoff: 3000, resonance: 3, envDepth: 1800, attack: 0.05, decay: 1.2, release: 1.8, chorus: 0.3, reverb: 0.65 }),
mk("han-n10", "hansa", "Tube de cuivre", "Brass", { metal: "pipe", fmRatio: 1.5, fmIndex: 220, fmDecay: 0.9, sustain: 1, cutoff: 2200, resonance: 2, envDepth: 800, attack: 0.04, decay: 0.6, release: 0.5, drive: 0.25, eqMid: 1, reverb: 0.3 }),
mk("han-n11", "hansa", "Nappe de verre", "Pad", { metal: "glass", fmRatio: 0.6, fmIndex: 180, fmDecay: 1.2, sustain: 1, cutoff: 1600, resonance: 2.5, envDepth: 600, attack: 0.8, decay: 1.5, release: 2.2, chorus: 0.4, reverb: 0.7 }),
mk("han-n12", "hansa", "Rail en marche", "Lead", { metal: "rail", fmRatio: 3.6, fmIndex: 450, fmDecay: 0.3, sustain: 1, cutoff: 5200, resonance: 5, envDepth: 1200, attack: 0.001, decay: 0.25, release: 0.3, delay: 0.2, reverb: 0.3 }),
mk("vio-n01", "violator", "Chœur de brume", "Choir", { src: "choir", vowel: 0.3, breath: 0.2, singers: 3, cutoff: 2200, resonance: 2, envDepth: 800, attack: 0.8, decay: 1.3, sustain: 0.85, release: 1.8, chorus: 0.45, reverb: 0.7 }),
mk("vio-n02", "violator", "Cordes d'ombre", "Strings", { src: "bowed", cutoff: 1800, resonance: 3, envDepth: 700, attack: 0.4, decay: 1, sustain: 0.8, release: 1.4, lfoRate: 4, lfoDepth: 0.15, lfoTarget: "amp", chorus: 0.35, reverb: 0.6 }),
mk("vio-n03", "violator", "Nappe spectrale", "Pad", { src: "choir", vowel: 0.7, breath: 0.35, singers: 2, cutoff: 1400, resonance: 2.5, envDepth: 600, attack: 1.2, decay: 1.8, sustain: 0.8, release: 2.4, chorus: 0.5, reverb: 0.75 }),
mk("vio-n04", "violator", "Trait d'archet", "Lead", { src: "va", wave: "saw", cutoff: 3200, resonance: 4, envDepth: 1100, attack: 0.02, decay: 0.4, sustain: 0.65, release: 0.5, lfoRate: 5, lfoDepth: 0.2, lfoTarget: "pitch", delay: 0.15, reverb: 0.35 }),
mk("vio-n05", "violator", "Clavier voilé", "Keys", { src: "va", wave: "triangle", cutoff: 2600, resonance: 3, envDepth: 500, attack: 0.01, decay: 0.7, sustain: 0.4, release: 0.7, chorus: 0.2, eqMid: 1, reverb: 0.4 }),
mk("vio-n06", "violator", "Murmure sombre", "Choir", { src: "choir", vowel: 0.9, breath: 0.5, singers: 1, cutoff: 1200, resonance: 4, envDepth: 900, attack: 0.3, decay: 1, sustain: 0.7, release: 1.6, delay: 0.2, reverb: 0.7 }),
mk("vio-n07", "violator", "Séquence voilée", "Seq", { src: "va", wave: "square", cutoff: 1600, resonance: 6, envDepth: 700, attack: 0.02, decay: 0.45, sustain: 0.55, release: 0.4, lfoRate: 3, lfoDepth: 0.3, lfoTarget: "cutoff", arpMode: "up", arpRate: "1/16", delay: 0.1, reverb: 0.4 }),
mk("vio-n08", "violator", "Arpège d'ébène", "Arp", { src: "va", wave: "bell", octave: 1, cutoff: 4200, resonance: 3, envDepth: 1000, attack: 0.001, decay: 0.2, sustain: 0.15, release: 0.4, arpMode: "updown", arpRate: "1/8", chorus: 0.25, reverb: 0.45 }),
mk("vio-n09", "violator", "Basse murmurée", "Bass", { src: "bowed", octave: -1, cutoff: 900, resonance: 5, envDepth: 600, attack: 0.01, decay: 0.4, sustain: 0.6, release: 0.3, drive: 0.2, reverb: 0.15 }),
mk("vio-n10", "violator", "Archet mordant", "FX", { src: "choir", vowel: 0.5, breath: 0.6, singers: 2, cutoff: 1000, resonance: 9, envDepth: 2200, attack: 1, decay: 2, sustain: 0.25, release: 2.8, lfoRate: 0.3, lfoDepth: 0.55, lfoTarget: "cutoff", delay: 0.35, reverb: 0.8 }),
mk("vio-n11", "violator", "Cloche de chœur", "Bell", { src: "va", wave: "metallic", octave: 1, cutoff: 6000, resonance: 2, envDepth: 1300, attack: 0.001, decay: 0.7, sustain: 0.1, release: 1, delay: 0.2, reverb: 0.6 }),
mk("vio-n12", "violator", "Éclat formant", "Pluck", { src: "va", wave: "formant", cutoff: 2400, resonance: 5, envDepth: 1500, attack: 0.001, decay: 0.25, sustain: 0.05, release: 0.35, chorus: 0.1, reverb: 0.3 }),
  ...DM_SOUNDS.map((x) => mk(x.id, x.vst, x.name, x.category, x.patch)),
  // ---- the rack of Reason: SUBTRACTOR ----
  mk("sub-saw-bass", "subtractor", "Basse à deux dents", "Bass", { wave: "saw", waveB: "square", morph: 0.4, octave: -1, detune: 8, cutoff: 420, resonance: 5, envDepth: 2600, attack: 0.002, decay: 0.22, sustain: 0.3, release: 0.12 }),
  mk("sub-warm-pad", "subtractor", "Nappe de velours", "Pad", { wave: "saw", waveB: "triangle", morph: 0.4, detune: 14, cutoff: 1100, envDepth: 700, attack: 0.9, decay: 1.2, sustain: 0.85, release: 1.8, chorus: 0.4, reverb: 0.55, lfoRate: 0.3, lfoDepth: 0.15 }),
  mk("sub-ring-bell", "subtractor", "Cloche en anneau", "Bell", { wave: "triangle", waveB: "triangle", ring: 0.7, semi: 7, morph: 0.45, octave: 1, cutoff: 6200, envDepth: 1200, attack: 0.002, decay: 1.1, sustain: 0.05, release: 1.2, reverb: 0.5 }),
  mk("sub-fm-pluck", "subtractor", "Pincé de verre", "Pluck", { wave: "triangle", waveB: "square", xmod: 0.45, morph: 0.2, cutoff: 2600, envDepth: 3400, attack: 0.002, decay: 0.3, sustain: 0.06, release: 0.3, delay: 0.3, reverb: 0.3 }),
  mk("sub-phase-lead", "subtractor", "Solo de phase", "Lead", { wave: "square", waveB: "saw", morph: 0.3, pwm: 0.3, pwmMod: 0.3, lfoRate: 0.8, cutoff: 3200, resonance: 4, envDepth: 1800, glide: 0.06, sustain: 0.8, release: 0.25, delay: 0.25 }),
  mk("sub-arpeggio", "subtractor", "Arpège du tiroir", "Arp", { wave: "saw", waveB: "saw", morph: 0.5, semi: 12, cutoff: 1300, resonance: 6, envDepth: 2800, attack: 0.002, decay: 0.16, sustain: 0.15, release: 0.14, arpMode: "up", arpRate: "1/16", delay: 0.3 }),
  mk("sub-strings", "subtractor", "Cordes de bureau", "Strings", { wave: "saw", waveB: "saw", morph: 0.5, detune: 18, unison: 2, cutoff: 2800, envDepth: 500, attack: 0.25, sustain: 0.9, release: 0.8, chorus: 0.5, reverb: 0.45 }),
  mk("sub-noise-hat", "subtractor", "Souffle bref", "Perc", { wave: "square", waveB: "square", ring: 0.8, semi: 5, octave: 2, noiseLevel: 0.7, filterMode: "highpass", cutoff: 5200, envDepth: 800, attack: 0.001, decay: 0.09, sustain: 0, release: 0.06 }),
  // ---- MALSTRÖM ----
  mk("mal-mist", "malstrom", "Brume d'avril", "Pad", { wave: "formant", waveB: "bell", morph: 0.45, grain: 0.7, morphY: 0.4, cutoff: 2200, envDepth: 600, attack: 1, decay: 1.2, sustain: 0.9, release: 2.2, lfoRate: 0.2, lfoDepth: 0.4, lfoTarget: "morph", reverb: 0.65 }),
  mk("mal-angel", "malstrom", "Chœur d'anges", "Choir", { wave: "formant", waveB: "organ", morph: 0.3, grain: 0.5, detune: 10, unison: 2, cutoff: 3400, envDepth: 400, attack: 0.3, sustain: 0.9, release: 1.2, reverb: 0.7 }),
  mk("mal-throat", "malstrom", "Gorge de fer", "Bass", { wave: "metallic", waveB: "formant", morph: 0.5, grain: 0.3, octave: -1, cutoff: 600, resonance: 6, envDepth: 2200, drive: 0.5, driveKind: "fold", decay: 0.3, sustain: 0.4, release: 0.15 }),
  mk("mal-wah", "malstrom", "Wah-wah", "Lead", { wave: "formant", waveB: "saw", morph: 0.35, grain: 0.25, cutoff: 900, resonance: 8, filterMode: "bandpass", lfoRate: 2.2, lfoDepth: 0.5, lfoTarget: "cutoff", envDepth: 1800, sustain: 0.8, delay: 0.2 }),
  mk("mal-rain", "malstrom", "Pluie sur la vitre", "Arp", { wave: "bell", waveB: "metallic", morph: 0.3, grain: 0.8, morphY: 0.8, octave: 1, cutoff: 5200, attack: 0.003, decay: 0.3, sustain: 0.12, release: 0.5, arpMode: "random", arpRate: "1/16", delay: 0.4, reverb: 0.5 }),
  mk("mal-pulse", "malstrom", "Marée hachée", "Rythm", { wave: "saw", waveB: "organ", morph: 0.4, grain: 0.35, cutoff: 1800, resonance: 4, lfoShape: "square", lfoBeats: 0.5, toAmp: 0.8, attack: 0.01, sustain: 0.9, release: 0.3, reverb: 0.35 }),
  mk("mal-tibet", "malstrom", "Monastère", "Pad", { wave: "organ", waveB: "formant", morph: 0.6, grain: 0.55, morphY: 0.15, octave: -1, cutoff: 900, resonance: 3, attack: 1.6, sustain: 0.95, release: 2.6, reverb: 0.8 }),
  mk("mal-pick", "malstrom", "Grain pincé", "Pluck", { wave: "metallic", waveB: "bell", morph: 0.55, grain: 0.4, cutoff: 2400, envDepth: 4200, attack: 0.002, decay: 0.26, sustain: 0.05, release: 0.3, delay: 0.3, reverb: 0.3 }),
  // ---- THOR ----
  mk("thor-almighty", "thor", "Tout-puissant", "Lead", { src: "va", wave: "saw", waveB: "square", morph: 0.4, unison: 3, detune: 18, flt: "ladder", cutoff: 1800, resonance: 4, envDepth: 3600, drive: 0.35, sustain: 0.75, release: 0.35, delay: 0.25, reverb: 0.3 }),
  mk("thor-table", "thor", "Table du nord", "Pad", { src: "ppg", wave: "formant", morph: 0.4, scan: 0.5, unison: 2, detune: 10, flt: "ota", cutoff: 2400, attack: 0.8, sustain: 0.88, release: 1.8, lfoRate: 0.25, lfoDepth: 0.35, lfoTarget: "morph", reverb: 0.6 }),
  mk("thor-fmpair", "thor", "Paire de cloches", "Bell", { src: "fm", fmRatio: 3.5, fmIndex: 420, fmDecay: 0.6, flt: "sem", cutoff: 7200, attack: 0.002, decay: 1.4, sustain: 0.08, release: 1.4, delay: 0.2, reverb: 0.55 }),
  mk("thor-seqbass", "thor", "Basse des seize pas", "Bass", { src: "va", wave: "square", waveB: "saw", morph: 0.45, mono: true, glide: 0.04, octave: -1, flt: "ladder", cutoff: 380, resonance: 7, envDepth: 2600, drive: 0.3, decay: 0.18, sustain: 0.2, release: 0.1, subLevel: 0.3 }),
  mk("thor-formant", "thor", "Voix de titane", "Lead", { src: "ppg", wave: "supersaw", morph: 0.45, scan: 0.35, flt: "ms20", cutoff: 1500, resonance: 6, envDepth: 1600, glide: 0.08, sustain: 0.85, release: 0.3, lfoRate: 4.6, lfoDepth: 0.2, lfoTarget: "pitch", delay: 0.3 }),
  mk("thor-hammer", "thor", "Marteau", "Stab", { src: "va", wave: "saw", waveB: "saw", morph: 0.5, semi: 7, unison: 4, detune: 26, flt: "diode", cutoff: 1500, resonance: 3, envDepth: 4600, attack: 0.002, decay: 0.25, sustain: 0.1, release: 0.3, drive: 0.4, reverb: 0.4 }),
  mk("thor-epiano", "thor", "Piano de glace", "Keys", { src: "fm", fmRatio: 1, fmIndex: 180, fmDecay: 0.5, tine: 0.5, flt: "sem", cutoff: 4600, attack: 0.003, decay: 1.4, sustain: 0.3, release: 0.5, chorus: 0.3, reverb: 0.4 }),
  mk("thor-gate", "thor", "Orage découpé", "Rythm", { src: "va", wave: "supersaw", waveB: "square", morph: 0.3, unison: 5, detune: 24, flt: "ladder", cutoff: 2600, envDepth: 900, lfoShape: "square", lfoBeats: 0.5, toAmp: 0.85, attack: 0.01, sustain: 0.95, release: 0.3, reverb: 0.4 }),
  // ---- NN-XT ----
  mk("nnxt-felt", "nnxt", "Piano de feutre", "Keys", { src: "string", damping: 0.2, brightness: 0.32, cutoff: 2600, attack: 0.004, decay: 1.8, sustain: 0.5, release: 0.5, reverb: 0.45 }),
  mk("nnxt-stage", "nnxt", "Piano électrique 80", "Keys", { src: "fm", fmRatio: 1, fmIndex: 240, fmDecay: 0.3, tine: 0.4, cutoff: 5200, attack: 0.002, decay: 1.6, sustain: 0.25, release: 0.4, chorus: 0.35, reverb: 0.3 }),
  mk("nnxt-quartet", "nnxt", "Quatuor sombre", "Strings", { src: "bowed", detune: 7, unison: 2, cutoff: 2800, attack: 0.16, sustain: 0.9, release: 0.6, reverb: 0.55 }),
  mk("nnxt-cello", "nnxt", "Violoncelle seul", "Strings", { src: "bowed", octave: -1, cutoff: 1700, attack: 0.1, sustain: 0.92, release: 0.4, lfoRate: 5, lfoDepth: 0.12, lfoTarget: "pitch", reverb: 0.45 }),
  mk("nnxt-nave", "nnxt", "Chœur de nef", "Choir", { src: "choir", vowel: 0.35, breath: 0.25, unison: 3, detune: 14, cutoff: 3200, attack: 0.25, sustain: 0.92, release: 1.4, reverb: 0.75 }),
  mk("nnxt-harmonium", "nnxt", "Harmonium", "Organ", { src: "organ", drawbars: [6, 0, 8, 5, 0, 2, 0, 0, 0], leslie: "off", percussion: 0, cutoff: 2200, attack: 0.06, sustain: 0.95, release: 0.25, noiseLevel: 0.01, reverb: 0.4 }),
  mk("nnxt-harp", "nnxt", "Harpe de sable", "Pluck", { src: "string", damping: 0.12, brightness: 0.7, cutoff: 6200, attack: 0.002, decay: 1.2, sustain: 0.6, release: 0.9, delay: 0.2, reverb: 0.5 }),
  mk("nnxt-pipe", "nnxt", "Tuyau frappé", "Perc", { src: "metal", metal: "pipe", cutoff: 5200, attack: 0.002, decay: 0.6, sustain: 1, release: 0.5, fmIndex: 300, fmDecay: 0.5, reverb: 0.5 }),
  // ---- EUROPA ----
  mk("eur-globe", "europa", "Planète rouge", "Pad", { wave: "supersaw", waveB: "formant", morph: 0.45, unison: 5, detune: 24, cutoff: 2200, envDepth: 900, attack: 0.9, sustain: 0.9, release: 2, lfoRate: 0.2, lfoDepth: 0.4, lfoTarget: "morph", reverb: 0.6 }),
  mk("eur-sync", "europa", "Phase forcée", "Lead", { wave: "saw", waveB: "square", morph: 0.25, sync: 0.6, unison: 2, detune: 10, cutoff: 5200, resonance: 3, envDepth: 2600, drive: 0.25, sustain: 0.75, release: 0.25, delay: 0.3 }),
  mk("eur-harmonic", "europa", "Harmoniques d'aube", "Pluck", { wave: "bell", waveB: "organ", morph: 0.35, grain: 0.4, morphY: 0.8, unison: 2, cutoff: 3200, envDepth: 3600, attack: 0.002, decay: 0.4, sustain: 0.1, release: 0.5, delay: 0.4, reverb: 0.45 }),
  mk("eur-reese", "europa", "Basse à trois moteurs", "Bass", { wave: "saw", waveB: "metallic", morph: 0.35, unison: 4, detune: 26, octave: -1, subLevel: 0.5, cutoff: 620, resonance: 3, envDepth: 1100, drive: 0.35, decay: 0.4, sustain: 0.75, release: 0.25 }),
  mk("eur-ice", "europa", "Banquise", "Bell", { wave: "bell", waveB: "metallic", morph: 0.3, octave: 1, unison: 3, detune: 12, cutoff: 7600, attack: 0.003, decay: 1.2, sustain: 0.1, release: 1.4, delay: 0.3, reverb: 0.65 }),
  mk("eur-trance", "europa", "Mur du son", "Chord", { wave: "supersaw", waveB: "saw", morph: 0.3, unison: 7, detune: 30, cutoff: 6400, envDepth: 1800, attack: 0.006, sustain: 0.7, release: 0.4, reverb: 0.4, sidechain: 0.5, arpMode: "chord" }),
  mk("eur-voice", "europa", "Voix spectrale", "Choir", { wave: "formant", waveB: "supersaw", morph: 0.3, unison: 4, detune: 18, cutoff: 3000, resonance: 3, attack: 0.3, sustain: 0.9, release: 1.2, lfoRate: 0.4, lfoDepth: 0.3, lfoTarget: "morph", reverb: 0.65 }),
  mk("eur-pulse", "europa", "Moteur II", "Seq", { wave: "square", waveB: "saw", morph: 0.4, unison: 2, detune: 9, cutoff: 900, resonance: 6, envDepth: 3200, attack: 0.002, decay: 0.16, sustain: 0.12, release: 0.12, arpRate: "1/16", delay: 0.2 }),
  // ---- GRAIN ----
  mk("grain-long", "grain", "Longs grains", "Pad", { wave: "formant", waveB: "triangle", morph: 0.3, grain: 0.95, morphY: 0.5, cutoff: 3200, attack: 1.2, sustain: 0.92, release: 2.6, lfoRate: 0.12, lfoDepth: 0.5, lfoTarget: "morph", reverb: 0.7 }),
  mk("grain-jitter", "grain", "Tremblement", "Rythm", { wave: "bell", waveB: "formant", morph: 0.4, grain: 0.9, morphY: 0.95, cutoff: 4600, lfoShape: "random", lfoBeats: 0.25, toMorph: 0.8, attack: 0.02, sustain: 0.9, release: 0.6, delay: 0.3, reverb: 0.5 }),
  mk("grain-tape", "grain", "Bande étirée", "Pad", { wave: "organ", waveB: "saw", morph: 0.25, grain: 0.8, morphY: 0.2, tape: 0.8, octave: -1, cutoff: 1500, attack: 1.4, sustain: 0.95, release: 2.4, reverb: 0.75 }),
  mk("grain-dust", "grain", "Poussière d'étoiles", "Bell", { wave: "bell", waveB: "triangle", morph: 0.2, grain: 0.85, morphY: 1, octave: 1, cutoff: 7200, attack: 0.02, decay: 1.4, sustain: 0.3, release: 2, delay: 0.4, reverb: 0.7 }),
  mk("grain-choir", "grain", "Chœur émietté", "Choir", { wave: "formant", waveB: "organ", morph: 0.15, grain: 0.75, morphY: 0.35, cutoff: 2800, attack: 0.4, sustain: 0.9, release: 1.6, reverb: 0.7 }),
  mk("grain-kora", "grain", "Corde en morceaux", "Pluck", { wave: "metallic", waveB: "bell", morph: 0.5, grain: 0.6, morphY: 0.45, cutoff: 3600, envDepth: 2800, attack: 0.003, decay: 0.5, sustain: 0.12, release: 0.6, delay: 0.35, reverb: 0.45 }),
  mk("grain-swell", "grain", "Souffle inversé", "Swell", { wave: "saw", waveB: "formant", morph: 0.5, grain: 0.9, morphY: 0.6, cutoff: 800, envDepth: 5200, attack: 1.8, sustain: 1, release: 0.2, noiseLevel: 0.08, reverb: 0.5 }),
  mk("grain-bass", "grain", "Basse granuleuse", "Bass", { wave: "saw", waveB: "square", morph: 0.4, grain: 0.45, morphY: 0, octave: -1, cutoff: 700, resonance: 3, envDepth: 1600, drive: 0.3, decay: 0.3, sustain: 0.5, release: 0.2 }),
  // ---- HUMANA ----
  mk("hum-ah", "humana", "Ensemble en « ah »", "Choir", { src: "choir", vowel: 0.5, breath: 0.2, unison: 3, detune: 12, cutoff: 4200, attack: 0.14, sustain: 0.92, release: 0.8, reverb: 0.6 }),
  mk("hum-ooh", "humana", "Ensemble en « ou »", "Choir", { src: "choir", vowel: 0.05, breath: 0.2, unison: 3, detune: 12, cutoff: 2400, attack: 0.3, sustain: 0.92, release: 1.2, reverb: 0.7 }),
  mk("hum-staccato", "humana", "« Ah » piqués", "Stab", { src: "choir", vowel: 0.55, breath: 0.3, unison: 2, detune: 9, cutoff: 4600, attack: 0.01, decay: 0.2, sustain: 0.1, release: 0.18, delay: 0.2, reverb: 0.5 }),
  mk("hum-solo", "humana", "Voix seule", "Lead", { src: "choir", vowel: 0.42, breath: 0.3, unison: 1, octave: 1, glide: 0.08, cutoff: 3800, attack: 0.08, sustain: 0.95, release: 0.5, lfoRate: 5.2, lfoDepth: 0.16, lfoTarget: "pitch", reverb: 0.55 }),
  mk("hum-monks", "humana", "Moines", "Choir", { src: "choir", vowel: 0.2, breath: 0.15, unison: 4, detune: 16, octave: -1, cutoff: 1800, attack: 0.35, sustain: 0.95, release: 1.6, reverb: 0.8 }),
  mk("hum-whisper", "humana", "Murmures", "FX", { src: "choir", vowel: 0.7, breath: 1, unison: 2, detune: 20, cutoff: 5200, hpf: 300, attack: 0.3, sustain: 0.9, release: 1.2, lfoRate: 0.4, lfoDepth: 0.5, lfoTarget: "pan", reverb: 0.75 }),
  mk("hum-pulse", "humana", "Chœur découpé", "Rythm", { src: "choir", vowel: 0.5, breath: 0.2, unison: 3, detune: 12, cutoff: 3600, lfoShape: "square", lfoBeats: 0.5, toAmp: 0.85, attack: 0.02, sustain: 0.95, release: 0.3, delay: 0.25, reverb: 0.4 }),
  mk("hum-far", "humana", "Voix lointaines", "Pad", { src: "choir", vowel: 0.3, breath: 0.4, unison: 4, detune: 22, cutoff: 1500, hpf: 160, attack: 1.2, sustain: 0.95, release: 2.6, chorus: 0.4, reverb: 0.9 }),
  // ---- guitars: which one, through which amplifier, from which pickup ----
  mk("r-sh101-1","sh101","Basse Pop Soudée","Bass",{wave:"saw",waveB:"square",morph:0.45,subLevel:0.75,noiseLevel:0,octave:-1,cutoff:520,resonance:5.5,envDepth:2600,track:0.35,drive:0.35,attack:0.004,decay:0.26,sustain:0.5,release:0.12,fAttack:0.002,fDecay:0.18,fSustain:0.25,chorus:0,reverb:0.06,hpf:30,eqLow:2.5,eqMid:0.8,eqHigh:-0.5}),
  mk("r-sh101-2","sh101","Acide Liquide","Bass",{wave:"saw",waveB:"square",morph:0.1,subLevel:0.55,octave:-1,cutoff:280,resonance:12.5,envDepth:5200,track:0.2,drive:0.65,glide:0.06,attack:0.003,decay:0.24,sustain:0.22,release:0.09,fAttack:0.001,fDecay:0.2,fSustain:0.05,chorus:0,reverb:0.05,hpf:40,eqLow:1,eqMid:1.5}),
  mk("r-sh101-3","sh101","Basse Maison Ronde","Bass",{wave:"square",waveB:"saw",morph:0.85,subLevel:0.85,octave:-1,cutoff:720,resonance:3,envDepth:1500,track:0.25,drive:0.25,attack:0.005,decay:0.18,sustain:0.38,release:0.1,fAttack:0.002,fDecay:0.14,fSustain:0.15,chorus:0,reverb:0.08,hpf:28,eqLow:2,eqHigh:-1}),
  mk("r-sh101-4","sh101","Lead à Glissando","Lead",{wave:"saw",waveB:"square",morph:0.3,subLevel:0.25,cutoff:2400,resonance:7,envDepth:1800,track:0.5,drive:0.3,glide:0.18,attack:0.012,decay:0.4,sustain:0.62,release:0.25,lfoRate:5.2,lfoShape:"sine",toPitch:0.09,toCut:0.06,chorus:0,delay:0.22,reverb:0.14,hpf:90,eqMid:1.8,eqHigh:1}),
  mk("r-sh101-5","sh101","Séquence Sèche","Arp",{wave:"square",waveB:"saw",morph:0.8,subLevel:0.2,cutoff:1900,resonance:4.5,envDepth:3000,track:0.45,drive:0.3,attack:0.002,decay:0.1,sustain:0.04,release:0.05,fAttack:0.001,fDecay:0.09,fSustain:0.02,chorus:0,reverb:0.07,hpf:100,eqHigh:1.2}),
  mk("r-sh101-6","sh101","Souffle de Vent","FX",{wave:"saw",waveB:"square",morph:0.5,noiseLevel:0.95,subLevel:0,cutoff:850,resonance:6.5,envDepth:1200,track:0.2,attack:0.65,decay:1.2,sustain:0.68,release:0.95,lfoRate:0.15,lfoShape:"triangle",toCut:0.35,toPan:0.15,chorus:0,reverb:0.15,hpf:130,eqLow:-1,eqHigh:0.8}),
  mk("r-sh101-7","sh101","Éclair Zappeur","FX",{wave:"square",waveB:"saw",morph:0.7,subLevel:0.3,cutoff:3200,resonance:12,envDepth:7000,track:0.8,drive:0.5,attack:0.001,decay:0.07,sustain:0,release:0.03,fAttack:0.001,fDecay:0.05,fSustain:0,chorus:0,reverb:0.12,hpf:180,eqHigh:2}),
  mk("r-sh101-8","sh101","Caisse Synthétique","FX",{wave:"square",waveB:"saw",morph:0.95,noiseLevel:0.55,subLevel:0.15,cutoff:1500,resonance:2.2,envDepth:1900,track:0.3,drive:0.4,attack:0.001,decay:0.16,sustain:0,release:0.08,fAttack:0.001,fDecay:0.06,fSustain:0,chorus:0,reverb:0.14,hpf:150,eqMid:2,eqHigh:1.5}),
  mk("r-sh101-9","sh101","Sirène d'Alerte","FX",{wave:"saw",waveB:"square",morph:0.6,subLevel:0.3,cutoff:1800,resonance:6,envDepth:900,track:0.4,drive:0.3,glide:0.04,attack:0.15,decay:0.6,sustain:0.9,release:0.4,lfoRate:0.9,lfoShape:"triangle",toPitch:0.35,toCut:0.1,chorus:0,delay:0.3,reverb:0.15,hpf:120,eqMid:1}),
  mk("r-sh101-10","sh101","Basse Sous-Sol","Bass",{wave:"square",waveB:"saw",morph:0.9,subLevel:1,octave:-1,cutoff:260,resonance:2.2,envDepth:900,track:0.15,drive:0.4,attack:0.006,decay:0.5,sustain:0.75,release:0.2,fAttack:0.004,fDecay:0.35,fSustain:0.4,chorus:0,reverb:0.03,hpf:22,eqLow:3.5,eqMid:-0.5}),
  mk("r-sh101-11","sh101","Pluck Percutant","Pluck",{wave:"saw",waveB:"square",morph:0.15,subLevel:0.35,cutoff:900,resonance:8,envDepth:3800,track:0.55,drive:0.35,attack:0.001,decay:0.14,sustain:0.08,release:0.1,fAttack:0.001,fDecay:0.12,fSustain:0.02,chorus:0,delay:0.16,reverb:0.1,hpf:80,eqHigh:1.5}),
  mk("r-sh101-12","sh101","Lead Criard","Lead",{wave:"saw",waveB:"square",morph:0.55,subLevel:0.2,cutoff:4200,resonance:9,envDepth:2400,track:0.7,drive:0.5,attack:0.005,decay:0.35,sustain:0.7,release:0.15,lfoRate:6,lfoShape:"sine",toPitch:0.07,toCut:0.1,chorus:0,delay:0.25,reverb:0.14,hpf:140,eqMid:2,eqHigh:2.2}),
  mk("r-sys100-1","sys100","Basse Industrielle","Bass",{wave:"saw",waveB:"square",morph:0.35,semi:-7,sync:0.45,ring:0.15,xmod:0.3,subLevel:0.6,octave:-1,cutoff:420,resonance:7,envDepth:2800,track:0.3,drive:0.6,glide:0.03,attack:0.004,decay:0.32,sustain:0.45,release:0.14,fAttack:0.002,fDecay:0.24,fSustain:0.2,reverb:0.25,hpf:32,eqLow:2.8,eqMid:1}),
  mk("r-sys100-2","sys100","Coup Métallique","FX",{wave:"metallic",waveB:"square",morph:0.7,semi:5,ring:0.85,xmod:0.5,sync:0.2,cutoff:2600,resonance:9,envDepth:4200,track:0.6,drive:0.4,attack:0.001,decay:0.28,sustain:0.02,release:0.22,fAttack:0.001,fDecay:0.2,fSustain:0,reverb:0.4,hpf:200,eqHigh:2.5}),
  mk("r-sys100-3","sys100","Séquence Froide","Arp",{wave:"square",waveB:"triangle",morph:0.55,semi:12,sync:0.3,ring:0.25,xmod:0.15,cutoff:1300,resonance:6,envDepth:2600,track:0.5,drive:0.25,attack:0.002,decay:0.09,sustain:0.05,release:0.06,fAttack:0.001,fDecay:0.08,fSustain:0.02,lfoRate:8,lfoShape:"random",toCut:0.4,delay:0.18,reverb:0.3,hpf:150,eqHigh:1.5}),
  mk("r-sys100-4","sys100","Cloche à Anneau","Bell",{wave:"bell",waveB:"metallic",morph:0.4,semi:7,ring:0.75,xmod:0.55,sync:0.1,cutoff:3600,resonance:5.5,envDepth:2200,track:0.65,attack:0.002,decay:1.6,sustain:0.12,release:1.4,fAttack:0.001,fDecay:1.1,fSustain:0.05,reverb:0.55,hpf:180,eqMid:0.6,eqHigh:2}),
  mk("r-sys100-5","sys100","Drone de Fonte","Texture",{wave:"saw",waveB:"organ",morph:0.5,semi:-5,ring:0.2,xmod:0.65,sync:0.35,cutoff:700,resonance:4.5,envDepth:800,track:0.2,attack:1.4,decay:2.4,sustain:0.8,release:2.6,lfoRate:0.12,lfoShape:"random",toCut:0.28,toMorph:0.12,reverb:0.65,hpf:60,eqLow:1.5,eqHigh:-1.5}),
  mk("r-sys100-6","sys100","Percussion Modulaire","FX",{wave:"square",waveB:"metallic",morph:0.8,semi:-12,ring:0.6,xmod:0.35,noiseLevel:0.4,cutoff:1100,resonance:5,envDepth:3200,track:0.25,drive:0.45,attack:0.001,decay:0.18,sustain:0,release:0.1,fAttack:0.001,fDecay:0.1,fSustain:0,reverb:0.35,hpf:90,eqLow:2,eqMid:1.5}),
  mk("r-sys100-7","sys100","Lead Synchronisé","Lead",{wave:"saw",waveB:"square",morph:0.25,semi:3,sync:0.8,ring:0.1,xmod:0.25,glide:0.09,cutoff:2200,resonance:8,envDepth:2400,track:0.6,drive:0.35,attack:0.008,decay:0.35,sustain:0.65,release:0.2,fAttack:0.005,fDecay:0.22,fSustain:0.35,lfoRate:5.5,lfoShape:"sine",toPitch:0.08,toCut:0.12,delay:0.25,reverb:0.32,hpf:110,eqMid:1.8}),
  mk("r-sys100-8","sys100","Bulles d'Étain","FX",{wave:"triangle",waveB:"square",morph:0.6,semi:9,ring:0.35,xmod:0.7,sync:0.4,cutoff:1900,resonance:10,envDepth:3600,track:0.75,attack:0.002,decay:0.09,sustain:0,release:0.07,fAttack:0.001,fDecay:0.05,fSustain:0,lfoRate:11,lfoShape:"random",toPitch:0.3,delay:0.2,reverb:0.4,hpf:200,eqHigh:1.8}),
  mk("r-sys100-9","sys100","Basse Grondante","Bass",{wave:"saw",waveB:"square",morph:0.2,semi:-12,ring:0.2,xmod:0.45,sync:0.25,subLevel:0.9,octave:-1,cutoff:180,resonance:3.2,envDepth:1400,track:0.15,drive:0.7,attack:0.02,decay:0.7,sustain:0.8,release:0.35,fAttack:0.01,fDecay:0.5,fSustain:0.45,lfoRate:0.2,lfoShape:"random",toCut:0.15,reverb:0.28,hpf:24,eqLow:4,eqMid:-1}),
  mk("r-sys100-10","sys100","Nappe de Verre","Pad",{wave:"triangle",waveB:"bell",morph:0.45,semi:12,ring:0.3,xmod:0.6,sync:0.2,cutoff:3200,resonance:3.5,envDepth:1200,track:0.4,attack:0.9,decay:1.8,sustain:0.78,release:2.2,lfoRate:0.3,lfoShape:"triangle",toCut:0.18,toPan:0.2,reverb:0.7,hpf:180,eqMid:0.5,eqHigh:2}),
  mk("r-sys100-11","sys100","Sirène d'Usine","FX",{wave:"square",waveB:"saw",morph:0.5,semi:0,sync:0.6,ring:0.45,xmod:0.4,cutoff:1500,resonance:7,envDepth:1200,track:0.5,drive:0.35,attack:0.25,decay:1.1,sustain:0.85,release:0.7,lfoRate:1.2,lfoShape:"random",toPitch:0.32,toCut:0.2,delay:0.15,reverb:0.5,hpf:130,eqMid:1.2}),
  mk("r-sys100-12","sys100","Cuivre Synchronisé","Brass",{wave:"saw",waveB:"square",morph:0.4,semi:12,sync:0.65,ring:0.05,xmod:0.2,cutoff:1700,resonance:4.8,envDepth:2600,track:0.55,drive:0.3,attack:0.06,decay:0.45,sustain:0.72,release:0.3,fAttack:0.04,fDecay:0.3,fSustain:0.5,lfoRate:4.8,lfoShape:"sine",toPitch:0.05,toCut:0.08,reverb:0.38,hpf:100,eqLow:0.8,eqMid:1.6}),
  mk("r-vp330-1","vp330","Chœur Humain Masculin","Choir",{wave:"formant",waveB:"saw",morph:0.04,vowel:0,octave:-1,subLevel:0.35,cutoff:3200,resonance:1.2,attack:0.22,decay:0.7,sustain:0.88,release:0.9,lfoRate:0.18,lfoShape:"sine",toPitch:0.02,chorus:0.82,reverb:0.45,hpf:70,eqLow:1.2,eqMid:1.5,eqHigh:-0.8,breath:0.15}),
  mk("r-vp330-2","vp330","Chœur Féminin","Choir",{wave:"formant",waveB:"saw",morph:0.02,vowel:0.5,cutoff:4200,resonance:1,attack:0.3,decay:0.8,sustain:0.9,release:1.1,lfoRate:0.22,lfoShape:"sine",toPitch:0.025,chorus:0.88,delay:0.15,reverb:0.5,hpf:170,eqMid:2,eqHigh:1.5,breath:0.12}),
  mk("r-vp330-3","vp330","Cordes Nacrées","Strings",{wave:"formant",waveB:"saw",morph:1,vowel:0.5,cutoff:3800,resonance:1.4,attack:0.18,decay:0.9,sustain:0.86,release:1.2,lfoRate:0.25,lfoShape:"triangle",toCut:0.06,chorus:0.92,reverb:0.5,hpf:90,eqMid:0.8,eqHigh:1.8}),
  mk("r-vp330-4","vp330","Voix de Robot","Choir",{wave:"formant",waveB:"saw",morph:0.03,vowel:1,cutoff:2600,resonance:2.2,attack:0.08,decay:0.25,sustain:0.8,release:0.3,lfoRate:5.6,lfoShape:"square",toPitch:0.04,toCut:0.1,toMorph:0.08,chorus:0.72,delay:0.12,reverb:0.25,hpf:140,eqMid:2.2,eqHigh:0.8,grain:0.18}),
  mk("r-vp330-5","vp330","Chœur Lent","Choir",{wave:"formant",waveB:"saw",morph:0.12,vowel:0,octave:-1,cutoff:2400,resonance:1,attack:0.8,decay:1.6,sustain:0.85,release:2.6,lfoRate:0.08,lfoShape:"sine",toCut:0.05,chorus:0.85,reverb:0.72,hpf:60,eqLow:1.5,eqMid:0.6,eqHigh:-2,breath:0.2}),
  mk("r-vp330-6","vp330","Cordes Sombres","Strings",{wave:"formant",waveB:"saw",morph:1,vowel:0,octave:-1,cutoff:950,resonance:1.2,attack:0.5,decay:1.2,sustain:0.84,release:1.8,lfoRate:0.15,lfoShape:"triangle",toCut:0.08,chorus:0.76,reverb:0.58,hpf:55,eqLow:2.2,eqMid:0.5,eqHigh:-3.2}),
  mk("r-vp330-7","vp330","Orgue de Voix","Keys",{wave:"formant",waveB:"saw",morph:0.28,vowel:0.5,subLevel:0.55,cutoff:3000,resonance:1.1,attack:0.06,decay:0.2,sustain:0.95,release:0.45,chorus:0.8,delay:0.2,reverb:0.32,hpf:80,eqLow:1,eqMid:1.8,eqHigh:-0.5}),
  mk("r-vp330-8","vp330","Chœur Glacé","Choir",{wave:"formant",waveB:"saw",morph:0.08,vowel:1,cutoff:5200,resonance:1.6,attack:0.4,decay:1.1,sustain:0.8,release:1.6,lfoRate:0.16,lfoShape:"sine",toCut:0.1,chorus:0.95,delay:0.25,reverb:0.7,hpf:220,eqLow:-1.5,eqMid:0.8,eqHigh:3,breath:0.1}),
  mk("r-vp330-9","vp330","Voix d'Outre-Tombe","Choir",{wave:"formant",waveB:"saw",morph:0.22,vowel:0,octave:-2,cutoff:1600,resonance:1.3,attack:0.7,decay:1.8,sustain:0.82,release:3,lfoRate:0.1,lfoShape:"random",toCut:0.12,chorus:0.74,reverb:0.8,hpf:45,eqLow:2.6,eqMid:0.4,eqHigh:-4,breath:0.22}),
  mk("r-vp330-10","vp330","Cordes Vives","Strings",{wave:"formant",waveB:"saw",morph:0.92,vowel:1,cutoff:6000,resonance:1.5,attack:0.12,decay:0.6,sustain:0.82,release:0.7,lfoRate:0.35,lfoShape:"saw",toCut:0.05,toAmp:0.05,chorus:0.7,delay:0.22,reverb:0.35,hpf:110,eqLow:-0.8,eqMid:1.2,eqHigh:2.4}),
  mk("r-vp330-11","vp330","Chœur Céleste","Choir",{wave:"formant",waveB:"saw",morph:0.06,vowel:0.5,octave:1,cutoff:5600,resonance:1.1,attack:0.55,decay:1.4,sustain:0.86,release:2,lfoRate:0.13,lfoShape:"sine",toCut:0.07,toPan:0.18,chorus:0.9,delay:0.3,reverb:0.78,hpf:240,eqMid:1.4,eqHigh:2.6,breath:0.14}),
  mk("r-vp330-12","vp330","Nappe de Voix","Pad",{wave:"formant",waveB:"saw",morph:0.45,vowel:0.5,cutoff:2800,resonance:1.4,attack:0.75,decay:1.9,sustain:0.8,release:2.8,lfoRate:0.09,lfoShape:"triangle",toCut:0.12,toMorph:0.15,toPan:0.12,chorus:1,delay:0.35,reverb:0.75,hpf:85,eqLow:1,eqMid:1,eqHigh:0.6}),
  mk("r-d50-1","d50","Nappe Fantaisie","Pad",{wave:"triangle",waveB:"bell",morph:0.5,unison:3,detune:8,noiseLevel:0.12,breath:0.35,cutoff:6200,resonance:1.2,envDepth:1800,attack:0.6,decay:1.2,release:2.4,sustain:0.75,fAttack:1.1,fDecay:1.6,fSustain:0.5,lfoRate:0.35,lfoShape:"sine",toMorph:0.25,toCut:0.15,chorus:0.6,reverb:0.75,hpf:120,eqHigh:2}),
  mk("r-d50-2","d50","Cloche Native","Bell",{wave:"bell",waveB:"metallic",morph:0.25,unison:2,detune:5,noiseLevel:0.08,breath:0.2,octave:1,cutoff:8000,resonance:2.4,envDepth:2600,attack:0.002,decay:2.2,release:2.6,sustain:0.15,fAttack:0.002,fDecay:1.4,fSustain:0.1,ring:0.15,toPitch:0.05,chorus:0.4,reverb:0.8,eqHigh:3}),
  mk("r-d50-3","d50","Basse Numérique","Bass",{wave:"square",waveB:"saw",morph:0.2,unison:1,subLevel:0.7,pwm:0.4,pwmMod:0.15,octave:-1,cutoff:900,resonance:3.5,envDepth:2400,attack:0.004,decay:0.35,release:0.3,sustain:0.55,fAttack:0.002,fDecay:0.3,fSustain:0.2,drive:0.25,reverb:0.15,chorus:0.1,eqLow:3}),
  mk("r-d50-4","d50","Flûte Soufflée","Lead",{wave:"triangle",waveB:"formant",morph:0.35,noiseLevel:0.45,breath:0.7,cutoff:3200,resonance:1.0,envDepth:1200,attack:0.09,decay:0.4,release:0.7,sustain:0.85,fAttack:0.08,fDecay:0.5,fSustain:0.6,glide:0.05,lfoRate:5.2,toPitch:0.06,toAmp:0.12,chorus:0.3,reverb:0.6,hpf:200,eqHigh:1}),
  mk("r-d50-5","d50","Cordes de Verre","Strings",{wave:"bell",waveB:"saw",morph:0.55,unison:4,detune:9,cutoff:5200,resonance:1.6,envDepth:1400,attack:0.35,decay:1.0,release:1.8,sustain:0.7,fAttack:0.6,fDecay:1.2,fSustain:0.55,lfoRate:0.2,toCut:0.1,chorus:0.65,reverb:0.7,hpf:150,eqHigh:2.5}),
  mk("r-d50-6","d50","Choeur d'Étoiles","Choir",{wave:"formant",waveB:"organ",morph:0.4,vowel:1,unison:5,detune:12,noiseLevel:0.1,breath:0.3,cutoff:4600,resonance:1.4,attack:0.5,decay:1.4,release:2.8,sustain:0.8,fAttack:1.0,fDecay:1.6,fSustain:0.6,lfoRate:0.25,toMorph:0.3,toPitch:0.05,chorus:0.7,reverb:0.85,hpf:180,eqHigh:1.5}),
  mk("r-d50-7","d50","Clavinet Digital","Keys",{wave:"square",waveB:"metallic",morph:0.3,sync:0.25,pwm:0.35,pwmMod:0.2,cutoff:2400,resonance:4.2,envDepth:3200,attack:0.002,decay:0.28,release:0.22,sustain:0.2,fAttack:0.002,fDecay:0.2,fSustain:0.15,lfoRate:5.5,toAmp:0.1,drive:0.3,chorus:0.35,reverb:0.25,hpf:140,eqMid:2,eqHigh:2.5}),
  mk("r-d50-8","d50","Pizzicato Numérique","Pluck",{wave:"saw",waveB:"triangle",morph:0.6,unison:2,detune:4,cutoff:3000,resonance:2.2,envDepth:4200,attack:0.003,decay:0.18,release:0.2,sustain:0.05,fAttack:0.002,fDecay:0.14,fSustain:0.0,chorus:0.2,reverb:0.5,hpf:130,eqHigh:2}),
  mk("r-d50-9","d50","Orgue de Cristal","Keys",{wave:"organ",waveB:"square",morph:0.3,subLevel:0.4,cutoff:6000,resonance:0.9,attack:0.01,decay:0.2,release:0.4,sustain:0.95,lfoRate:6.2,toAmp:0.1,toPan:0.2,chorus:0.55,reverb:0.55,eqMid:1.5,eqHigh:2}),
  mk("r-d50-10","d50","Cuivre Doré","Brass",{wave:"saw",waveB:"formant",morph:0.35,unison:3,detune:7,cutoff:2000,resonance:1.8,envDepth:3600,attack:0.05,decay:0.5,release:0.45,sustain:0.8,fAttack:0.06,fDecay:0.45,fSustain:0.65,lfoRate:5.0,toPitch:0.04,chorus:0.25,reverb:0.5,hpf:110,eqLow:1.5,eqMid:2.5}),
  mk("r-d50-11","d50","Nappe Spatiale","Pad",{wave:"formant",waveB:"triangle",morph:0.7,unison:6,detune:16,noiseLevel:0.15,cutoff:3800,resonance:1.3,envDepth:2000,attack:1.2,decay:2.0,release:3.5,sustain:0.85,fAttack:1.8,fDecay:2.5,fSustain:0.6,lfoRate:0.12,lfoShape:"triangle",toMorph:0.4,toPan:0.35,chorus:0.5,delay:0.4,reverb:0.9,hpf:160,eqHigh:1.5}),
  mk("r-d50-12","d50","Texture de Verre","Texture",{wave:"metallic",waveB:"bell",morph:0.5,unison:3,detune:20,noiseLevel:0.3,breath:0.25,grain:0.45,cutoff:2800,resonance:3.2,envDepth:2400,attack:0.8,decay:1.8,release:2.5,sustain:0.6,fAttack:1.2,fDecay:1.6,fSustain:0.35,lfoRate:0.18,lfoShape:"random",toCut:0.3,toPan:0.4,delay:0.35,reverb:0.85}),
  mk("r-jd800-1","jd800","Piano House","Keys",{wave:"saw",waveB:"bell",morph:0.35,unison:3,detune:6,subLevel:0.35,cutoff:5200,resonance:1.6,envDepth:3000,attack:0.002,decay:0.9,release:0.5,sustain:0.35,fAttack:0.002,fDecay:0.75,fSustain:0.2,drive:0.12,chorus:0.45,reverb:0.35,hpf:100,eqMid:1.5,eqHigh:3.5}),
  mk("r-jd800-2","jd800","Nappe Euphorique","Pad",{wave:"saw",waveB:"triangle",morph:0.45,unison:5,detune:14,subLevel:0.3,cutoff:6000,resonance:1.2,envDepth:1800,attack:0.7,decay:1.5,release:2.6,sustain:0.85,fAttack:1.2,fDecay:1.8,fSustain:0.6,lfoRate:0.3,toMorph:0.35,chorus:0.7,reverb:0.7,hpf:140,eqHigh:3}),
  mk("r-jd800-3","jd800","Basse Rave","Bass",{wave:"square",waveB:"saw",morph:0.4,subLevel:0.85,octave:-1,cutoff:750,resonance:5.5,envDepth:3200,attack:0.003,decay:0.3,release:0.18,sustain:0.4,fAttack:0.002,fDecay:0.22,fSustain:0.15,drive:0.45,reverb:0.1,hpf:40,eqLow:3.5,eqHigh:2}),
  mk("r-jd800-4","jd800","Pluck Lumineux","Pluck",{wave:"saw",waveB:"square",morph:0.5,unison:3,detune:9,cutoff:3400,resonance:3.0,envDepth:4200,attack:0.002,decay:0.16,release:0.25,sustain:0.05,fAttack:0.002,fDecay:0.13,fSustain:0.1,lfoRate:6.5,toCut:0.2,chorus:0.25,delay:0.3,reverb:0.4,hpf:140,eqHigh:3}),
  mk("r-jd800-5","jd800","Cordes Trance","Strings",{wave:"saw",waveB:"formant",morph:0.3,unison:6,detune:18,subLevel:0.25,cutoff:4500,resonance:1.5,envDepth:1600,attack:0.22,decay:1.1,release:1.4,sustain:0.75,fAttack:0.5,fDecay:1.0,fSustain:0.55,lfoRate:0.25,toCut:0.12,chorus:0.65,reverb:0.6,hpf:160,eqMid:1,eqHigh:3.5}),
  mk("r-jd800-6","jd800","Cloche Brillante","Bell",{wave:"bell",waveB:"metallic",morph:0.3,unison:2,detune:8,octave:1,cutoff:9000,resonance:2.0,envDepth:3000,attack:0.002,decay:2.4,release:2.2,sustain:0.1,fAttack:0.002,fDecay:1.6,fSustain:0.05,ring:0.2,delay:0.25,reverb:0.75,eqHigh:4}),
  mk("r-jd800-7","jd800","Orgue House","Keys",{wave:"organ",waveB:"square",morph:0.25,subLevel:0.45,cutoff:7000,resonance:1.0,attack:0.006,decay:0.25,release:0.35,sustain:0.95,lfoRate:5.8,toAmp:0.14,toPan:0.25,chorus:0.6,reverb:0.35,eqMid:2,eqHigh:3.5}),
  mk("r-jd800-8","jd800","Lead Mordant","Lead",{wave:"saw",waveB:"square",morph:0.4,unison:4,detune:12,sync:0.35,subLevel:0.3,cutoff:2600,resonance:4.5,envDepth:2800,attack:0.01,decay:0.4,release:0.3,sustain:0.7,fAttack:0.008,fDecay:0.35,fSustain:0.5,glide:0.04,lfoRate:5.5,toPitch:0.08,drive:0.35,delay:0.25,reverb:0.3,hpf:130,eqMid:2,eqHigh:3.5}),
  mk("r-jd800-9","jd800","Nappe Sombre","Pad",{wave:"saw",waveB:"metallic",morph:0.6,unison:4,detune:22,subLevel:0.55,cutoff:1400,resonance:2.6,envDepth:2200,attack:1.0,decay:2.2,release:3.0,sustain:0.8,fAttack:1.6,fDecay:2.2,fSustain:0.4,lfoRate:0.1,lfoShape:"triangle",toCut:0.25,toMorph:0.3,delay:0.3,reverb:0.85,hpf:80,eqLow:3,eqHigh:2.5}),
  mk("r-jd800-10","jd800","Arpège Cristallin","Arp",{wave:"square",waveB:"saw",morph:0.45,unison:2,detune:7,cutoff:4200,resonance:3.4,envDepth:3600,attack:0.002,decay:0.12,release:0.16,sustain:0.08,fAttack:0.002,fDecay:0.1,fSustain:0.1,lfoRate:8.0,lfoShape:"square",toCut:0.3,chorus:0.3,delay:0.4,reverb:0.35,hpf:180,eqHigh:3}),
  mk("r-jd800-11","jd800","Choeur Céleste","Choir",{wave:"formant",waveB:"organ",morph:0.35,vowel:0.5,unison:5,detune:13,subLevel:0.25,noiseLevel:0.08,cutoff:5000,resonance:1.3,attack:0.45,decay:1.3,release:2.2,sustain:0.85,lfoRate:0.22,toMorph:0.25,chorus:0.6,reverb:0.75,hpf:170,eqMid:1.5,eqHigh:3}),
  mk("r-jd800-12","jd800","Stab Euphorique","Chord",{wave:"saw",waveB:"square",morph:0.5,unison:5,detune:15,subLevel:0.35,cutoff:3800,resonance:2.8,envDepth:5200,attack:0.003,decay:0.22,release:0.3,sustain:0.15,fAttack:0.002,fDecay:0.2,fSustain:0.25,drive:0.2,chorus:0.4,delay:0.2,reverb:0.35,hpf:120,eqLow:2,eqHigh:3.5}),
  mk("r-jp8000-1","jp8000","Lead Trance","Lead",{wave:"supersaw",waveB:"saw",morph:0.15,unison:7,detune:18,subLevel:0.25,cutoff:5200,resonance:2.0,envDepth:2400,attack:0.006,decay:0.45,release:0.35,sustain:0.8,fAttack:0.005,fDecay:0.4,fSustain:0.6,glide:0.03,lfoRate:5.2,toPitch:0.07,toCut:0.12,chorus:0.5,delay:0.3,reverb:0.35,hpf:130,eqMid:1.5,eqHigh:3}),
  mk("r-jp8000-2","jp8000","Stab d'Euphorie","Chord",{wave:"supersaw",waveB:"square",morph:0.2,unison:7,detune:22,subLevel:0.3,cutoff:4600,resonance:2.4,envDepth:5000,attack:0.003,decay:0.28,release:0.35,sustain:0.2,fAttack:0.002,fDecay:0.24,fSustain:0.3,drive:0.15,chorus:0.55,delay:0.25,reverb:0.45,hpf:120,eqLow:2,eqHigh:3.5}),
  mk("r-jp8000-3","jp8000","Nappe Hoover","Pad",{wave:"supersaw",waveB:"saw",morph:0.35,unison:7,detune:28,subLevel:0.35,cutoff:2600,resonance:2.2,envDepth:2000,attack:0.35,decay:1.8,release:2.4,sustain:0.85,fAttack:0.9,fDecay:2.0,fSustain:0.5,lfoRate:0.45,lfoShape:"saw",toPitch:0.1,toMorph:0.3,chorus:0.7,reverb:0.7,hpf:150,eqLow:2,eqHigh:2.5}),
  mk("r-jp8000-4","jp8000","Basse Hard","Bass",{wave:"supersaw",waveB:"square",morph:0.4,unison:5,detune:14,subLevel:0.8,octave:-1,cutoff:620,resonance:6.5,envDepth:3000,attack:0.002,decay:0.28,release:0.15,sustain:0.35,fAttack:0.002,fDecay:0.2,fSustain:0.1,drive:0.55,chorus:0.12,reverb:0.08,hpf:30,eqLow:3,eqHigh:1.5}),
  mk("r-jp8000-5","jp8000","Pluck Trance","Pluck",{wave:"supersaw",waveB:"triangle",morph:0.25,unison:7,detune:20,cutoff:3600,resonance:2.8,envDepth:4600,attack:0.002,decay:0.15,release:0.28,sustain:0.05,fAttack:0.002,fDecay:0.12,fSustain:0.08,lfoRate:7.0,toCut:0.18,chorus:0.4,delay:0.35,reverb:0.5,hpf:160,eqHigh:3}),
  mk("r-jp8000-6","jp8000","Lead Sync","Lead",{wave:"supersaw",waveB:"square",morph:0.3,unison:6,detune:16,sync:0.55,xmod:0.15,cutoff:3400,resonance:3.6,envDepth:3600,attack:0.004,decay:0.35,release:0.28,sustain:0.65,fAttack:0.004,fDecay:0.3,fSustain:0.45,glide:0.05,lfoRate:5.8,toPitch:0.09,toCut:0.2,drive:0.3,delay:0.25,reverb:0.3,hpf:140,eqHigh:3}),
  mk("r-jp8000-7","jp8000","Arpège Rapide","Arp",{wave:"supersaw",waveB:"square",morph:0.2,unison:7,detune:17,cutoff:4400,resonance:3.2,envDepth:3800,attack:0.002,decay:0.11,release:0.15,sustain:0.06,fAttack:0.002,fDecay:0.1,fSustain:0.1,lfoRate:9.5,lfoShape:"triangle",toCut:0.28,chorus:0.35,delay:0.45,reverb:0.4,hpf:180,eqHigh:3.5}),
  mk("r-jp8000-8","jp8000","Nappe Filtrée","Pad",{wave:"supersaw",waveB:"saw",morph:0.45,unison:7,detune:24,subLevel:0.3,cutoff:1700,resonance:4.0,envDepth:2600,attack:0.9,decay:2.0,release:2.8,sustain:0.8,fAttack:1.5,fDecay:2.4,fSustain:0.45,lfoRate:0.16,lfoShape:"sine",toCut:0.4,chorus:0.6,delay:0.3,reverb:0.8,hpf:140,eqHigh:2}),
  mk("r-jp8000-9","jp8000","Basse à Rétroaction","Bass",{wave:"supersaw",waveB:"square",morph:0.5,unison:5,detune:15,subLevel:0.7,octave:-1,cutoff:520,resonance:8.5,envDepth:3400,attack:0.004,decay:0.22,release:0.2,sustain:0.3,fAttack:0.003,fDecay:0.18,fSustain:0.15,drive:0.7,ring:0.2,reverb:0.12,hpf:40,eqLow:3.5,eqMid:2,eqHigh:1.5}),
  mk("r-jp8000-10","jp8000","Cordes Scintillantes","Strings",{wave:"supersaw",waveB:"saw",morph:0.3,unison:7,detune:19,subLevel:0.25,cutoff:4200,resonance:1.6,envDepth:1800,attack:0.3,decay:1.2,release:1.5,sustain:0.78,fAttack:0.7,fDecay:1.1,fSustain:0.55,lfoRate:0.28,toCut:0.14,chorus:0.7,reverb:0.65,hpf:160,eqMid:1.5,eqHigh:3}),
  mk("r-jp8000-11","jp8000","Lead Saturé","Lead",{wave:"supersaw",waveB:"metallic",morph:0.55,unison:6,detune:26,sync:0.4,ring:0.25,cutoff:2900,resonance:4.8,envDepth:4200,attack:0.008,decay:0.5,release:0.4,sustain:0.72,fAttack:0.01,fDecay:0.45,fSustain:0.5,glide:0.08,lfoRate:0.6,lfoShape:"random",toPitch:0.12,toMorph:0.2,drive:0.6,delay:0.3,reverb:0.4,hpf:150,eqMid:2.5,eqHigh:2.5}),
  mk("r-jp8000-12","jp8000","Montée Cosmique","FX",{wave:"supersaw",waveB:"formant",morph:0.6,unison:7,detune:27,noiseLevel:0.45,cutoff:900,resonance:6.0,envDepth:5200,attack:1.4,decay:2.6,release:1.8,sustain:0.9,fAttack:2.2,fDecay:1.5,fSustain:0.7,lfoRate:1.8,lfoShape:"saw",toCut:0.5,toMorph:0.35,toPan:0.4,chorus:0.5,delay:0.4,reverb:0.9,hpf:200,eqHigh:2}),
  mk("str-orch-sus-0", "strings", "Grand orchestre · Nappe", "Strings", { real: "orch-sus" }),
  mk("str-orch-sus-1", "strings", "Grand orchestre · Entrée lente", "Swell", { real: "orch-sus", attack: 1.1, release: 1.6, reverb: 0.4 }),
  mk("str-orch-trem-2", "strings", "Grand orchestre · Suspense", "Strings", { real: "orch-trem", release: 0.5 }),
  mk("str-orch-pizz-3", "strings", "Grand orchestre · Pizzicati", "Pluck", { real: "orch-pizz", attack: 0.002, release: 0.35 }),
  mk("str-orch-spic-4", "strings", "Grand orchestre · Ostinato", "Stab", { real: "orch-spic", attack: 0.002, release: 0.3 }),
  mk("str-violins-sus-5", "strings", "Violons · Chant", "Lead", { real: "violins-sus" }),
  mk("str-violins-trem-6", "strings", "Violons · Trémolo aigu", "Strings", { real: "violins-trem", release: 0.5 }),
  mk("str-violins-pizz-7", "strings", "Violons · Pizzicati", "Pluck", { real: "violins-pizz", attack: 0.002, release: 0.35 }),
  mk("str-violins-spic-8", "strings", "Violons · Spiccato", "Stab", { real: "violins-spic", attack: 0.002, release: 0.3 }),
  mk("str-violas-sus-9", "strings", "Altos · Voix du milieu", "Strings", { real: "violas-sus" }),
  mk("str-violas-spic-10", "strings", "Altos · Rythmique d'archet", "Stab", { real: "violas-spic", attack: 0.002, release: 0.3 }),
  mk("str-celli-sus-11", "strings", "Violoncelles · Chant grave", "Lead", { real: "celli-sus" }),
  mk("str-celli-trem-12", "strings", "Violoncelles · Orage", "Strings", { real: "celli-trem", release: 0.5 }),
  mk("str-celli-pizz-13", "strings", "Violoncelles · Pizzicati", "Pluck", { real: "celli-pizz", attack: 0.002, release: 0.35 }),
  mk("str-celli-spic-14", "strings", "Violoncelles · Marche", "Stab", { real: "celli-spic", attack: 0.002, release: 0.3 }),
  mk("str-bass-sus-15", "strings", "Contrebasses · Pédale", "Bass", { real: "bass-sus" }),
  mk("str-bass-pizz-16", "strings", "Contrebasses · Pizzicati", "Bass", { real: "bass-pizz", attack: 0.002, release: 0.35 }),
  mk("str-bass-spic-17", "strings", "Contrebasses · Coups d'archet", "Bass", { real: "bass-spic", attack: 0.002, release: 0.3 }),
  mk("gtr-strat-0", "gtrelec", "Stratocaster · Manche clair", "Lead", { gtr: "strat", gtrAmp: "clean", gtrPick: 0 }),
  mk("gtr-strat-1", "gtrelec", "Stratocaster · Clair années 80", "Pluck", { gtr: "strat", gtrAmp: "chorus80", gtrPick: 1, reverb: 0.3 }),
  mk("gtr-strat-2", "gtrelec", "Stratocaster · Rythmique qui croque", "Chord", { gtr: "strat", gtrAmp: "crunch", gtrPick: 2 }),
  mk("gtr-strat-3", "gtrelec", "Stratocaster · Funk étouffée", "Pluck", { gtr: "strat", gtrAmp: "clean", gtrPick: 2, gtrMute: 0.55, gtrHard: 0.9 }),
  mk("gtr-strat-4", "gtrelec", "Stratocaster · Solo chantant", "Lead", { gtr: "strat", gtrAmp: "lead", gtrPick: 0, delay: 0.28, reverb: 0.25 }),
  mk("gtr-tele-5", "gtrelec", "Telecaster · Country claquante", "Lead", { gtr: "tele", gtrAmp: "clean", gtrPick: 1, gtrHand: 0.15, gtrHard: 0.9 }),
  mk("gtr-tele-6", "gtrelec", "Telecaster · Rock anglais", "Chord", { gtr: "tele", gtrAmp: "crunch", gtrPick: 1 }),
  mk("gtr-lespaul-7", "gtrelec", "Les Paul · Mur de saturation", "Chord", { gtr: "lespaul", gtrAmp: "lead", gtrPick: 1 }),
  mk("gtr-lespaul-8", "gtrelec", "Les Paul · Solo velouté", "Lead", { gtr: "lespaul", gtrAmp: "lead", gtrPick: 0, delay: 0.24, cutoff: 5200 }),
  mk("gtr-lespaul-9", "gtrelec", "Les Paul · Riff à la paume", "Stab", { gtr: "lespaul", gtrAmp: "crunch", gtrPick: 1, gtrMute: 0.7 }),
  mk("gtr-gretsch-10", "gtrelec", "Gretsch 6120 · Twang au trémolo", "Lead", { gtr: "gretsch", gtrAmp: "tremolo", gtrPick: 0, reverb: 0.42, delay: 0.18 }),
  mk("gtr-gretsch-11", "gtrelec", "Gretsch 6120 · Rockabilly", "Lead", { gtr: "gretsch", gtrAmp: "clean", gtrPick: 1, delay: 0.35, echoBeats: 0.25 }),
  mk("gtr-gretsch-12", "gtrelec", "Gretsch 6120 · Blues au diable", "Lead", { gtr: "gretsch", gtrAmp: "crunch", gtrPick: 1, reverb: 0.3 }),
  mk("gtr-es335-13", "gtrelec", "ES-335 · Jazz de minuit", "Chord", { gtr: "es335", gtrAmp: "clean", gtrPick: 0, cutoff: 3200, gtrHard: 0.3 }),
  mk("gtr-es335-14", "gtrelec", "ES-335 · Blues lent", "Lead", { gtr: "es335", gtrAmp: "crunch", gtrPick: 1 }),
  mk("gtr-ricken-15", "gtrelec", "Rickenbacker 360 · Carillon", "Pluck", { gtr: "ricken", gtrAmp: "chorus80", gtrPick: 1, reverb: 0.25 }),
  mk("gtr-ricken-16", "gtrelec", "Rickenbacker 360 · Mods 1965", "Chord", { gtr: "ricken", gtrAmp: "clean", gtrPick: 1 }),
  mk("gtr-twelve-17", "gtrelec", "Rickenbacker 12 · Douze cordes", "Arp", { gtr: "twelve", gtrAmp: "chorus80", gtrPick: 1, reverb: 0.28 }),
  mk("gtr-twelve-18", "gtrelec", "Rickenbacker 12 · Douze cordes sèche", "Chord", { gtr: "twelve", gtrAmp: "clean", gtrPick: 0 }),
  mk("gtr-jazzmaster-19", "gtrelec", "Jazzmaster · Surf trempé", "Lead", { gtr: "jazzmaster", gtrAmp: "tremolo", gtrPick: 0, reverb: 0.55 }),
  mk("gtr-jazzmaster-20", "gtrelec", "Jazzmaster · Bruit de banlieue", "Chord", { gtr: "jazzmaster", gtrAmp: "crunch", gtrPick: 1, reverb: 0.35 }),
  mk("gtr-dread-21", "gtrfolk", "Martin D-28 · Folk au médiator", "Chord", { gtr: "dread", gtrAmp: "di", gtrPick: 0 }),
  mk("gtr-dread-22", "gtrfolk", "Martin D-28 · Arpège aux doigts", "Arp", { gtr: "dread", gtrAmp: "di", gtrPick: 0, gtrHard: 0.25, gtrHand: 0.8 }),
  mk("gtr-dread-23", "gtrfolk", "Martin D-28 · Folk étouffée", "Pluck", { gtr: "dread", gtrAmp: "di", gtrPick: 0, gtrMute: 0.6 }),
  mk("gtr-jumbo-24", "gtrfolk", "Gibson J-200 · Grande caisse", "Chord", { gtr: "jumbo", gtrAmp: "di", gtrPick: 0 }),
  mk("gtr-jumbo-25", "gtrfolk", "Gibson J-200 · Ballade scintillante", "Arp", { gtr: "jumbo", gtrAmp: "chorus80", gtrPick: 0, reverb: 0.35 }),
  mk("gtr-nylon-26", "gtrfolk", "Classique nylon · Nylon de salon", "Lead", { gtr: "nylon", gtrAmp: "di", gtrPick: 0, gtrHard: 0.2 }),
  mk("gtr-nylon-27", "gtrfolk", "Classique nylon · Bossa", "Chord", { gtr: "nylon", gtrAmp: "di", gtrPick: 0, gtrHard: 0.15, gtrHand: 0.9 }),
  mk("gtr-nylon-28", "gtrfolk", "Classique nylon · Flamenco", "Lead", { gtr: "nylon", gtrAmp: "di", gtrPick: 0, gtrHard: 0.85, gtrHand: 0.1 }),
  mk("gtr-resonator-29", "gtrfolk", "Résonateur National · Delta du Mississippi", "Lead", { gtr: "resonator", gtrAmp: "di", gtrPick: 0, glide: 0.05 }),
  mk("gtr-resonator-30", "gtrfolk", "Résonateur National · Résonateur dans l'ampli", "Lead", { gtr: "resonator", gtrAmp: "crunch", gtrPick: 0, reverb: 0.3 }),
  mk("gtr-pbass-31", "gtrbass", "Precision · Ronde et pleine", "Bass", { gtr: "pbass", gtrAmp: "di", gtrPick: 0 }),
  mk("gtr-pbass-32", "gtrbass", "Precision · Soul étouffée", "Bass", { gtr: "pbass", gtrAmp: "clean", gtrPick: 0, gtrMute: 0.45, gtrHard: 0.2 }),
  mk("gtr-pbass-33", "gtrbass", "Precision · Punk au médiator", "Bass", { gtr: "pbass", gtrAmp: "crunch", gtrPick: 0, gtrHard: 1 }),
  mk("gtr-jbass-34", "gtrbass", "Jazz Bass · Chevalet nerveux", "Bass", { gtr: "jbass", gtrAmp: "di", gtrPick: 1 }),
  mk("gtr-jbass-35", "gtrbass", "Jazz Bass · Fretless rêveuse", "Bass", { gtr: "jbass", gtrAmp: "chorus80", gtrPick: 0, glide: 0.09, gtrHard: 0.2 }),
  mk("gtr-jbass-36", "gtrbass", "Jazz Bass · Reggae sourde", "Bass", { gtr: "jbass", gtrAmp: "di", gtrPick: 0, cutoff: 700, gtrHard: 0.1 }),
  mk("gtr-stingray-37", "gtrbass", "StingRay · Slap disco", "Bass", { gtr: "stingray", gtrAmp: "di", gtrPick: 0, gtrHard: 1, gtrHand: 0.1 }),
  mk("gtr-stingray-38", "gtrbass", "StingRay · Basse sale", "Bass", { gtr: "stingray", gtrAmp: "lead", gtrPick: 0 }),
  mk("gtr-upright-39", "gtrbass", "Contrebasse de jazz", "Bass", { gtr: "upright", gtrAmp: "di", gtrPick: 0, reverb: 0.12 }),
  mk("gtr-upright-40", "gtrbass", "Contrebasse claquée", "Bass", { gtr: "upright", gtrAmp: "di", gtrPick: 0, gtrHard: 0.95, reverb: 0.1 }),
];

// the album of a Depeche Mode sound, 0 for the others
const YEAR = new Map(DM_SOUNDS.map((x) => [x.id, x.year])), HOME: Partial<Record<VstKind, number>> = { ppgwave: 1983, basildon: 1981, hansa: 1984, violator: 1990 };
export const dmOf = (s: Pick<VstPreset, "id" | "vst" | "name">): number => /^(ppg|bas|han|vio)-n\d/.test(s.id) ? 0 : YEAR.get(s.id) ?? (HOME[s.vst] || s.name.startsWith("DM · ") ? dmYear(s.name) || (HOME[s.vst] ?? 1984) : 0);

// the sounds of an instrument: its own first, those made after the songs of DM behind them
const BY_VST = new Map<VstKind, VstPreset[]>();
export function presetsFor(vst: VstKind): VstPreset[] {
  let l = BY_VST.get(vst);
  if (!l) { const all = VST_PRESETS.filter((p) => p.vst === vst); l = [...all.filter((p) => !dmOf(p)), ...all.filter((p) => dmOf(p))]; BY_VST.set(vst, l); }
  return l;
}
export const plainSounds = (list: readonly VstPreset[], now: string): VstPreset[] => { const l = list.filter((p) => !dmOf(p) || p.id === now); return l.length ? l : [...list]; }; // what the buttons of a front hold: the DM sounds stay in the finder

const USER_PRESETS_KEY = "djsynth.vst.userPresets.v1";

// where a sound is heard at its best: a bass low, a pad in chords, the rest around middle C
export const demoNotes = (s: { category: string; name: string }): number[] => (/bass|sub|acid|kick/i.test(`${s.category} ${s.name}`) ? [36] : /pad|string|choir|brass|organ|keys|stab|chord|swell|rythm/i.test(s.category) ? [48, 55, 60, 63] : [60]);
export function loadUserPresets(vst?: VstKind): VstPreset[] {
  try {
    const raw = localStorage.getItem(USER_PRESETS_KEY);
    const list = (raw ? JSON.parse(raw) : []) as VstPreset[];
    if (!Array.isArray(list)) return [];
    return vst ? list.filter((p) => p.vst === vst) : list;
  } catch {
    return [];
  }
}

export function saveUserPreset(vst: VstKind, name: string, params: VstParams): VstPreset {
  const cleanName = name.trim().slice(0, 32) || "Mon preset";
  const item: VstPreset = {
    id: `user-${vst}-${Date.now().toString(36)}`,
    vst,
    name: cleanName,
    category: "User",
    params: { ...params, drawbars: [...params.drawbars] as Drawbars9 },
  };
  try {
    const all = loadUserPresets();
    localStorage.setItem(USER_PRESETS_KEY, JSON.stringify([item, ...all].slice(0, 120)));
  } catch {
    /* storage blocked */
  }
  return item;
}

export function deleteUserPreset(id: string): void {
  try {
    const all = loadUserPresets().filter((p) => p.id !== id);
    localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

// Exact 24-key Camelot wheel -> root MIDI note (C3=48..B3=59)
const CAMELOT_MAP: Record<string, { rootMidi: number; minor: boolean; name: string }> = {
  "1A": { rootMidi: 56, minor: true, name: "Abm" },
  "2A": { rootMidi: 51, minor: true, name: "Ebm" },
  "3A": { rootMidi: 58, minor: true, name: "Bbm" },
  "4A": { rootMidi: 53, minor: true, name: "Fm" },
  "5A": { rootMidi: 48, minor: true, name: "Cm" },
  "6A": { rootMidi: 55, minor: true, name: "Gm" },
  "7A": { rootMidi: 50, minor: true, name: "Dm" },
  "8A": { rootMidi: 57, minor: true, name: "Am" },
  "9A": { rootMidi: 52, minor: true, name: "Em" },
  "10A": { rootMidi: 59, minor: true, name: "Bm" },
  "11A": { rootMidi: 54, minor: true, name: "F#m" },
  "12A": { rootMidi: 49, minor: true, name: "C#m" },
  "1B": { rootMidi: 59, minor: false, name: "B" },
  "2B": { rootMidi: 54, minor: false, name: "F#" },
  "3B": { rootMidi: 49, minor: false, name: "Db" },
  "4B": { rootMidi: 56, minor: false, name: "Ab" },
  "5B": { rootMidi: 51, minor: false, name: "Eb" },
  "6B": { rootMidi: 58, minor: false, name: "Bb" },
  "7B": { rootMidi: 53, minor: false, name: "F" },
  "8B": { rootMidi: 48, minor: false, name: "C" },
  "9B": { rootMidi: 55, minor: false, name: "G" },
  "10B": { rootMidi: 50, minor: false, name: "D" },
  "11B": { rootMidi: 57, minor: false, name: "A" },
  "12B": { rootMidi: 52, minor: false, name: "E" },
};

const NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

export function camelotToScale(camelot?: string): { rootMidi: number; minor: boolean; label: string; intervals: number[] } {
  let key = (camelot ?? "").trim().toUpperCase();
  const said = /^\s*([A-G])([#♯b♭]?)\s*(.*)$/.exec(camelot ?? ""); // "F# minor", "Bbm": the studio writes keys in words
  if (said) {
    const pc = ("C D EF G A B".indexOf(said[1]) + (/[#♯]/.test(said[2]) ? 1 : said[2] ? 11 : 0)) % 12, minor = /^m(?!aj)/i.test(said[3]);
    key = Object.keys(CAMELOT_MAP).find((k) => CAMELOT_MAP[k].minor === minor && CAMELOT_MAP[k].rootMidi % 12 === pc) ?? key;
  }
  const hit = CAMELOT_MAP[key] ?? CAMELOT_MAP["8A"];
  return {
    rootMidi: hit.rootMidi,
    minor: hit.minor,
    label: `${CAMELOT_MAP[key] ? key : "8A"} · ${hit.name}`,
    intervals: hit.minor ? MINOR_SCALE : MAJOR_SCALE,
  };
}

export function chordPadsForCamelot(
  camelot?: string,
  voicing: ChordVoicing = "seventh",
): { degree: string; name: string; notes: number[] }[] {
  const sc = camelotToScale(camelot);
  const romans = sc.minor ? ["i", "ii°", "III", "iv", "v", "VI", "VII"] : ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
  const quals = sc.minor ? ["m", "dim", "", "m", "m", "", ""] : ["", "m", "m", "", "", "m", "dim"];
  return romans.map((degree, i) => {
    const n1 = sc.rootMidi + sc.intervals[i];
    const n2 = sc.rootMidi + sc.intervals[(i + 2) % 7] + (i + 2 >= 7 ? 12 : 0);
    const n3 = sc.rootMidi + sc.intervals[(i + 4) % 7] + (i + 4 >= 7 ? 12 : 0);
    const n4 = sc.rootMidi + sc.intervals[(i + 6) % 7] + (i + 6 >= 7 ? 12 : 0);
    const n5 = sc.rootMidi + sc.intervals[(i + 1) % 7] + 12 + (i + 1 >= 7 ? 12 : 0);
    let notes: number[];
    let suffix = quals[i];
    if (voicing === "triad") {
      notes = [n1, n2, n3];
    } else if (voicing === "ninth") {
      notes = [n1, n2, n3, n4, n5];
      suffix = `${quals[i]}9`;
    } else if (voicing === "power") {
      notes = [n1, n3, n1 + 12];
      suffix = "5";
    } else if (voicing === "octave") {
      notes = [n1, n1 + 12];
      suffix = "8va";
    } else {
      notes = [n1, n2, n3, n4];
      suffix = `${quals[i]}7`;
    }
    return {
      degree,
      name: `${NOTE_NAMES[n1 % 12]}${suffix}`,
      notes,
    };
  });
}

export interface StepPresetCell {
  active: boolean;
  degree: number;
  accent: boolean;
  slide: boolean;
  oct: number;
}

// sixteen steps: a degree of the key (0 the root), ' an octave higher, ! an accent, ~ a slide from the note before, . nothing
const row = (s: string): StepPresetCell[] => s.split(" ").map((c) => ({ active: c !== ".", degree: +c[0] || 0, accent: c.includes("!"), slide: c.includes("~"), oct: c.includes("'") ? 1 : 0 }));
// dm: written for this app in the manner of an era, never the melody of a song. own: it already moves from chord to chord, the song's chords are not added to it.
export const PATTERN_PRESETS: Record<PatternPresetId, { label: string; dm?: boolean; own?: boolean; steps: StepPresetCell[] }> = {
  offbeat: { label: "Contretemps", steps: row(". . 0! . . . 0 . . . 5! . . . 4 .") },
  rolling: { label: "Roulante", steps: row(". 0 0! 0 . 0 2!~ 0 . 0 4'! 0 . 0 4!~ 2") },
  house: { label: "House", steps: row("0! . . 2 . . 4! . . 5 . . 4! . 2 .") },
  trance: { label: "Trance", steps: row("0! . 4' 2 0! . 4' 2 0! . 6' 4 3! . 4' 5") },
  acid: { label: "Acid", steps: row("0! . 0~ 2'! 0 4~ 0! 3 . 0 5'! . 4~ 2 0!~ 6'") },
  pulse: { label: "Pouls", steps: row("0! 0 0 0 0! 0 0 0 0! 0 0 0 0! 0 0 0") },
  pad: { label: "Nappe", steps: row("0! . . . . . . . 0 . . . . . . .") },
  pad4: { label: "4 accords", own: true, steps: row("0! . . . 5 . . . 3 . . . 4 . . .") },
  dm_jcge: { label: "1981 Séquence claire", dm: true, steps: row("0! . 4 . 2' . 4 . 5! . 4 . 2' . 4 .") },
  dm_83: { label: "1983 Chantier", dm: true, steps: row("0! . 0 0 . . 4 . 0! . 0 0 . 3 4 .") },
  dm_hansa: { label: "1984 Marche de métal", dm: true, own: true, steps: row("0! . 0 0 0! . 0 0 3! . 3 3 5! . 5 5") },
  dm_86: { label: "1986 Noir", dm: true, steps: row("0! . 2 4 . 2 5 . 4! . 2 4 . 2 3 .") },
  dm_87: { label: "1987 Route de nuit", dm: true, steps: row("0! . 0 . . 0 . 0' 0! . 0 . . 5 . 4") },
  dm_enjoy: { label: "1990 Basse du soir", dm: true, own: true, steps: row("0! . . 0 0! . . 0 3! . . 3 5! . . 5") },
  dm_90b: { label: "1990 Pouls sombre", dm: true, steps: row("0! 0 . 0 0! . 0 0 . 0! 0 . 0 0 0! .") },
  dm_93: { label: "1993 Blues électrique", dm: true, steps: row("0! . . 2 3~ . 2 . 0 . . . 6 . 0~ .") },
  dm_97: { label: "1997 Lenteur", dm: true, steps: row("0! . . . . . 0 . . . 4 . . . 3~ .") },
  dm_05: { label: "2005 Machine", dm: true, steps: row("0! . 0 . 0 . 0' . 0! . 0 . 6 . 4 .") },
  dm_23: { label: "2023 Veille", dm: true, steps: row("0! . . 4 . . 2' . 0! . . 4 . . 5 .") },
  ...Object.fromEntries(Object.entries(DM_STEPS).map(([id, [year, label, x]]) => [id, { label: `${year} ${label}`, dm: true, own: x.startsWith("="), steps: row(x.replace(/^= /, "")) }])),
};
// what each instrument plays when it is opened for the first time: a pattern in its own manner
const FIRST: Record<VstKind, PatternPresetId | string> = {
  serum: "0! . . 0 . . 0 . 0! . 0 . . 5 . 4", juno: "0! . 4 . 5! . 2 . 3! . 0 . 4'! . 4' 6'", moog: "rolling", alchemy: "pad", tb303: "acid", fm8: "offbeat", organ: "house", pluck: "0! . 4 6 4! . 5 . 0! . 4' 5' 4'! . 3' .", prophet: "0! . . 4 . . 4 . 0! . . 2' . . 2' .",
  obxa: "0! . . 0 . . 0 . 5! . . 5 . . 4 .", cs80: "0! . . . . . . . 4 . . . . . . .", solina: "pad4", arp2600: "0! 0 4 . 0' . 2 0 5! . 0 4 . 0' 2 .", stage73: "0! . . 4 . . 2 . . . 5! . . . 4 .", ms20: "0! . 0 0~ . 0 . 0' 0! . 0~ 3 . 0 . 6", buchla: "0! . . 4 . 2' . . 0! . 5 . . 2 . .",
  jupiter8: "0! 2 4 0' 2' 4 2 0 5! 0' 2' 5' 4! 2 4 6", synclavier: "0! . 4' . 2' . 4 . 5! . 2' . 4' . 6 .", emulator: "0! . . . . . 4 . 5 . . . . . 3 .", mellotron: "0! . . . . . . . 3 . . . . . . .", pigments: "trance", wavestation: "0! . . . . . 4 . . . 5 . . . . .",
  ppgwave: "dm_86", basildon: "dm_jcge", hansa: "dm_hansa", violator: "dm_enjoy",
  subtractor: "0! . 0 4 . 2 . 0' 5! . 5 2' . 0' . 4", malstrom: "0! . . . 4 . . . 5! . . . 2' . . .", thor: "0! 0 . 0' 0 . 2 0 3! 3 . 3' 5 . 5 4", nnxt: "pad4", europa: "trance", grain: "0! . . . . . 4 . . . 2' . . . . .", humana: "0! . . . 2 . . . 5! . . . 4 . . .",
  sh101: "0! . 0 0' . 0 0' . 0! 0 . 0' 3 . 5 0'", sys100: "0! . 0' . 0 3 . 0 0! . 5 . 0' . 2 .", vp330: "pad4", d50: "pad", jd800: "trance", jp8000: "trance",
  gtrelec: "0! . 0 . 4 . 0' . 0! . 2' . 4 . 0' .", gtrfolk: "0! . 4 . 0' . 2' . 4 . 2' . 0' . 4 .", gtrbass: "0! . . 0 . . 4 . 0'! . . 0 . 4 . 6", strings: "pad4",
};
export const movesAlone = (vst: VstKind): boolean => !!PATTERN_PRESETS[FIRST[vst] as PatternPresetId]?.own;
export const defaultStepPattern = (vst: VstKind): StepPresetCell[] => (FIRST[vst] in PATTERN_PRESETS ? PATTERN_PRESETS[FIRST[vst] as PatternPresetId].steps.map((s) => ({ ...s })) : row(FIRST[vst]));

export function selfTest(): void {
  const assert = (ok: boolean, m: string) => {
    if (!ok) throw new Error(`vstPresets: ${m}`);
  };
  assert(ALL_VSTS.length === 43, `expected 43 VSTs, got ${ALL_VSTS.length}`);
  assert(VST_PRESETS.length >= 300 && new Set(VST_PRESETS.map((s) => s.id)).size === VST_PRESETS.length, `${VST_PRESETS.length} presets, two of them share a name`);
  for (const vst of ALL_VSTS) {
    assert(presetsFor(vst).length >= 8, `expected >=8 presets for ${vst}`);
    assert(defaultStepPattern(vst).length === 16, `expected 16 steps for ${vst}`);
  }
  for (const p of Object.values(PATTERN_PRESETS)) assert(p.steps.length === 16 && p.steps.some((c) => c.active) && p.steps.every((c) => c.degree < 7), `pattern ${p.label}`);
  const s8A = camelotToScale("8A");
  assert(s8A.rootMidi === 57 && s8A.minor && s8A.label === "8A · Am", `8A got ${s8A.label}`);
  for (const [said, is] of [["A minor", "8A"], ["F# minor", "11A"], ["Bbm", "3A"], ["C major", "8B"], ["Ab major", "4B"], ["Cb", "1B"], ["E", "12B"]]) assert(camelotToScale(said).label.startsWith(`${is} `), `${said} is ${camelotToScale(said).label}`);
  const s8B = camelotToScale("8B");
  assert(s8B.rootMidi === 48 && !s8B.minor && s8B.label === "8B · C", `8B got ${s8B.label}`);
  for (const v of ["triad", "seventh", "ninth", "power", "octave"] as const) {
    const pads = chordPadsForCamelot("10A", v);
    assert(pads.length === 7 && pads[0].notes.length >= 2, `voicing ${v}`);
  }
}
