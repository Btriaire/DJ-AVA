// The deep analysis of the stems for the Remix, done once when the stems are loaded: per stem, how loud, how bright and how busy every bar is.
// Part 1 here: the measures. (The proposals made from them come next.)

export interface HopFeatures { power: number[]; bright: number[]; flux: number[] } // one value per hop of hopSamples samples

// Per hop of hopSamples samples: the mean square (channels averaged in power), the brightness (the energy of the first difference over the energy,
// which rises with the high frequencies), and the flux (how much louder than the hop before: the attacks).
export function hopFeatures(channels: Float32Array[], hopSamples: number): HopFeatures {
  const hop = Math.floor(hopSamples);
  const out: HopFeatures = { power: [], bright: [], flux: [] };
  if (channels.length === 0 || !(hop >= 1)) return out;
  const n = Math.min(...channels.map((c) => c.length));
  let prevRms = 0;
  for (let a = 0; a < n; a += hop) {
    const b = Math.min(n, a + hop);
    let e = 0, d = 0;
    for (const ch of channels) {
      let last = a > 0 ? ch[a - 1] : 0;
      for (let i = a; i < b; i++) { const x = ch[i]; e += x * x; const q = x - last; d += q * q; last = x; }
    }
    const len = (b - a) * channels.length;
    const power = e / len;
    const rms = Math.sqrt(power);
    out.power.push(power);
    out.bright.push(e > 1e-12 ? d / e : 0);
    out.flux.push(Math.max(0, rms - prevRms) / (prevRms + 1e-4)); // relative rise: a snare after quiet counts more than a swell
    prevRms = rms;
  }
  return out;
}

export interface BarFeatures { start: number; end: number; power: number; bright: number; onsets: number } // power: mean square; onsets: attacks in the bar

// The features of one stem grouped by bar (bars of 4 beats on the beat grid): power and brightness averaged, attacks counted (a hop whose flux is over `onsetFlux`).
export function barFeatures(f: HopFeatures, hopSec: number, bpm: number, offset: number, duration: number, onsetFlux = 0.5): BarFeatures[] {
  if (!(hopSec > 0) || !(bpm > 0) || !(duration > 0) || f.power.length === 0) return [];
  const barSec = 240 / bpm;
  const first = Math.ceil((0.001 - offset) / barSec); // the first bar line at or after 0
  const bars: BarFeatures[] = [];
  const measure = (start: number, end: number): BarFeatures => {
    const i0 = Math.floor(start / hopSec), i1 = Math.min(f.power.length, Math.max(i0 + 1, Math.ceil(Math.min(end, duration) / hopSec)));
    let p = 0, br = 0, on = 0, n = 0;
    for (let i = i0; i < i1; i++) { p += f.power[i]; br += f.bright[i]; if (f.flux[i] > onsetFlux) on++; n++; }
    return { start, end: Math.min(end, duration), power: n ? p / n : 0, bright: n ? br / n : 0, onsets: on };
  };
  const firstLine = offset + first * barSec;
  if (firstLine > 0.05) bars.push(measure(0, firstLine)); // what comes before the first bar line is a bar of its own, so the bars cover the song from 0
  for (let k = first; ; k++) {
    const start = Math.max(0, offset + k * barSec), end = offset + (k + 1) * barSec;
    if (start >= duration - 0.25 * barSec) break;
    bars.push(measure(start, end));
  }
  return bars;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Part 2: what the measures say about the song. Thresholds are the ones fixed with Chinoix (relative to each stem's own 90th percentile,
// so "active" means the same thing from one song to the next).
export type InsightKind = "drop" | "hook" | "break" | "breakdown" | "voice" | "drums" | "build" | "bassless";
export interface Insight { id: string; kind: InsightKind; startBar: number; endBar: number; startSec: number; endSec: number; score: number; text: string }
export interface SongAnalysis {
  bars: { start: number; end: number; rel: Record<string, number>; mix: number; alone: string | null }[]; // rel: dB under the stem's own 90th percentile; mix: the mix against the sum of the 90th percentiles
  insights: Insight[];
  prefer: { drop: number[]; break: number[]; build: number[]; verse: number[] }; // song seconds where each role should take its source from, best first
}

const clip = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const db = (lin: number) => 10 * Math.log10(Math.max(lin, 1e-12));
const q90 = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(0.9 * (s.length - 1))] : 0; };
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

// the first of the four stems that exist, in the order the song uses them
const STEMS = ["drums", "bass", "other", "vocals"] as const;

function slope(y: number[]): number {
  const n = y.length;
  if (n < 2) return 0;
  const xm = (n - 1) / 2, ym = mean(y);
  let a = 0, b = 0;
  for (let k = 0; k < n; k++) { a += (k - xm) * (y[k] - ym); b += (k - xm) ** 2; }
  return b > 0 ? a / b : 0;
}

// runs of bars where flag is true, runs closer than `gap` bars merged, kept when at least `min` bars long: [start, end) pairs
function runs(flag: boolean[], min: number, gap: number): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  while (i < flag.length) {
    if (!flag[i]) { i++; continue; }
    let j = i;
    while (j < flag.length && flag[j]) j++;
    if (out.length && i - out[out.length - 1][1] <= gap) out[out.length - 1][1] = j; else out.push([i, j]);
    i = j;
  }
  return out.filter(([a, b]) => b - a >= min);
}

export function analyzeSong(stemBars: Record<string, BarFeatures[]>, bpm: number): SongAnalysis | null {
  const names = STEMS.filter((s) => stemBars[s] && stemBars[s].length > 0);
  if (names.length < 2 || !(bpm > 0)) return null;
  const n = Math.min(...names.map((s) => stemBars[s].length));
  if (n < 4) return null;
  const barSec = 240 / bpm;
  const P: Record<string, number[]> = {}, Q: Record<string, number> = {}, R: Record<string, number[]> = {}, Ln: Record<string, number[]> = {}, Dn: Record<string, number[]> = {}, lin: Record<string, number[]> = {};
  for (const s of names) {
    const bars = stemBars[s].slice(0, n);
    lin[s] = bars.map((b) => b.power);
    P[s] = lin[s].map(db);
    Q[s] = q90(P[s]);
    R[s] = P[s].map((p) => p - Q[s]);
    const qb = q90(bars.map((b) => b.bright)), qd = q90(bars.map((b) => b.onsets / 4));
    Ln[s] = bars.map((b) => (qb > 0 ? clip(b.bright / qb, 0, 2) : 0));
    Dn[s] = bars.map((b) => (qd > 0 ? clip(b.onsets / 4 / qd, 0, 2) : 0));
    if (Q[s] < -55) { R[s] = R[s].map(() => -90); } // a stem that is nearly silent all song is absent
  }
  const get = (s: string, arr: Record<string, number[]>, i: number) => (arr[s] ? arr[s][i] : -90);
  const qSum = names.reduce((a, s) => a + Math.pow(10, Q[s] / 10), 0);
  const mix = Array.from({ length: n }, (_, i) => db(names.reduce((a, s) => a + lin[s][i], 0) / qSum));
  const active = (s: string, i: number) => get(s, R, i) >= -12;
  const aloneOf = (i: number): string | null => {
    for (const s of names) if (active(s, i) && names.every((t) => t === s || get(t, R, i) <= -18)) return s;
    return null;
  };
  const bars = Array.from({ length: n }, (_, i) => ({ start: stemBars[names[0]][i].start, end: stemBars[names[0]][i].end, rel: Object.fromEntries(names.map((s) => [s, R[s][i]])), mix: mix[i], alone: aloneOf(i) }));
  const sec = (bar: number) => bars[Math.min(n - 1, bar)].start;
  const fmt = (a: number, b: number) => `mesures ${a + 1}–${b} (${b - a} mesures, ${Math.round((b - a) * barSec)} s à ${Math.round(bpm)} BPM)`;
  const mk = (kind: InsightKind, a: number, b: number, score: number, text: string): Insight => ({ id: `${kind}-${a}`, kind, startBar: a, endBar: b, startSec: sec(a), endSec: b >= n ? bars[n - 1].end : sec(b), score: Math.round(score), text });
  const insights: Insight[] = [];
  const pres = (s: string, blk: number[]) => clip((median(blk.map((i) => get(s, R, i))) + 18) / 18, 0, 1);
  const W = 8;

  // DROP: the 8-bar block with batterie and basse present, the highest power, the brightest and the busiest
  const scoreDrop = (a: number) => {
    const blk = Array.from({ length: W }, (_, k) => a + k);
    const pD = pres("drums", blk), pB = pres("bass", blk);
    if (!names.includes("drums") || !names.includes("bass") || pD < 0.35 || pB < 0.35) return -1;
    const H = Math.min(pD, pB), Pw = clip((median(blk.map((i) => mix[i])) + 18) / 18, 0, 1);
    const Bl = clip((0.5 * mean(blk.map((i) => get("drums", Ln, i))) + 0.5 * mean(blk.map((i) => get("other", Ln, i)))) / 1.5, 0, 1);
    const A = clip(0.7 * mean(blk.map((i) => get("drums", Dn, i))) + 0.3 * mean(blk.map((i) => get("bass", Dn, i))), 0, 1);
    return 100 * (0.35 * H + 0.25 * Pw + 0.15 * Bl + 0.25 * A);
  };
  if (n >= W) {
    let best = -1, at = -1;
    for (let a = 0; a + W <= n; a++) { const sc = scoreDrop(a); if (sc > best) { best = sc; at = a; } }
    if (best >= 65) {
      const blk = Array.from({ length: W }, (_, k) => at + k);
      insights.push(mk("drop", at, at + W, best, `Drop proposé : ${fmt(at, at + W)}, batterie et basse actives, mix à ${median(blk.map((i) => mix[i])).toFixed(1)} dB du maximum, attaques de batterie ${mean(blk.map((i) => get("drums", Dn, i))).toFixed(1)}× la référence.`));
    }
    // BREAK: no drums, harmony and voice present; BREAKDOWN when the voice is gone too
    let bestBr = -1, atBr = -1, inst = false;
    for (let a = 0; a + W <= n; a++) {
      const blk = Array.from({ length: W }, (_, k) => a + k);
      const rD = median(blk.map((i) => get("drums", R, i))), absD = clip((-12 - rD) / 12, 0, 1);
      if (absD < 0.5) continue;
      if (median(blk.map((i) => mix[i])) < -15 || a + W > n - 4) continue; // a fade-out is an outro, not a break
      const low = 1 - clip(mean(blk.map((i) => get("drums", Dn, i))), 0, 1), pO = pres("other", blk), pV = pres("vocals", blk);
      const noVoice = median(blk.map((i) => get("vocals", R, i))) <= -18;
      const sc = noVoice ? 100 * (0.55 * absD + 0.35 * pO + 0.1 * low) : 100 * (0.45 * absD + 0.25 * pO + 0.2 * pV + 0.1 * low);
      if (sc >= 60 && sc > bestBr) { bestBr = sc; atBr = a; inst = noVoice; }
    }
    if (bestBr >= 60) {
      const blk = Array.from({ length: W }, (_, k) => atBr + k);
      const absD = Math.round(-median(blk.map((i) => get("drums", R, i))));
      insights.push(mk(inst ? "breakdown" : "break", atBr, atBr + W, bestBr, inst ? `Breakdown instrumental : ${fmt(atBr, atBr + W)}, batterie à −${absD} dB sous son niveau fort, harmonie active, voix absente.` : `Break : ${fmt(atBr, atBr + W)}, batterie à −${absD} dB sous son niveau fort, harmonie et voix présentes.`));
    }
  }

  // HOOK: the section that comes back (8 bars, else 4), found by the distance between the 12-number description of each window
  const vec = (i: number) => names.length === 4 ? STEMS.flatMap((s) => [clip((get(s, R, i) + 30) / 30, 0, 1), get(s, Ln, i) / 2, get(s, Dn, i) / 2]) : names.flatMap((s) => [clip((get(s, R, i) + 30) / 30, 0, 1), get(s, Ln, i) / 2, get(s, Dn, i) / 2]);
  const v = Array.from({ length: n }, (_, i) => vec(i));
  const findHook = (w: number, thr: number) => {
    if (n < 2 * w) return null;
    const m = Array.from({ length: n - w + 1 }, (_, i) => v[i].map((_, d) => mean(Array.from({ length: w }, (_, k) => v[i + k][d]))));
    const dist = (i: number, j: number) => Math.sqrt(m[i].reduce((a, x, d) => a + (x - m[j][d]) ** 2, 0)) / Math.sqrt(m[i].length / 12 || 1);
    // the closest pairs first: a window that matches another one exactly is where a section really starts, not a blend of two sections
    const pairs: { i: number; j: number; d: number }[] = [];
    for (let i = 0; i < m.length; i++) for (let j = i + w; j < m.length; j++) { const d = dist(i, j); if (d <= thr) pairs.push({ i, j, d }); }
    pairs.sort((x, y) => x.d - y.d || x.i - y.i);
    const used = new Set<number>();
    const med = (s: number, name: string) => median(Array.from({ length: w }, (_, k) => get(name, R, s + k)));
    const occ = (s: number) => med(s, "vocals") + 0.5 * med(s, "other") + 0.2 * mean(Array.from({ length: w }, (_, k) => get("drums", Dn, s + k)));
    let best: { starts: number[]; score: number; d: number } | null = null;
    for (const { i } of pairs) {
      if (used.has(i)) continue;
      const near = Array.from({ length: m.length }, (_, j) => j).filter((j) => j !== i && dist(i, j) <= thr).sort((x, y) => dist(i, x) - dist(i, y) || x - y);
      const starts = [i];
      for (const j of near) if (!used.has(j) && starts.every((s) => Math.abs(j - s) >= w)) starts.push(j);
      if (starts.length < 2) continue;
      starts.forEach((s) => { for (let k = 0; k < w; k++) used.add(s + k); });
      const inner = starts.filter((s) => s >= 8 && s + w <= n - 8);
      const pool = inner.length ? inner : starts;
      const pick = pool.reduce((a, s) => (occ(s) > occ(a) + 1e-9 || (Math.abs(occ(s) - occ(a)) <= 1e-9 && s < a) ? s : a), pool[0]);
      const sc = starts.length * 1000 + med(pick, "vocals") * 10 + med(pick, "other");
      if (!best || sc > best.score) best = { starts: [pick, ...starts.filter((s) => s !== pick)], score: sc, d: mean(starts.filter((s) => s !== i).map((s) => dist(i, s))) };
    }
    return best;
  };
  const hook = findHook(8, 0.2) ?? findHook(4, 0.15);
  if (hook) {
    const w = n >= 16 && findHook(8, 0.2) ? 8 : 4;
    const a = hook.starts[0];
    insights.push(mk("hook", a, a + w, Math.min(100, 100 - hook.d * 200), `Refrain à boucler : ${fmt(a, a + w)}, répété ${hook.starts.length}× (débuts : mesures ${hook.starts.map((s) => s + 1).sort((x, y) => x - y).join(", ")}), similarité ${hook.d.toFixed(2)}.`));
  }

  // BUILD: 8 (else 4) bars where the mix climbs
  const findBuild = (w: number) => {
    let best: { a: number; gain: number; sl: number } | null = null;
    for (let a = 0; a + w <= n; a++) {
      const y = mix.slice(a, a + w), aP = slope(y), gain = y[w - 1] - y[0];
      const aD = slope(Array.from({ length: w }, (_, k) => get("drums", Dn, a + k) / 1)), aB = slope(Array.from({ length: w }, (_, k) => get("other", Ln, a + k)));
      const support = (aD >= 0.03 && aB >= -0.01) || (aB >= 0.01 && aD >= -0.01);
      const maxStep = Math.max(...y.slice(1).map((x, k) => x - y[k]));
      // a climb, not a jump: no single bar may carry most of the rise
      if (aP >= 0.5 && gain >= 2 && support && maxStep <= 0.6 * gain && (!best || gain > best.gain)) best = { a, gain, sl: aP };
    }
    return best;
  };
  const bld = findBuild(8) ?? findBuild(4);
  if (bld) {
    const w = findBuild(8) ? 8 : 4;
    insights.push(mk("build", bld.a, bld.a + w, clip(40 + bld.gain * 6, 0, 100), `Montée naturelle : ${fmt(bld.a, bld.a + w)}, +${bld.gain.toFixed(1)} dB de puissance (${bld.sl.toFixed(1)} dB par mesure).`));
  }

  // VOICE ALONE (4 bars at least) and DRUMS ALONE (2 bars at least)
  for (const [a, b] of runs(bars.map((x) => x.alone === "vocals"), 4, 1)) insights.push(mk("voice", a, b, 70, `Voix seule : ${fmt(a, b)}, voix active, batterie, basse et reste à −18 dB sous leur niveau fort.`));
  for (const [a, b] of runs(bars.map((x) => x.alone === "drums"), 2, 2)) insights.push(mk("drums", a, b, 60, `Batterie seule : ${fmt(a, b)}, batterie active, les autres pistes à −18 dB sous leur niveau fort.`));

  // BASS GONE for 4 bars or more (and back): the return of the bass is a drop that comes by itself
  if (names.includes("bass")) {
    for (const [a, b] of runs(bars.map((x) => (x.rel.bass ?? 0) <= -18 && x.mix >= -15), 4, 1)) {
      const back = b < n && (bars[b].rel.bass ?? -90) >= -12 ? ` La basse revient mesure ${b + 1} : un drop naturel.` : "";
      insights.push(mk("bassless", a, b, 65, `Passage sans basse : ${fmt(a, b)}, basse à −18 dB sous son niveau fort ou moins.${back}`));
    }
  }

  const first = (kind: InsightKind) => insights.filter((x) => x.kind === kind).sort((x, y) => y.score - x.score).map((x) => x.startSec);
  return { bars, insights: insights.sort((x, y) => x.startBar - y.startBar), prefer: { drop: [...first("drop"), ...insights.filter((x) => x.kind === "bassless" && x.endBar < n).map((x) => x.endSec)], break: [...first("breakdown"), ...first("break"), ...first("bassless")], build: first("build"), verse: first("hook") } };
}
