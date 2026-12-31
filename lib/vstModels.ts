// What each synthesizer is made of, the waves they play, and the complete patch their engine receives (public/vst-worklet.js).
import { fft } from "./fft";
import { VST_TRIM } from "./vstTrim";
import type { LfoTarget, VstKind, VstParams, Voicing, WaveTableId } from "./vstPresets";

const PLAIN: Omit<Voicing, `to${string}`> = {
  real: "", gtr: "", gtrAmp: "clean", gtrPick: 0, gtrMute: 0, gtrHand: 0.4, gtrHard: 0.6,
  src: "va", flt: "ota", space: "hall", chorusKind: "wide", driveKind: "tube", metal: "pipe", lfoShape: "sine", mono: false, subSquare: false, drift: 2, width: 0.7, track: 0.35, comp: 0.35, tape: 0, hpf: 0, echoBeats: 0.75, lfoBeats: 0,
  pwm: 0.5, pwmMod: 0, sync: 0, ring: 0, xmod: 0, semi: 0, vowel: 0.45, breath: 0.15, mouth: 1, singers: 3, say: "", vowelFrom: -1, vowelTime: 0.16, scan: 0, tine: 0, fAttack: -1, fDecay: -1, fSustain: -1, aDecay: -1, aSustain: -1, // -1: the envelope of the sound
  mix: 1, tune: 0, accent: 1, perc2: false, percSlow: false, grain: 0, twin: 0,
};

export const VST_MODEL: Record<VstKind, Partial<Voicing>> = {
  serum: { src: "table", flt: "sem", space: "plate", drift: 0.2, width: 0.95 },
  juno: { flt: "ota", chorusKind: "juno", drift: 0.8, width: 0.3, subSquare: true, pwm: 0.42, pwmMod: 0.1, hpf: 25, comp: 0.3, track: 0.4, lfoShape: "triangle" },
  moog: { flt: "ladder", space: "room", mono: true, drift: 4, width: 0.25, comp: 0.12, subSquare: true, lfoShape: "triangle" },
  alchemy: { src: "spectral", flt: "sem", space: "shimmer", drift: 1, width: 1 },
  tb303: { flt: "diode", space: "room", mono: true, drift: 0.8, width: 0, comp: 0.1, track: 0, fSustain: 0, aDecay: 1.6, aSustain: 0.62, hpf: 18 },
  fm8: { src: "fm", flt: "sem", space: "plate", drift: 0, width: 0.6, track: 0.5 },
  organ: { src: "organ", flt: "sem", drift: 0, track: 0, hpf: 40 },
  pluck: { src: "string", flt: "sem", drift: 2, width: 0.8, track: 0.5 },
  prophet: { flt: "ota", space: "plate", drift: 5, width: 0.6, comp: 0.15, track: 0.4, pwm: 0.45, pwmMod: 0.06, lfoShape: "triangle" },
  obxa: { flt: "sem", space: "plate", drift: 7, width: 0.95, pwm: 0.46, pwmMod: 0.05 },
  cs80: { flt: "sem", drift: 8, width: 0.9, hpf: 110, track: 0.45 },
  solina: { flt: "sem", chorusKind: "ensemble", drift: 1.5, width: 0.45, hpf: 120 },
  arp2600: { flt: "ladder", space: "spring", drift: 4, width: 0.4, comp: 0.3 },
  stage73: { src: "fm", flt: "sem", space: "room", drift: 0.8, width: 0.6, tine: 0.6, track: 0.6 },
  ms20: { flt: "ms20", space: "spring", mono: true, drift: 3, width: 0.2, hpf: 45 },
  buchla: { flt: "lpg", space: "spring", driveKind: "fold", drift: 2, width: 0.5, xmod: 0.06 },
  jupiter8: { flt: "ota", drift: 3, width: 0.85, comp: 0.5, track: 0.4, pwm: 0.44, pwmMod: 0.06 },
  synclavier: { src: "additive", flt: "sem", space: "plate", drift: 0, width: 0.8 },
  emulator: { flt: "ota", driveKind: "bit12", drift: 0, width: 0.5, track: 0.75, comp: 0.6 },
  mellotron: { src: "bowed", flt: "sem", space: "room", tape: 1, hpf: 90, drift: 3, width: 0.4 },
  pigments: { src: "table", flt: "sem", drift: 0.6, width: 1, grain: 0.4 },
  wavestation: { src: "vector", flt: "ota", drift: 0.3, width: 0.9 },
  ppgwave: { src: "ppg", flt: "ota", driveKind: "bit8", space: "hansa", drift: 1.5, scan: 0.45, width: 0.8, comp: 0.3 },
  basildon: { flt: "ladder", space: "plate", drift: 3, width: 0.5, comp: 0.3, subSquare: true, twin: 0.35 },
  hansa: { src: "metal", flt: "sem", space: "hansa", drift: 0, width: 0.9, track: 0.6 },
  subtractor: { flt: "ota", space: "room", drift: 0, width: 0.45, track: 0.5, pwm: 0.38, pwmMod: 0.05, comp: 0.2 },
  malstrom: { src: "table", flt: "sem", space: "spring", driveKind: "fold", drift: 0.4, width: 0.95, grain: 0.5, hpf: 60 },
  thor: { flt: "ladder", space: "plate", sync: 0.12, drift: 1.5, width: 0.7, comp: 0.45, chorusKind: "ensemble" },
  nnxt: { src: "string", flt: "ota", space: "room", driveKind: "bit12", drift: 0.3, width: 0.6, comp: 0.4, track: 0.6 },
  europa: { src: "table", flt: "ladder", space: "hall", driveKind: "bit12", drift: 0.1, width: 1, sync: 0.12 },
  grain: { src: "spectral", flt: "ota", space: "hall", drift: 1.2, width: 1, grain: 0.85, tape: 0.12 },
  humana: { src: "choir", flt: "sem", space: "hall", drift: 3, width: 0.75, vowel: 0.5, breath: 0.2, hpf: 80 },
  sh101: { flt: "ota", space: "room", mono: true, drift: 1.2, width: 0.1, comp: 0.2, track: 0.4, pwm: 0.5, pwmMod: 0.12, subSquare: true, lfoShape: "triangle" },
  sys100: { flt: "ota", space: "spring", drift: 4, width: 0.4, comp: 0.35, track: 0.3 },
  vp330: { src: "choir", flt: "ota", space: "plate", chorusKind: "ensemble", drift: 1.5, width: 0.9, vowel: 0.45, breath: 0.08, hpf: 90 },
  d50: { src: "vector", flt: "sem", space: "plate", driveKind: "bit12", chorusKind: "ensemble", drift: 0, width: 0.95, comp: 0.65, track: 0.7, hpf: 70 },
  jd800: { flt: "sem", space: "hall", drift: 0, width: 1, comp: 0.5, track: 0.6, hpf: 60, chorusKind: "ensemble" },
  jp8000: { flt: "ota", space: "hall", drift: 1, width: 1, track: 0.5, comp: 0.6, pwm: 0.32, pwmMod: 0.12, hpf: 40 },
  strings: { flt: "sem", space: "hall", real: "orch-sus", drift: 3, width: 0.9, track: 0.3 },
  gtrelec: { src: "string", flt: "sem", space: "spring", gtr: "strat", drift: 0, width: 0.5 },
  gtrfolk: { src: "string", flt: "sem", space: "room", gtr: "dread", gtrAmp: "di", drift: 0, width: 0.6 },
  gtrbass: { src: "string", flt: "sem", space: "room", gtr: "pbass", gtrAmp: "di", drift: 0, width: 0.3 },
  violator: { src: "choir", flt: "ota", chorusKind: "ensemble", drift: 2, width: 0.9, vowel: 0.42, breath: 0.22 },
};

export type Patch = VstParams & Voicing & { trim: number; ext?: number; talk?: number; sampleOn?: number; loop?: boolean; reverse?: boolean };
// how many oscillators a voice can have: a Juno has one, a Jupiter two; only the modern ones pile up seven saws
const MOST: Partial<Record<VstKind, number>> = { juno: 1, moog: 1, tb303: 1, arp2600: 1, ms20: 1, buchla: 1, mellotron: 1, prophet: 2, cs80: 2, jupiter8: 2, solina: 2, ppgwave: 2, subtractor: 2, sh101: 1, sys100: 2, obxa: 3, basildon: 3 };
// every value, none left out: the engine keeps what it was given before for a value that is missing
export function patchFor(vst: VstKind, p: VstParams, presetId = ""): Patch {
  if (p.as) vst = p.as; // a sound borrowed from another instrument keeps the voice it was made for
  const most = MOST[vst] ?? 7, one = (w: WaveTableId) => (w === "supersaw" && most < 5 ? "saw" : w);
  const to = (t: LfoTarget) => (p.lfoTarget === t ? p.lfoDepth : 0);
  const all = { ...VST_MODEL[vst], ...p }; // the turning cabinet belongs to the organs
  return { ...PLAIN, toCut: to("cutoff"), toPitch: to("pitch"), toAmp: to("amp"), toPan: to("pan"), toMorph: to("morph"), ...VST_MODEL[vst], ...p, wave: one(p.wave), waveB: one(p.waveB), unison: Math.min(most, p.unison), leslie: all.src === "organ" ? p.leslie : "off", trim: p.trim ?? VST_TRIM[presetId] ?? 0, ext: 0, talk: 0, sampleOn: (p.gtr ?? VST_MODEL[vst].gtr) ? 1 : 0, loop: false, reverse: false };
}

// ---------- the waves: 21 copies of one cycle, each with fewer harmonics, so that a high note never folds back ----------
export const WAVE_N = 2048, WAVE_SETS = 21;
type Harm = (h: number) => number;
const bump = (h: number, at: number, w: number) => Math.exp(-(((h - at) / w) ** 2));
const saw: Harm = (h) => 1 / h;
const HARM: Record<Exclude<WaveTableId, "supersaw"> | "glottis", Harm> = {
  saw,
  square: (h) => (h % 2 ? 2 / h : 0),
  triangle: (h) => (h % 2 ? (h % 4 === 1 ? 1.6 : -1.6) / (h * h) : 0),
  bell: (h) => ({ 1: 1, 3: 0.5, 5: 0.42, 8: 0.36, 11: 0.28, 14: 0.2, 19: 0.13, 26: 0.08 })[h] ?? 0,
  formant: (h) => 0.35 / h + 0.8 * bump(h, 4, 1.8) + 0.6 * bump(h, 10, 2.2) + 0.25 * bump(h, 21, 3.5),
  organ: (h) => ({ 1: 1, 2: 0.85, 3: 0.7, 4: 0.6, 6: 0.4, 8: 0.35, 12: 0.12 })[h] ?? 0,
  metallic: (h) => ((h % 3 === 1 || h % 5 === 2 ? 0.9 : 0.12) * (h % 7 > 3 ? -1 : 1)) / h ** 0.62,
  glottis: (h) => 1 / h ** 1.22,
};
function cycles(harm: Harm, n: number, limits: number[], out: Float32Array, stride: number): void {
  let k = 0;
  limits.forEach((max, s) => {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let h = 1; h <= Math.min(max, n / 2 - 1); h++) im[h] = -harm(h); // a sum of sines
    fft(re, im);
    if (!s) { let e = 0; for (const x of re) e += x * x; k = 0.5 / Math.sqrt(e / n || 1); } // the same loudness for every wave
    for (let i = 0; i < stride; i++) out[s * stride + i] = re[i % n] * k;
  });
}
const cache = new Map<string, Float32Array>();
export function waveTable(id: string): Float32Array {
  const hit = cache.get(id); if (hit) return hit;
  let t: Float32Array;
  if (id.startsWith("ppg:")) t = ppgTable(id.slice(4) as WaveTableId);
  else { t = new Float32Array(WAVE_SETS * (WAVE_N + 1)); cycles(HARM[id as keyof typeof HARM] ?? saw, WAVE_N, Array.from({ length: WAVE_SETS }, (_, s) => Math.max(1, Math.floor(1024 / 2 ** (s / 2)))), t, WAVE_N + 1); }
  cache.set(id, t); return t;
}
// the drawbars of an organ, from the 16 feet up: the wave turns once for two cycles of the note, so the 16' and the 5 1/3' fit in it
export function drawbarWave(bars: readonly number[]): Float32Array {
  const at = [1, 3, 2, 4, 6, 8, 10, 12, 16], t = new Float32Array(WAVE_SETS * (WAVE_N + 1)), some = bars.some((b) => b > 0);
  const level = (h: number) => { const i = at.indexOf(h); return i < 0 ? 0 : some ? 10 ** ((-3 * (8 - (bars[i] ?? 0))) / 20) * (bars[i] > 0 ? 1 : 0) : h === 2 ? 1 : 0; }; // each step of a real drawbar is 3 dB
  cycles(level, WAVE_N, Array.from({ length: WAVE_SETS }, (_, s) => Math.max(1, Math.floor(1024 / 2 ** (s / 2)))), t, WAVE_N + 1); return t;
}

// 32 waves of 128 steps in 8 bits, in four copies with fewer harmonics
const PPG: Record<WaveTableId, (x: number) => Harm> = {
  saw: (x) => { const fc = 1.5 + 44 * x ** 1.6; return (h) => 1 / h / Math.sqrt(1 + (h / fc) ** 4) + (0.8 * bump(h, fc, 1.3)) / Math.sqrt(fc); }, // a filter that opens, whistling
  supersaw: (x) => (h) => 0.3 / h + bump(h, 2.5 + 5 * x, 1.3) + 0.7 * bump(h, 7 + 17 * x, 2.2), // a mouth
  square: (x) => { const d = 0.5 - 0.46 * x; return (h) => (Math.sin(Math.PI * h * d) * 1.6) / h; }, // a pulse that gets thin
  triangle: (x) => (h) => (h === 1 ? 0.8 : 0) + bump(h, 1 + 17 * x, 1.1), // one harmonic after the other
  bell: (x) => { const at = [0, 1, 2, 3, 4, 5].map((i) => 1 + Math.round(i * (1 + 5.2 * x))); return (h) => { const i = at.lastIndexOf(h); return i < 0 ? 0 : 1 / (i + 1) ** 0.6; }; },
  formant: (x) => (h) => 0.25 / h + bump(h, 5 - 2.6 * x, 1.4) + 0.8 * bump(h, 8 + 14 * x, 2) + 0.3 * bump(h, 27, 3),
  organ: (x) => { const at = [1, 2, 3, 4, 6, 8, 12, 16, 24]; return (h) => { const i = at.indexOf(h); return i < 0 ? 0 : Math.max(0, Math.min(1, x * 9 - i + 1)) / (i + 1) ** 0.3; }; },
  metallic: (x) => { const r = 1 + 6.5 * x; return (h) => (Math.sin(Math.PI * r) || 0.02) * (h / (h * h - r * r + 0.013)) + 0.15 / h; }, // a wave restarted too early
};
function ppgTable(id: WaveTableId): Float32Array {
  const t = new Float32Array(4 * 32 * 128), one = new Float32Array(4 * 128);
  for (let w = 0; w < 32; w++) { cycles((PPG[id] ?? PPG.saw)(w / 31), 128, [63, 31, 15, 7], one, 128); for (let s = 0; s < 4; s++) for (let i = 0; i < 128; i++) t[(s * 32 + w) * 128 + i] = Math.max(-1, Math.min(1, Math.round(one[s * 128 + i] * 80) / 80)); }
  return t;
}

// the waves a patch needs
export function wavesOf(p: Patch): string[] {
  const w = new Set<string>(p.subSquare ? ["square"] : []), base = (id: string) => (id === "supersaw" ? "saw" : id);
  if (p.src === "ppg") w.add(`ppg:${p.wave}`); else if (p.src === "choir") w.add("glottis").add("saw"); else if (p.src === "bowed") w.add("saw"); else if (p.src === "vector") for (const id of ["bell", "formant", "metallic", base(p.wave)]) w.add(id);
  else if (p.src === "va" || p.src === "table" || p.src === "spectral") w.add(base(p.wave)).add(base(p.waveB)).add("saw");
  return [...w];
}
export const needsDrawbars = (p: Patch) => p.src === "organ" || p.src === "additive";
