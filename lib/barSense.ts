export interface Hit { at: number; m: number; v: number }
export interface Tone { at: number; d: number; m: number; v: number }
export interface Sensed { bars: number[]; ratio: number; turn: number; sure: number }

interface Span { s: number; e: number; p: number; v: number }

function pitchClass(m: number): number {
  const k = Math.round(m);
  return ((k % 12) + 12) % 12;
}

function mod4(i: number): number {
  return ((i % 4) + 4) % 4;
}

function nearPlace(x: number): number {
  const r = Math.round(x);
  if (Math.abs(x - r) >= 0.2) return -1;
  return mod4(r);
}

function beatAt(bars: readonly number[], t: number): number {
  const n = bars.length;
  if (n < 2) return 0;
  let i: number;
  if (t <= bars[0]) i = 0;
  else if (t >= bars[n - 1]) i = n - 2;
  else {
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (bars[mid] <= t) lo = mid;
      else hi = mid;
    }
    i = lo < n - 1 ? lo : n - 2;
  }
  const span = bars[i + 1] - bars[i];
  if (!(span > 0)) return 4 * i;
  return 4 * (i + (t - bars[i]) / span);
}

function addHist(score: number[], h: readonly number[], weight: number): void {
  let sum = 0;
  for (let k = 0; k < 4; k++) sum += h[k];
  if (!(sum > 0)) return;
  for (let k = 0; k < 4; k++) score[k] += weight * h[k] / sum;
}

function envelope(raw: readonly number[]): number[] {
  const n = raw.length;
  const tmp = new Array<number>(n).fill(0);
  const ker = [0.25, 0.6, 1, 0.6, 0.25];
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let d = -2; d <= 2; d++) {
      const j = i + d;
      if (j >= 0 && j < n) s += raw[j] * ker[d + 2];
    }
    tmp[i] = s;
  }
  const pref = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) pref[i + 1] = pref[i] + tmp[i];
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const lo = i - 50 < 0 ? 0 : i - 50;
    const hi = i + 50 > n ? n : i + 50;
    const ma = (pref[hi] - pref[lo]) / 100;
    out[i] = tmp[i] - ma;
  }
  return out;
}

function repeatEnvelopes(drums: readonly Hit[], tones: readonly Tone[]): number[][] {
  let maxCell = 0;
  for (const h of drums) {
    const c = Math.round(h.at * 50);
    if (c > maxCell) maxCell = c;
  }
  for (const t of tones) {
    const c = Math.round(t.at * 50);
    if (c > maxCell) maxCell = c;
  }
  const n = maxCell + 1;
  const raw: number[][] = [
    new Array<number>(n).fill(0),
    new Array<number>(n).fill(0),
    new Array<number>(n).fill(0),
    new Array<number>(n).fill(0)
  ];
  for (const h of drums) {
    const c = Math.round(h.at * 50);
    if (c < 0 || c >= n) continue;
    if (h.m === 0) raw[0][c] += h.v;
    else if (h.m >= 1 && h.m <= 3) raw[1][c] += h.v;
    else if (h.m > 3) raw[2][c] += h.v;
  }
  for (const t of tones) {
    const c = Math.round(t.at * 50);
    if (c < 0 || c >= n) continue;
    raw[3][c] += t.v;
  }
  return [envelope(raw[0]), envelope(raw[1]), envelope(raw[2]), envelope(raw[3])];
}

function autocorrAtBar(e: readonly number[], b: number): number {
  let den = 0;
  for (let i = 0; i < e.length; i++) den += e[i] * e[i];
  if (!(den > 0)) return 0;
  const L = 12000 / b;
  if (!(L > 0)) return 0;
  const rad = Math.max(1, Math.ceil(L * 0.01));
  const c = Math.round(L);
  let best = -Infinity;
  for (let lag = Math.max(1, c - rad); lag <= c + rad; lag++) {
    let num = 0;
    const lim = e.length - lag;
    for (let i = 0; i < lim; i++) num += e[i] * e[i + lag];
    const val = num / den;
    if (val > best) best = val;
  }
  return best === -Infinity ? 0 : best;
}

function bestWindowCoherence(hs: readonly Hit[], l: number, r: number, b: number): number {
  let best = 0;
  for (let k = 0; k < 18; k++) {
    const bb = b * (0.982 + 0.002 * k);
    const w0 = 2 * Math.PI * bb / 60;
    let re1 = 0;
    let im1 = 0;
    let re2 = 0;
    let im2 = 0;
    let re4 = 0;
    let im4 = 0;
    let sw = 0;
    for (let i = l; i < r; i++) {
      const h = hs[i];
      const w = h.v * (h.m <= 3 ? 1.5 : 0.7);
      const a = w0 * h.at;
      const co = Math.cos(a);
      const si = Math.sin(a);
      const co2 = co * co - si * si;
      const si2 = 2 * si * co;
      const co4 = co2 * co2 - si2 * si2;
      const si4 = 2 * si2 * co2;
      re1 += w * co;
      im1 += w * si;
      re2 += w * co2;
      im2 += w * si2;
      re4 += w * co4;
      im4 += w * si4;
      sw += w;
    }
    if (sw > 0) {
      const c1 = Math.sqrt(re1 * re1 + im1 * im1) / sw;
      const c2 = Math.sqrt(re2 * re2 + im2 * im2) / sw;
      const c4 = Math.sqrt(re4 * re4 + im4 * im4) / sw;
      const s = (c1 + c2 + c4) / 3;
      if (s > best) best = s;
    }
  }
  return best;
}

function windowMean(hs: readonly Hit[], end: number, b: number): number {
  if (!(end > 12)) return 0;
  let l = 0;
  let r = 0;
  let sum = 0;
  let cnt = 0;
  for (let a = 0; a < end - 12; a += 20) {
    while (l < hs.length && hs[l].at < a) l++;
    if (r < l) r = l;
    while (r < hs.length && hs[r].at < a + 24) r++;
    if (r - l >= 12) {
      sum += bestWindowCoherence(hs, l, r, b);
      cnt++;
    }
  }
  return cnt > 0 ? sum / cnt : 0;
}

function fitFor(b: number, hs: readonly Hit[], end: number, envs: readonly (readonly number[])[]): number {
  const wm = windowMean(hs, end, b);
  let rep = 0;
  for (let k = 0; k < envs.length; k++) rep += autocorrAtBar(envs[k], b);
  rep /= envs.length > 0 ? envs.length : 1;
  return wm + Math.max(0, rep);
}

export function tempoRatio(bpm: number, drums: readonly Hit[], tones: readonly Tone[]): number {
  if (drums.length < 64 || !(bpm > 0)) return 1;
  let end = 0;
  for (const h of drums) if (h.at > end) end = h.at;
  for (const t of tones) {
    const e = t.at + t.d;
    if (e > end) end = e;
  }
  const hs = drums.slice().sort((x, y) => x.at - y.at);
  const envs = repeatEnvelopes(drums, tones);
  const cands = [1, 3 / 4, 4 / 3, 2 / 3, 3 / 2, 3 / 5, 5 / 3, 4 / 5, 5 / 4];
  let fit1 = -Infinity;
  let bestR = 1;
  let bestFit = -Infinity;
  let bestAdj = -Infinity;
  for (const r of cands) {
    const b = bpm * r;
    if (r !== 1 && (b < 58 || b > 180)) continue;
    const fit = fitFor(b, hs, end, envs);
    if (r === 1) fit1 = fit;
    const adj = fit * (r === 1 ? 1 : 0.8);
    if (adj > bestAdj) {
      bestAdj = adj;
      bestFit = fit;
      bestR = r;
    }
  }
  const r = bestR !== 1 && bestFit >= 0.5 && bestFit >= fit1 + 0.25 ? bestR : 1, fast = bpm * r;
  // read twice too fast: two of these bars come back far better than one (measured on 226 songs: +.18 to +.32 on the three that are, under +.05 elsewhere)
  const again = (b: number): number => envs.reduce((a, e) => a + autocorrAtBar(e, b), 0) / envs.length;
  return fast > 150 && again(fast / 2) > again(fast) + 0.15 ? r / 2 : r;
}

export function trackBeats(bpm: number, drums: readonly Hit[]): number[] {
  if (drums.length === 0 || !(bpm > 0)) return [];
  let maxAt = 0;
  for (const h of drums) if (h.at > maxAt) maxAt = h.at;
  const n = Math.round(maxAt * 100) + 1;
  const raw = new Array<number>(n).fill(0);
  for (const h of drums) {
    const c = Math.round(h.at * 100);
    if (c < 0 || c >= n) continue;
    const w = h.v * (h.m <= 1 ? 2 : h.m <= 3 ? 1.4 : 0.7);
    raw[c] += w;
  }
  const period = 6000 / bpm;
  const sigma = period / 32;
  const rad = Math.max(1, Math.ceil(sigma * 4));
  const ker = new Array<number>(2 * rad + 1).fill(0);
  let ksum = 0;
  for (let d = -rad; d <= rad; d++) {
    const g = Math.exp(-0.5 * (d / sigma) * (d / sigma));
    ker[d + rad] = g;
    ksum += g;
  }
  const smooth = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let d = -rad; d <= rad; d++) {
      const j = i + d;
      if (j >= 0 && j < n) s += raw[j] * ker[d + rad];
    }
    smooth[i] = s / ksum;
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += smooth[i];
  mean /= n;
  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = smooth[i] - mean;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / n);
  if (!(std > 0)) return [];
  const local = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) local[i] = smooth[i] / std;
  const cum = new Array<number>(n).fill(0);
  const back = new Array<number>(n).fill(-1);
  for (let t = 0; t < n; t++) {
    const lo = Math.max(0, Math.ceil(t - 2 * period));
    const hi = Math.min(t - 1, Math.floor(t - period / 2));
    let add = 0;
    let bp = -1;
    if (lo <= hi) {
      let bv = -Infinity;
      for (let p = lo; p <= hi; p++) {
        const ratio = (t - p) / period;
        if (!(ratio > 0)) continue;
        const lg = Math.log(ratio);
        const val = cum[p] - 100 * lg * lg;
        if (val > bv) {
          bv = val;
          bp = p;
        }
      }
      if (bv > 0) add = bv;
      else bp = -1;
    }
    cum[t] = local[t] + add;
    back[t] = bp;
  }
  const from = Math.max(0, n - Math.round(period));
  let best = -Infinity;
  let start = n - 1;
  for (let t = from; t < n; t++) {
    if (cum[t] > best) {
      best = cum[t];
      start = t;
    }
  }
  const idx: number[] = [];
  let cur = start;
  while (cur >= 0) {
    idx.push(cur);
    cur = back[cur];
  }
  idx.reverse();
  const out = new Array<number>(idx.length);
  for (let i = 0; i < idx.length; i++) out[i] = idx[i] / 100;
  return out;
}

export function firstBeat(
  bars: readonly number[],
  drums: readonly Hit[],
  bass: readonly Tone[],
  others: readonly Tone[]
): { turn: number; sure: number } {
  if (bars.length < 2) return { turn: 0, sure: 0 };
  const hitBeats = new Array<number>(drums.length);
  for (let i = 0; i < drums.length; i++) hitBeats[i] = beatAt(bars, drums[i].at);
  let late = 0;
  let totalV = 0;
  for (const d of drums) totalV += d.v;
  if (drums.length > 0 && totalV > 0) {
    let best = -Infinity;
    let bestOff = 0;
    for (let k = 0; k < 41; k++) {
      const off = -0.5 + k * 0.025;
      let s = 0;
      for (let i = 0; i < drums.length; i++) {
        s += drums[i].v * Math.cos(2 * Math.PI * (hitBeats[i] - off));
      }
      if (s > best) {
        best = s;
        bestOff = off;
      }
    }
    late = bestOff;
  }
  const score = [0, 0, 0, 0];

  // Bass note changes.
  if (bass.length > 8) {
    const sorted = bass.slice().sort((a, b) => a.at - b.at);
    const h = [0, 0, 0, 0];
    let prev = -1;
    for (const note of sorted) {
      const p = pitchClass(note.m);
      if (p !== prev) {
        const place = nearPlace(beatAt(bars, note.at) - late);
        if (place >= 0) h[place] += 1;
        prev = p;
      }
    }
    addHist(score, h, 1);
  }

  // Chord-change novelty per beat.
  if (others.length > 20) {
    const spans: Span[] = [];
    let minI = Infinity;
    let maxI = -Infinity;
    const allNotes = [...others, ...bass];
    for (const note of allNotes) {
      const s = beatAt(bars, note.at) - late + 0.12;
      const e = beatAt(bars, note.at + note.d) - late + 0.12;
      if (e > s) {
        spans.push({ s, e, p: pitchClass(note.m), v: note.v });
        const fi = Math.floor(s);
        const li = Math.ceil(e) - 1;
        if (fi < minI) minI = fi;
        if (li > maxI) maxI = li;
      }
    }
    if (spans.length > 0 && minI <= maxI) {
      const count = maxI - minI + 1;
      const vecs = new Array<number[]>(count);
      for (let i = 0; i < count; i++) vecs[i] = new Array<number>(12).fill(0);
      for (const sp of spans) {
        const i0 = Math.max(minI, Math.floor(sp.s));
        const i1 = Math.min(maxI, Math.ceil(sp.e) - 1);
        for (let i = i0; i <= i1; i++) {
          const ov = Math.min(sp.e, i + 1) - Math.max(sp.s, i);
          if (ov > 0) vecs[i - minI][sp.p] += ov * sp.v;
        }
      }
      for (let i = 0; i < count; i++) {
        const c = vecs[i];
        let l2 = 0;
        for (let p = 0; p < 12; p++) l2 += c[p] * c[p];
        if (l2 > 0) {
          const inv = 1 / Math.sqrt(l2);
          for (let p = 0; p < 12; p++) c[p] *= inv;
        }
      }
      const h = [0, 0, 0, 0];
      for (let i = minI; i <= maxI; i++) {
        const left = new Array<number>(12).fill(0);
        const right = new Array<number>(12).fill(0);
        for (let off = -2; off <= -1; off++) {
          const idx = i + off - minI;
          if (idx >= 0 && idx < count) {
            const c = vecs[idx];
            for (let p = 0; p < 12; p++) left[p] += c[p];
          }
        }
        for (let off = 0; off <= 1; off++) {
          const idx = i + off - minI;
          if (idx >= 0 && idx < count) {
            const c = vecs[idx];
            for (let p = 0; p < 12; p++) right[p] += c[p];
          }
        }
        let ln2 = 0;
        let rn2 = 0;
        let dot = 0;
        for (let p = 0; p < 12; p++) {
          ln2 += left[p] * left[p];
          rn2 += right[p] * right[p];
          dot += left[p] * right[p];
        }
        if (ln2 > 0 && rn2 > 0) {
          let cos = dot / Math.sqrt(ln2 * rn2);
          if (cos > 1) cos = 1;
          if (cos < -1) cos = -1;
          const nov = 1 - cos;
          h[mod4(i)] += nov * nov;
        }
      }
      addHist(score, h, 1.2);
    }
  }

  // Long notes.
  {
    const h = [0, 0, 0, 0];
    for (const note of others) {
      const b0 = beatAt(bars, note.at);
      const b1 = beatAt(bars, note.at + note.d);
      const len = b1 - b0;
      if (len > 1.7) {
        const place = nearPlace(b0 - late);
        if (place >= 0) h[place] += note.v * Math.min(4, len);
      }
    }
    addHist(score, h, 0.4);
  }

  // Snare and clap parity.
  {
    const h = [0, 0, 0, 0];
    for (let i = 0; i < drums.length; i++) {
      const d = drums[i];
      if (d.m === 1 || d.m === 2) {
        const place = nearPlace(hitBeats[i] - late);
        if (place >= 0) h[place] += d.v;
      }
    }
    const p = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) p[k] = h[k] + h[(k + 2) % 4];
    let mx = p[0];
    for (let k = 1; k < 4; k++) if (p[k] > mx) mx = p[k];
    const hist = [mx - p[0], mx - p[1], mx - p[2], mx - p[3]];
    addHist(score, hist, 0.8);
  }

  // Kicks.
  {
    const h = [0, 0, 0, 0];
    for (let i = 0; i < drums.length; i++) {
      const d = drums[i];
      if (d.m === 0) {
        const place = nearPlace(hitBeats[i] - late);
        if (place >= 0) h[place] += d.v;
      }
    }
    addHist(score, h, 0.3);
  }

  let total = 0;
  for (let k = 0; k < 4; k++) total += score[k];
  if (!(total > 0)) return { turn: 0, sure: 0 };
  const sorted = score.slice().sort((a, b) => b - a);
  const best = sorted[0];
  const second = sorted[1];
  let turn = 0;
  for (let k = 1; k < 4; k++) {
    if (score[k] > score[turn]) turn = k;
  }
  return { turn, sure: (best - second) / total };
}

export function senseBars(
  bars: readonly number[],
  bpm: number,
  drums: readonly Hit[],
  bass: readonly Tone[],
  others: readonly Tone[]
): Sensed {
  const tones = [...bass, ...others];
  const ratio = tempoRatio(bpm, drums, tones);
  let work: number[];
  const lens = bars.slice(1).map((x, i) => x - bars[i]).sort((x, y) => x - y), usual = lens[lens.length >> 1] ?? 0;
  if (ratio === 1 && bars.length >= 8 && Math.abs((usual * bpm) / 240 - 1) < 0.04) { // else they come from another tempo
    work = bars.slice();
  } else {
    const beats = trackBeats(bpm * ratio, drums);
    work = [];
    for (let i = 0; i < beats.length; i += 4) work.push(beats[i]);
    if (work.length < 8) return { bars: bars.slice(), ratio: 1, turn: 0, sure: 0 };
  }
  const fb = firstBeat(work, drums, bass, others);
  const turn = fb.turn;
  const sure = fb.sure;
  if (!(turn > 0)) return { bars: work, ratio, turn, sure };
  const n = work.length;
  if (n < 2) return { bars: work, ratio, turn: 0, sure: 0 };
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    out[i] = work[i] + (work[i + 1] - work[i]) * turn / 4;
  }
  const lastLen = work[n - 1] - work[n - 2];
  out[n - 1] = work[n - 1] + lastLen * turn / 4;
  if (2 * out[0] - out[1] >= 0) out.unshift(2 * out[0] - out[1]); // no bar of the start is lost
  return { bars: out, ratio, turn, sure };
}

export function selfTest(): void {
  const check = (ok: boolean, msg: string): void => {
    if (!ok) throw new Error(msg);
  };
  const marks = (start: number, step: number, count: number): number[] =>
    Array.from({ length: count }, (_, i) => start + i * step);
  const make = (bpm: number, at: number, count: number): { bars: number[]; drums: Hit[]; bass: Tone[]; others: Tone[] } => {
    const beat = 60 / bpm;
    const barLen = 4 * beat;
    const pitches = [45, 41, 48, 43];
    const drums: Hit[] = [];
    const bass: Tone[] = [];
    const others: Tone[] = [];
    let n = 0;
    const jitter = (): number => ((n++ % 11) - 5) * 0.001;
    for (let b = 0; b < count; b++) {
      const t0 = at + b * barLen;
      const pitch = pitches[b % 4];
      for (let e = 0; e < 8; e++) {
        const t = t0 + (e * beat) / 2;
        drums.push({ at: t + jitter(), m: 4, v: 0.5 });
        if (e % 2 === 0) {
          const beatIndex = e / 2;
          drums.push({ at: t + jitter(), m: 0, v: 0.9 });
          if (beatIndex === 1 || beatIndex === 3) drums.push({ at: t + jitter(), m: 1, v: 0.8 });
        }
      }
      if (b % 8 === 0) drums.push({ at: t0 + jitter(), m: 7, v: 0.7 });
      bass.push({ at: t0 + jitter(), d: 1.8 * beat, m: pitch, v: 0.8 });
      bass.push({ at: t0 + 2 * beat + jitter(), d: 1.8 * beat, m: pitch, v: 0.8 });
      others.push({ at: t0 + jitter(), d: 3.8 * beat, m: pitch + 12, v: 0.6 });
      others.push({ at: t0 + jitter(), d: 3.8 * beat, m: pitch + 16, v: 0.6 });
      others.push({ at: t0 + jitter(), d: 3.8 * beat, m: pitch + 19, v: 0.6 });
    }
    drums.sort((a, b) => a.at - b.at);
    bass.sort((a, b) => a.at - b.at);
    others.sort((a, b) => a.at - b.at);
    const bars = Array.from({ length: count }, (_, i) => at + i * barLen);
    return { bars, drums, bass, others };
  };
  const nearGrid = (h: number, start: number, step: number, tol: number): boolean => {
    const k = Math.round((h - start) / step);
    return Math.abs(h - (start + k * step)) <= tol;
  };
  const song = make(120, 0.5, 40);
  const s1 = senseBars(song.bars, 120, song.drums, song.bass, song.others);
  check(s1.ratio === 1, "1: correct bars must keep ratio 1");
  check(s1.turn === 0, "1: correct bars must keep turn 0");
  check(s1.bars.length === song.bars.length && s1.bars.every((h, i) => h === song.bars[i]), "1: correct bars must be unchanged");
  for (const k of [1, 2, 3]) {
    const late = song.bars.map((h) => h + k * 0.5);
    const r = senseBars(late, 120, song.drums, song.bass, song.others);
    const inside = r.bars.filter(h => h >= 0.5 - 0.03 && h < 0.5 + 40 * 2);
    check(inside.length > 0 && inside.every(h => nearGrid(h, 0.5, 2, 0.03)), `2: bars ${k} beat(s) late must align within 0.03 s`);
  }
  const off = marks(0.5, 1.5, 40);
  const s3 = senseBars(off, 160, song.drums, song.bass, song.others);
  check(Math.abs(s3.ratio - 0.75) < 1e-9, "3: bpm 160 on a 120 song must give ratio 0.75");
  const mid3 = s3.bars.slice(1, -2);
  check(mid3.length > 0 && mid3.every(h => nearGrid(h, 0.5, 2, 0.04)), "3: corrected bars must align within 0.04 s");
  const s4 = senseBars(off, 120, song.drums, song.bass, song.others);
  check(s4.ratio === 1, "4: bpm 120 on a 120 song must give ratio 1");
  const mid4 = s4.bars.slice(1, -2);
  check(mid4.length > 0 && mid4.every(h => nearGrid(h, 0.5, 2, 0.04)), "4: wrong 1.5 s bars must be replaced within 0.04 s");
  const plain = marks(0, 2, 40);
  const s5 = senseBars(plain, 120, [], [], []);
  check(s5.sure === 0, "5: no drums and no notes must give sure 0");
  check(s5.bars.length === plain.length && s5.bars.every((h, i) => h === plain[i]), "5: no drums and no notes must leave bars unchanged");
}
