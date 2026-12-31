import { fft } from "./fft";

export const BANDS = 24;
export const HOP = 0.1;

export interface Grid {
  n: number;
  p: Float32Array;
}

const EPS = 1e-12;
const LN10 = Math.log(10);
const TWO_PI = Math.PI * 2;
const BAND_EDGE = Math.pow(2, 1 / 6);

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function toDb(x: number): number {
  return (10 * Math.log(x + EPS)) / LN10;
}

function log2(x: number): number {
  return Math.log(x) / Math.LN2;
}

function nearestPow2(x: number): number {
  const e = Math.round(log2(x));
  return Math.pow(2, e);
}

interface BandRange {
  start: number;
  end: number;
}

function bandRanges(rate: number, N: number): BandRange[] {
  const out: BandRange[] = [];
  const half = Math.floor(N / 2);
  const maxBin = half - 1;
  const binHz = rate / N;
  const nyq = rate / 2;

  for (let b = 0; b < BANDS; b++) {
    const centre = 50 * Math.pow(2, b / 3);
    const low = centre / BAND_EDGE;
    const high = centre * BAND_EDGE;

    if (low >= nyq || maxBin < 1) {
      out.push({ start: 1, end: 0 });
      continue;
    }

    let start = Math.ceil((low * N) / rate);
    let end = Math.ceil((high * N) / rate) - 1;
    start = Math.max(1, start);
    end = Math.min(maxBin, end);

    const width = high - low;
    if (width < binHz || end < start) {
      const k = Math.round((centre * N) / rate);
      if (k >= 1 && k <= maxBin) {
        out.push({ start: k, end: k });
      } else {
        out.push({ start: 1, end: 0 });
      }
    } else {
      out.push({ start, end });
    }
  }
  return out;
}

export function gridOf(l: Float32Array, r: Float32Array, rate: number): Grid {
  const N = nearestPow2(rate * 0.09);
  const n = Math.max(1, Math.ceil(l.length / (HOP * rate)));
  const p = new Float32Array(n * BANDS);

  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const win = new Float64Array(N);

  if (N > 1) {
    for (let i = 0; i < N; i++) {
      win[i] = 0.5 * (1 - Math.cos((TWO_PI * i) / (N - 1)));
    }
  } else {
    win[0] = 1;
  }

  const ranges = bandRanges(rate, N);
  const half = Math.floor(N / 2);
  const binPow = new Float64Array(half);
  const step = HOP * rate;
  const scale = 0.5 / (N * N);

  for (let t = 0; t < n; t++) {
    const start = Math.round(t * step);

    for (let i = 0; i < N; i++) {
      const idx = start + i;
      const w = win[i];
      re[i] = idx < l.length ? l[idx] * w : 0;
      im[i] = idx < r.length ? r[idx] * w : 0;
    }

    fft(re, im);

    for (let k = 1; k < half; k++) {
      const rk = re[k];
      const ik = im[k];
      const rnk = re[N - k];
      const ink = im[N - k];
      binPow[k] = (rk * rk + ik * ik + rnk * rnk + ink * ink) * scale;
    }

    const off = t * BANDS;
    for (let b = 0; b < BANDS; b++) {
      const rg = ranges[b];
      let sum = 0;
      if (rg.end >= rg.start) {
        for (let k = rg.start; k <= rg.end; k++) {
          sum += binPow[k];
        }
      }
      p[off + b] = sum;
    }
  }

  return { n, p };
}

export function addGrid(a: Grid, b: Grid): Grid {
  const n = Math.max(a.n, b.n);
  const p = new Float32Array(n * BANDS);

  for (let t = 0; t < n; t++) {
    const off = t * BANDS;
    for (let j = 0; j < BANDS; j++) {
      let v = 0;
      if (t < a.n) v += a.p[off + j];
      if (t < b.n) v += b.p[off + j];
      p[off + j] = v;
    }
  }

  return { n, p };
}

function bandMeans(g: Grid): Float64Array {
  const m = new Float64Array(BANDS);
  if (g.n <= 0) return m;

  for (let t = 0; t < g.n; t++) {
    const off = t * BANDS;
    for (let b = 0; b < BANDS; b++) {
      m[b] += g.p[off + b];
    }
  }

  const inv = 1 / g.n;
  for (let b = 0; b < BANDS; b++) {
    m[b] *= inv;
  }
  return m;
}

export function colourOf(stem: Grid, played: Grid): Float32Array {
  const stemMean = bandMeans(stem);
  const playedMean = bandMeans(played);

  let stemSum = 0;
  let playedSum = 0;
  for (let b = 0; b < BANDS; b++) {
    stemSum += stemMean[b];
    playedSum += playedMean[b];
  }

  const out = new Float32Array(BANDS);
  if (stemSum < 1e-9 || playedSum < 1e-9) return out;

  const stemDb = new Float64Array(BANDS);
  const playedDb = new Float64Array(BANDS);
  let topStem = -Infinity;
  let topPlayed = -Infinity;

  for (let b = 0; b < BANDS; b++) {
    stemDb[b] = toDb(stemMean[b]);
    playedDb[b] = toDb(playedMean[b]);
    if (stemDb[b] > topStem) topStem = stemDb[b];
    if (playedDb[b] > topPlayed) topPlayed = playedDb[b];
  }

  const whole = toDb(stemSum) - toDb(playedSum);

  for (let b = 0; b < BANDS; b++) {
    let num = 0;
    let den = 0;

    for (let k = -2; k <= 2; k++) {
      const j = b + k;
      if (j < 0 || j >= BANDS) continue;
      const w = Math.exp(-(k * k) / 2);
      const sv = Math.max(stemDb[j], topStem - 45);
      const pv = Math.max(playedDb[j], topPlayed - 45);
      num += w * (sv - pv);
      den += w;
    }

    out[b] = clamp(num / den, whole - 24, whole + 18);
  }

  return out;
}

export function rideOf(stem: Grid, played: Grid, colour: Float32Array): Float32Array {
  const np = played.n;
  if (np <= 0) return new Float32Array(0);

  const ns = stem.n;
  const gains = new Float64Array(BANDS);
  for (let b = 0; b < BANDS; b++) {
    gains[b] = Math.pow(10, colour[b] / 10);
  }

  const rawPlayed = new Float64Array(np);
  for (let t = 0; t < np; t++) {
    const off = t * BANDS;
    let sum = 0;
    for (let b = 0; b < BANDS; b++) {
      sum += played.p[off + b] * gains[b];
    }
    rawPlayed[t] = sum;
  }

  const rawStem = new Float64Array(ns);
  for (let t = 0; t < ns; t++) {
    const off = t * BANDS;
    let sum = 0;
    for (let b = 0; b < BANDS; b++) {
      sum += stem.p[off + b];
    }
    rawStem[t] = sum;
  }

  const smoothPlayed = new Float64Array(np);
  const smoothStem = new Float64Array(np);

  for (let t = 0; t < np; t++) {
    const p0 = t - 1 >= 0 ? rawPlayed[t - 1] : 0;
    const p1 = rawPlayed[t];
    const p2 = t + 1 < np ? rawPlayed[t + 1] : 0;
    smoothPlayed[t] = (p0 + p1 + p2) / 3;

    const s0 = t - 1 >= 0 && t - 1 < ns ? rawStem[t - 1] : 0;
    const s1 = t < ns ? rawStem[t] : 0;
    const s2 = t + 1 < ns ? rawStem[t + 1] : 0;
    smoothStem[t] = (s0 + s1 + s2) / 3;
  }

  let maxPlayed = 0;
  for (let t = 0; t < np; t++) {
    if (smoothPlayed[t] > maxPlayed) maxPlayed = smoothPlayed[t];
  }

  const out = new Float32Array(np);
  if (maxPlayed <= 0) return out;

  const threshold = maxPlayed * Math.pow(10, -45 / 10);
  let lastAudible = 0;

  for (let t = 0; t < np; t++) {
    if (smoothPlayed[t] < threshold) {
      out[t] = lastAudible;
    } else {
      const v = clamp(toDb(smoothStem[t]) - toDb(smoothPlayed[t]), -18, 9);
      out[t] = v;
      lastAudible = v;
    }
  }

  return out;
}

export function gainAt(ride: Float32Array, sec: number): number {
  if (ride.length === 0) return 1;

  const pos = (sec - 0.045) / HOP;
  const last = ride.length - 1;

  if (pos <= 0) return Math.pow(10, ride[0] / 20);
  if (pos >= last) return Math.pow(10, ride[last] / 20);

  const i = Math.floor(pos);
  const f = pos - i;
  const db = ride[i] * (1 - f) + ride[i + 1] * f;
  return Math.pow(10, db / 20);
}

export function firOf(colour: Float32Array, rate: number, n = 2048): Float32Array {
  const M = 4 * n;
  const half = M / 2;
  const re = new Float64Array(M);
  const im = new Float64Array(M);
  const toLn = LN10 / 20;

  for (let k = 0; k <= half; k++) {
    let dbVal: number;

    if (k === 0) {
      dbVal = colour[0];
    } else {
      const f = (k * rate) / M;
      const x = 3 * log2(f / 50);

      if (x <= 0) {
        dbVal = colour[0];
      } else if (x >= BANDS - 1) {
        dbVal = colour[BANDS - 1];
      } else {
        const b = Math.floor(x);
        const frac = x - b;
        dbVal = colour[b] * (1 - frac) + colour[b + 1] * frac;
      }
    }

    const lnMag = dbVal * toLn;
    re[k] = lnMag;
    if (k > 0 && k < half) {
      re[M - k] = lnMag;
    }
  }

  fft(re, im);

  for (let i = 0; i < M; i++) {
    re[i] /= M;
    im[i] = 0;
  }

  for (let k = 1; k < half; k++) {
    re[k] *= 2;
  }
  for (let k = half + 1; k < M; k++) {
    re[k] = 0;
  }

  fft(re, im);

  for (let k = 0; k < M; k++) {
    const mag = Math.exp(re[k]);
    const ph = im[k];
    re[k] = mag * Math.cos(ph);
    im[k] = mag * Math.sin(ph);
  }

  for (let k = 0; k < M; k++) {
    im[k] = -im[k];
  }

  fft(re, im);

  for (let k = 0; k < M; k++) {
    re[k] /= M;
    im[k] = -im[k] / M;
  }

  const out = new Float32Array(n);
  const fadeLen = Math.floor(n / 4);
  const fadeStart = n - fadeLen;

  for (let i = 0; i < n; i++) {
    let v = re[i];
    if (fadeLen > 0 && i >= fadeStart) {
      const u = fadeLen > 1 ? (i - fadeStart) / (fadeLen - 1) : 1;
      const g = 0.5 * (1 + Math.cos(Math.PI * u));
      v *= g;
    }
    out[i] = v;
  }

  return out;
}

function makeSine(rate: number, seconds: number, freq: number, amp = 1): Float32Array {
  const len = Math.round(rate * seconds);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = amp * Math.sin((TWO_PI * freq * i) / rate);
  }
  return out;
}

function argMax(a: Float64Array): number {
  let best = 0;
  for (let i = 1; i < a.length; i++) {
    if (a[i] > a[best]) best = i;
  }
  return best;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function selfTest(): void {
  const sine44 = makeSine(44100, 2, 400, 1);
  const sine24 = makeSine(24000, 2, 400, 1);
  const grid44 = gridOf(sine44, sine44, 44100);
  const grid24 = gridOf(sine24, sine24, 24000);
  const mean44 = bandMeans(grid44);
  const mean24 = bandMeans(grid24);
  const b44 = argMax(mean44);
  const b24 = argMax(mean24);

  if (b44 !== 9 || b24 !== 9) {
    throw new Error(
      "selfTest gridOf: loudest band should be 9, got " + b44 + " and " + b24,
    );
  }

  const rateDiff = Math.abs(toDb(mean44[9]) - toDb(mean24[9]));
  if (rateDiff > 1) {
    throw new Error(
      "selfTest gridOf: band 9 differs by " + rateDiff.toFixed(2) + " dB between rates",
    );
  }

  const colour = new Float32Array(BANDS);
  for (let b = 0; b < BANDS; b++) {
    colour[b] = b < 12 ? 6 : -6;
  }

  const imp = firOf(colour, 44100);
  const fftLen = 4096;
  const re = new Float64Array(fftLen);
  const im = new Float64Array(fftLen);
  for (let i = 0; i < imp.length && i < fftLen; i++) {
    re[i] = imp[i];
  }
  fft(re, im);

  const magDbAt = (freq: number): number => {
    const k = Math.round((freq * fftLen) / 44100);
    const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    return (20 * Math.log(mag + EPS)) / LN10;
  };

  const low = magDbAt(200);
  const high = magDbAt(4000);
  if (Math.abs(low - 6) > 1) {
    throw new Error("selfTest firOf: 200 Hz gain is " + low.toFixed(2) + " dB");
  }
  if (Math.abs(high + 6) > 1) {
    throw new Error("selfTest firOf: 4000 Hz gain is " + high.toFixed(2) + " dB");
  }

  let totalEnergy = 0;
  let earlyEnergy = 0;
  for (let i = 0; i < imp.length; i++) {
    const e = imp[i] * imp[i];
    totalEnergy += e;
    if (i < 256) earlyEnergy += e;
  }

  if (!(totalEnergy > 0) || earlyEnergy / totalEnergy <= 0.9) {
    const ratio = totalEnergy > 0 ? earlyEnergy / totalEnergy : 0;
    throw new Error(
      "selfTest firOf: first 256 samples hold only " + (100 * ratio).toFixed(1) + "% energy",
    );
  }

  const noiseRate = 16000;
  const noiseLen = noiseRate * 4;
  const rnd = mulberry32(0x12345678);
  const noise = new Float32Array(noiseLen);
  for (let i = 0; i < noiseLen; i++) {
    noise[i] = rnd() * 2 - 1;
  }

  const played = new Float32Array(noiseLen);
  let y = 0;
  for (let i = 0; i < noiseLen; i++) {
    y = 0.5 * noise[i] + 0.5 * y;
    played[i] = 0.5 * y;
  }

  const stemGrid = gridOf(noise, noise, noiseRate);
  const playedGrid = gridOf(played, played, noiseRate);
  const correction = colourOf(stemGrid, playedGrid);
  const stemMeans = bandMeans(stemGrid);
  const playedMeans = bandMeans(playedGrid);

  for (let b = 3; b <= 21; b++) {
    const corrected = playedMeans[b] * Math.pow(10, correction[b] / 10);
    const diff = toDb(corrected) - toDb(stemMeans[b]);
    if (Math.abs(diff) > 3) {
      throw new Error(
        "selfTest colourOf: band " + b + " off by " + diff.toFixed(2) + " dB",
      );
    }
  }

  const rideRate = 16000;
  const constantPlayed = makeSine(rideRate, 2, 400, 0.5);
  const shapedStem = new Float32Array(constantPlayed.length);
  const halfLen = rideRate;
  for (let i = 0; i < shapedStem.length; i++) {
    shapedStem[i] = i < halfLen ? constantPlayed[i] : constantPlayed[i] * 0.25;
  }

  const ridePlayedGrid = gridOf(constantPlayed, constantPlayed, rideRate);
  const rideStemGrid = gridOf(shapedStem, shapedStem, rideRate);
  const ride = rideOf(rideStemGrid, ridePlayedGrid, new Float32Array(BANDS));
  const gain = gainAt(ride, 0.5);
  const gainDb = (20 * Math.log(gain + EPS)) / LN10;

  if (Math.abs(gainDb) > 1) {
    throw new Error(
      "selfTest rideOf: gain at 0.5 s is " + gainDb.toFixed(2) + " dB",
    );
  }
}
