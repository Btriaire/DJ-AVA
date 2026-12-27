// What a stem is made of, found in its audio at preparation time (pure): where the voice rests (the places to cut between two words), how much of the song a stem fills,
// how busy and how steady it is, and a few words that say so. Everything works on mono Float32Array.
import { onsetsOf } from "./microStems";

export interface Rest { start: number; end: number } // seconds: a stretch where the stem is silent
const FRAME = 0.01;

// the level of the stem in 10 ms frames (RMS), and the loud reference it is read against (its 90th percentile)
function levels(x: Float32Array, sr: number): { env: Float32Array; ref: number } {
  const n = Math.round(FRAME * sr);
  const frames = Math.floor(x.length / n);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let s = 0; for (let i = f * n; i < (f + 1) * n; i++) s += x[i] * x[i]; env[f] = Math.sqrt(s / n); }
  const sorted = [...env].sort((a, b) => a - b);
  return { env, ref: sorted[Math.floor(sorted.length * 0.9)] || 0 };
}

// the rests: a stretch under -22 dB of the stem's loud level for at least `minSec`; a rest ends when the level climbs back over -16 dB (a hysteresis: a breath or a bleed does not cut a rest in two)
export function restsOf(x: Float32Array, sr: number, minSec = 0.12): Rest[] {
  const { env, ref } = levels(x, sr);
  if (!(ref > 1e-4)) return [];
  const sorted = [...env].sort((a, b) => a - b);
  const noise = sorted[Math.floor(sorted.length * 0.1)] || 0;
  const low = Math.max(0.0056, Math.min(ref * 0.08, noise * 2.5)), high = low * 2; // under -45 dBFS or 8 dB over the noise floor, and 6 dB more to leave a rest
  if (!(low < ref)) return [];
  const out: Rest[] = [];
  let from = -1;
  for (let f = 0; f < env.length; f++) {
    if (from < 0 && env[f] < low) from = f;
    else if (from >= 0 && env[f] > high) {
      if ((f - from) * FRAME >= minSec) out.push({ start: from * FRAME, end: f * FRAME });
      from = -1;
    }
  }
  if (from >= 0 && (env.length - from) * FRAME >= minSec) out.push({ start: from * FRAME, end: env.length * FRAME });
  return out;
}

// is the stem silent at t, and when does the next rest begin within `within` seconds
export function restAt(rests: Rest[], t: number, within = 0.8): { inRest: boolean; next: Rest | null; until: number } {
  const here = rests.find((r) => r.start <= t && t < r.end);
  if (here) return { inRest: true, next: here, until: here.end - t };
  const next = rests.find((r) => r.start >= t && r.start - t <= within) ?? null;
  return { inRest: false, next, until: next ? next.start - t : Infinity };
}

// a voice that sings across a jump: how long the old one may ring on. Silent already: a short fade. Resting soon: it ends the word and fades into that rest. Else the usual tail.
export function voiceTail(rests: Rest[] | null, t: number, base = { out: 0.35, inn: 0.15 }): { out: number; inn: number } {
  if (!rests || rests.length === 0) return base;
  const r = restAt(rests, t);
  if (r.inRest) return { out: 0.12, inn: base.inn };
  if (r.next) return { out: Math.max(0.15, Math.min(0.7, r.until + 0.08)), inn: base.inn };
  return base;
}

// the incoming voice: it enters at once when the jump lands in a rest or just before a phrase (nothing to fade), else over the usual time
export function voiceEntry(rests: Rest[] | null, t: number, base = 0.15): number {
  if (!rests || rests.length === 0) return base;
  const r = restAt(rests, t, 0.3);
  return r.inRest || r.next ? 0.05 : base;
}

export interface StemProfile {
  coverage: number; // 0..1, the share of the song where the stem is playing (over -20 dB of its loud level)
  loudDb: number; // mean level of the playing parts, dBFS
  onsetRate: number; // attacks per second
  steadiness: number; // 0..1, how even its level is while it plays (1 = a held pad, 0 = hits)
  tags: string[];
}

export function profileOf(name: string, x: Float32Array, sr: number): StemProfile {
  const { env, ref } = levels(x, sr);
  if (!(ref > 1e-5) || env.length === 0) return { coverage: 0, loudDb: -120, onsetRate: 0, steadiness: 0, tags: ["absente"] };
  const on = env.filter((v) => v > ref * 0.1);
  const coverage = on.length / env.length;
  const mean = on.reduce((a, b) => a + b, 0) / Math.max(1, on.length);
  const cv = Math.sqrt(on.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, on.length)) / (mean || 1);
  const steadiness = Math.max(0, Math.min(1, 1 - cv / 1.5));
  const onsetRate = onsetsOf(x, sr).length / (x.length / sr);
  const tags: string[] = [];
  if (coverage < 0.15) tags.push("rare");
  else if (coverage > 0.85) tags.push("toujours là");
  if (name === "drums") tags.push(onsetRate > 5 ? "dense" : onsetRate > 2.5 ? "régulière" : "aérée");
  else if (name === "bass") tags.push(onsetRate < 1.2 ? "notes tenues" : onsetRate > 3.5 ? "nerveuse" : "rythmée");
  else if (name === "vocals") tags.push(coverage > 0.6 ? "chantée presque partout" : coverage > 0.3 ? "par phrases" : "parcimonieuse");
  else tags.push(steadiness > 0.55 && onsetRate < 1.5 ? "nappes" : onsetRate > 3 ? "attaques" : "mélangée");
  return { coverage, loudDb: 20 * Math.log10(mean + 1e-9), onsetRate, steadiness, tags };
}

// how loud a stem is in each bar, in dB under its loud level (for a strip of the song): null-free, -60 at the floor
export function barStrip(x: Float32Array, sr: number, bpm: number, offset: number): number[] {
  if (!(bpm > 0)) return [];
  const { env, ref } = levels(x, sr);
  if (!(ref > 1e-5)) return [];
  const per = Math.round((240 / bpm) / FRAME);
  const out: number[] = [];
  for (let b = Math.floor(offset / FRAME / per); (b + 1) * per + offset / FRAME <= env.length; b++) {
    const a = Math.max(0, Math.round(offset / FRAME) + b * per);
    let s = 0, c = 0;
    for (let f = a; f < a + per && f < env.length; f++) { s += env[f] * env[f]; c++; }
    out.push(Math.max(-60, Math.round(20 * Math.log10(Math.sqrt(s / Math.max(1, c)) / ref + 1e-6))));
  }
  return out;
}
