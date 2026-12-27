// AVA Music Studio: instant DSP mastering, loudness meter, fades, stereo width, section markers & bar-range helper.
import type { Stereo } from "./studioSong";

export type StudioMarker = { id: string; at: number; label: string };
export type MasterPreset = "club" | "warm" | "bright" | "glue";

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const dbToLin = (db: number): number => Math.pow(10, db / 20);
const linToDb = (lin: number): number => (lin <= 1e-5 ? -96 : 20 * Math.log10(lin));

const softClip = (x: number): number => {
  const a = 0.96;
  if (x >= a) return 1 - (1 - a) * Math.exp(-(x - a) / (1 - a));
  if (x <= -a) return -1 + (1 - a) * Math.exp((x + a) / (1 - a));
  return x;
};

const tanhSat = (x: number, drive: number): number => Math.tanh(x * drive) / Math.tanh(drive);

function lowPass1(ch: Float32Array, rate: number, cutoffHz: number): Float32Array {
  const out = new Float32Array(ch.length);
  if (!ch.length) return out;
  const dt = 1 / rate;
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < ch.length; i++) {
    y += alpha * (ch[i] - y);
    out[i] = y;
  }
  return out;
}

function highPass1(ch: Float32Array, rate: number, cutoffHz: number): Float32Array {
  const out = new Float32Array(ch.length);
  if (!ch.length) return out;
  const dt = 1 / rate;
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const alpha = rc / (rc + dt);
  let y = 0;
  let prev = 0;
  for (let i = 0; i < ch.length; i++) {
    const x = ch[i];
    y = alpha * (y + x - prev);
    out[i] = y;
    prev = x;
  }
  return out;
}

export function normalizeStereo(s: Stereo, ceilingDb = -1): Stereo {
  const [l, r] = s;
  const n = Math.min(l.length, r.length);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(l[i]);
    const b = Math.abs(r[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  if (peak < 1e-6) return [new Float32Array(l), new Float32Array(r)];
  const gain = dbToLin(ceilingDb) / peak;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    outL[i] = clamp(l[i] * gain, -1, 1);
    outR[i] = clamp(r[i] * gain, -1, 1);
  }
  return [outL, outR];
}

export function applyFade(s: Stereo, rate: number, fadeInSec: number, fadeOutSec: number): Stereo {
  const [l, r] = s;
  const n = Math.min(l.length, r.length);
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  const inN = Math.min(Math.max(0, Math.floor(fadeInSec * rate)), n);
  const outN = Math.min(Math.max(0, Math.floor(fadeOutSec * rate)), n);
  const outStart = n - outN;

  for (let i = 0; i < n; i++) {
    let g = 1;
    if (inN > 0 && i < inN) g *= Math.sin((i / inN) * (Math.PI / 2));
    if (outN > 0 && i >= outStart) {
      const rem = (n - 1 - i) / Math.max(1, outN - 1);
      g *= Math.sin(rem * (Math.PI / 2));
    }
    outL[i] = clamp(l[i] * g, -1, 1);
    outR[i] = clamp(r[i] * g, -1, 1);
  }
  return [outL, outR];
}

export function applyStereoWidth(s: Stereo, width: number, rate: number): Stereo {
  const [l, r] = s;
  const n = Math.min(l.length, r.length);
  const w = clamp(width, 0, 2);
  const mid = new Float32Array(n);
  const side = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    mid[i] = (l[i] + r[i]) * 0.5;
    side[i] = (l[i] - r[i]) * 0.5;
  }
  // Keep sub-bass (<140 Hz) tight & centered while widening mids/highs
  const sideLow = lowPass1(side, rate, 140);
  const lowScale = w <= 1 ? w : 0.35;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const sideHigh = side[i] - sideLow[i];
    const sTotal = sideLow[i] * lowScale + sideHigh * w;
    outL[i] = clamp(softClip(mid[i] + sTotal), -1, 1);
    outR[i] = clamp(softClip(mid[i] - sTotal), -1, 1);
  }
  return [outL, outR];
}

export function applyClubMaster(s: Stereo, rate: number, preset: MasterPreset): Stereo {
  const [l, r] = s;
  const n = Math.min(l.length, r.length);
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);

  if (preset === "club") {
    const subL = lowPass1(l, rate, 120);
    const subR = lowPass1(r, rate, 120);
    const airL = highPass1(l, rate, 6000);
    const airR = highPass1(r, rate, 6000);
    const subAdd = dbToLin(2.5) - 1;
    const airAdd = dbToLin(1.5) - 1;
    for (let i = 0; i < n; i++) {
      outL[i] = clamp(tanhSat(l[i] + subL[i] * subAdd + airL[i] * airAdd, 1.2), -1, 1);
      outR[i] = clamp(tanhSat(r[i] + subR[i] * subAdd + airR[i] * airAdd, 1.2), -1, 1);
    }
    return normalizeStereo([outL, outR], -0.8);
  }

  if (preset === "warm") {
    const lowL = lowPass1(l, rate, 250);
    const lowR = lowPass1(r, rate, 250);
    const hiL = highPass1(l, rate, 4500);
    const hiR = highPass1(r, rate, 4500);
    const lowAdd = dbToLin(2) - 1;
    const hiCut = dbToLin(-1.5) - 1;
    for (let i = 0; i < n; i++) {
      outL[i] = clamp(tanhSat(l[i] + lowL[i] * lowAdd + hiL[i] * hiCut, 1.35), -1, 1);
      outR[i] = clamp(tanhSat(r[i] + lowR[i] * lowAdd + hiR[i] * hiCut, 1.35), -1, 1);
    }
    return normalizeStereo([outL, outR], -1);
  }

  if (preset === "bright") {
    const presL = highPass1(l, rate, 3500);
    const presR = highPass1(r, rate, 3500);
    const presAdd = dbToLin(2.5) - 1;
    for (let i = 0; i < n; i++) {
      outL[i] = clamp(softClip(l[i] + presL[i] * presAdd), -1, 1);
      outR[i] = clamp(softClip(r[i] + presR[i] * presAdd), -1, 1);
    }
    return normalizeStereo([outL, outR], -1);
  }

  // "glue": gentle RMS bus compressor (2.5:1 ratio, 10ms attack, 120ms release)
  const atk = Math.exp(-1 / Math.max(1, 0.01 * rate));
  const rel = Math.exp(-1 / Math.max(1, 0.12 * rate));
  const thresh = dbToLin(-14);
  const slope = 1 - 1 / 2.5;
  let env = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.max(Math.abs(l[i]), Math.abs(r[i]));
    env = x > env ? atk * env + (1 - atk) * x : rel * env + (1 - rel) * x;
    const gain = env > thresh ? Math.pow(thresh / env, slope) : 1;
    outL[i] = clamp(softClip(l[i] * gain * 1.25), -1, 1);
    outR[i] = clamp(softClip(r[i] * gain * 1.25), -1, 1);
  }
  return normalizeStereo([outL, outR], -0.8);
}

export function measureLoudness(s: Stereo): { peakDb: number; rmsDb: number; crestDb: number } {
  const [l, r] = s;
  const n = Math.min(l.length, r.length);
  if (!n) return { peakDb: -96, rmsDb: -96, crestDb: 0 };
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const a = l[i];
    const b = r[i];
    const m = Math.max(Math.abs(a), Math.abs(b));
    if (m > peak) peak = m;
    sumSq += (a * a + b * b) * 0.5;
  }
  const peakDb = Number(linToDb(peak).toFixed(1));
  const rmsDb = Number(linToDb(Math.sqrt(sumSq / n)).toFixed(1));
  return { peakDb, rmsDb, crestDb: Number(Math.max(0, peakDb - rmsDb).toFixed(1)) };
}

const MARKERS_KEY = "djsynth.avastudio.markers.v1";

export function loadMarkers(songId: string): StudioMarker[] {
  if (typeof window === "undefined" || !songId) return [];
  try {
    const all = JSON.parse(localStorage.getItem(MARKERS_KEY) ?? "{}") as Record<string, StudioMarker[]>;
    const list = all[songId];
    return Array.isArray(list) ? [...list].sort((a, b) => a.at - b.at) : [];
  } catch {
    return [];
  }
}

export function saveMarkers(songId: string, markers: StudioMarker[]): void {
  if (typeof window === "undefined" || !songId) return;
  try {
    const all = JSON.parse(localStorage.getItem(MARKERS_KEY) ?? "{}") as Record<string, StudioMarker[]>;
    const sorted = [...markers].sort((a, b) => a.at - b.at);
    if (sorted.length) all[songId] = sorted;
    else delete all[songId];
    localStorage.setItem(MARKERS_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

export function barRange(head: number, bars: number, beatSec: number, phase: number, total: number): { a: number; b: number } {
  const bar = Math.max(0.5, 4 * beatSec);
  const start = Math.max(0, phase + Math.floor((head - phase) / bar + 0.125) * bar);
  const a = Math.min(Math.max(0, total - 0.5), start);
  const b = Math.min(total, a + Math.max(1, bars) * bar);
  return { a, b };
}

export function selfTest(): void {
  const is = (ok: boolean, msg: string) => {
    if (!ok) throw new Error(`studioMaster ${msg}`);
  };
  const rate = 8000;
  const n = rate * 2;
  const sine = (hz: number, amp = 0.4) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
  const src: Stereo = [sine(220, 0.3), sine(220, 0.3)];

  const norm = normalizeStereo(src, -1);
  const mNorm = measureLoudness(norm);
  is(Math.abs(mNorm.peakDb - -1) < 0.15, `norm peak ${mNorm.peakDb}`);

  const faded = applyFade([new Float32Array(n).fill(0.5), new Float32Array(n).fill(0.5)], rate, 0.5, 0.5);
  is(faded[0][0] < 0.01 && faded[0][n - 1] < 0.01 && Math.abs(faded[0][n >> 1] - 0.5) < 0.01, "fade curve");

  const stereoSrc: Stereo = [sine(2000, 0.4), sine(2000, -0.4)];
  const mono = applyStereoWidth(stereoSrc, 0, rate);
  is(Math.abs(mono[0][100] - mono[1][100]) < 1e-6, "mono width 0");
  const wide = applyStereoWidth([sine(2000, 0.3), sine(2000, 0.1)], 1.6, rate);
  is(Math.abs(wide[0][501] - wide[1][501]) > 0.25, "wide width 1.6");

  for (const p of ["club", "warm", "bright", "glue"] as const) {
    const out = applyClubMaster([sine(80, 0.4), sine(80, 0.4)], rate, p);
    const loud = measureLoudness(out);
    is(Number.isFinite(loud.peakDb) && loud.peakDb <= 0.1 && loud.peakDb > -3, `master ${p} ${loud.peakDb}`);
  }

  const r = barRange(4.1, 4, 0.5, 0, 30);
  is(Math.abs(r.a - 4) < 0.01 && Math.abs(r.b - 12) < 0.01, `barRange ${r.a}-${r.b}`);
}
