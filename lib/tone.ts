// Tone fingerprint helpers for matching synth sounds to stems.

export const SIZE = 28;
export const PITCHES = [38, 50, 62, 74] as const;

interface Win { db: number[]; sum: number; total: number }

// Fast Goertzel power: |sum y[n] e^-jw n|^2.
function goertzel(y: Float64Array, coeff: number): number {
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < y.length; i++) {
    const s = y[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

// Hann-windowed harmonic powers for one segment.
function spectrum(x: Float32Array, rate: number, t0: number, t1: number, f0: number): Win {
  const s = Math.max(0, Math.round(t0 * rate));
  const e = Math.min(x.length, Math.round(t1 * rate));
  const n = e - s;
  const db: number[] = [];
  if (n <= 0) {
    for (let i = 0; i < 11; i++) db.push(-48);
    return { db, sum: 0, total: 0 };
  }
  const y = new Float64Array(n);
  let sw = 0;
  let sw2 = 0;
  let wx2 = 0;
  for (let i = 0; i < n; i++) {
    const w = n > 1 ? 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n) : 1;
    const v = x[s + i];
    y[i] = v * w;
    sw += w;
    sw2 += w * w;
    wx2 += v * v * w * w;
  }
  const total = sw2 > 0 ? wx2 / sw2 : 0;
  const scale = sw > 0 ? 2 / (sw * sw) : 0;
  const lim = Math.min(0.45 * rate, 11000);
  const mult = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const lin: number[] = [];
  let sum = 0;
  for (let mi = 0; mi < mult.length; mi++) {
    const f = mult[mi] * f0;
    let p = 0;
    if (f > 0 && f <= lim) {
      const g0 = goertzel(y, 2 * Math.cos((2 * Math.PI * f * 0.994) / rate));
      const g1 = goertzel(y, 2 * Math.cos((2 * Math.PI * f) / rate));
      const g2 = goertzel(y, 2 * Math.cos((2 * Math.PI * f * 1.006) / rate));
      p = Math.max(g0, g1, g2) * scale;
      if (p < 0) p = 0;
    }
    lin.push(p);
    sum += p;
  }
  for (let i = 0; i < lin.length; i++) {
    const p = lin[i];
    if (sum <= 0 || p <= 0) {
      db.push(-48);
    } else {
      let v = 10 * Math.log10(p / sum);
      if (v < -48) v = -48;
      else if (v > 0) v = 0;
      db.push(v);
    }
  }
  return { db, sum, total };
}

// 28-value timbre fingerprint of a note starting at index 0.
export function toneOf(x: Float32Array, rate: number, m: number): number[] | null {
  if (rate <= 0 || x.length / rate < 0.2) return null;
  let sq = 0;
  for (let i = 0; i < x.length; i++) sq += x[i] * x[i];
  if (Math.sqrt(sq / x.length) < 1e-4) return null;
  const dur = x.length / rate;
  const f0 = 440 * Math.pow(2, (m - 69) / 12);
  const w1 = spectrum(x, rate, 0.05, 0.15, f0);
  const w2 = dur < 0.4
    ? spectrum(x, rate, Math.max(0, dur - 0.1), dur, f0)
    : spectrum(x, rate, 0.25, 0.4, f0);
  const ts = [0.01, 0.04, 0.1, 0.2, 0.35];
  const rms: number[] = [];
  for (let i = 0; i < ts.length; i++) {
    const a = Math.max(0, Math.round((ts[i] - 0.01) * rate));
    const b = Math.min(x.length, Math.round((ts[i] + 0.01) * rate));
    if (b <= a) {
      rms.push(0);
    } else {
      let s = 0;
      for (let j = a; j < b; j++) s += x[j] * x[j];
      rms.push(Math.sqrt(s / (b - a)));
    }
  }
  let rmax = 0;
  for (let i = 0; i < rms.length; i++) if (rms[i] > rmax) rmax = rms[i];
  const env: number[] = [];
  for (let i = 0; i < rms.length; i++) {
    if (rmax <= 0) {
      env.push(0);
    } else if (rms[i] <= 0) {
      env.push(-36);
    } else {
      let v = 20 * Math.log10(rms[i] / rmax);
      if (v < -36) v = -36;
      else if (v > 0) v = 0;
      env.push(v);
    }
  }
  const ratio = w1.total > 0 ? w1.sum / w1.total : 0;
  let nz = 10 * Math.log10(Math.max(1e-3, 1 - ratio));
  if (nz < -30) nz = -30;
  else if (nz > 0) nz = 0;
  const out: number[] = [];
  for (let i = 0; i < w1.db.length; i++) out.push(w1.db[i]);
  for (let i = 0; i < w2.db.length; i++) out.push(w2.db[i]);
  for (let i = 0; i < env.length; i++) out.push(env[i]);
  out.push(nz);
  return out;
}

// Weighted mean absolute difference; harmonic weight fades with level.
export function apart(a: readonly number[], b: readonly number[]): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < 22; i++) {
    const hi = a[i] > b[i] ? a[i] : b[i];
    let t = (hi + 48) / 36;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const w = 0.15 + 0.85 * t;
    num += w * Math.abs(a[i] - b[i]);
    den += w;
  }
  for (let i = 22; i < 27; i++) {
    num += 0.6 * Math.abs(a[i] - b[i]);
    den += 0.6;
  }
  num += 0.5 * Math.abs(a[27] - b[27]);
  den += 0.5;
  return den > 0 ? num / den : 0;
}

export function encode(v: readonly number[]): string {
  let out = "";
  for (let i = 0; i < v.length; i++) {
    let q = Math.round(v[i]);
    if (q < -48) q = -48;
    else if (q > 0) q = 0;
    let c = 35 + 48 + q;
    if (c === 92) c = 91;
    out += String.fromCharCode(c);
  }
  return out;
}

export function decode(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    let v = c === 91 ? 9 : c - 83;
    if (v < -48) v = -48;
    else if (v > 0) v = 0;
    out.push(v);
  }
  return out;
}

export interface Heard { at: number; d: number; m: number }

// Length of [s,e) covered by intervals in iv (disjoint, sorted).
function coverLen(iv: readonly [number, number][], s: number, e: number): number {
  if (e <= s) return 0;
  let lo = 0;
  let hi = iv.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (iv[mid][1] <= s) lo = mid + 1;
    else hi = mid;
  }
  let total = 0;
  for (let i = lo; i < iv.length; i++) {
    const a = iv[i][0];
    const b = iv[i][1];
    if (a >= e) break;
    const l = a > s ? a : s;
    const r = b < e ? b : e;
    if (r > l) total += r - l;
  }
  return total;
}

// Pick the least overlapped notes of a track.
export function cleanest(notes: readonly Heard[], n = 14): Heard[] {
  if (n <= 0 || notes.length === 0) return [];
  const ev: { t: number; d: number }[] = [];
  for (let i = 0; i < notes.length; i++) {
    const nt = notes[i];
    ev.push({ t: nt.at, d: 1 });
    ev.push({ t: nt.at + nt.d, d: -1 });
  }
  ev.sort((a, b) => a.t - b.t || a.d - b.d);
  const merged: [number, number][] = [];
  let cnt = 0;
  let prev = ev[0].t;
  let idx = 0;
  while (idx < ev.length) {
    const t = ev[idx].t;
    if (t > prev && cnt >= 2) {
      if (merged.length > 0 && merged[merged.length - 1][1] >= prev - 1e-9) {
        merged[merged.length - 1][1] = t;
      } else {
        merged.push([prev, t]);
      }
    }
    while (idx < ev.length && ev[idx].t === t) {
      cnt += ev[idx].d;
      idx++;
    }
    prev = t;
  }
  let minD = 0.18;
  let hasLong = false;
  for (let i = 0; i < notes.length; i++) {
    if (notes[i].d >= 0.18) { hasLong = true; break; }
  }
  if (!hasLong) minD = 0.1;
  const cands: { note: Heard; cost: number }[] = [];
  for (let i = 0; i < notes.length; i++) {
    const nt = notes[i];
    if (nt.d < minD) continue;
    const win = nt.d < 0.4 ? nt.d : 0.4;
    const s = nt.at;
    const e = nt.at + win;
    const cov = coverLen(merged, s, e);
    const cost = win > 0 ? cov / win : 1;
    cands.push({ note: nt, cost });
  }
  cands.sort((a, b) => a.cost - b.cost || b.note.d - a.note.d);
  const counts = new Map<number, number>();
  const out: Heard[] = [];
  for (let i = 0; i < cands.length && out.length < n; i++) {
    const nt = cands[i].note;
    const key = Math.round(nt.m);
    const c = counts.get(key) || 0;
    if (c >= 3) continue;
    counts.set(key, c + 1);
    out.push(nt);
  }
  return out;
}

// Rank synth sounds by median fingerprint distance.
export function nearest(
  table: Readonly<Record<string, string>>,
  heard: readonly { m: number; v: number[] }[],
  ok: (id: string) => boolean
): { id: string; d: number }[] {
  if (heard.length === 0) return [];
  const bestPitch: number[] = [];
  for (let h = 0; h < heard.length; h++) {
    let bi = 0;
    for (let i = 1; i < PITCHES.length; i++) {
      if (Math.abs(PITCHES[i] - heard[h].m) < Math.abs(PITCHES[bi] - heard[h].m)) bi = i;
    }
    bestPitch.push(bi);
  }
  const res: { id: string; d: number }[] = [];
  const ids = Object.keys(table);
  for (let k = 0; k < ids.length; k++) {
    const id = ids[k];
    if (!ok(id)) continue;
    const s = table[id];
    const fps: number[][] = [];
    for (let p = 0; p < PITCHES.length; p++) {
      fps.push(decode(s.slice(p * SIZE, (p + 1) * SIZE)));
    }
    const ds: number[] = [];
    for (let h = 0; h < heard.length; h++) {
      ds.push(apart(heard[h].v, fps[bestPitch[h]]));
    }
    ds.sort((a, b) => a - b);
    const mid = ds.length >> 1;
    const med = ds.length % 2 ? ds[mid] : (ds[mid - 1] + ds[mid]) / 2;
    res.push({ id, d: med });
  }
  res.sort((a, b) => a.d - b.d);
  return res;
}

export function selfTest(): void {
  const rate = 8000;
  const dur = 0.6;
  const synth = (freq: number, kind: number, vol: number): Float32Array => {
    const n = Math.round(rate * dur);
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      let v = 0;
      if (kind === 0) {
        v = Math.sin(2 * Math.PI * freq * t);
      } else {
        for (let k = 1; k <= 10; k++) v += Math.sin(2 * Math.PI * k * freq * t) / k;
        v *= 0.6;
      }
      x[i] = v * vol;
    }
    return x;
  };
  const m220 = 57;
  const m233 = 69 + (12 * Math.log(233 / 440)) / Math.LN2;
  const saw = toneOf(synth(220, 1, 0.5), rate, m220);
  const sin = toneOf(synth(220, 0, 0.5), rate, m220);
  const saw2 = toneOf(synth(233, 1, 0.5), rate, m233);
  if (!saw || !sin || !saw2) throw new Error("toneOf null");
  const dss = apart(saw, saw2);
  const dsn = apart(saw, sin);
  if (dsn <= dss * 4) throw new Error("timbre separation");
  const quiet = toneOf(synth(220, 1, 0.05), rate, m220);
  if (!quiet) throw new Error("toneOf quiet null");
  for (let i = 0; i < SIZE; i++) {
    if (Math.abs(quiet[i] - saw[i]) > 0.5) throw new Error("level invariance");
  }
  const dec = decode(encode(saw));
  if (dec.length !== SIZE) throw new Error("encode length");
  for (let i = 0; i < SIZE; i++) {
    if (Math.abs(dec[i] - saw[i]) > 1) throw new Error("roundtrip");
  }
  const es = encode(saw);
  const en = encode(sin);
  const table: Record<string, string> = {
    saw: es + es + es + es,
    sine: en + en + en + en,
  };
  const nr = nearest(table, [{ m: 57, v: saw }], () => true);
  if (nr.length !== 2 || nr[0].id !== "saw") throw new Error("nearest");
  const track: Heard[] = [
    { at: 0, d: 0.3, m: 60 },
    { at: 0, d: 0.3, m: 64 },
    { at: 0, d: 0.3, m: 67 },
    { at: 1, d: 0.3, m: 72 },
  ];
  const cl = cleanest(track, 1);
  if (cl.length !== 1 || cl[0].at !== 1) throw new Error("cleanest");
}
