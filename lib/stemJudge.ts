import { fft } from "./fft";
import { addGrid, colourOf, gridOf, rideOf, type Grid } from "./stemMatch";
export interface Heard { grid: Grid; notes: Float32Array; n: number }
const db = (p: number): number => 10 * Math.log10(p > 1e-30 ? p : 1e-30); // power to dB
export function hear(l: Float32Array, r: Float32Array, rate: number): Heard {
  const grid = gridOf(l, r, rate), len = l.length;
  const n = Math.max(1, Math.floor((len / rate - 0.19) / 0.2) + 1), win = Math.max(1, Math.round(0.19 * rate));
  let N = 1; while (N < 2 * win) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N), w = new Float64Array(win), notes = new Float32Array(n * 12);
  for (let i = 0; i < win; i++) w[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / Math.max(1, win - 1)));
  for (let t = 0; t < n; t++) {
    re.fill(0); im.fill(0); const s = Math.round(t * 0.2 * rate);
    for (let i = 0; i < win && s + i < len; i++) re[i] = ((l[s + i] + r[s + i]) * 0.5) * w[i];
    fft(re, im);
    for (let m = 36; m <= 87; m++) {
      const f = 440 * Math.pow(2, (m - 69) / 12); if (f > rate / 2) continue;
      const lo = f * Math.pow(2, -0.4 / 12), hi = f * Math.pow(2, 0.4 / 12);
      let b0 = Math.max(1, Math.ceil(lo * N / rate)), b1 = Math.min(N / 2, Math.floor(hi * N / rate));
      if (b0 > b1) b0 = b1 = Math.max(1, Math.min(N / 2, Math.round(f * N / rate)));
      let mag = 0; for (let b = b0; b <= b1; b++) { const v = Math.hypot(re[b], im[b]); if (v > mag) mag = v; }
      notes[t * 12 + (m % 12)] += mag;
    }
  }
  return { grid, notes, n };
}
export function plus(a: Heard, b: Heard): Heard {
  const n = Math.max(a.n, b.n), notes = new Float32Array(n * 12);
  for (let i = 0; i < a.notes.length; i++) notes[i] += a.notes[i];
  for (let i = 0; i < b.notes.length; i++) notes[i] += b.notes[i];
  return { grid: addGrid(a.grid, b.grid), notes, n };
}
export function harmony(stem: Heard, played: Heard): number {
  let top = 0; for (let t = 0; t < stem.n; t++) { let s = 0; for (let b = 0; b < 12; b++) s += stem.notes[t * 12 + b]; if (s > top) top = s; }
  if (top <= 0) return 0;
  let sum = 0, cnt = 0;
  for (let t = 0; t < stem.n; t++) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let b = 0; b < 12; b++) sx += stem.notes[t * 12 + b];
    if (sx < top * 0.1) continue;
    cnt++;
    for (let b = 0; b < 12; b++) { const x = stem.notes[t * 12 + b], y = t < played.n ? played.notes[t * 12 + b] : 0; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    if (sy <= 0) continue;
    const den = Math.sqrt((12 * sxx - sx * sx) * (12 * syy - sy * sy));
    if (den > 1e-12) sum += Math.max(-1, Math.min(1, (12 * sxy - sx * sy) / den));
  }
  return cnt === 0 ? 0 : sum / cnt;
}
export function gap(stem: Grid, played: Grid): number {
  const n = Math.min(stem.n, played.n); if (n <= 0) return 0;
  const colour = colourOf(stem, played), ride = rideOf(stem, played, colour);
  let top = -Infinity; for (let i = 0; i < stem.p.length; i++) top = Math.max(top, db(stem.p[i]));
  const floorDb = top - 50; let sum = 0;
  for (let t = 0; t < n; t++) {
    const rt = ride[t];
    for (let b = 0; b < 24; b++) {
      const ds = Math.max(floorDb, db(stem.p[t * 24 + b])), dp = Math.max(floorDb, db(played.p[t * 24 + b]) + colour[b] + rt);
      sum += Math.abs(ds - dp);
    }
  }
  return sum / (n * 24);
}
export function score(stem: Heard, played: Heard, drums: boolean): number {
  return drums ? -gap(stem.grid, played.grid) : 10 * harmony(stem, played) - gap(stem.grid, played.grid);
}
function tone(freqs: number[], sec: number, rate: number, odd = false): Float32Array { // 4 harmonics; odd uses 1 and 3
  const n = Math.round(sec * rate), out = new Float32Array(n), hs = odd ? [1, 3] : [1, 2, 3, 4];
  for (let i = 0; i < n; i++) { let v = 0; for (const f of freqs) for (const h of hs) v += Math.sin(2 * Math.PI * f * h * i / rate) / h; out[i] = v; }
  return out;
}
function cat(a: Float32Array, b: Float32Array): Float32Array { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
export function selfTest(): void { // contract checks
  const rate = 24000, A = [220, 277.18, 329.63], B = [246.94, 293.66, 369.99], h = (x: Float32Array): Heard => hear(x, x, rate);
  const a = tone(A, 1, rate), b = tone(B, 1, rate), stem = cat(a, b), hs = h(stem), hSelf = harmony(hs, hs);
  const oct = cat(tone(A.map(f => f * 2), 1, rate), tone(B.map(f => f * 2), 1, rate)), hOct = harmony(hs, h(oct));
  const sw = cat(b, a), hSw = h(sw), hSwap = harmony(hs, hSw);
  if (!(hSelf > 0.99)) throw new Error("self harmony " + hSelf);
  if (!(hOct > 0.6)) throw new Error("octave harmony " + hOct);
  if (!(hSelf - hSwap > 0.3)) throw new Error("swapped harmony " + hSwap);
  const third = stem.map(x => x / 3), gp = gap(hs.grid, h(third).grid);
  if (!(gp < 1)) throw new Error("level gap " + gp);
  const odd = cat(tone(A, 1, rate, true), tone(B, 1, rate, true)), sRight = score(hs, h(odd), false), sSw = score(hs, hSw, false);
  if (!(sRight > sSw)) throw new Error("score " + sRight + " <= " + sSw);
  const first = new Float32Array(stem.length), last = new Float32Array(stem.length); first.set(a); last.set(b, a.length);
  const hp = harmony(plus(h(first), h(last)), hs);
  if (!(hp > 0.95)) throw new Error("plus harmony " + hp);
}
