// Pure stereo sample editing tools for a synthesizer: crop, cut, fade, reverse, repeat, paste, loop, detect, and self-test.

export interface Wave { l: Float32Array; r: Float32Array; rate: number; ls: number; le: number }
export interface Span { a: number; b: number }

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampSpan(s: Span, n: number): Span | null {
  const a = clamp(Math.round(s.a), 0, n);
  const b = clamp(Math.round(s.b), 0, n);
  if (b <= a) return null;
  return { a, b };
}

function cloneWave(w: Wave): Wave {
  return { l: new Float32Array(w.l), r: new Float32Array(w.r), rate: w.rate, ls: w.ls, le: w.le };
}

function fadeLen(rate: number): number {
  return Math.max(1, Math.round(0.002 * rate));
}

function fadeInAt(l: Float32Array, r: Float32Array, start: number, frames: number): void {
  const n = l.length;
  const s = clamp(Math.floor(start), 0, n);
  const e = Math.min(n, s + frames);
  const len = e - s;
  if (len <= 0) return;
  for (let i = 0; i < len; i++) {
    const g = i / len;
    const idx = s + i;
    l[idx] *= g;
    r[idx] *= g;
  }
}

function fadeOutAt(l: Float32Array, r: Float32Array, end: number, frames: number): void {
  const n = l.length;
  const e = clamp(Math.floor(end), 0, n);
  const s = Math.max(0, e - frames);
  const len = e - s;
  if (len <= 0) return;
  for (let i = 0; i < len; i++) {
    const g = (len - 1 - i) / len;
    const idx = s + i;
    l[idx] *= g;
    r[idx] *= g;
  }
}

function fixLoop(ls: number, le: number, n: number): [number, number] {
  if (le <= 0) return [0, 0];
  const a = clamp(Math.round(ls), 0, n);
  const b = clamp(Math.round(le), 0, n);
  if (b - a < 64) return [0, 0];
  return [a, b];
}

function loopAfterCrop(w: Wave, a: number, b: number): [number, number] {
  if (w.le <= 0) return [0, 0];
  if (w.ls >= a && w.le <= b) return [w.ls - a, w.le - a];
  return [0, 0];
}

function loopAfterCut(w: Wave, a: number, b: number): [number, number] {
  if (w.le <= 0) return [0, 0];
  const ls = w.ls;
  const le = w.le;
  if (ls < b && le > a) return [0, 0];
  if (ls >= b) return [ls - (b - a), le - (b - a)];
  return [ls, le];
}

function loopAfterInsert(w: Wave, at: number, ins: number): [number, number] {
  if (w.le <= 0) return [0, 0];
  let ls = w.ls;
  let le = w.le;
  if (at <= ls) {
    ls += ins;
    le += ins;
  } else if (at < le) {
    le += ins;
  }
  return [ls, le];
}

function resampleClip(clip: Wave, rate: number): { l: Float32Array; r: Float32Array } {
  const srcLen = clip.l.length;
  if (srcLen === 0) return { l: new Float32Array(0), r: new Float32Array(0) };
  if (clip.rate === rate) return { l: new Float32Array(clip.l), r: new Float32Array(clip.r) };
  const dstLen = Math.max(1, Math.round(srcLen * rate / clip.rate));
  const l = new Float32Array(dstLen);
  const r = new Float32Array(dstLen);
  const ratio = clip.rate / rate;
  for (let i = 0; i < dstLen; i++) {
    const pos = i * ratio;
    const i0 = Math.min(srcLen - 1, Math.max(0, Math.floor(pos)));
    const i1 = Math.min(srcLen - 1, i0 + 1);
    const frac = pos - Math.floor(pos);
    l[i] = clip.l[i0] * (1 - frac) + clip.l[i1] * frac;
    r[i] = clip.r[i0] * (1 - frac) + clip.r[i1] * frac;
  }
  return { l, r };
}

function same(a: Float32Array, b: Float32Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

export function crop(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  if (a === 0 && b === n) return cloneWave(w);
  const len = b - a;
  const l = w.l.slice(a, b);
  const r = w.r.slice(a, b);
  const F = fadeLen(w.rate);
  if (a > 0) fadeInAt(l, r, 0, F);
  if (b < n) fadeOutAt(l, r, len, F);
  const [ls, le] = loopAfterCrop(w, a, b);
  const [fls, fle] = fixLoop(ls, le, len);
  return { l, r, rate: w.rate, ls: fls, le: fle };
}

export function cut(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  if (a === 0 && b === n) return cloneWave(w);
  const newLen = n - (b - a);
  const l = new Float32Array(newLen);
  const r = new Float32Array(newLen);
  l.set(w.l.subarray(0, a), 0);
  l.set(w.l.subarray(b, n), a);
  r.set(w.r.subarray(0, a), 0);
  r.set(w.r.subarray(b, n), a);
  const F = fadeLen(w.rate);
  if (a > 0 && b < n) {
    fadeOutAt(l, r, a, F);
    fadeInAt(l, r, a, F);
  } else if (a === 0) {
    fadeInAt(l, r, 0, F);
  } else {
    fadeOutAt(l, r, newLen, F);
  }
  const [ls, le] = loopAfterCut(w, a, b);
  const [fls, fle] = fixLoop(ls, le, newLen);
  return { l, r, rate: w.rate, ls: fls, le: fle };
}

export function silence(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  l.fill(0, sp.a, sp.b);
  r.fill(0, sp.a, sp.b);
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function reverse(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  const len = b - a;
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  for (let i = 0; i < len; i++) {
    l[a + i] = w.l[b - 1 - i];
    r[a + i] = w.r[b - 1 - i];
  }
  const F = fadeLen(w.rate);
  if (a > 0) {
    fadeOutAt(l, r, a, F);
    fadeInAt(l, r, a, F);
  } else {
    fadeInAt(l, r, 0, F);
  }
  if (b < n) {
    fadeOutAt(l, r, b, F);
    fadeInAt(l, r, b, F);
  } else {
    fadeOutAt(l, r, n, F);
  }
  let ls = w.ls;
  let le = w.le;
  if (a === 0 && b === n) {
    if (le > 0) {
      const nls = n - le;
      const nle = n - ls;
      ls = nls;
      le = nle;
    } else {
      ls = 0;
      le = 0;
    }
  } else if (le > 0 && ls < b && le > a) {
    ls = 0;
    le = 0;
  }
  const [fls, fle] = fixLoop(ls, le, n);
  return { l, r, rate: w.rate, ls: fls, le: fle };
}

export function fade(w: Wave, s: Span, dir: "in" | "out", curve: number = 1): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  const len = b - a;
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  if (dir === "in") {
    l.fill(0, 0, a);
    r.fill(0, 0, a);
    for (let i = 0; i < len; i++) {
      const x = len > 1 ? i / (len - 1) : 1;
      const g = Math.pow(x, curve);
      l[a + i] *= g;
      r[a + i] *= g;
    }
  } else {
    for (let i = 0; i < len; i++) {
      const x = len > 1 ? 1 - i / (len - 1) : 0;
      const g = Math.pow(x, curve);
      l[a + i] *= g;
      r[a + i] *= g;
    }
    l.fill(0, b, n);
    r.fill(0, b, n);
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function gain(w: Wave, s: Span, db: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  const g = Math.pow(10, db / 20);
  for (let i = sp.a; i < sp.b; i++) {
    l[i] = clamp(l[i] * g, -1, 1);
    r[i] = clamp(r[i] * g, -1, 1);
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function normalize(w: Wave, s: Span, peak: number = 0.95): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  let max = 0;
  for (let i = sp.a; i < sp.b; i++) {
    const v = Math.max(Math.abs(w.l[i]), Math.abs(w.r[i]));
    if (v > max) max = v;
  }
  if (max <= 0) return cloneWave(w);
  const p = clamp(peak, 0, 1);
  const g = p / max;
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  for (let i = sp.a; i < sp.b; i++) {
    l[i] = clamp(w.l[i] * g, -1, 1);
    r[i] = clamp(w.r[i] * g, -1, 1);
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function copy(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return { l: new Float32Array(0), r: new Float32Array(0), rate: w.rate, ls: 0, le: 0 };
  return { l: w.l.slice(sp.a, sp.b), r: w.r.slice(sp.a, sp.b), rate: w.rate, ls: 0, le: 0 };
}

export function paste(w: Wave, at: number, clip: Wave): Wave {
  const n = w.l.length;
  const pos = clamp(Math.round(at), 0, n);
  const rc = resampleClip(clip, w.rate);
  const ins = rc.l.length;
  if (ins === 0) return cloneWave(w);
  const newLen = n + ins;
  const l = new Float32Array(newLen);
  const r = new Float32Array(newLen);
  l.set(w.l.subarray(0, pos), 0);
  l.set(rc.l, pos);
  l.set(w.l.subarray(pos, n), pos + ins);
  r.set(w.r.subarray(0, pos), 0);
  r.set(rc.r, pos);
  r.set(w.r.subarray(pos, n), pos + ins);
  const F = fadeLen(w.rate);
  if (pos > 0) {
    fadeOutAt(l, r, pos, F);
    fadeInAt(l, r, pos, F);
  } else {
    fadeInAt(l, r, 0, F);
  }
  if (pos < n) {
    fadeOutAt(l, r, pos + ins, F);
    fadeInAt(l, r, pos + ins, F);
  } else {
    fadeOutAt(l, r, newLen, F);
  }
  const [ls, le] = loopAfterInsert(w, pos, ins);
  const [fls, fle] = fixLoop(ls, le, newLen);
  return { l, r, rate: w.rate, ls: fls, le: fle };
}

export function repeat(w: Wave, s: Span, times: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const t = Math.max(1, Math.floor(times));
  if (t <= 1) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  const len = b - a;
  const ins = (t - 1) * len;
  const newLen = n + ins;
  const l = new Float32Array(newLen);
  const r = new Float32Array(newLen);
  l.set(w.l.subarray(0, b), 0);
  r.set(w.r.subarray(0, b), 0);
  for (let k = 0; k < t - 1; k++) {
    const off = b + k * len;
    l.set(w.l.subarray(a, b), off);
    r.set(w.r.subarray(a, b), off);
  }
  l.set(w.l.subarray(b, n), b + ins);
  r.set(w.r.subarray(b, n), b + ins);
  const F = fadeLen(w.rate);
  for (let k = 0; k < t; k++) {
    const pos = b + k * len;
    fadeOutAt(l, r, pos, F);
    if (pos < newLen) fadeInAt(l, r, pos, F);
  }
  const [ls, le] = loopAfterInsert(w, b, ins);
  const [fls, fle] = fixLoop(ls, le, newLen);
  return { l, r, rate: w.rate, ls: fls, le: fle };
}

export function tidy(w: Wave, floor: number = 0.02): Wave {
  const n = w.l.length;
  if (n === 0) return cloneWave(w);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(w.l[i]), Math.abs(w.r[i]));
  if (peak <= 0) return cloneWave(w);
  const th = peak * clamp(floor, 0, 1);
  let first = -1;
  let last = -1;
  for (let i = 0; i < n; i++) {
    const v = Math.max(Math.abs(w.l[i]), Math.abs(w.r[i]));
    if (v > th) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) return cloneWave(w);
  const before = Math.round(0.003 * w.rate);
  const after = Math.round(0.020 * w.rate);
  const start = Math.max(0, first - before);
  const end = Math.min(n, last + 1 + after);
  if (start === 0 && end === n) return cloneWave(w);
  return crop(w, { a: start, b: end });
}

export function drive(w: Wave, s: Span, amount: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = clamp(amount, 0, 1);
  if (a <= 0) return cloneWave(w);
  const g = 1 + 9 * a;
  const k = Math.tanh(g);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  let before = 0;
  let after = 0;
  for (let i = sp.a; i < sp.b; i++) {
    const xl = w.l[i];
    const xr = w.r[i];
    before += xl * xl + xr * xr;
    const yl = Math.tanh(xl * g) / k;
    const yr = Math.tanh(xr * g) / k;
    l[i] = yl;
    r[i] = yr;
    after += yl * yl + yr * yr;
  }
  if (after > 0 && before > 0) {
    const scale = Math.sqrt(before / after);
    for (let i = sp.a; i < sp.b; i++) {
      l[i] *= scale;
      r[i] *= scale;
    }
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function crush(w: Wave, s: Span, bits: number, hold: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const b = clamp(Math.floor(bits), 1, 24);
  const h = Math.max(1, Math.floor(hold));
  const levels = Math.pow(2, b - 1);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  for (let i = sp.a; i < sp.b; i += h) {
    const ql = clamp(Math.round(w.l[i] * levels) / levels, -1, 1);
    const qr = clamp(Math.round(w.r[i] * levels) / levels, -1, 1);
    const end = Math.min(sp.b, i + h);
    for (let j = i; j < end; j++) {
      l[j] = ql;
      r[j] = qr;
    }
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function chop(w: Wave, s: Span, step: number, open: number = 0.5): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const st = Math.max(1, Math.floor(step));
  const op = clamp(open, 0, 1);
  if (op >= 1) return cloneWave(w);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  if (op <= 0) {
    l.fill(0, sp.a, sp.b);
    r.fill(0, sp.a, sp.b);
  } else {
    const openLen = Math.max(1, Math.round(st * op));
    const F = fadeLen(w.rate);
    for (let p = sp.a; p < sp.b; p += st) {
      const q = Math.min(sp.b, p + openLen);
      const zEnd = Math.min(sp.b, p + st);
      if (q < zEnd) {
        l.fill(0, q, zEnd);
        r.fill(0, q, zEnd);
      }
      fadeInAt(l, r, p, F);
      fadeOutAt(l, r, q, F);
    }
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function stutter(w: Wave, s: Span, step: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  const len = b - a;
  const st = Math.max(1, Math.floor(step));
  const blockLen = Math.min(st, len);
  if (blockLen >= len) return cloneWave(w);
  const bl = w.l.slice(a, a + blockLen);
  const br = w.r.slice(a, a + blockLen);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  for (let i = 0; i < len; i++) {
    const src = i % blockLen;
    l[a + i] = bl[src];
    r[a + i] = br[src];
  }
  const F = fadeLen(w.rate);
  for (let pos = a + blockLen; pos < b; pos += blockLen) {
    fadeOutAt(l, r, pos, F);
    fadeInAt(l, r, pos, F);
  }
  if (b < n) {
    fadeOutAt(l, r, b, F);
    fadeInAt(l, r, b, F);
  } else {
    fadeOutAt(l, r, n, F);
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function width(w: Wave, s: Span, k: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  for (let i = sp.a; i < sp.b; i++) {
    const mid = (w.l[i] + w.r[i]) * 0.5;
    const side = (w.l[i] - w.r[i]) * 0.5 * k;
    l[i] = clamp(mid + side, -1, 1);
    r[i] = clamp(mid - side, -1, 1);
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function swap(w: Wave): Wave {
  const l = new Float32Array(w.r);
  const r = new Float32Array(w.l);
  const [ls, le] = fixLoop(w.ls, w.le, l.length);
  return { l, r, rate: w.rate, ls, le };
}

export function tapeStop(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  const len = b - a;
  if (len < 2) return cloneWave(w);
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const pos = a + (t - t * t * 0.5) * len;
    const p0 = Math.max(a, Math.min(b - 1, Math.floor(pos)));
    const p1 = Math.min(b - 1, p0 + 1);
    const frac = pos - Math.floor(pos);
    l[a + i] = w.l[p0] * (1 - frac) + w.l[p1] * frac;
    r[a + i] = w.r[p0] * (1 - frac) + w.r[p1] * frac;
  }
  const fadeFrames = Math.max(1, Math.round(len * 0.1));
  const start = b - fadeFrames;
  for (let i = start; i < b; i++) {
    const g = (b - 1 - i) / fadeFrames;
    l[i] *= g;
    r[i] *= g;
  }
  if (b < n) {
    const F = fadeLen(w.rate);
    fadeInAt(l, r, b, F);
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function tilt(w: Wave, s: Span, k: number): Wave {
  const n = w.l.length;
  const sp = clampSpan(s, n);
  if (!sp) return cloneWave(w);
  const kk = clamp(k, -1, 1);
  if (kk === 0) return cloneWave(w);
  const a = sp.a;
  const b = sp.b;
  const alpha = 1 - Math.exp(-2 * Math.PI * 800 / w.rate);
  const lowGain = 1 - 0.8 * kk;
  const highGain = 1 + kk;
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  let lowL = w.l[a];
  let lowR = w.r[a];
  let before = 0;
  let after = 0;
  for (let i = a; i < b; i++) {
    const xl = w.l[i];
    const xr = w.r[i];
    before += xl * xl + xr * xr;
    lowL += alpha * (xl - lowL);
    lowR += alpha * (xr - lowR);
    const yl = lowL * lowGain + (xl - lowL) * highGain;
    const yr = lowR * lowGain + (xr - lowR) * highGain;
    l[i] = yl;
    r[i] = yr;
    after += yl * yl + yr * yr;
  }
  if (after > 0 && before > 0) {
    const scale = Math.sqrt(before / after);
    for (let i = a; i < b; i++) {
      l[i] *= scale;
      r[i] *= scale;
    }
  }
  const [ls, le] = fixLoop(w.ls, w.le, n);
  return { l, r, rate: w.rate, ls, le };
}

export function setLoop(w: Wave, s: Span): Wave {
  const n = w.l.length;
  const l = new Float32Array(w.l);
  const r = new Float32Array(w.r);
  const sp = clampSpan(s, n);
  if (!sp) return { l, r, rate: w.rate, ls: 0, le: 0 };
  const [ls, le] = fixLoop(sp.a, sp.b, n);
  return { l, r, rate: w.rate, ls, le };
}

export function hits(w: Wave, sense: number = 0.5, gap: number = 0.06): number[] {
  const n = w.l.length;
  const rate = w.rate;
  if (n === 0) return [];
  const block = Math.max(1, Math.round(0.005 * rate));
  const count = Math.ceil(n / block);
  const energies = new Float64Array(count);
  for (let k = 0; k < count; k++) {
    const a = k * block;
    const b = Math.min(n, a + block);
    let sum = 0;
    for (let i = a; i < b; i++) {
      const xl = w.l[i];
      const xr = w.r[i];
      sum += xl * xl + xr * xr;
    }
    energies[k] = sum / Math.max(1, (b - a) * 2);
  }
  const sens = clamp(sense, 0, 1);
  const factor = 1 + (1 - sens) * 2;
  const minGap = Math.max(0, Math.round(gap * rate));
  const out: number[] = [];
  let last = -Infinity;
  const silenceLevel = 1e-8;
  for (let k = 0; k < count; k++) {
    const e = energies[k];
    if (e <= silenceLevel) continue;
    let sum = 0;
    let cnt = 0;
    for (let j = Math.max(0, k - 6); j < k; j++) {
      sum += energies[j];
      cnt++;
    }
    const mean = cnt > 0 ? sum / cnt : 0;
    const onset = mean <= silenceLevel ? true : e > mean * factor;
    if (onset) {
      const frame = k * block;
      if (frame - last >= minGap) {
        out.push(Math.min(frame, n));
        last = frame;
      }
    }
  }
  return out;
}

export function parts(w: Wave, n: number): Span[] {
  const len = w.l.length;
  const count = Math.max(0, Math.floor(n));
  const out: Span[] = [];
  if (count <= 0 || len === 0) return out;
  for (let i = 0; i < count; i++) {
    const a = Math.floor(i * len / count);
    const b = Math.floor((i + 1) * len / count);
    if (b > a) out.push({ a, b });
  }
  return out;
}

export function between(w: Wave, starts: number[]): Span[] {
  const n = w.l.length;
  const arr: number[] = [];
  for (const st of starts) arr.push(clamp(Math.round(st), 0, n));
  arr.sort((x, y) => x - y);
  const minLen = Math.max(1, Math.round(0.020 * w.rate));
  const out: Span[] = [];
  for (let i = 0; i < arr.length; i++) {
    const a = arr[i];
    const b = i + 1 < arr.length ? arr[i + 1] : n;
    if (b - a >= minLen) out.push({ a, b });
  }
  return out;
}

export function zero(w: Wave, at: number): number {
  const n = w.l.length;
  if (n === 0) return 0;
  const target = clamp(Math.round(at), 0, n - 1);
  const radius = Math.max(1, Math.round(0.005 * w.rate));
  let best = -1;
  let bestDist = Infinity;
  const lo = Math.max(1, target - radius);
  const hi = Math.min(n - 1, target + radius);
  for (let i = lo; i <= hi; i++) {
    const s0 = w.l[i - 1] + w.r[i - 1];
    const s1 = w.l[i] + w.r[i];
    if ((s0 < 0 && s1 >= 0) || (s0 > 0 && s1 <= 0)) {
      const d = Math.abs(i - target);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  return best >= 0 ? best : target;
}

export function selfTest(): void {
  const rate = 8000;
  const n = 8000;
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    l[i] = 0.5 * Math.sin(2 * Math.PI * 220 * t) + 0.2 * Math.sin(2 * Math.PI * 440 * t);
    r[i] = 0.4 * Math.sin(2 * Math.PI * 220 * t + 0.3) + 0.1 * Math.sin(2 * Math.PI * 660 * t);
  }
  const base: Wave = { l, r, rate, ls: 1000, le: 5000 };
  const baseL = new Float32Array(base.l);
  const baseR = new Float32Array(base.r);

  const cr = crop(base, { a: 100, b: 2000 });
  assert(cr.l.length === 1900, "crop length");
  assert(same(base.l, baseL) && same(base.r, baseR), "input unchanged after crop");

  const cu = cut(base, { a: 100, b: 300 });
  assert(cu.l.length === n - 200, "cut length");
  assert(cu.ls === 800 && cu.le === 4800, "loop shifted by cut before it");

  const cuIn = cut(base, { a: 2000, b: 2100 });
  assert(cuIn.ls === 0 && cuIn.le === 0, "loop dropped when cut inside it");

  const rp = repeat(base, { a: 100, b: 300 }, 3);
  assert(rp.l.length === n + 400, "repeat length");

  const clip = copy(base, { a: 0, b: 50 });
  const ps = paste(base, 500, clip);
  assert(ps.l.length === n + 50, "paste length");

  const rev = reverse(base, { a: 0, b: n });
  const rev2 = reverse(rev, { a: 0, b: n });
  const F = fadeLen(rate);
  let revOk = true;
  for (let i = F; i < n - F; i++) {
    if (Math.abs(rev2.l[i] - base.l[i]) > 1e-6 || Math.abs(rev2.r[i] - base.r[i]) > 1e-6) {
      revOk = false;
      break;
    }
  }
  assert(revOk, "double reverse same inside edges");

  const emp = crop(base, { a: 500, b: 500 });
  assert(emp.l.length === n && same(emp.l, base.l), "empty span returns same");

  const cp = copy(base, { a: 100, b: 300 });
  assert(cp.ls === 0 && cp.le === 0, "copy no loop");

  const sl = setLoop(base, { a: 100, b: 500 });
  assert(sl.ls === 100 && sl.le === 500, "setLoop valid");
  const slShort = setLoop(base, { a: 100, b: 120 });
  assert(slShort.le === 0 && slShort.ls === 0, "setLoop drops short loop");

  const gn = gain(base, { a: 0, b: n }, 24);
  let gainOk = true;
  for (let i = 0; i < n; i++) {
    if (Math.abs(gn.l[i]) > 1 || Math.abs(gn.r[i]) > 1) {
      gainOk = false;
      break;
    }
  }
  assert(gainOk, "gain limited");

  const nL = new Float32Array(1000);
  const nR = new Float32Array(1000);
  for (let i = 0; i < 1000; i++) {
    nL[i] = 0.2 * Math.sin(i * 0.1);
    nR[i] = 0.1 * Math.cos(i * 0.07);
  }
  const nw: Wave = { l: nL, r: nR, rate, ls: 0, le: 0 };
  const nout = normalize(nw, { a: 0, b: 1000 }, 0.95);
  let mx = 0;
  for (let i = 0; i < 1000; i++) mx = Math.max(mx, Math.abs(nout.l[i]), Math.abs(nout.r[i]));
  assert(Math.abs(mx - 0.95) < 1e-4, "normalize peak");

  const bL = new Float32Array(8000);
  const bR = new Float32Array(8000);
  const starts = [0, 2000, 4000, 6000];
  for (const st of starts) {
    for (let i = 0; i < 160; i++) {
      const v = 0.9 * Math.exp(-i / 40) * Math.cos(2 * Math.PI * 1000 * i / rate);
      bL[st + i] = v;
      bR[st + i] = v;
    }
  }
  const bw: Wave = { l: bL, r: bR, rate, ls: 0, le: 0 };
  const hs = hits(bw);
  assert(hs.length === 4, "hits 4 bursts");

  const wd = width(base, { a: 100, b: 1000 }, 0);
  let monoOk = true;
  for (let i = 100; i < 1000; i++) {
    if (Math.abs(wd.l[i] - wd.r[i]) > 1e-6) {
      monoOk = false;
      break;
    }
  }
  assert(monoOk, "mono width");

  const ts = tapeStop(base, { a: 100, b: 1000 });
  assert(ts.l.length === n && ts.r.length === n, "tapeStop length kept");

  const tL = new Float32Array(8000);
  const tR = new Float32Array(8000);
  for (let i = 2000; i < 4000; i++) {
    const v = 0.8 * Math.sin(2 * Math.PI * 300 * i / rate);
    tL[i] = v;
    tR[i] = v;
  }
  const tw: Wave = { l: tL, r: tR, rate, ls: 0, le: 0 };
  const to = tidy(tw);
  assert(to.l.length < 8000 && to.l.length > 1000, "tidy length");

  assert(same(base.l, baseL) && same(base.r, baseR), "input unchanged overall");
}
