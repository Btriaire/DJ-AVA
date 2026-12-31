// Pure Logic Pro-style region DSP tools: split, peak normalize, Euclidean rhythms.
import type { Stereo } from "./studioSong";

export function splitStereo(st: Stereo, rate: number, splitSec: number): [Stereo, Stereo] | null {
  const idx = Math.round(splitSec * rate);
  const minIdx = Math.round(0.05 * rate);
  const maxIdx = st[0].length - minIdx;
  if (idx < minIdx || idx > maxIdx) return null;

  const leftL = st[0].slice(0, idx);
  const leftR = st[1].slice(0, idx);
  const rightL = st[0].slice(idx);
  const rightR = st[1].slice(idx);

  const fade = Math.max(1, Math.min(Math.round(0.004 * rate), leftL.length, rightL.length));
  for (let i = 0; i < fade; i++) {
    const t = (i + 1) / (fade + 1);
    const s = t * t * (3 - 2 * t);
    const tailPos = leftL.length - fade + i;
    leftL[tailPos] *= 1 - s;
    leftR[tailPos] *= 1 - s;
    rightL[i] *= s;
    rightR[i] *= s;
  }
  return [
    [leftL, leftR],
    [rightL, rightR],
  ];
}

export function normalizeTrackPeak(st: Stereo, targetDb = -1): Stereo {
  const len = st[0].length;
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(st[0][i]), Math.abs(st[1][i]));
  if (peak < 1e-6) return [st[0].slice(), st[1].slice()];
  const scale = Math.pow(10, targetDb / 20) / peak;
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    outL[i] = st[0][i] * scale;
    outR[i] = st[1][i] * scale;
  }
  return [outL, outR];
}

export function euclideanSteps(pulses: number, steps = 16, rotation = 0): boolean[] {
  const n = Math.max(1, Math.floor(steps));
  const k = Math.max(0, Math.min(n, Math.floor(pulses)));
  const out = new Array<boolean>(n).fill(false);
  if (k === 0) return out;
  for (let i = 0; i < n; i++) {
    if (Math.floor((i * k) / n) !== Math.floor(((i - 1) * k) / n) || i === 0) {
      out[i] = true;
    }
  }
  const rot = ((rotation % n) + n) % n;
  return out.map((_, idx) => out[(idx - rot + n) % n]);
}

export function selfTest(): void {
  const assert = (ok: boolean, m: string) => {
    if (!ok) throw new Error(`studioTools: ${m}`);
  };
  const rate = 8000;
  const n = rate * 2;
  const L = Float32Array.from({ length: n }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / rate));
  const R = L.slice();

  const split = splitStereo([L, R], rate, 0.8);
  assert(split !== null && split[0][0].length + split[1][0].length === n, "split length");
  assert(splitStereo([L, R], rate, 0.01) === null, "split edge guard");

  const norm = normalizeTrackPeak([L, R], -1);
  let nPeak = 0;
  for (let i = 0; i < n; i++) nPeak = Math.max(nPeak, Math.abs(norm[0][i]));
  assert(Math.abs(nPeak - Math.pow(10, -1 / 20)) < 0.01, `normalize peak=${nPeak}`);

  const e4 = euclideanSteps(4, 16);
  assert(e4.filter(Boolean).length === 4 && e4[0] && e4[4] && e4[8] && e4[12], "euclidean 4/16");
  assert(euclideanSteps(5, 16).filter(Boolean).length === 5, "euclidean 5/16");
  assert(euclideanSteps(0, 16).filter(Boolean).length === 0, "euclidean 0/16");
}
