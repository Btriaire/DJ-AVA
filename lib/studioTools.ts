// Pure Logic Pro-style region DSP tools: split, Flex Pitch (tempo-locked), Flex Time (pitch-locked), peak normalize, Euclidean rhythms.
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

export function pitchShiftStereo(st: Stereo, semitones: number, rate: number): Stereo {
  if (semitones === 0) return [st[0].slice(), st[1].slice()];
  const len = st[0].length;
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  const wSum = new Float32Array(len);
  const grain = Math.max(128, Math.min(len, Math.round(0.044 * rate)));
  const hop = Math.max(32, grain >> 2);
  const ratio = Math.pow(2, Math.max(-12, Math.min(12, semitones)) / 12);

  const hann = new Float32Array(grain);
  for (let i = 0; i < grain; i++) hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grain - 1)));

  for (let pos = 0; pos < len; pos += hop) {
    for (let i = 0; i < grain; i++) {
      const outIdx = pos + i;
      if (outIdx >= len) break;
      const src = pos + (i - grain * 0.5) * ratio + grain * 0.5;
      const clamped = Math.max(0, Math.min(len - 1.0001, src));
      const i0 = Math.floor(clamped);
      const i1 = Math.min(len - 1, i0 + 1);
      const a = clamped - i0;
      const w = hann[i];
      outL[outIdx] += (st[0][i0] * (1 - a) + st[0][i1] * a) * w;
      outR[outIdx] += (st[1][i0] * (1 - a) + st[1][i1] * a) * w;
      wSum[outIdx] += w;
    }
  }

  let peak = 0;
  for (let i = 0; i < len; i++) {
    if (wSum[i] > 1e-6) {
      outL[i] /= wSum[i];
      outR[i] /= wSum[i];
    }
    peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
  }
  if (peak > 0.98) {
    const sc = 0.98 / peak;
    for (let i = 0; i < len; i++) {
      outL[i] *= sc;
      outR[i] *= sc;
    }
  }
  return [outL, outR];
}

export function timeStretchStereo(st: Stereo, speed: number, rate: number): Stereo {
  const sp = Math.max(0.5, Math.min(2.0, speed));
  if (Math.abs(sp - 1) < 0.005) return [st[0].slice(), st[1].slice()];
  const inLen = st[0].length;
  const outLen = Math.max(64, Math.round(inLen / sp));
  const outL = new Float32Array(outLen);
  const outR = new Float32Array(outLen);
  const wSum = new Float32Array(outLen);
  const grain = Math.max(128, Math.min(inLen, Math.round(0.044 * rate)));
  const hop = Math.max(32, grain >> 2);

  const hann = new Float32Array(grain);
  for (let i = 0; i < grain; i++) hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grain - 1)));

  for (let pos = 0; pos < outLen; pos += hop) {
    const inPos = Math.min(inLen - 1, Math.floor(pos * sp));
    for (let i = 0; i < grain; i++) {
      const outIdx = pos + i;
      const srcIdx = inPos + i;
      if (outIdx >= outLen || srcIdx >= inLen) break;
      const w = hann[i];
      outL[outIdx] += st[0][srcIdx] * w;
      outR[outIdx] += st[1][srcIdx] * w;
      wSum[outIdx] += w;
    }
  }

  for (let i = 0; i < outLen; i++) {
    if (wSum[i] > 1e-6) {
      outL[i] /= wSum[i];
      outR[i] /= wSum[i];
    }
  }
  const fade = Math.min(Math.round(0.004 * rate), outLen >> 2);
  for (let i = 0; i < fade; i++) {
    const g = i / Math.max(1, fade);
    outL[i] *= g;
    outR[i] *= g;
    outL[outLen - 1 - i] *= g;
    outR[outLen - 1 - i] *= g;
  }
  return [outL, outR];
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

  const pitched = pitchShiftStereo([L, R], 5, rate);
  let pPeak = 0;
  for (let i = 0; i < pitched[0].length; i++) {
    assert(Number.isFinite(pitched[0][i]), "pitch finite");
    pPeak = Math.max(pPeak, Math.abs(pitched[0][i]));
  }
  assert(pitched[0].length === n && pPeak > 0.1 && pPeak <= 0.99, `pitch peak=${pPeak}`);

  const fast = timeStretchStereo([L, R], 2, rate);
  const slow = timeStretchStereo([L, R], 0.5, rate);
  assert(Math.abs(fast[0].length - n / 2) <= 2 && Math.abs(slow[0].length - n * 2) <= 2, "timeStretch lengths");

  const norm = normalizeTrackPeak([L, R], -1);
  let nPeak = 0;
  for (let i = 0; i < n; i++) nPeak = Math.max(nPeak, Math.abs(norm[0][i]));
  assert(Math.abs(nPeak - Math.pow(10, -1 / 20)) < 0.01, `normalize peak=${nPeak}`);

  const e4 = euclideanSteps(4, 16);
  assert(e4.filter(Boolean).length === 4 && e4[0] && e4[4] && e4[8] && e4[12], "euclidean 4/16");
  assert(euclideanSteps(5, 16).filter(Boolean).length === 5, "euclidean 5/16");
  assert(euclideanSteps(0, 16).filter(Boolean).length === 0, "euclidean 0/16");
}
