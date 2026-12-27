// Micro-stems: the smallest useful pieces of a stem, found in the audio itself (pure, no Web Audio): the drum hits (kick, snare, hat, open hat, perc),
// the song's own drum pattern on the 16-step grid, and steady textures that loop without a seam (ambience). Everything here works on mono Float32Array.
export type HitKind = "kick" | "snare" | "hat" | "open" | "perc";
export const HIT_KINDS: HitKind[] = ["kick", "snare", "hat", "open", "perc"];

export interface Hit {
  start: number; // seconds
  end: number;
  kind: HitKind;
  peak: number;
  prominence: number; // dB over what came just before it
  score: number; // 0..1, how clean and strong it is
  low: number; mid: number; high: number; // shares of energy: 30-150 Hz, 150-500 Hz, 2-8 kHz
  centroid: number; // Hz
  decay: number; // seconds for the level to fall by 20 dB
}

const HOP = 256;
const dbOf = (ms: number) => 10 * Math.log10(ms + 1e-10);

export function onsetsOf(x: Float32Array, sr: number): number[] {
  const frames = Math.floor(x.length / HOP);
  if (frames < 8) return [];
  const a150 = 1 - Math.exp((-2 * Math.PI * 150) / sr), a500 = 1 - Math.exp((-2 * Math.PI * 500) / sr), a2k = 1 - Math.exp((-2 * Math.PI * 2000) / sr);
  let l1 = 0, l2 = 0, l3 = 0;
  const e = [new Float32Array(frames), new Float32Array(frames), new Float32Array(frames)];
  for (let f = 0; f < frames; f++) {
    let sl = 0, sm = 0, sh = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) {
      const v = x[i];
      l1 += a150 * (v - l1); l2 += a500 * (v - l2); l3 += a2k * (v - l3);
      sl += l1 * l1; sm += (l2 - l1) * (l2 - l1); sh += (v - l3) * (v - l3);
    }
    e[0][f] = sl / HOP; e[1][f] = sm / HOP; e[2][f] = sh / HOP;
  }
  const flux = new Float32Array(frames), level = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    let s = 0;
    for (let b = 0; b < 3; b++) { const d = dbOf(e[b][f]) - dbOf(e[b][f - 1]); if (d > 0 && dbOf(e[b][f]) > -62) s += d; }
    flux[f] = s;
    level[f] = dbOf(e[0][f] + e[1][f] + e[2][f]);
  }
  // a hit: a flux peak well above its neighbourhood (median of 21 frames + 8 dB) and not in silence (-50 dBFS), at least 40 ms after the last one
  const out: number[] = [];
  const gap = Math.ceil((0.04 * sr) / HOP);
  let last = -gap;
  const win: number[] = [];
  for (let f = 2; f < frames - 2; f++) {
    if (flux[f] < flux[f - 1] || flux[f] < flux[f + 1] || flux[f] < flux[f - 2] || flux[f] <= flux[f + 2]) continue;
    win.length = 0;
    for (let k = Math.max(0, f - 10); k <= Math.min(frames - 1, f + 10); k++) win.push(flux[k]);
    win.sort((p, q) => p - q);
    if (flux[f] < win[win.length >> 1] + 8 || level[f] < -50 || f - last < gap) continue;
    // the frame says where, the samples say when: the first one whose step reaches a fifth of the biggest in the frames around the peak
    const a = Math.max(0, (f - 2) * HOP), b = Math.min(x.length, (f + 2) * HOP);
    let m = 0;
    for (let i = Math.max(1, a); i < b; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); // the first difference: a low note held underneath does not hide the attack
    let at = Math.max(1, a);
    while (at < b && Math.abs(x[at] - x[at - 1]) < 0.2 * m) at++;
    out.push(at / sr);
    last = f;
  }
  return out;
}

// log-spaced frequencies for the band shares (Goertzel on a Hann window of 40 ms)
const BINS: { f: number; band: 0 | 1 | 2 | 3 }[] = [];
for (let i = 0; i < 8; i++) BINS.push({ f: 30 * Math.pow(150 / 30, i / 7), band: 0 });
for (let i = 0; i < 8; i++) BINS.push({ f: 150 * Math.pow(500 / 150, (i + 0.5) / 8), band: 1 });
for (let i = 0; i < 8; i++) BINS.push({ f: 500 * Math.pow(2000 / 500, (i + 0.5) / 8), band: 2 });
for (let i = 0; i < 16; i++) BINS.push({ f: 2000 * Math.pow(4, (i + 0.5) / 16), band: 3 });

// the power of each band (30-150, 150-500, 500-2k, 2-8 kHz) and the power-weighted frequency, in a 40 ms Hann window from `from` (a window that starts before the stem gives zeros)
function spectrumBands(x: Float32Array, sr: number, from: number): { sums: number[]; wsum: number } {
  const n = Math.round(0.04 * sr);
  const sums = [0, 0, 0, 0];
  if (from < 0 || from + n > x.length || n < 64) return { sums, wsum: 0 };
  const seg = new Float32Array(n);
  for (let i = 0; i < n; i++) seg[i] = x[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  let wsum = 0;
  for (const b of BINS) {
    const w = (2 * Math.PI * b.f) / sr, c = 2 * Math.cos(w);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const s0 = seg[i] + c * s1 - s2; s2 = s1; s1 = s0; }
    const p = s1 * s1 + s2 * s2 - c * s1 * s2;
    sums[b.band] += p; wsum += p * b.f;
  }
  return { sums, wsum };
}

// the shares of what the hit ADDS: the spectrum of its 40 ms minus that of the 40 ms before it, so a hat over the tail of a kick is heard as a hat
function spectrumShares(x: Float32Array, sr: number, from: number): { low: number; mid: number; high: number; centroid: number } {
  const after = spectrumBands(x, sr, from);
  const before = spectrumBands(x, sr, from - Math.round(0.04 * sr));
  const added = after.sums.map((v, i) => Math.max(0, v - 1.6 * before.sums[i])); // 1.6: a note held underneath reads about the same before and after (the window catches it at another phase), so it must not count as new
  const tot = added.reduce((a, b) => a + b, 0);
  if (tot <= 0) return { low: 0, mid: 0, high: 0, centroid: 0 };
  // the centroid of the same new energy: each band at its own mid frequency (geometric)
  const mids = [Math.sqrt(30 * 150), Math.sqrt(150 * 500), Math.sqrt(500 * 2000), Math.sqrt(2000 * 8000)];
  return { low: added[0] / tot, mid: added[1] / tot, high: added[3] / tot, centroid: added.reduce((a, v, i) => a + v * mids[i], 0) / tot };
}

// seconds for the 5 ms level to fall 20 dB under its first value, looking at most `max` seconds ahead
function decayOf(x: Float32Array, sr: number, from: number, max: number): number {
  const step = Math.round(0.005 * sr);
  const rms = (i: number) => { let s = 0; for (let k = i; k < Math.min(x.length, i + step); k++) s += x[k] * x[k]; return Math.sqrt(s / step); };
  let ref = 0;
  for (let k = 0; k < 4; k++) ref = Math.max(ref, rms(from + k * step));
  if (ref < 1e-5) return 0;
  for (let t = 4; t * 0.005 < max; t++) if (rms(from + t * step) < ref * 0.1) return t * 0.005;
  return max;
}

// the rules from the review: a kick is low and round, a snare is broad (mid and high), a hat is bright (centroid over 2.8 kHz, measured up to 8 kHz) and short, an open hat is bright and long; anything unclear stays "perc"
export function classify(f: { low: number; mid: number; high: number; centroid: number; decay: number }): HitKind {
  if (f.low > 0.6 && f.high < 0.1 && f.centroid < 600 && f.decay > 0.05) return "kick";
  // a punchy techno kick keeps much of its body in 150-500 Hz: no highs and a very low centroid still make a kick (before, these all fell to "perc")
  if (f.high < 0.05 && f.centroid < 260 && f.low + f.mid > 0.85 && f.decay > 0.05 && f.decay < 0.35) return "kick";
  if (f.high > 0.35 && f.centroid > 2800) return f.decay < 0.12 ? "hat" : "open";
  if (f.low < 0.55 && f.mid > 0.15 && f.high > 0.06 && f.decay >= 0.05 && f.decay <= 0.3) return "snare";
  return "perc";
}

// every hit of a drum stem, described and classified; `prominence` is how far it stands out of the 20-80 ms before it
export function hitsOf(x: Float32Array, sr: number): Hit[] {
  const ons = onsetsOf(x, sr);
  const out: Hit[] = [];
  const step = Math.round(0.005 * sr);
  const rmsAt = (i: number, n: number) => { let s = 0; const a = Math.max(0, i), b = Math.min(x.length, i + n); for (let k = a; k < b; k++) s += x[k] * x[k]; return Math.sqrt(s / Math.max(1, b - a)); };
  for (let j = 0; j < ons.length; j++) {
    const s = Math.round(ons[j] * sr);
    const next = j + 1 < ons.length ? ons[j + 1] : Infinity;
    const maxLen = Math.min(0.4, next - ons[j] - 0.005);
    if (maxLen < 0.03) continue;
    const sp = spectrumShares(x, sr, s);
    const decay = decayOf(x, sr, s, Math.max(0.03, maxLen));
    const kind = classify({ ...sp, decay });
    const hit = rmsAt(s + Math.round(0.005 * sr), Math.round(0.01 * sr));
    const before: number[] = [];
    for (let t = Math.round(0.02 * sr); t <= Math.round(0.08 * sr); t += step) before.push(rmsAt(s - t, step));
    before.sort((p, q) => p - q);
    const floor = Math.max(before.length > 0 ? before[Math.floor(before.length * 0.1)] : 0, 1e-3);
    const prominence = 20 * Math.log10(Math.max(hit, 1e-6) / floor);
    let peak = 0;
    for (let k = s; k < Math.min(x.length, s + Math.round(0.05 * sr)); k++) peak = Math.max(peak, Math.abs(x[k]));
    if (prominence < 6) continue;
    const end = ons[j] + Math.min(maxLen, Math.max(0.06, decay * 1.5));
    out.push({ start: ons[j], end, kind, peak, prominence, score: 0.6 * Math.min(1, prominence / 30) + 0.4 * Math.min(1, peak), low: sp.low, mid: sp.mid, high: sp.high, centroid: sp.centroid, decay });
  }
  return out;
}

// the best hits of each kind: at most `per` of each, at least `gap` seconds apart (the same take is not offered six times)
export function bestHits(hits: Hit[], per = 6, gap = 0.5): Record<HitKind, Hit[]> {
  const res = { kick: [], snare: [], hat: [], open: [], perc: [] } as Record<HitKind, Hit[]>;
  for (const k of HIT_KINDS) {
    for (const h of hits.filter((x) => x.kind === k).sort((a, b) => b.score - a.score)) {
      if (res[k].length < per && res[k].every((o) => Math.abs(o.start - h.start) >= gap)) res[k].push(h);
    }
  }
  return res;
}

// the hit as a short sample: a 2 ms lead-in, a 5 ms fade at its end, peak at -1 dBFS
export function cutHit(x: Float32Array, sr: number, h: Hit): Float32Array {
  const a = Math.max(0, Math.round((h.start - 0.002) * sr)), b = Math.min(x.length, Math.round(h.end * sr));
  const out = x.slice(a, Math.max(a + 1, b));
  const fade = Math.min(out.length >> 1, Math.round(0.005 * sr));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 1e-6) { const g = 0.89 / peak; for (let i = 0; i < out.length; i++) out[i] *= g; }
  return out;
}

// the song's own groove: the steps of the 16-step bar where a kind of hit comes in at least `share` of the bars (the hits are taken on the grid, 0.35 of a step at most off it)
export type Groove = Record<HitKind, boolean[]>;
export function grooveOf(hits: Hit[], bpm: number, offset: number, share = 0.4): Groove {
  const res = { kick: Array(16).fill(false), snare: Array(16).fill(false), hat: Array(16).fill(false), open: Array(16).fill(false), perc: Array(16).fill(false) } as Groove;
  if (!(bpm > 0)) return res;
  const stepSec = 60 / bpm / 4;
  const bars = new Set<number>();
  const counts: Record<HitKind, number[]> = { kick: Array(16).fill(0), snare: Array(16).fill(0), hat: Array(16).fill(0), open: Array(16).fill(0), perc: Array(16).fill(0) };
  for (const h of hits) {
    const pos = (h.start - offset) / stepSec;
    const near = Math.round(pos);
    if (Math.abs(pos - near) > 0.35 || near < 0) continue;
    bars.add(Math.floor(near / 16));
    counts[h.kind][near % 16]++;
  }
  const n = Math.max(1, bars.size);
  for (let st = 0; st < 16; st++) {
    res.kick[st] = counts.kick[st] / n >= share;
    // the rest of the drums: a step is played when something other than a kick lands on it in a fifth of the bars (the classes are the least sure part, and a stem finds only some of the hits); it takes the class that landed there most
    const others = (["snare", "hat", "open", "perc"] as HitKind[]).map((k) => ({ k, c: counts[k][st] })).sort((a, b) => b.c - a.c);
    const total = others.reduce((t, o) => t + o.c, 0);
    if (total / n >= share * 0.5) res[others[0].k][st] = true;
  }
  return res;
}

// a texture: a steady stretch of 1, 2 or 4 bars of a stem that can be looped (low onset rate, even level)
export interface Texture { start: number; end: number; bars: number; score: number }
export function texturesOf(x: Float32Array, sr: number, bpm: number, offset: number, barsChoices: number[] = [2], count = 4): Texture[] {
  if (!(bpm > 0)) return [];
  const barSec = 240 / bpm;
  const fr = Math.round(0.02 * sr);
  const frames = Math.floor(x.length / fr);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let s = 0; for (let i = f * fr; i < (f + 1) * fr; i++) s += x[i] * x[i]; env[f] = Math.sqrt(s / fr); }
  const sorted = [...env].sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length * 0.75)] || 0;
  if (typical < 1e-4) return [];
  const ons = onsetsOf(x, sr);
  const cands: Texture[] = [];
  for (const bars of barsChoices) {
    const len = bars * barSec;
    for (let t = offset + Math.ceil((0.5 - offset) / barSec) * barSec; t + len + 0.2 < x.length / sr; t += barSec) {
      const f0 = Math.round(t / 0.02), f1 = Math.round((t + len) / 0.02);
      let m = 0;
      for (let f = f0; f < f1; f++) m += env[f];
      m /= f1 - f0;
      if (m < 0.35 * typical) continue; // too quiet to be a bed
      let v = 0;
      for (let f = f0; f < f1; f++) v += (env[f] - m) * (env[f] - m);
      const cv = Math.sqrt(v / (f1 - f0)) / m;
      const nOns = ons.filter((o) => o >= t && o < t + len).length;
      const score = 0.6 * (1 - Math.min(1, cv)) + 0.4 * (1 - Math.min(1, nOns / (bars * 8)));
      cands.push({ start: t, end: t + len, bars, score });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const out: Texture[] = [];
  for (const c of cands) if (out.length < count && out.every((o) => c.start >= o.end || c.end <= o.start)) out.push(c);
  return out;
}

// the stretch as a loop with no seam: the first 80 ms is blended (equal power) with the 80 ms that follow the end, so the end flows into the start
export function loopOf(x: Float32Array, sr: number, a: number, b: number, fadeSec = 0.08): Float32Array {
  const i0 = Math.round(a * sr), i1 = Math.round(b * sr);
  const len = i1 - i0;
  const xf = Math.min(Math.round(fadeSec * sr), len >> 2);
  const out = x.slice(i0, i1);
  for (let i = 0; i < xf; i++) {
    const k = (i + 0.5) / xf;
    const post = i1 + i < x.length ? x[i1 + i] : x[i0 + i]; // past the end of the stem: the start itself (a plain loop)
    out[i] = x[i0 + i] * Math.sin((Math.PI / 2) * k) + post * Math.cos((Math.PI / 2) * k);
  }
  return out;
}


// the same as hitsOf on a long stem, in pieces of `chunkSec` (with a second of context each side) so the page can breathe between them
export async function hitsOfChunked(x: Float32Array, sr: number, chunkSec = 20, pause: () => Promise<void> = async () => {}): Promise<Hit[]> {
  const out: Hit[] = [];
  const total = x.length / sr;
  for (let t0 = 0; t0 < total; t0 += chunkSec) {
    const a = Math.max(0, t0 - 1), b = Math.min(total, t0 + chunkSec + 1);
    for (const h of hitsOf(x.subarray(Math.round(a * sr), Math.round(b * sr)), sr)) {
      const start = h.start + a;
      if (start >= t0 && start < t0 + chunkSec) out.push({ ...h, start, end: h.end + a });
    }
    await pause();
  }
  return out;
}

// the swing of the drums: how late the hits on the off sixteenths fall, as a share of a sixteenth (0 = straight, 0.5 = very swung), from the median of hits that sit between the step and the next one
export function swingOf(hits: Hit[], bpm: number, offset: number): number {
  if (!(bpm > 0)) return 0;
  const stepSec = 60 / bpm / 4;
  const devs: number[] = [];
  for (const h of hits) {
    if (h.kind !== "hat" && h.kind !== "open") continue; // the hats carry the swing; a kick or a snare is on the beat
    const pos = (h.start - offset) / stepSec;
    const near = Math.round(pos - 0.2); // an off sixteenth lands anywhere from its step to half a step late
    if (near < 0 || near % 2 !== 1) continue;
    const dev = pos - near;
    if (dev > -0.25 && dev < 0.75) devs.push(dev);
  }
  if (devs.length < 8) return 0;
  devs.sort((a, b) => a - b);
  const med = devs[devs.length >> 1];
  return Math.max(0, Math.min(0.5, med < 0.04 ? 0 : med));
}

// the different grooves the song plays: first the groove of the whole song, then the stretches of `windowBars` bars that play something clearly different (grouped when alike), the most played first.
// A stem gives only some of the hits, so two stretches of the same groove never read exactly alike: they are grouped when 70 % of their steps agree.
export interface GrooveSection { groove: Groove; share: number; firstBar: number; whole: boolean }
const flat = (g: Groove): Set<string> => { const out = new Set<string>(); for (const k of HIT_KINDS) g[k].forEach((v, i) => { if (v) out.add(`${k}${i}`); }); return out; };
const alike = (a: Groove, b: Groove): number => { const x = flat(a), y = flat(b), u = new Set([...x, ...y]); return u.size === 0 ? 1 : [...x].filter((v) => y.has(v)).length / u.size; };
export function groovesOf(hits: Hit[], bpm: number, offset: number, windowBars = 8, count = 3): GrooveSection[] {
  if (!(bpm > 0) || hits.length === 0) return [];
  const whole = grooveOf(hits, bpm, offset);
  if (!whole.kick.some(Boolean) && !whole.snare.some(Boolean)) return [];
  const barSec = 240 / bpm;
  const nBars = Math.floor((Math.max(...hits.map((h) => h.start)) - offset) / barSec) + 1;
  const clusters: { groove: Groove; n: number; firstBar: number }[] = [];
  let total = 0;
  for (let b = 0; b + windowBars <= nBars; b += windowBars) {
    const t0 = offset + b * barSec, t1 = t0 + windowBars * barSec;
    const g = grooveOf(hits.filter((h) => h.start >= t0 - 0.05 && h.start < t1 - 0.05), bpm, t0);
    if (!g.kick.some(Boolean) && !g.snare.some(Boolean)) continue; // a stretch with no drums says nothing
    total++;
    if (alike(g, whole) >= 0.7) continue; // the song's own groove
    const c = clusters.find((q) => alike(q.groove, g) >= 0.7);
    if (c) c.n++; else clusters.push({ groove: g, n: 1, firstBar: b });
  }
  const variants = clusters.sort((a, b) => b.n - a.n || a.firstBar - b.firstBar).slice(0, count - 1).map((c) => ({ groove: c.groove, firstBar: c.firstBar, share: c.n / Math.max(1, total), whole: false }));
  return [{ groove: whole, share: 1 - variants.reduce((t, v) => t + v.share, 0), firstBar: 0, whole: true }, ...variants];
}
