// The notes a transcription left out of a stem, found again in its sound: the holes that sound, and the repeated notes melted into a long one.
type Note = [number, number, number, number]; // start s, end s, MIDI, force 0..1
export interface Pcm { l: Float32Array; rate: number }
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const midiF = (m: number, t: number) => 440 * Math.pow(2, (m + t - 69) / 12);
const fMidi = (f: number, t: number) => 69 + 12 * Math.log2(f / 440) - t;
const copyNotes = (ns: readonly Note[]): Note[] => ns.map(n => [n[0], n[1], n[2], n[3]] as Note);
const sortNotes = (ns: Note[]): Note[] => ns.sort((a, b) => a[0] - b[0] || a[2] - b[2]);

// Moving average then downsample.
function decimate(l: Float32Array, rate: number, target: number) {
  const step = Math.max(1, Math.floor(rate / target)), n = Math.floor(l.length / step), out = new Float32Array(n), h = Math.floor(step / 2);
  for (let i = 0; i < n; i++) { const c = i * step, a = Math.max(0, c - h), b = Math.min(l.length, c + h + 1); let s = 0; for (let j = a; j < b; j++) s += l[j]; out[i] = s / (b - a); }
  return { x: out, rate: rate / step };
}

// 10 ms hop RMS frames with 20 ms window.
function rmsEnv(x: Float32Array, rate: number) {
  const hop = Math.max(1, Math.round(rate * 0.01)), win = Math.max(1, Math.round(rate * 0.02)), n = x.length;
  const m = n < win ? (n > 0 ? 1 : 0) : Math.floor((n - win) / hop) + 1, env = new Float32Array(m);
  for (let i = 0; i < m; i++) { const a = i * hop, b = Math.min(n, a + win); let s = 0; for (let j = a; j < b; j++) s += x[j] * x[j]; env[i] = b > a ? Math.sqrt(s / (b - a)) : 0; }
  return { env, hopSec: hop / rate };
}

function pct(env: Float32Array, p: number) { const a = Array.from(env).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : 0; }

// Onsets where RMS rises 1.6x over the last 40 ms and forms a local peak.
function attacks(env: Float32Array, hopSec: number, ref: number): number[] {
  const th = ref * 0.06, out: number[] = []; let last = -1e9; const m = env.length;
  for (let i = 1; i < m; i++) {
    const cur = env[i], prev = env[i - 1], next = i + 1 < m ? env[i + 1] : 0;
    if (cur <= th || cur <= prev || cur < next) continue;
    let mn = cur, j = i - 1; const a = Math.max(0, i - 4);
    for (let k = a; k < i; k++) if (env[k] <= mn) { mn = env[k]; j = k; }
    if (cur < 1.6 * Math.max(mn, 1e-12)) continue;
    const t = j * hopSec; if (t - last >= 0.08) { out.push(t); last = t; }
  }
  return out;
}

function goertzel(x: Float32Array, rate: number, st: number, len: number, freq: number): number {
  const s0 = Math.max(0, Math.floor(st)), n = Math.min(Math.floor(len), x.length - s0);
  if (n <= 2 || freq <= 0 || freq >= rate * 0.5) return 0;
  const w = 2 * Math.PI * freq / rate, c = 2 * Math.cos(w); let s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) { const s = x[s0 + i] + c * s1 - s2; s2 = s1; s1 = s; }
  const p = s1 * s1 + s2 * s2 - c * s1 * s2; return p / (n * n);
}

// YIN cumulative difference with parabolic interpolation.
function yinMidi(x: Float32Array, rate: number, st: number, len: number, lo: number, hi: number, tuning: number): number | null {
  const s0 = Math.max(0, Math.floor(st)), n = Math.min(Math.floor(len), x.length - s0);
  if (n < 24) return null;
  const fmin = midiF(lo, tuning), fmax = midiF(hi, tuning);
  const tmin = Math.max(2, Math.floor(rate / fmax)), tmax = Math.min(Math.ceil(rate / fmin), n - 17);
  if (tmax <= tmin + 2) return null;
  const W = n - tmax - 1; if (W < 16) return null;
  const d = new Float64Array(tmax + 2);
  for (let t = 1; t <= tmax + 1; t++) { let s = 0; for (let j = 0; j < W; j++) { const v = x[s0 + j] - x[s0 + j + t]; s += v * v; } d[t] = s; }
  const dp = new Float64Array(tmax + 2); let sum = 0;
  for (let t = 1; t <= tmax + 1; t++) { sum += d[t]; dp[t] = sum > 1e-20 ? d[t] * t / sum : 1; }
  let best = -1, bv = 1e9;
  for (let t = tmin; t <= tmax; t++) {
    if (dp[t] < bv) { bv = dp[t]; best = t; }
    if (dp[t] < 0.2 && dp[t] <= dp[t + 1] && dp[t] <= dp[t - 1]) { best = t; bv = dp[t]; break; }
  }
  if (best < 0 || bv > 0.35) return null;
  let t = best; const den = dp[t - 1] - 2 * dp[t] + dp[t + 1];
  if (Math.abs(den) > 1e-12) { const delta = 0.5 * (dp[t - 1] - dp[t + 1]) / den; if (delta > -1 && delta < 1) t += delta; }
  const m = Math.round(fMidi(rate / t, tuning)); return m >= lo && m <= hi ? m : null;
}

// Harmonic-sum fallback for polyphonic gaps.
function harmMidis(x: Float32Array, rate: number, st: number, len: number, lo: number, hi: number, tuning: number): number[] {
  const sc: { m: number; s: number }[] = [];
  for (let m = lo; m <= hi; m++) { const f = midiF(m, tuning); let s = 0; for (let h = 1; h <= 4; h++) { const fh = f * h; if (fh < rate * 0.5) s += goertzel(x, rate, st, len, fh) / h; } sc.push({ m, s }); }
  let mx = 0; for (const e of sc) if (e.s > mx) mx = e.s; if (mx <= 1e-12) return [];
  const cand: number[] = [];
  for (let i = 0; i < sc.length; i++) { const l = i > 0 ? sc[i - 1].s : -1, r = i < sc.length - 1 ? sc[i + 1].s : -1; if (sc[i].s > 0 && sc[i].s > l && sc[i].s >= r && sc[i].s >= 0.35 * mx) cand.push(i); }
  cand.sort((a, b) => sc[b].s - sc[a].s); const out: number[] = [];
  for (const i of cand) { const m = sc[i].m; if (out.some(v => Math.abs(v - m) === 12 || Math.abs(v - m) === 19)) continue; out.push(m); if (out.length >= 3) break; }
  return out;
}

// Split long notes at repeated attacks, with optional Goertzel check.
function splitLong(notes: Note[], atk: number[], x: Float32Array, rate: number, mono: boolean, tuning: number): Note[] {
  const out: Note[] = [], len = Math.round(0.06 * rate);
  for (const n of notes) {
    if (n[1] - n[0] <= 0.2) { out.push(n); continue; }
    const cuts: number[] = [];
    for (const a of atk) {
      if (a <= n[0] + 0.07 || a >= n[1] - 0.06) continue;
      if (notes.some(m => m !== n && Math.abs(m[0] - a) < 0.05)) continue;
      if (!mono) { const f = midiF(n[2], tuning), pb = goertzel(x, rate, Math.round((a - 0.06) * rate), len, f), pa = goertzel(x, rate, Math.round(a * rate), len, f); if (pa < 1.4 * (pb + 1e-12)) continue; }
      cuts.push(a);
    }
    if (cuts.length === 0) { out.push(n); continue; }
    cuts.sort((a, b) => a - b); let cur = n[0];
    for (const a of cuts) { const e = a - 0.005; if (e > cur + 0.01) out.push([cur, e, n[2], n[3]] as Note); cur = a; }
    if (n[1] > cur + 0.01) out.push([cur, n[1], n[2], n[3]] as Note);
  }
  return out;
}

// Pitch segments inside one gap piece, with 30 ms frames and 60 ms stability.
function pitchSegs(x: Float32Array, rate: number, t0: number, t1: number, lo: number, hi: number, tuning: number): { s: number; e: number; m: number | null }[] {
  const dur = t1 - t0, yd = (t: number, d: number) => yinMidi(x, rate, Math.round(t * rate), Math.round(clamp(d, 0.06, 0.09) * rate), lo, hi, tuning);
  const init = yd(t0 + 0.015, dur - 0.015); if (dur <= 0.15) return [{ s: t0, e: t1, m: init }];
  const vals: { t: number; m: number | null }[] = [];
  for (let t = t0 + 0.015; t + 0.06 <= t1 + 0.005; t += 0.03) vals.push({ t, m: yd(t, 0.06) });
  const runs: { f: number; l: number; m: number }[] = []; let k = 0;
  while (k < vals.length) { if (vals[k].m === null) { k++; continue; } let e = k + 1; while (e < vals.length && vals[e].m === vals[k].m) e++; if (e - k >= 2) runs.push({ f: vals[k].t, l: vals[e - 1].t, m: vals[k].m as number }); k = e; }
  if (runs.length <= 1) return [{ s: t0, e: t1, m: runs.length === 1 ? runs[0].m : init }];
  let same = true; for (let r = 1; r < runs.length; r++) if (runs[r].m !== runs[0].m) { same = false; break; }
  if (same) return [{ s: t0, e: t1, m: runs[0].m }];
  const segs: { s: number; e: number; m: number | null }[] = []; let ps = t0;
  for (let r = 0; r < runs.length; r++) { const e = r + 1 < runs.length ? Math.max(ps, Math.min(t1, (runs[r].l + runs[r + 1].f) / 2)) : t1; segs.push({ s: ps, e, m: runs[r].m }); ps = e; }
  return segs;
}

export function fillNotes(notes: readonly Note[], pcm: Pcm, o: { lo: number; hi: number; mono: boolean; tuning?: number }): Note[] {
  const src = copyNotes(notes); if (src.length === 0 || pcm.l.length === 0) return sortNotes(src);
  const tuning = o.tuning ?? 0, { x, rate } = decimate(pcm.l, pcm.rate, o.mono ? 5500 : 11000), { env, hopSec } = rmsEnv(x, rate);
  if (env.length === 0) return sortNotes(src);
  const ref = pct(env, 0.95); if (ref < 1e-7) return sortNotes(src);
  const atk = attacks(env, hopSec, ref), cur = splitLong(src, atk, x, rate, o.mono, tuning);
  const m = env.length, cov = new Uint8Array(m);
  for (const n of cur) { const i0 = Math.max(0, Math.ceil(n[0] / hopSec - 1e-9)), i1 = Math.min(m - 1, Math.ceil(n[1] / hopSec - 1e-9) - 1); for (let i = i0; i <= i1; i++) cov[i] = 1; }
  const th = ref * 0.06, added: Note[] = [], winLen = (d: number) => Math.round(clamp(d, 0.06, 0.09) * rate);
  const meanEnv = (a: number, b: number) => { const i0 = Math.max(0, Math.floor(a / hopSec)), i1 = Math.min(m - 1, Math.ceil(b / hopSec) - 1); let s = 0, c = 0; for (let i = i0; i <= i1; i++) { s += env[i]; c++; } return c ? s / c : 0; };
  let i = 0;
  while (i < m) {
    if (!(env[i] > th) || cov[i]) { i++; continue; }
    let j = i; while (j + 1 < m && env[j + 1] > th && !cov[j + 1]) j++;
    const t0 = i * hopSec, t1 = (j + 1) * hopSec;
    if (t1 - t0 >= 0.07) {
      const cuts = atk.filter(a => a > t0 + 0.02 && a < t1 - 0.02).sort((a, b) => a - b), bd = [t0, ...cuts, t1];
      for (let k = 0; k < bd.length - 1; k++) {
        const a = bd[k], b = bd[k + 1]; if (b - a < 0.06) continue;
        for (const sg of pitchSegs(x, rate, a, b, o.lo, o.hi, tuning)) {
          const sd = sg.e - sg.s; if (sd < 0.06) continue;
          const ms: number[] = sg.m === null ? (o.mono ? [] : harmMidis(x, rate, Math.round((sg.s + 0.015) * rate), winLen(sd - 0.015), o.lo, o.hi, tuning)) : [sg.m];
          const force = clamp(meanEnv(sg.s, sg.e) / ref, 0.3, 0.9);
          for (const midi of ms) added.push([sg.s, sg.e, midi, force] as Note);
        }
      }
    }
    i = j + 1;
  }
  const all = cur.concat(added);
  if (o.mono) for (let a = cur.length; a < all.length; a++) for (let b = 0; b < all.length; b++) if (a !== b && Math.abs(all[a][0] - all[b][0]) < 0.5 && Math.abs(all[a][2] - all[b][2]) === 12) { all[a][2] = all[b][2]; break; }
  return sortNotes(all);
}

export function selfTest(): string {
  const rate = 22050;
  const synth = (ms: number[], dur: number, tau: number): Pcm => {
    const n = Math.ceil(ms.length * dur * rate), l = new Float32Array(n);
    for (let i = 0; i < ms.length; i++) {
      const f = midiF(ms[i], 0), st = Math.round(i * dur * rate), len = Math.round(dur * rate);
      for (let j = 0; j < len && st + j < n; j++) { const t = j / rate, e = Math.exp(-t / tau); let s = 0; for (let k = 1; k <= 5; k++) s += Math.sin(2 * Math.PI * f * k * t) / k; l[st + j] += 0.15 * s * e; }
    }
    return { l, rate };
  };
  const seq: number[] = [33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 44, 43, 42];
  const pA = synth(seq, 0.2, 0.15), trM: Note[] = [], trP: Note[] = [];
  for (let i = 0; i < 16; i++) { const n: Note = [i * 0.2, (i + 1) * 0.2, seq[i], 0.8]; trP.push(n); if (i % 2 === 1) trM.push([...n] as Note); }
  const rA = fillNotes(trM, pA, { lo: 33, hi: 45, mono: true });
  for (let i = 0; i < 16; i += 2) if (!rA.some(n => n[2] === seq[i] && Math.abs(n[0] - i * 0.2) <= 0.03)) throw new Error(`selfTest a: missing MIDI ${seq[i]} at ${(i * 0.2).toFixed(2)}s`);
  const pB = synth([33, 33, 33, 33, 33, 33, 33, 33], 0.2, 0.15), trB: Note[] = [[0, 1.6, 33, 0.9]];
  const rB = fillNotes(trB, pB, { lo: 33, hi: 45, mono: true });
  if (rB.length !== 8) throw new Error(`selfTest b: expected 8 repeated notes, got ${rB.length}`);
  const pC: Pcm = { l: new Float32Array(22050), rate }, trC: Note[] = [[0, 0.2, 33, 0.5]];
  const rC = fillNotes(trC, pC, { lo: 33, hi: 45, mono: true });
  if (rC.length !== 1) throw new Error(`selfTest c: silence added ${rC.length - 1} notes`);
  const rD = fillNotes(trP, pA, { lo: 33, hi: 45, mono: true });
  if (rD.length !== 16) throw new Error(`selfTest d: expected 16 notes, got ${rD.length}`);
  return "noteFill ok";
}
