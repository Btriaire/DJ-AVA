// 208 handcrafted studio VST presets across 26 Arturia/Depeche Mode/FL/Logic-inspired virtual synthesizers + Camelot 24-key scale, chord voicings & user preset bank.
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
  | "violator";
export type WaveTableId = "saw" | "supersaw" | "square" | "triangle" | "bell" | "formant" | "organ" | "metallic";
export type FilterMode = "lowpass" | "bandpass" | "highpass";
export type ArpMode = "off" | "up" | "down" | "updown" | "chord" | "random";
export type ArpRate = "1/4" | "1/8" | "1/16" | "3/16";
export type LfoTarget = "cutoff" | "pitch" | "amp" | "pan";
export type LeslieMode = "off" | "slow" | "fast";
export type ChordVoicing = "triad" | "seventh" | "ninth" | "power" | "octave";
export type PatternPresetId = "offbeat" | "rolling" | "house" | "trance" | "acid";
export type Drawbars9 = [number, number, number, number, number, number, number, number, number];

export interface VstParams {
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
    title: "PPG Wave 2.2 V (Depeche Mode)",
    subtitle: "Wavetables 8-Bit Allemandes & Filtre Analogique · Bleu Prusse 1982",
    accent: "oklch(0.76 0.17 240)",
    badge: "PPG WAVE 2.2",
    era: "1982 DM BERLIN",
    lcd: "LED ROUGE WT",
  },
  basildon: {
    title: "DM-101 Basildon Analog V",
    subtitle: "System-100M / Pro-One · Hooks Speak & Spell à Violator 1981–1997",
    accent: "oklch(0.68 0.22 22)",
    badge: "DEPECHE 101",
    era: "1981–90 BASILDON",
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

const mk = (id: string, vst: VstKind, name: string, category: string, patch: Partial<VstParams>): VstPreset => ({
  id,
  vst,
  name,
  category,
  params: { ...BASE_PARAMS, ...patch },
});

export const VST_PRESETS: readonly VstPreset[] = [
  // ---- SERUM X (8) ----
  mk("serum-supersaw", "serum", "Hyper Supersaw", "Lead", { wave: "supersaw", waveB: "saw", morph: 0.35, unison: 5, detune: 28, cutoff: 7800, resonance: 2.5, envDepth: 2600, drive: 0.18, attack: 0.008, decay: 0.25, sustain: 0.8, release: 0.45, chorus: 0.35, delay: 0.22, reverb: 0.32, sidechain: 0.45, eqHigh: 2 }),
  mk("serum-future-bass", "serum", "Future Bass Chord", "Chord", { wave: "supersaw", waveB: "square", morph: 0.45, unison: 4, detune: 22, cutoff: 1400, resonance: 5.5, envDepth: 5200, attack: 0.015, decay: 0.38, sustain: 0.45, release: 0.35, lfoRate: 5.5, lfoDepth: 0.35, chorus: 0.3, reverb: 0.38, sidechain: 0.72, arpMode: "chord", chordVoicing: "ninth" }),
  mk("serum-wobble", "serum", "Dubstep Wobble", "Bass", { wave: "metallic", waveB: "square", morph: 0.6, unison: 3, detune: 16, subLevel: 0.65, octave: -1, cutoff: 420, resonance: 10.5, envDepth: 2800, drive: 0.62, lfoRate: 4.2, lfoDepth: 0.85, lfoTarget: "cutoff", chorus: 0.1, delay: 0.12, reverb: 0.15, sidechain: 0.35, eqLow: 3 }),
  mk("serum-melodic-pluck", "serum", "Melodic Techno Pluck", "Pluck", { wave: "saw", waveB: "bell", morph: 0.3, unison: 3, detune: 14, cutoff: 650, resonance: 4.5, envDepth: 5800, attack: 0.004, decay: 0.18, sustain: 0.08, release: 0.28, delay: 0.48, reverb: 0.35, sidechain: 0.4, arpMode: "up", arpRate: "1/16" }),
  mk("serum-glass-bell", "serum", "Glass Bell Arp", "Bell", { wave: "bell", waveB: "triangle", morph: 0.35, unison: 2, detune: 9, octave: 1, cutoff: 9500, resonance: 2, envDepth: 1200, attack: 0.003, decay: 0.42, sustain: 0.15, release: 0.9, chorus: 0.3, delay: 0.42, reverb: 0.55, arpMode: "updown", arpRate: "1/8" }),
  mk("serum-cyber-lead", "serum", "Cyber Formant Lead", "Lead", { wave: "formant", waveB: "metallic", morph: 0.5, unison: 3, detune: 18, glide: 0.08, cutoff: 3400, resonance: 7.5, envDepth: 3200, drive: 0.42, attack: 0.006, decay: 0.2, sustain: 0.75, release: 0.25, delay: 0.32, reverb: 0.25 }),
  mk("serum-deep-reese", "serum", "Deep Reese", "Bass", { wave: "saw", waveB: "supersaw", morph: 0.5, unison: 4, detune: 32, subLevel: 0.7, octave: -1, glide: 0.14, cutoff: 580, resonance: 4.2, envDepth: 900, drive: 0.35, attack: 0.04, decay: 0.4, sustain: 0.85, release: 0.5, chorus: 0.4, sidechain: 0.5, eqLow: 4 }),
  mk("serum-rave-stab", "serum", "Rave Hoover Stab", "Stab", { wave: "supersaw", waveB: "organ", morph: 0.4, unison: 5, detune: 38, cutoff: 4200, resonance: 5, envDepth: 4200, drive: 0.55, attack: 0.004, decay: 0.14, sustain: 0.15, release: 0.18, delay: 0.35, reverb: 0.42, arpMode: "chord", chordVoicing: "power" }),

  // ---- JUNO-106 PRO (8) ----
  mk("juno-80s-brass", "juno", "80s Analog Brass", "Brass", { wave: "saw", waveB: "square", morph: 0.25, unison: 2, detune: 11, subLevel: 0.25, cutoff: 1450, resonance: 3.5, envDepth: 3600, attack: 0.045, decay: 0.35, sustain: 0.72, release: 0.35, chorus: 0.65, delay: 0.18, reverb: 0.35 }),
  mk("juno-lush-pad", "juno", "Lush Juno Pad", "Pad", { wave: "saw", waveB: "triangle", morph: 0.4, unison: 3, detune: 16, subLevel: 0.3, cutoff: 1900, resonance: 2.2, envDepth: 1200, attack: 0.55, decay: 0.8, sustain: 0.85, release: 1.4, chorus: 0.85, delay: 0.25, reverb: 0.55, sidechain: 0.4 }),
  mk("juno-synthwave-bass", "juno", "Synthwave Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.35, unison: 2, detune: 8, subLevel: 0.6, octave: -1, cutoff: 780, resonance: 5, envDepth: 2800, drive: 0.25, attack: 0.004, decay: 0.18, sustain: 0.35, release: 0.16, chorus: 0.45, arpRate: "1/16" }),
  mk("juno-italo-pluck", "juno", "Italo Disco Pluck", "Pluck", { wave: "square", waveB: "saw", morph: 0.5, unison: 2, detune: 10, cutoff: 1100, resonance: 4, envDepth: 4200, attack: 0.003, decay: 0.16, sustain: 0.1, release: 0.22, chorus: 0.7, delay: 0.38, reverb: 0.28, arpMode: "up", arpRate: "1/8" }),
  mk("juno-dream-strings", "juno", "Dreamy Strings", "Strings", { wave: "supersaw", waveB: "triangle", morph: 0.35, unison: 4, detune: 19, cutoff: 3200, resonance: 1.8, envDepth: 900, attack: 0.45, decay: 0.6, sustain: 0.9, release: 1.2, chorus: 0.9, reverb: 0.52 }),
  mk("juno-house-organ", "juno", "House Organ Stab", "Stab", { wave: "organ", waveB: "square", morph: 0.3, unison: 2, detune: 7, subLevel: 0.35, cutoff: 3800, resonance: 2.8, envDepth: 2200, attack: 0.004, decay: 0.14, sustain: 0.2, release: 0.15, chorus: 0.55, delay: 0.3, reverb: 0.32, arpMode: "chord" }),
  mk("juno-warm-keys", "juno", "Warm Poly Keys", "Keys", { wave: "triangle", waveB: "saw", morph: 0.3, unison: 2, detune: 6, cutoff: 2600, resonance: 2, envDepth: 1900, attack: 0.008, decay: 0.45, sustain: 0.4, release: 0.55, chorus: 0.6, delay: 0.22, reverb: 0.38 }),
  mk("juno-midnight-arp", "juno", "Midnight Arp", "Arp", { wave: "saw", waveB: "square", morph: 0.4, unison: 2, detune: 12, cutoff: 1300, resonance: 6, envDepth: 3800, attack: 0.005, decay: 0.19, sustain: 0.18, release: 0.25, chorus: 0.75, delay: 0.45, reverb: 0.35, arpMode: "updown", arpRate: "1/16" }),

  // ---- SUB-37 MOOG (8) ----
  mk("moog-sub-punch", "moog", "Moog Sub Punch", "Bass", { wave: "saw", waveB: "triangle", morph: 0.3, unison: 1, detune: 6, subLevel: 0.85, octave: -1, glide: 0.03, cutoff: 420, resonance: 4.5, envDepth: 2400, drive: 0.42, attack: 0.003, decay: 0.22, sustain: 0.45, release: 0.14, chorus: 0, delay: 0, reverb: 0.04, sidechain: 0.55, eqLow: 4 }),
  mk("moog-rolling-techno", "moog", "Rolling Techno Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.4, unison: 2, detune: 9, subLevel: 0.7, octave: -1, glide: 0.02, cutoff: 520, resonance: 6.5, envDepth: 3200, drive: 0.55, attack: 0.002, decay: 0.13, sustain: 0.18, release: 0.1, sidechain: 0.65, arpRate: "1/16", eqLow: 3 }),
  mk("moog-funky-slap", "moog", "Funky Slap Mono", "Bass", { wave: "square", waveB: "saw", morph: 0.45, unison: 1, subLevel: 0.5, octave: -1, glide: 0.06, cutoff: 680, resonance: 8.5, envDepth: 4800, drive: 0.35, attack: 0.003, decay: 0.15, sustain: 0.22, release: 0.12, chorus: 0.15 }),
  mk("moog-acid-glide", "moog", "Acid Glide 37", "Acid", { wave: "saw", waveB: "square", morph: 0.25, unison: 1, subLevel: 0.35, octave: -1, glide: 0.14, cutoff: 480, resonance: 13.5, envDepth: 5500, drive: 0.68, attack: 0.003, decay: 0.19, sustain: 0.12, release: 0.15, delay: 0.28, reverb: 0.18 }),
  mk("moog-berlin-rumble", "moog", "Dark Berlin Rumble", "Sub", { wave: "triangle", waveB: "saw", morph: 0.25, unison: 2, detune: 14, subLevel: 0.95, octave: -2, cutoff: 260, resonance: 5.5, envDepth: 850, drive: 0.6, attack: 0.015, decay: 0.35, sustain: 0.7, release: 0.3, reverb: 0.28, sidechain: 0.75, eqLow: 5 }),
  mk("moog-italo-octave", "moog", "Italo Octave Drive", "Bass", { wave: "saw", waveB: "saw", morph: 0.5, unison: 2, detune: 10, subLevel: 0.6, octave: -1, cutoff: 950, resonance: 5, envDepth: 3400, drive: 0.4, attack: 0.003, decay: 0.16, sustain: 0.25, release: 0.12, chorus: 0.2, arpMode: "up", arpRate: "1/16" }),
  mk("moog-electro-lead", "moog", "Electro Saw Lead", "Lead", { wave: "saw", waveB: "metallic", morph: 0.35, unison: 2, detune: 15, glide: 0.11, cutoff: 3400, resonance: 6, envDepth: 2800, drive: 0.48, attack: 0.006, decay: 0.25, sustain: 0.75, release: 0.25, delay: 0.32, reverb: 0.22 }),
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
  mk("pluck-celestial-harp", "pluck", "Celestial Harp", "Harp", { damping: 0.16, brightness: 0.78, cutoff: 9500, resonance: 1.4, attack: 0.002, decay: 0.9, sustain: 0.15, release: 1.4, chorus: 0.35, delay: 0.42, reverb: 0.62, arpMode: "up", arpRate: "1/16" }),
  mk("pluck-sakura-koto", "pluck", "Sakura Koto", "Ethnic", { damping: 0.28, brightness: 0.92, cutoff: 8800, resonance: 2.2, drive: 0.14, attack: 0.002, decay: 0.55, sustain: 0.1, release: 0.65, delay: 0.36, reverb: 0.45, eqHigh: 2 }),
  mk("pluck-nylon-guitar", "pluck", "Nylon Acoustic", "Guitar", { damping: 0.32, brightness: 0.58, cutoff: 5400, resonance: 1.5, attack: 0.003, decay: 0.65, sustain: 0.12, release: 0.7, chorus: 0.22, delay: 0.2, reverb: 0.38, eqLow: 2 }),
  mk("pluck-afro-kalimba", "pluck", "Afro House Kalimba", "Mallet", { damping: 0.42, brightness: 0.62, octave: 1, cutoff: 4800, resonance: 2.5, attack: 0.002, decay: 0.42, sustain: 0.08, release: 0.45, delay: 0.48, reverb: 0.42, sidechain: 0.35, arpMode: "updown", arpRate: "1/8" }),
  mk("pluck-wood-marimba", "pluck", "Deep Marimba", "Mallet", { damping: 0.52, brightness: 0.42, cutoff: 3200, resonance: 1.8, attack: 0.002, decay: 0.35, sustain: 0.06, release: 0.32, delay: 0.34, reverb: 0.36, eqLow: 3 }),
  mk("pluck-steel-sitar", "pluck", "Metallic Sitar", "Ethnic", { damping: 0.2, brightness: 0.96, cutoff: 10500, resonance: 4.5, drive: 0.28, attack: 0.002, decay: 0.85, sustain: 0.18, release: 0.95, chorus: 0.3, delay: 0.45, reverb: 0.55 }),
  mk("pluck-pizzicato", "pluck", "Club Pizzicato", "Strings", { damping: 0.62, brightness: 0.68, cutoff: 6200, resonance: 2, attack: 0.002, decay: 0.24, sustain: 0.05, release: 0.25, chorus: 0.28, delay: 0.32, reverb: 0.4, sidechain: 0.4 }),
  mk("pluck-sub-string", "pluck", "Plucked Upright Sub", "Bass", { damping: 0.38, brightness: 0.35, octave: -1, cutoff: 1800, resonance: 2.2, drive: 0.2, attack: 0.003, decay: 0.55, sustain: 0.14, release: 0.35, reverb: 0.18, sidechain: 0.5, eqLow: 5 }),

  // ---- PROPHET-5 V (8 — Arturia Sequential 1978, Dr Falken) ----
  mk("prophet-blade-brass", "prophet", "Blade Brass", "Brass", { wave: "saw", waveB: "square", morph: 0.3, unison: 3, detune: 15, subLevel: 0.4, glide: 0.05, cutoff: 2500, resonance: 6, envDepth: 3000, drive: 0.4, attack: 0.02, decay: 0.4, sustain: 0.6, release: 0.5, chorus: 0.3, delay: 0.15, reverb: 0.32, sidechain: 0.2 }),
  mk("prophet-sync-lead", "prophet", "Prophet Sync Lead", "Lead", { wave: "saw", waveB: "metallic", morph: 0.65, unison: 2, detune: 8, octave: 1, cutoff: 4200, resonance: 8, envDepth: 4000, drive: 0.5, attack: 0.005, decay: 0.2, sustain: 0.8, release: 0.3, delay: 0.25, reverb: 0.3 }),
  mk("prophet-warm-poly", "prophet", "Warm Poly Keys", "Keys", { wave: "supersaw", waveB: "triangle", morph: 0.45, unison: 4, detune: 12, subLevel: 0.3, cutoff: 1800, resonance: 3, envDepth: 2000, drive: 0.2, attack: 0.04, decay: 0.5, sustain: 0.7, release: 0.8, chorus: 0.5, delay: 0.15, reverb: 0.42 }),
  mk("prophet-analog-strings", "prophet", "Analog Strings P5", "Strings", { wave: "saw", waveB: "supersaw", morph: 0.35, unison: 5, detune: 20, cutoff: 1400, resonance: 2, envDepth: 1500, attack: 0.35, decay: 0.8, sustain: 0.9, release: 1.5, chorus: 0.7, reverb: 0.6 }),
  mk("prophet-funk-bass", "prophet", "Sequential Funk Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.55, unison: 1, subLevel: 0.8, octave: -1, glide: 0.03, cutoff: 780, resonance: 5.5, envDepth: 2600, drive: 0.55, attack: 0.008, decay: 0.28, sustain: 0.4, release: 0.18, sidechain: 0.45, eqLow: 4 }),
  mk("prophet-poly-mod", "prophet", "Poly Mod Bells", "Keys", { wave: "supersaw", waveB: "bell", morph: 0.42, unison: 3, detune: 12, cutoff: 3100, resonance: 4, envDepth: 3400, drive: 0.25, attack: 0.012, decay: 0.55, sustain: 0.45, release: 0.75, chorus: 0.4, delay: 0.28, reverb: 0.38 }),
  mk("prophet-velvet-pad", "prophet", "Velvet Pad 1978", "Pad", { wave: "supersaw", waveB: "triangle", morph: 0.65, unison: 5, detune: 24, cutoff: 1500, resonance: 2, envDepth: 1100, attack: 0.75, decay: 1.0, sustain: 0.92, release: 2.0, chorus: 0.78, reverb: 0.72 }),
  mk("prophet-retro-stab", "prophet", "80s Prophet Stab", "Stab", { wave: "saw", waveB: "square", morph: 0.5, unison: 3, detune: 14, subLevel: 0.3, cutoff: 2100, resonance: 7, envDepth: 4200, drive: 0.48, attack: 0.006, decay: 0.22, sustain: 0.2, release: 0.35, delay: 0.32, reverb: 0.42, arpMode: "chord" }),

  // ---- OB-XA V (8 — Arturia Oberheim 1981) ----
  mk("obxa-jump-brass", "obxa", "Jump 1984 Brass", "Brass", { wave: "saw", waveB: "supersaw", morph: 0.45, unison: 4, detune: 18, subLevel: 0.35, cutoff: 4200, resonance: 4.5, envDepth: 3800, drive: 0.38, attack: 0.012, decay: 0.38, sustain: 0.72, release: 0.35, chorus: 0.42, delay: 0.15, reverb: 0.36, eqHigh: 2 }),
  mk("obxa-stereo-poly", "obxa", "80s Stereo Poly", "Keys", { wave: "supersaw", waveB: "square", morph: 0.4, unison: 4, detune: 22, cutoff: 2800, resonance: 3.2, envDepth: 2600, drive: 0.22, attack: 0.018, decay: 0.45, sustain: 0.65, release: 0.6, chorus: 0.62, delay: 0.25, reverb: 0.42 }),
  mk("obxa-detuned-pad", "obxa", "Detuned OB Pad", "Pad", { wave: "supersaw", waveB: "saw", morph: 0.55, unison: 5, detune: 30, cutoff: 1850, resonance: 2.8, envDepth: 1600, attack: 0.65, decay: 0.9, sustain: 0.88, release: 1.8, chorus: 0.75, reverb: 0.68, sidechain: 0.35 }),
  mk("obxa-oberheim-bass", "obxa", "Oberheim Fat Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.5, unison: 2, detune: 11, subLevel: 0.75, octave: -1, cutoff: 640, resonance: 5.5, envDepth: 3200, drive: 0.48, attack: 0.004, decay: 0.22, sustain: 0.35, release: 0.16, sidechain: 0.55, eqLow: 4 }),
  mk("obxa-synthpop-lead", "obxa", "Depeche Synthpop Lead", "Lead", { wave: "square", waveB: "saw", morph: 0.45, unison: 3, detune: 15, glide: 0.07, cutoff: 3600, resonance: 5, envDepth: 2800, drive: 0.32, attack: 0.006, decay: 0.24, sustain: 0.75, release: 0.28, chorus: 0.45, delay: 0.38, reverb: 0.34 }),
  mk("obxa-lush-strings", "obxa", "OB-Xa Lush Strings", "Strings", { wave: "supersaw", waveB: "triangle", morph: 0.38, unison: 5, detune: 24, cutoff: 2900, resonance: 1.8, envDepth: 1100, attack: 0.5, decay: 0.7, sustain: 0.9, release: 1.4, chorus: 0.82, reverb: 0.58 }),
  mk("obxa-sub-brass", "obxa", "Dark Sub Brass", "Brass", { wave: "saw", waveB: "saw", morph: 0.3, unison: 3, detune: 16, subLevel: 0.65, octave: -1, cutoff: 1100, resonance: 4, envDepth: 3400, drive: 0.42, attack: 0.045, decay: 0.42, sustain: 0.65, release: 0.45, reverb: 0.44 }),
  mk("obxa-arp-wave", "obxa", "Arpeggio New Wave", "Arp", { wave: "saw", waveB: "square", morph: 0.35, unison: 3, detune: 14, cutoff: 1400, resonance: 6, envDepth: 4200, attack: 0.004, decay: 0.16, sustain: 0.15, release: 0.22, chorus: 0.52, delay: 0.42, reverb: 0.32, arpMode: "up", arpRate: "1/16" }),

  // ---- CS-80 V (8 — Arturia Yamaha Vangelis 1977) ----
  mk("cs80-vangelis-brass", "cs80", "Vangelis Blade Brass", "Brass", { wave: "saw", waveB: "supersaw", morph: 0.48, unison: 4, detune: 19, subLevel: 0.35, glide: 0.09, cutoff: 1250, resonance: 3.8, envDepth: 4600, drive: 0.28, attack: 0.22, decay: 0.75, sustain: 0.78, release: 1.6, lfoRate: 4.8, lfoDepth: 0.18, lfoTarget: "pitch", chorus: 0.45, delay: 0.36, reverb: 0.82 }),
  mk("cs80-blade-lead", "cs80", "Blade Runner Lead", "Lead", { wave: "saw", waveB: "formant", morph: 0.38, unison: 3, detune: 14, glide: 0.14, cutoff: 2200, resonance: 4.5, envDepth: 3400, drive: 0.34, attack: 0.08, decay: 0.5, sustain: 0.82, release: 1.2, lfoRate: 5.2, lfoDepth: 0.22, lfoTarget: "pitch", delay: 0.42, reverb: 0.76 }),
  mk("cs80-ring-bell", "cs80", "CS-80 Ring Mod Bell", "Bell", { wave: "metallic", waveB: "bell", morph: 0.62, unison: 2, detune: 10, octave: 1, cutoff: 8200, resonance: 3.5, envDepth: 2200, attack: 0.005, decay: 0.65, sustain: 0.22, release: 1.4, delay: 0.48, reverb: 0.68 }),
  mk("cs80-horizon", "cs80", "Sweeping Horizon", "Pad", { wave: "supersaw", waveB: "formant", morph: 0.52, unison: 5, detune: 26, cutoff: 950, resonance: 3.2, envDepth: 3200, attack: 1.1, decay: 1.2, sustain: 0.88, release: 2.4, chorus: 0.58, delay: 0.35, reverb: 0.86 }),
  mk("cs80-strings", "cs80", "Aftertouch Strings", "Strings", { wave: "saw", waveB: "triangle", morph: 0.42, unison: 4, detune: 17, cutoff: 2600, resonance: 2.2, envDepth: 1400, attack: 0.42, decay: 0.8, sustain: 0.9, release: 1.6, chorus: 0.62, reverb: 0.72 }),
  mk("cs80-cosmic-harp", "cs80", "Cosmic Ribbon Harp", "Pluck", { wave: "bell", waveB: "saw", morph: 0.35, unison: 3, detune: 12, cutoff: 4800, resonance: 3, envDepth: 3600, attack: 0.008, decay: 0.42, sustain: 0.14, release: 1.3, delay: 0.55, reverb: 0.74, arpMode: "updown", arpRate: "1/8" }),
  mk("cs80-dystopia", "cs80", "Dark Dystopia Bass", "Bass", { wave: "saw", waveB: "metallic", morph: 0.45, unison: 3, detune: 24, subLevel: 0.75, octave: -1, glide: 0.1, cutoff: 540, resonance: 6.5, envDepth: 1900, drive: 0.58, attack: 0.06, decay: 0.5, sustain: 0.8, release: 0.8, reverb: 0.52, sidechain: 0.45 }),
  mk("cs80-warm-ribbon", "cs80", "Warm Ribbon Pad", "Pad", { wave: "triangle", waveB: "saw", morph: 0.45, unison: 4, detune: 20, cutoff: 1950, resonance: 2.4, envDepth: 1200, attack: 0.55, decay: 0.9, sustain: 0.86, release: 1.9, lfoRate: 1.2, lfoDepth: 0.25, lfoTarget: "pan", chorus: 0.6, reverb: 0.78 }),

  // ---- SOLINA & MELLOTRON V (8 — Arturia Vintage String Ensemble & Tape 1974) ----
  mk("solina-ensemble", "solina", "Solina String Ensemble", "Strings", { wave: "supersaw", waveB: "saw", morph: 0.5, unison: 5, detune: 26, cutoff: 3400, resonance: 1.6, envDepth: 800, attack: 0.32, decay: 0.6, sustain: 0.94, release: 1.35, chorus: 0.95, delay: 0.22, reverb: 0.58 }),
  mk("solina-cello", "solina", "Solina Vintage Cello", "Strings", { wave: "saw", waveB: "triangle", morph: 0.35, unison: 3, detune: 16, subLevel: 0.45, octave: -1, cutoff: 1650, resonance: 2.2, envDepth: 750, attack: 0.28, decay: 0.55, sustain: 0.9, release: 1.1, chorus: 0.82, reverb: 0.52 }),
  mk("solina-tape-choir", "solina", "Mellotron M400 Choir", "Choir", { wave: "formant", waveB: "organ", morph: 0.55, unison: 4, detune: 22, cutoff: 2400, resonance: 3.5, envDepth: 650, drive: 0.24, attack: 0.45, decay: 0.7, sustain: 0.92, release: 1.5, lfoRate: 2.4, lfoDepth: 0.14, lfoTarget: "pitch", chorus: 0.65, reverb: 0.74 }),
  mk("solina-strawberry-flute", "solina", "Strawberry Tape Flute", "Flute", { wave: "triangle", waveB: "formant", morph: 0.42, unison: 2, detune: 12, octave: 1, cutoff: 3200, resonance: 2.8, envDepth: 550, drive: 0.22, attack: 0.12, decay: 0.4, sustain: 0.85, release: 0.7, lfoRate: 4.5, lfoDepth: 0.16, lfoTarget: "pitch", chorus: 0.45, delay: 0.32, reverb: 0.55 }),
  mk("solina-tape-brass", "solina", "Vintage Tape Brass", "Brass", { wave: "saw", waveB: "formant", morph: 0.38, unison: 4, detune: 18, cutoff: 2100, resonance: 3, envDepth: 1800, drive: 0.3, attack: 0.14, decay: 0.5, sustain: 0.82, release: 0.85, chorus: 0.72, reverb: 0.52 }),
  mk("solina-violin", "solina", "Ethereal Violin BBD", "Strings", { wave: "supersaw", waveB: "formant", morph: 0.35, unison: 4, detune: 20, octave: 1, cutoff: 4600, resonance: 1.8, envDepth: 900, attack: 0.38, decay: 0.65, sustain: 0.92, release: 1.45, chorus: 0.92, reverb: 0.68 }),
  mk("solina-lofi-strings", "solina", "Lo-Fi Mellotron Tape", "Texture", { wave: "saw", waveB: "triangle", morph: 0.48, unison: 3, detune: 28, cutoff: 1450, resonance: 2.5, envDepth: 600, drive: 0.36, attack: 0.28, decay: 0.6, sustain: 0.84, release: 1.2, lfoRate: 1.8, lfoDepth: 0.24, lfoTarget: "pitch", chorus: 0.78, delay: 0.35, reverb: 0.62 }),
  mk("solina-contrabass", "solina", "Solina Deep Contrabass", "Bass", { wave: "saw", waveB: "organ", morph: 0.3, unison: 3, detune: 14, subLevel: 0.72, octave: -1, cutoff: 880, resonance: 2.2, envDepth: 650, attack: 0.18, decay: 0.45, sustain: 0.88, release: 0.9, chorus: 0.75, reverb: 0.4, eqLow: 4 }),

  // ---- ARP 2600 V (8 — Arturia 1971 Semi-Modular) ----
  mk("arp2600-tangerine", "arp2600", "Tangerine Seq 2600", "Seq", { wave: "saw", waveB: "square", morph: 0.42, unison: 2, detune: 11, subLevel: 0.4, cutoff: 1450, resonance: 6.5, envDepth: 4200, drive: 0.32, attack: 0.004, decay: 0.19, sustain: 0.25, release: 0.22, delay: 0.44, reverb: 0.35, arpMode: "up", arpRate: "1/16" }),
  mk("arp2600-edgar-lead", "arp2600", "Frankenstein Lead", "Lead", { wave: "saw", waveB: "supersaw", morph: 0.55, unison: 3, detune: 16, glide: 0.11, cutoff: 3800, resonance: 7, envDepth: 3400, drive: 0.52, attack: 0.006, decay: 0.25, sustain: 0.8, release: 0.28, delay: 0.28, reverb: 0.26 }),
  mk("arp2600-r2d2", "arp2600", "R2-D2 Modular Zap", "FX", { wave: "metallic", waveB: "bell", morph: 0.65, unison: 1, octave: 1, cutoff: 5400, resonance: 12, envDepth: 5800, lfoRate: 11, lfoDepth: 0.75, lfoTarget: "pitch", attack: 0.002, decay: 0.14, sustain: 0.1, release: 0.2, delay: 0.5, reverb: 0.45 }),
  mk("arp2600-sh-bass", "arp2600", "Sample & Hold Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.35, unison: 2, detune: 8, subLevel: 0.75, octave: -1, cutoff: 620, resonance: 8.5, envDepth: 3600, drive: 0.48, lfoRate: 6.5, lfoDepth: 0.55, lfoTarget: "cutoff", attack: 0.003, decay: 0.2, sustain: 0.3, release: 0.14, sidechain: 0.5, eqLow: 4 }),
  mk("arp2600-brass", "arp2600", "Modular Brass 1971", "Brass", { wave: "saw", waveB: "saw", morph: 0.4, unison: 3, detune: 14, subLevel: 0.3, cutoff: 1800, resonance: 4.5, envDepth: 3200, drive: 0.28, attack: 0.04, decay: 0.4, sustain: 0.7, release: 0.42, chorus: 0.3, reverb: 0.38 }),
  mk("arp2600-space-laser", "arp2600", "Space Laser Pluck", "Pluck", { wave: "triangle", waveB: "metallic", morph: 0.5, unison: 2, detune: 10, cutoff: 4200, resonance: 10, envDepth: 6200, attack: 0.002, decay: 0.16, sustain: 0.05, release: 0.32, delay: 0.52, reverb: 0.5 }),
  mk("arp2600-electro-funk", "arp2600", "Electro Patch Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.48, unison: 1, subLevel: 0.65, octave: -1, glide: 0.06, cutoff: 760, resonance: 7, envDepth: 4400, drive: 0.44, attack: 0.003, decay: 0.17, sustain: 0.22, release: 0.12 }),
  mk("arp2600-dark-drone", "arp2600", "2600 Dark Drone", "Drone", { wave: "formant", waveB: "metallic", morph: 0.55, unison: 4, detune: 28, subLevel: 0.7, octave: -1, cutoff: 820, resonance: 6, envDepth: 1200, drive: 0.42, attack: 0.65, decay: 1.0, sustain: 0.88, release: 1.9, lfoRate: 0.4, lfoDepth: 0.35, reverb: 0.72 }),

  // ---- STAGE-73 & PIANO V (8 — Arturia Rhodes / Wurlitzer / Grand) ----
  mk("stage73-suitcase", "stage73", "Suitcase 73 Stereo", "EP", { wave: "triangle", waveB: "bell", morph: 0.36, unison: 2, detune: 5, cutoff: 4200, resonance: 1.4, envDepth: 1600, drive: 0.16, attack: 0.003, decay: 0.72, sustain: 0.32, release: 0.68, lfoRate: 3.8, lfoDepth: 0.52, lfoTarget: "pan", chorus: 0.35, delay: 0.2, reverb: 0.42 }),
  mk("stage73-wurli", "stage73", "Wurlitzer 200A Bark", "EP", { wave: "square", waveB: "triangle", morph: 0.52, unison: 1, cutoff: 3400, resonance: 2.2, envDepth: 2200, drive: 0.46, attack: 0.003, decay: 0.48, sustain: 0.28, release: 0.42, lfoRate: 5.4, lfoDepth: 0.38, lfoTarget: "amp", reverb: 0.3, eqMid: 3 }),
  mk("stage73-lofi-dusty", "stage73", "Lo-Fi Dusty Rhodes", "LoFi", { wave: "triangle", waveB: "bell", morph: 0.28, unison: 2, detune: 11, cutoff: 1850, resonance: 1.8, envDepth: 900, drive: 0.32, attack: 0.006, decay: 0.65, sustain: 0.26, release: 0.55, lfoRate: 1.8, lfoDepth: 0.18, lfoTarget: "pitch", chorus: 0.55, delay: 0.32, reverb: 0.52 }),
  mk("stage73-house-m1", "stage73", "Club House Piano", "Piano", { wave: "organ", waveB: "bell", morph: 0.45, unison: 3, detune: 9, cutoff: 7600, resonance: 1.6, envDepth: 2600, drive: 0.22, attack: 0.002, decay: 0.38, sustain: 0.24, release: 0.35, chorus: 0.32, delay: 0.24, reverb: 0.38, sidechain: 0.45, eqHigh: 3 }),
  mk("stage73-gospel", "stage73", "Gospel Grand Piano", "Piano", { wave: "triangle", waveB: "saw", morph: 0.32, unison: 3, detune: 7, subLevel: 0.25, cutoff: 6400, resonance: 1.3, envDepth: 2100, drive: 0.12, attack: 0.003, decay: 0.85, sustain: 0.35, release: 0.8, chorus: 0.28, reverb: 0.52 }),
  mk("stage73-neosoul", "stage73", "Neo-Soul Bell EP", "EP", { wave: "bell", waveB: "triangle", morph: 0.58, unison: 2, detune: 8, cutoff: 5800, resonance: 1.6, envDepth: 1400, attack: 0.003, decay: 0.78, sustain: 0.3, release: 0.9, lfoRate: 2.8, lfoDepth: 0.6, lfoTarget: "pan", chorus: 0.45, delay: 0.3, reverb: 0.48 }),
  mk("stage73-clavinet", "stage73", "Funky Clavinet D6", "Funk", { wave: "square", waveB: "saw", morph: 0.55, unison: 1, cutoff: 4800, resonance: 5.5, envDepth: 3400, drive: 0.38, attack: 0.002, decay: 0.19, sustain: 0.12, release: 0.14, eqMid: 3, eqHigh: 3 }),
  mk("stage73-felt", "stage73", "Dreamy Felt Piano", "Calm", { wave: "triangle", waveB: "triangle", morph: 0.2, unison: 2, detune: 6, cutoff: 1350, resonance: 1.1, envDepth: 700, attack: 0.025, decay: 0.95, sustain: 0.25, release: 1.2, chorus: 0.35, reverb: 0.68 }),

  // ---- MS-20 V (8 — Arturia Korg 1978 Dual-Filter Screamer) ----
  mk("ms20-da-funk", "ms20", "Da Funk Acid Lead", "Acid", { wave: "saw", waveB: "square", morph: 0.35, unison: 1, subLevel: 0.45, octave: -1, glide: 0.08, cutoff: 460, resonance: 14.5, envDepth: 5600, drive: 0.76, attack: 0.002, decay: 0.22, sustain: 0.2, release: 0.14, delay: 0.22, reverb: 0.16, eqLow: 3, eqMid: 3 }),
  mk("ms20-screaming", "ms20", "Screaming Dual Filter", "Lead", { wave: "saw", waveB: "metallic", morph: 0.42, unison: 2, detune: 12, glide: 0.09, cutoff: 1200, resonance: 16.5, envDepth: 6400, drive: 0.85, attack: 0.003, decay: 0.28, sustain: 0.55, release: 0.24, delay: 0.34, reverb: 0.25 }),
  mk("ms20-industrial", "ms20", "Korg Industrial Bass", "Bass", { wave: "square", waveB: "metallic", morph: 0.5, unison: 2, detune: 14, subLevel: 0.75, octave: -1, cutoff: 520, resonance: 11.5, envDepth: 4200, drive: 0.9, attack: 0.002, decay: 0.18, sustain: 0.3, release: 0.14, sidechain: 0.6, eqLow: 4 }),
  mk("ms20-self-osc", "ms20", "Self-Osc Zap Percussion", "FX", { wave: "triangle", waveB: "saw", morph: 0.2, unison: 1, cutoff: 380, resonance: 17.5, envDepth: 7400, drive: 0.5, attack: 0.002, decay: 0.12, sustain: 0.04, release: 0.12, delay: 0.42, reverb: 0.32 }),
  mk("ms20-electro-bass", "ms20", "Electro Funk MS-20", "Bass", { wave: "saw", waveB: "square", morph: 0.45, unison: 1, subLevel: 0.65, octave: -1, glide: 0.04, cutoff: 640, resonance: 9, envDepth: 4800, drive: 0.52, attack: 0.002, decay: 0.16, sustain: 0.18, release: 0.12, arpRate: "1/16" }),
  mk("ms20-siren", "ms20", "Techno Patch Siren", "Lead", { wave: "saw", waveB: "square", morph: 0.5, unison: 2, detune: 18, glide: 0.18, cutoff: 2600, resonance: 12.5, envDepth: 3400, drive: 0.72, lfoRate: 6.2, lfoDepth: 0.65, lfoTarget: "pitch", delay: 0.48, reverb: 0.42 }),
  mk("ms20-grit-pluck", "ms20", "Grit Analog Pluck", "Pluck", { wave: "square", waveB: "saw", morph: 0.3, unison: 2, detune: 10, cutoff: 780, resonance: 10.5, envDepth: 5200, drive: 0.58, attack: 0.002, decay: 0.14, sustain: 0.08, release: 0.18, delay: 0.38, reverb: 0.28, arpMode: "up", arpRate: "1/16" }),
  mk("ms20-sub-growl", "ms20", "MS-20 Sub Growl", "Sub", { wave: "saw", waveB: "triangle", morph: 0.25, unison: 1, subLevel: 0.9, octave: -1, cutoff: 320, resonance: 9.5, envDepth: 2200, drive: 0.68, attack: 0.004, decay: 0.3, sustain: 0.55, release: 0.18, sidechain: 0.65, eqLow: 5 }),

  // ---- BUCHLA EASEL V (8 — Arturia 1973 West-Coast Wavefolder + LPG) ----
  mk("buchla-bongo", "buchla", "West Coast Bongo", "Perc", { wave: "triangle", waveB: "bell", morph: 0.35, unison: 1, cutoff: 2800, resonance: 3.5, envDepth: 4600, drive: 0.62, attack: 0.002, decay: 0.16, sustain: 0.04, release: 0.18, delay: 0.36, reverb: 0.34 }),
  mk("buchla-wavefold-pluck", "buchla", "Wavefold LPG Pluck", "Pluck", { wave: "triangle", waveB: "metallic", morph: 0.48, unison: 2, detune: 9, cutoff: 3400, resonance: 2.8, envDepth: 5200, drive: 0.78, attack: 0.002, decay: 0.24, sustain: 0.08, release: 0.36, delay: 0.45, reverb: 0.45, arpMode: "updown", arpRate: "1/16" }),
  mk("buchla-krell", "buchla", "Buchla Krell Arp", "Arp", { wave: "bell", waveB: "triangle", morph: 0.5, unison: 2, detune: 12, cutoff: 4200, resonance: 4.5, envDepth: 4800, drive: 0.54, lfoRate: 3.2, lfoDepth: 0.42, lfoTarget: "pan", attack: 0.004, decay: 0.28, sustain: 0.12, release: 0.55, delay: 0.55, reverb: 0.58, arpMode: "random", arpRate: "1/8" }),
  mk("buchla-liquid-metal", "buchla", "Liquid Metal Fold", "Lead", { wave: "triangle", waveB: "metallic", morph: 0.62, unison: 3, detune: 16, glide: 0.08, cutoff: 3800, resonance: 5, envDepth: 3400, drive: 0.88, attack: 0.008, decay: 0.35, sustain: 0.55, release: 0.45, chorus: 0.38, delay: 0.38, reverb: 0.48 }),
  mk("buchla-fold-bass", "buchla", "Deep Folding Bass", "Bass", { wave: "triangle", waveB: "saw", morph: 0.32, unison: 1, subLevel: 0.75, octave: -1, cutoff: 980, resonance: 4.5, envDepth: 3600, drive: 0.84, attack: 0.003, decay: 0.24, sustain: 0.3, release: 0.18, sidechain: 0.55, eqLow: 4 }),
  mk("buchla-bell", "buchla", "Harmonic Fold Bell", "Bell", { wave: "bell", waveB: "triangle", morph: 0.42, unison: 2, detune: 8, octave: 1, cutoff: 8600, resonance: 2, envDepth: 1800, drive: 0.45, attack: 0.002, decay: 0.65, sustain: 0.12, release: 1.25, delay: 0.48, reverb: 0.66 }),
  mk("buchla-marimba", "buchla", "Organic LPG Marimba", "Mallet", { wave: "triangle", waveB: "organ", morph: 0.28, unison: 1, cutoff: 2600, resonance: 2.2, envDepth: 3200, drive: 0.36, attack: 0.002, decay: 0.22, sustain: 0.05, release: 0.26, delay: 0.34, reverb: 0.42 }),
  mk("buchla-pulser", "buchla", "Cosmic Pulser Pad", "Pad", { wave: "triangle", waveB: "formant", morph: 0.55, unison: 4, detune: 22, cutoff: 2400, resonance: 3.2, envDepth: 2200, drive: 0.66, attack: 0.42, decay: 0.85, sustain: 0.78, release: 1.6, lfoRate: 2.2, lfoDepth: 0.45, lfoTarget: "cutoff", chorus: 0.52, delay: 0.46, reverb: 0.72 }),

  // ---- JUP-8 V / ROLAND JUPITER-8 (8 — Arturia 1981, Dr Falken) ----
  mk("jup8-poly-brass", "jupiter8", "Jupiter Poly Brass", "Brass", { wave: "saw", waveB: "supersaw", morph: 0.42, unison: 4, detune: 14, subLevel: 0.28, cutoff: 2600, resonance: 5.5, envDepth: 3200, drive: 0.18, attack: 0.025, decay: 0.35, sustain: 0.68, release: 0.42, chorus: 0.52, reverb: 0.36, eqMid: 3 }),
  mk("jup8-duran-arp", "jupiter8", "Rio 1982 Arp", "Arp", { wave: "square", waveB: "saw", morph: 0.35, unison: 2, detune: 10, cutoff: 3800, resonance: 6.5, envDepth: 3600, attack: 0.004, decay: 0.18, sustain: 0.25, release: 0.24, delay: 0.42, reverb: 0.28, arpMode: "up", arpRate: "1/16", eqHigh: 2 }),
  mk("jup8-thriller-pad", "jupiter8", "Thriller Lush Pad", "Pad", { wave: "supersaw", waveB: "triangle", morph: 0.48, unison: 5, detune: 22, cutoff: 1450, resonance: 3.2, envDepth: 1400, attack: 0.65, decay: 1.1, sustain: 0.88, release: 1.7, chorus: 0.78, reverb: 0.68, eqLow: 2 }),
  mk("jup8-crossmod-lead", "jupiter8", "Cross-Mod Lead", "Lead", { wave: "saw", waveB: "metallic", morph: 0.52, unison: 3, detune: 15, glide: 0.08, cutoff: 3200, resonance: 8.5, envDepth: 2800, drive: 0.36, lfoRate: 4.5, lfoDepth: 0.35, lfoTarget: "cutoff", delay: 0.32, reverb: 0.38 }),
  mk("jup8-supersaw-strings", "jupiter8", "80s Giant Strings", "Strings", { wave: "supersaw", waveB: "saw", morph: 0.5, unison: 5, detune: 28, cutoff: 2400, resonance: 2.2, envDepth: 1200, attack: 0.45, decay: 0.9, sustain: 0.86, release: 1.8, chorus: 0.85, reverb: 0.72, eqMid: 3 }),
  mk("jup8-punchy-poly", "jupiter8", "Punchy Poly Stab", "Stab", { wave: "square", waveB: "saw", morph: 0.45, unison: 3, detune: 11, cutoff: 3400, resonance: 6, envDepth: 3800, drive: 0.34, attack: 0.004, decay: 0.16, sustain: 0.32, release: 0.22, delay: 0.28, reverb: 0.25, arpMode: "chord", eqHigh: 3 }),
  mk("jup8-sub-bass", "jupiter8", "Jupiter Deep Bass", "Bass", { wave: "saw", waveB: "square", morph: 0.3, unison: 2, detune: 8, subLevel: 0.82, octave: -1, cutoff: 760, resonance: 4.2, envDepth: 2400, drive: 0.28, attack: 0.006, decay: 0.24, sustain: 0.45, release: 0.18, sidechain: 0.5, eqLow: 5 }),
  mk("jup8-cosmic-bells", "jupiter8", "Cosmic Sync Bells", "Bell", { wave: "bell", waveB: "triangle", morph: 0.4, unison: 2, detune: 9, octave: 1, cutoff: 8200, resonance: 4.5, envDepth: 2600, attack: 0.002, decay: 0.72, sustain: 0.12, release: 1.3, delay: 0.52, reverb: 0.75, eqHigh: 4 }),

  // ---- SYNCLAVIER V / NED SYNCLAVIER II (8 — Arturia 1980 Additive + FM) ----
  mk("sync-beatit-gong", "synclavier", "Beat It 1982 Gong", "Perc", { drawbars: [8, 6, 4, 8, 5, 7, 3, 6, 4], fmRatio: 2.5, fmIndex: 760, fmDecay: 0.45, cutoff: 6400, resonance: 5.5, envDepth: 3400, attack: 0.002, decay: 1.3, sustain: 0.05, release: 1.9, delay: 0.32, reverb: 0.78, eqMid: 2 }),
  mk("sync-crystal-bell", "synclavier", "Crystal NED Bell", "Bell", { drawbars: [4, 2, 8, 6, 0, 8, 2, 7, 8], fmRatio: 3.5, fmIndex: 520, fmDecay: 0.65, octave: 1, cutoff: 10500, resonance: 2.2, envDepth: 1600, attack: 0.002, decay: 0.75, sustain: 0.1, release: 1.4, chorus: 0.35, delay: 0.42, reverb: 0.66, eqHigh: 4 }),
  mk("sync-genesis-pad", "synclavier", "Genesis Metallic Pad", "Pad", { drawbars: [8, 4, 6, 5, 7, 4, 5, 3, 2], fmRatio: 2, fmIndex: 310, fmDecay: 0.9, cutoff: 3400, resonance: 4.2, envDepth: 1800, attack: 0.85, decay: 1.2, sustain: 0.84, release: 2.2, chorus: 0.68, reverb: 0.84 }),
  mk("sync-additive-brass", "synclavier", "Additive FM Brass", "Brass", { drawbars: [8, 7, 8, 6, 5, 4, 3, 2, 1], fmRatio: 1, fmIndex: 420, fmDecay: 0.28, cutoff: 3200, resonance: 3.5, envDepth: 2600, attack: 0.035, decay: 0.4, sustain: 0.72, release: 0.45, chorus: 0.38, reverb: 0.44, eqMid: 3 }),
  mk("sync-glass-harp", "synclavier", "Digital Glass Harp", "Pluck", { drawbars: [2, 0, 8, 7, 4, 6, 0, 5, 4], fmRatio: 3, fmIndex: 380, fmDecay: 0.16, cutoff: 9200, resonance: 2, envDepth: 2200, attack: 0.002, decay: 0.42, sustain: 0.12, release: 0.95, delay: 0.48, reverb: 0.62, arpMode: "up", arpRate: "1/16" }),
  mk("sync-digital-choir", "synclavier", "NED Digital Choir", "Choir", { drawbars: [6, 8, 7, 4, 6, 2, 4, 2, 0], fmRatio: 1, fmIndex: 180, fmDecay: 0.8, cutoff: 2800, resonance: 3.2, envDepth: 900, attack: 0.55, decay: 0.9, sustain: 0.88, release: 1.7, chorus: 0.65, reverb: 0.78 }),
  mk("sync-cinema-swell", "synclavier", "80s Cinema Swell", "Swell", { drawbars: [8, 6, 8, 5, 4, 6, 3, 5, 6], fmRatio: 1.5, fmIndex: 460, fmDecay: 1.2, cutoff: 1800, resonance: 3.8, envDepth: 4200, attack: 1.25, decay: 1.1, sustain: 0.86, release: 2.3, delay: 0.38, reverb: 0.86 }),
  mk("sync-fm-bass", "synclavier", "Crisp Synclavier Bass", "Bass", { drawbars: [8, 5, 8, 3, 0, 2, 0, 0, 0], fmRatio: 2, fmIndex: 580, fmDecay: 0.14, subLevel: 0.65, octave: -1, cutoff: 2200, resonance: 3, envDepth: 2200, drive: 0.26, attack: 0.002, decay: 0.22, sustain: 0.28, release: 0.16, sidechain: 0.5, eqLow: 4 }),

  // ---- EMULATOR II V / E-MU 12-BIT SAMPLER (8 — Arturia 1984) ----
  mk("emu-depeche-pluck", "emulator", "Depeche 12-Bit Pluck", "Pluck", { wave: "metallic", waveB: "saw", morph: 0.42, unison: 2, detune: 11, cutoff: 2600, resonance: 4.5, envDepth: 4200, drive: 0.44, attack: 0.003, decay: 0.2, sustain: 0.14, release: 0.32, chorus: 0.45, delay: 0.42, reverb: 0.42, arpMode: "up", arpRate: "1/16" }),
  mk("emu-shakuhachi", "emulator", "Shakuhachi Air Flute", "Flute", { wave: "triangle", waveB: "formant", morph: 0.54, unison: 2, detune: 9, octave: 1, cutoff: 3800, resonance: 3.8, envDepth: 1600, drive: 0.32, attack: 0.09, decay: 0.45, sustain: 0.78, release: 0.75, lfoRate: 4.6, lfoDepth: 0.18, lfoTarget: "pitch", delay: 0.44, reverb: 0.68 }),
  mk("emu-marcato", "emulator", "Marcato 12-Bit Strings", "Strings", { wave: "supersaw", waveB: "formant", morph: 0.38, unison: 4, detune: 19, cutoff: 2900, resonance: 2.6, envDepth: 1500, drive: 0.38, attack: 0.14, decay: 0.55, sustain: 0.86, release: 1.1, chorus: 0.62, reverb: 0.58 }),
  mk("emu-80s-choir", "emulator", "Emulator II Choir", "Choir", { wave: "formant", waveB: "organ", morph: 0.55, unison: 4, detune: 20, cutoff: 2500, resonance: 3.4, envDepth: 900, drive: 0.34, attack: 0.38, decay: 0.7, sustain: 0.9, release: 1.4, chorus: 0.58, reverb: 0.74 }),
  mk("emu-orch-hit", "emulator", "84 Orchestra Hit", "Stab", { wave: "supersaw", waveB: "metallic", morph: 0.52, unison: 5, detune: 24, subLevel: 0.45, cutoff: 4600, resonance: 4.5, envDepth: 4800, drive: 0.55, attack: 0.004, decay: 0.24, sustain: 0.18, release: 0.36, delay: 0.3, reverb: 0.56, arpMode: "chord", chordVoicing: "power" }),
  mk("emu-tears-brass", "emulator", "Tears Analog Brass", "Brass", { wave: "saw", waveB: "formant", morph: 0.35, unison: 3, detune: 15, cutoff: 2100, resonance: 4, envDepth: 3200, drive: 0.42, attack: 0.04, decay: 0.42, sustain: 0.72, release: 0.52, chorus: 0.55, reverb: 0.52 }),
  mk("emu-lofi-bass", "emulator", "Gritty 12-Bit Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.4, unison: 1, subLevel: 0.72, octave: -1, cutoff: 820, resonance: 5.5, envDepth: 2800, drive: 0.58, attack: 0.003, decay: 0.22, sustain: 0.34, release: 0.16, sidechain: 0.48, eqLow: 4 }),
  mk("emu-dusty-pad", "emulator", "Floppy Disk Pad", "Pad", { wave: "triangle", waveB: "formant", morph: 0.48, unison: 4, detune: 22, cutoff: 1850, resonance: 2.8, envDepth: 1100, drive: 0.4, attack: 0.52, decay: 0.85, sustain: 0.82, release: 1.6, chorus: 0.65, delay: 0.36, reverb: 0.72 }),

  // ---- MELLOTRON M400 V (8 — Arturia 1970 Analog Tape) ----
  mk("mello-flute", "mellotron", "Strawberry Fields Flute", "Flute", { wave: "triangle", waveB: "formant", morph: 0.36, unison: 2, detune: 9, octave: 1, cutoff: 3100, resonance: 2.4, envDepth: 520, drive: 0.2, attack: 0.11, decay: 0.4, sustain: 0.86, release: 0.65, chorus: 0.35, delay: 0.28, reverb: 0.58 }),
  mk("mello-3violins", "mellotron", "M400 3-Violins Tape", "Strings", { wave: "saw", waveB: "formant", morph: 0.46, unison: 4, detune: 18, cutoff: 2400, resonance: 2.2, envDepth: 650, drive: 0.28, attack: 0.24, decay: 0.6, sustain: 0.92, release: 0.95, chorus: 0.65, reverb: 0.62 }),
  mk("mello-gothic-choir", "mellotron", "Gothic Mixed Choir", "Choir", { wave: "formant", waveB: "organ", morph: 0.58, unison: 4, detune: 20, cutoff: 2150, resonance: 3.4, envDepth: 550, drive: 0.26, attack: 0.42, decay: 0.75, sustain: 0.92, release: 1.45, chorus: 0.55, reverb: 0.78 }),
  mk("mello-cello", "mellotron", "Warm Tape Cello", "Strings", { wave: "saw", waveB: "triangle", morph: 0.35, unison: 3, detune: 14, subLevel: 0.48, octave: -1, cutoff: 1450, resonance: 2.2, envDepth: 600, drive: 0.24, attack: 0.22, decay: 0.5, sustain: 0.9, release: 0.9, chorus: 0.45, reverb: 0.52, eqLow: 3 }),
  mk("mello-brass", "mellotron", "MkII Tape Brass", "Brass", { wave: "saw", waveB: "formant", morph: 0.4, unison: 3, detune: 16, cutoff: 1950, resonance: 3, envDepth: 1400, drive: 0.32, attack: 0.14, decay: 0.45, sustain: 0.84, release: 0.75, chorus: 0.48, reverb: 0.54 }),
  mk("mello-chamberlin", "mellotron", "Chamberlin Organ", "Organ", { wave: "organ", waveB: "triangle", morph: 0.38, unison: 2, detune: 11, cutoff: 2900, resonance: 2, envDepth: 500, drive: 0.22, attack: 0.04, decay: 0.35, sustain: 0.88, release: 0.55, chorus: 0.42, reverb: 0.5 }),
  mk("mello-lofi-pad", "mellotron", "Worn Tape Dream", "Pad", { wave: "triangle", waveB: "saw", morph: 0.44, unison: 4, detune: 24, cutoff: 1350, resonance: 2.6, envDepth: 750, drive: 0.36, attack: 0.55, decay: 0.85, sustain: 0.85, release: 1.7, chorus: 0.72, delay: 0.35, reverb: 0.76 }),
  mk("mello-vibra", "mellotron", "Vintage Tape Vibes", "Mallet", { wave: "bell", waveB: "triangle", morph: 0.5, unison: 2, detune: 8, cutoff: 4200, resonance: 1.8, envDepth: 1200, drive: 0.18, attack: 0.005, decay: 0.65, sustain: 0.22, release: 1.1, lfoRate: 5.2, lfoDepth: 0.32, lfoTarget: "amp", reverb: 0.58 }),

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

  // ---- PPG WAVE 2.2 V — DEPECHE MODE 1982–1986 (8) ----
  mk("ppg-everything-counts", "ppgwave", "Everything Counts Lead", "Lead", { wave: "saw", waveB: "metallic", morph: 0.45, unison: 2, detune: 12, cutoff: 5200, resonance: 5.5, envDepth: 3400, drive: 0.35, attack: 0.006, decay: 0.22, sustain: 0.75, release: 0.28, chorus: 0.38, delay: 0.28, reverb: 0.32, eqHigh: 2 }),
  mk("ppg-stripped-bass", "ppgwave", "Stripped Dark Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.5, unison: 2, detune: 11, subLevel: 0.82, octave: -1, cutoff: 620, resonance: 4.5, envDepth: 3200, drive: 0.48, attack: 0.003, decay: 0.2, sustain: 0.38, release: 0.16, sidechain: 0.48, eqLow: 5 }),
  mk("ppg-shake-bell", "ppgwave", "Shake the Disease Bell", "Bell", { wave: "bell", waveB: "metallic", morph: 0.55, unison: 2, detune: 9, octave: 1, cutoff: 8800, resonance: 6.5, envDepth: 2800, drive: 0.32, attack: 0.002, decay: 0.55, sustain: 0.1, release: 1.1, delay: 0.44, reverb: 0.62 }),
  mk("ppg-black-celebration", "ppgwave", "Black Celebration Pad", "Pad", { wave: "supersaw", waveB: "formant", morph: 0.48, unison: 4, detune: 22, cutoff: 1900, resonance: 3.8, envDepth: 1600, drive: 0.28, attack: 0.55, decay: 0.9, sustain: 0.88, release: 1.8, chorus: 0.62, reverb: 0.72 }),
  mk("ppg-blasphemous", "ppgwave", "Blasphemous Metallic", "FX", { wave: "metallic", waveB: "square", morph: 0.62, unison: 2, detune: 14, cutoff: 4800, resonance: 9.5, envDepth: 4200, drive: 0.62, attack: 0.002, decay: 0.24, sustain: 0.22, release: 0.35, delay: 0.36, reverb: 0.46, eqMid: 4 }),
  mk("ppg-windscreen", "ppgwave", "Fly on the Windscreen", "Lead", { wave: "saw", waveB: "triangle", morph: 0.4, unison: 3, detune: 16, glide: 0.09, cutoff: 2600, resonance: 5, envDepth: 2400, drive: 0.3, attack: 0.015, decay: 0.32, sustain: 0.72, release: 0.5, lfoRate: 5.5, lfoDepth: 0.2, lfoTarget: "pitch", delay: 0.38, reverb: 0.54 }),
  mk("ppg-master-brass", "ppgwave", "Master & Servant Brass", "Brass", { wave: "saw", waveB: "organ", morph: 0.44, unison: 3, detune: 14, cutoff: 3400, resonance: 4.2, envDepth: 3600, drive: 0.42, attack: 0.022, decay: 0.34, sustain: 0.64, release: 0.42, chorus: 0.4, reverb: 0.42, eqMid: 3 }),
  mk("ppg-question-seq", "ppgwave", "Question of Time Seq", "Seq", { wave: "square", waveB: "saw", morph: 0.38, unison: 2, detune: 10, cutoff: 2200, resonance: 6.5, envDepth: 4400, drive: 0.36, attack: 0.002, decay: 0.16, sustain: 0.25, release: 0.2, delay: 0.38, reverb: 0.28, arpMode: "up", arpRate: "1/16" }),

  // ---- DM-101 BASILDON ANALOG V — DEPECHE MODE 1981–1997 (8) ----
  mk("dm-cant-get-enough", "basildon", "Just Can't Get Enough", "Lead", { wave: "saw", waveB: "square", morph: 0.42, unison: 2, detune: 9, cutoff: 4800, resonance: 4.8, envDepth: 2800, drive: 0.22, attack: 0.003, decay: 0.14, sustain: 0.68, release: 0.16, chorus: 0.35, delay: 0.22, reverb: 0.24, eqHigh: 2 }),
  mk("dm-enjoy-strings", "basildon", "Enjoy the Silence Strings", "Strings", { wave: "supersaw", waveB: "triangle", morph: 0.45, unison: 5, detune: 20, cutoff: 2100, resonance: 2.2, envDepth: 1200, attack: 0.48, decay: 0.85, sustain: 0.92, release: 1.6, chorus: 0.68, reverb: 0.68 }),
  mk("dm-world-in-my-eyes", "basildon", "World in My Eyes Bass", "Bass", { wave: "square", waveB: "saw", morph: 0.48, unison: 2, detune: 10, subLevel: 0.85, octave: -1, cutoff: 740, resonance: 4.5, envDepth: 3400, drive: 0.34, attack: 0.002, decay: 0.16, sustain: 0.32, release: 0.14, sidechain: 0.52, arpRate: "1/16", eqLow: 4 }),
  mk("dm-policy-truth", "basildon", "Policy of Truth Arp", "Arp", { wave: "saw", waveB: "square", morph: 0.38, unison: 2, detune: 11, cutoff: 2900, resonance: 5.5, envDepth: 3800, drive: 0.28, attack: 0.002, decay: 0.15, sustain: 0.24, release: 0.18, delay: 0.44, reverb: 0.36, arpMode: "updown", arpRate: "1/16" }),
  mk("dm-personal-jesus", "basildon", "Personal Jesus Dirty Riff", "Riff", { wave: "saw", waveB: "square", morph: 0.55, unison: 2, detune: 12, subLevel: 0.45, octave: -1, cutoff: 1950, resonance: 6.8, envDepth: 4200, drive: 0.78, attack: 0.002, decay: 0.14, sustain: 0.38, release: 0.12, reverb: 0.24, eqLow: 4, eqMid: 3 }),
  mk("dm-never-let-me", "basildon", "Never Let Me Down Lead", "Lead", { wave: "supersaw", waveB: "saw", morph: 0.5, unison: 4, detune: 18, cutoff: 4200, resonance: 4, envDepth: 2600, drive: 0.38, attack: 0.01, decay: 0.26, sustain: 0.84, release: 0.45, chorus: 0.55, delay: 0.32, reverb: 0.48 }),
  mk("dm-behind-wheel", "basildon", "Behind the Wheel Seq", "Seq", { wave: "saw", waveB: "metallic", morph: 0.32, unison: 2, detune: 10, subLevel: 0.55, octave: -1, cutoff: 1100, resonance: 6.2, envDepth: 3600, drive: 0.44, attack: 0.003, decay: 0.18, sustain: 0.26, release: 0.16, delay: 0.38, reverb: 0.32, arpMode: "up", arpRate: "1/16" }),
  mk("dm-photographic", "basildon", "Photographic 1981 Mono", "Bass", { wave: "saw", waveB: "square", morph: 0.3, unison: 1, subLevel: 0.7, octave: -1, glide: 0.04, cutoff: 920, resonance: 7.5, envDepth: 4400, drive: 0.42, attack: 0.002, decay: 0.15, sustain: 0.2, release: 0.12, delay: 0.28 }),

  // ---- HANSA INDUSTRIAL CLANG V — BERLIN 1983–1986 (8) ----
  mk("hansa-people-clang", "hansa", "People Are People Clang", "Perc", { wave: "metallic", waveB: "bell", morph: 0.65, fmRatio: 2.76, fmIndex: 680, fmDecay: 0.24, cutoff: 6400, resonance: 7.5, envDepth: 4600, drive: 0.58, attack: 0.002, decay: 0.34, sustain: 0.08, release: 0.48, delay: 0.34, reverb: 0.56, eqMid: 4 }),
  mk("hansa-pipeline-rail", "hansa", "Pipeline Steel Rail", "Perc", { wave: "metallic", waveB: "square", morph: 0.58, fmRatio: 3.14, fmIndex: 820, fmDecay: 0.38, cutoff: 7800, resonance: 9, envDepth: 5200, drive: 0.68, attack: 0.002, decay: 0.45, sustain: 0.06, release: 0.65, delay: 0.42, reverb: 0.62 }),
  mk("hansa-anvil-hit", "hansa", "Hansa Foundry Anvil", "Hit", { wave: "bell", waveB: "metallic", morph: 0.72, fmRatio: 1.41, fmIndex: 920, fmDecay: 0.18, cutoff: 5200, resonance: 8.5, envDepth: 5800, drive: 0.75, attack: 0.002, decay: 0.26, sustain: 0.05, release: 0.38, reverb: 0.68, eqHigh: 3 }),
  mk("hansa-berlin-gong", "hansa", "Berlin Warehouse Gong", "Gong", { wave: "metallic", waveB: "bell", morph: 0.6, fmRatio: 2.15, fmIndex: 740, fmDecay: 0.85, octave: -1, cutoff: 4200, resonance: 6, envDepth: 3400, drive: 0.52, attack: 0.004, decay: 1.4, sustain: 0.12, release: 2.1, reverb: 0.84 }),
  mk("hansa-glass-shard", "hansa", "Broken Glass Pluck", "Pluck", { wave: "bell", waveB: "metallic", morph: 0.5, fmRatio: 4.2, fmIndex: 540, fmDecay: 0.14, octave: 1, cutoff: 10500, resonance: 5.5, envDepth: 3200, drive: 0.38, attack: 0.002, decay: 0.22, sustain: 0.05, release: 0.42, delay: 0.48, reverb: 0.58, arpMode: "up", arpRate: "1/16" }),
  mk("hansa-pipe-bass", "hansa", "Industrial Pipe Bass", "Bass", { wave: "metallic", waveB: "saw", morph: 0.44, fmRatio: 1.5, fmIndex: 480, fmDecay: 0.16, subLevel: 0.78, octave: -1, cutoff: 980, resonance: 6.5, envDepth: 3600, drive: 0.66, attack: 0.002, decay: 0.22, sustain: 0.28, release: 0.18, sidechain: 0.55, eqLow: 5 }),
  mk("hansa-emax-choir", "hansa", "Emax Metallic Choir", "Choir", { wave: "formant", waveB: "metallic", morph: 0.52, fmRatio: 2, fmIndex: 240, fmDecay: 0.6, unison: 3, detune: 18, cutoff: 2800, resonance: 4.5, envDepth: 1600, drive: 0.4, attack: 0.35, decay: 0.75, sustain: 0.85, release: 1.4, chorus: 0.52, reverb: 0.76 }),
  mk("hansa-factory-seq", "hansa", "Black Factory 16-Seq", "Seq", { wave: "metallic", waveB: "square", morph: 0.56, fmRatio: 2.4, fmIndex: 620, fmDecay: 0.12, cutoff: 3400, resonance: 8, envDepth: 4800, drive: 0.64, attack: 0.002, decay: 0.15, sustain: 0.1, release: 0.18, delay: 0.42, reverb: 0.44, arpMode: "updown", arpRate: "1/16" }),

  // ---- VIOLATOR DARK CHOIR & STRINGS V — 1987–1993 (8) ----
  mk("vio-enjoy-choir", "violator", "Enjoy the Silence Choir", "Choir", { wave: "formant", waveB: "supersaw", morph: 0.48, unison: 4, detune: 18, cutoff: 2900, resonance: 2.8, envDepth: 1200, attack: 0.38, decay: 0.75, sustain: 0.92, release: 1.6, chorus: 0.68, delay: 0.28, reverb: 0.78 }),
  mk("vio-waiting-night", "violator", "Waiting for the Night", "Arp", { wave: "triangle", waveB: "bell", morph: 0.42, unison: 3, detune: 12, cutoff: 2400, resonance: 3.5, envDepth: 2200, attack: 0.008, decay: 0.28, sustain: 0.24, release: 0.65, chorus: 0.52, delay: 0.56, reverb: 0.74, arpMode: "up", arpRate: "1/8" }),
  mk("vio-strangelove", "violator", "Strangelove Hook 87", "Lead", { wave: "saw", waveB: "formant", morph: 0.4, unison: 3, detune: 14, cutoff: 4400, resonance: 4.5, envDepth: 3200, drive: 0.26, attack: 0.004, decay: 0.2, sustain: 0.62, release: 0.26, chorus: 0.48, delay: 0.36, reverb: 0.44 }),
  mk("vio-walking-shoes", "violator", "Walking in My Shoes Pad", "Pad", { wave: "formant", waveB: "organ", morph: 0.55, unison: 4, detune: 22, subLevel: 0.45, cutoff: 1850, resonance: 3.2, envDepth: 1400, drive: 0.32, attack: 0.55, decay: 0.9, sustain: 0.88, release: 1.9, chorus: 0.65, reverb: 0.8 }),
  mk("vio-in-your-room", "violator", "In Your Room Dark Swell", "Swell", { wave: "supersaw", waveB: "formant", morph: 0.52, unison: 5, detune: 26, subLevel: 0.55, cutoff: 1400, resonance: 3.8, envDepth: 2800, drive: 0.36, attack: 0.95, decay: 1.1, sustain: 0.9, release: 2.3, chorus: 0.72, delay: 0.4, reverb: 0.86 }),
  mk("vio-halo-strings", "violator", "Halo Symphonic Strings", "Strings", { wave: "supersaw", waveB: "saw", morph: 0.42, unison: 5, detune: 22, cutoff: 3400, resonance: 1.8, envDepth: 1100, attack: 0.32, decay: 0.65, sustain: 0.92, release: 1.5, chorus: 0.78, reverb: 0.72 }),
  mk("vio-clean-bass", "violator", "Clean Pulsing Sub", "Bass", { wave: "saw", waveB: "triangle", morph: 0.35, unison: 2, detune: 10, subLevel: 0.88, octave: -1, cutoff: 580, resonance: 4.2, envDepth: 2400, drive: 0.34, attack: 0.004, decay: 0.22, sustain: 0.42, release: 0.2, lfoRate: 3.2, lfoDepth: 0.28, lfoTarget: "cutoff", sidechain: 0.55, eqLow: 5 }),
  mk("vio-barrel-grit", "violator", "Barrel of a Gun Grit", "Lead", { wave: "metallic", waveB: "saw", morph: 0.58, unison: 3, detune: 19, glide: 0.08, cutoff: 2600, resonance: 8.5, envDepth: 3600, drive: 0.84, attack: 0.005, decay: 0.28, sustain: 0.72, release: 0.38, delay: 0.34, reverb: 0.52, eqMid: 3 }),
];

export function presetsFor(vst: VstKind): VstPreset[] {
  return VST_PRESETS.filter((p) => p.vst === vst);
}

const USER_PRESETS_KEY = "djsynth.vst.userPresets.v1";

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
  const key = (camelot ?? "").trim().toUpperCase();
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

export const PATTERN_PRESETS: Record<PatternPresetId, { label: string; steps: StepPresetCell[] }> = {
  offbeat: {
    label: "Offbeat Bass",
    steps: Array.from({ length: 16 }, (_, i) => ({
      active: i % 4 === 2,
      degree: i < 8 ? 0 : i < 12 ? 5 : 4,
      accent: i === 2 || i === 10,
      slide: false,
      oct: 0,
    })),
  },
  rolling: {
    label: "Rolling 16th",
    steps: [0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 4, 0, 5, 0, 4, 2].map((degree, i) => ({
      active: i % 4 !== 0,
      degree,
      accent: i % 4 === 2,
      slide: i === 6 || i === 14,
      oct: i === 10 ? 1 : 0,
    })),
  },
  house: {
    label: "House Stabs",
    steps: [0, 0, 0, 2, 0, 0, 4, 0, 0, 5, 0, 0, 4, 0, 2, 0].map((degree, i) => ({
      active: [0, 3, 6, 9, 12, 14].includes(i),
      degree,
      accent: i === 0 || i === 6 || i === 12,
      slide: false,
      oct: 0,
    })),
  },
  trance: {
    label: "Trance Gate",
    steps: [0, 0, 4, 2, 0, 5, 4, 2, 0, 0, 6, 4, 3, 2, 4, 5].map((degree, i) => ({
      active: ![1, 5, 9, 13].includes(i),
      degree,
      accent: i % 4 === 0,
      slide: false,
      oct: i % 4 === 2 ? 1 : 0,
    })),
  },
  acid: {
    label: "Acid 303",
    steps: [0, 0, 0, 2, 0, 4, 0, 3, 0, 0, 5, 0, 4, 2, 0, 6].map((degree, i) => ({
      active: ![1, 8, 11].includes(i),
      degree,
      accent: [0, 3, 6, 10, 14].includes(i),
      slide: [2, 5, 12, 14].includes(i),
      oct: [3, 10, 15].includes(i) ? 1 : 0,
    })),
  },
};

export function defaultStepPattern(vst: VstKind): StepPresetCell[] {
  if (vst === "tb303") return PATTERN_PRESETS.acid.steps.map((s) => ({ ...s }));
  if (vst === "moog") return PATTERN_PRESETS.rolling.steps.map((s) => ({ ...s }));
  if (vst === "organ") return PATTERN_PRESETS.house.steps.map((s) => ({ ...s }));
  if (vst === "alchemy") {
    return Array.from({ length: 16 }, (_, i) => ({
      active: i === 0 || i === 8,
      degree: i === 0 ? 0 : 5,
      accent: i === 0,
      slide: false,
      oct: 0,
    }));
  }
  if (vst === "fm8") return PATTERN_PRESETS.offbeat.steps.map((s) => ({ ...s }));
  if (vst === "pluck") {
    const degs = [0, 2, 4, 6, 4, 2, 5, 4, 0, 2, 4, 5, 4, 2, 3, 4];
    return degs.map((degree, i) => ({ active: i % 2 === 0 || i === 3 || i === 11, degree, accent: i % 4 === 0, slide: false, oct: i >= 10 ? 1 : 0 }));
  }
  if (vst === "solina" || vst === "cs80") {
    return Array.from({ length: 16 }, (_, i) => ({
      active: i === 0 || i === 8,
      degree: i === 0 ? 0 : 4,
      accent: i === 0,
      slide: false,
      oct: 0,
    }));
  }
  if (vst === "prophet" || vst === "obxa") {
    const degs = [0, 0, 2, 4, 0, 5, 4, 2, 0, 0, 4, 2, 5, 4, 2, 0];
    return degs.map((degree, i) => ({ active: [0, 3, 6, 8, 11, 14].includes(i), degree, accent: i % 4 === 0, slide: false, oct: i >= 11 ? 1 : 0 }));
  }
  if (vst === "juno") {
    const degs = [0, 2, 4, 2, 5, 4, 2, 0, 3, 5, 0, 5, 4, 2, 4, 6];
    return degs.map((degree, i) => ({ active: i % 2 === 0 || i === 15, degree, accent: i % 4 === 0, slide: false, oct: i >= 12 ? 1 : 0 }));
  }
  return PATTERN_PRESETS.trance.steps.map((s) => ({ ...s }));
}

export function selfTest(): void {
  const assert = (ok: boolean, m: string) => {
    if (!ok) throw new Error(`vstPresets: ${m}`);
  };
  assert(ALL_VSTS.length === 16, "expected 16 VSTs");
  assert(VST_PRESETS.length === 128, `expected 128 presets, got ${VST_PRESETS.length}`);
  for (const vst of ALL_VSTS) {
    assert(presetsFor(vst).length === 8, `expected 8 presets for ${vst}`);
    assert(defaultStepPattern(vst).length === 16, `expected 16 steps for ${vst}`);
  }
  const s8A = camelotToScale("8A");
  assert(s8A.rootMidi === 57 && s8A.minor && s8A.label === "8A · Am", `8A got ${s8A.label}`);
  const s8B = camelotToScale("8B");
  assert(s8B.rootMidi === 48 && !s8B.minor && s8B.label === "8B · C", `8B got ${s8B.label}`);
  for (const v of ["triad", "seventh", "ninth", "power", "octave"] as const) {
    const pads = chordPadsForCamelot("10A", v);
    assert(pads.length === 7 && pads[0].notes.length >= 2, `voicing ${v}`);
  }
}
