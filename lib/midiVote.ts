// Music repeats itself: bars that are alike vote on each other. A weak note heard in one of them only is a ghost, a note missing in one of them only is a hole; bestLoop finds the passage that stands for the song.
export interface VNote { t: number; d: number; m: number; v: number }
export interface Voted { notes: VNote[]; removed: number; added: number; backed: number }

interface E { t: number; d: number; m: number; v: number; x: number }
interface Bar { b: number; notes: E[]; byPitch: Map<number, number[]>; n: number }
interface Cand { bar: number; sim: number; x: number; d: number; m: number; v: number }
interface Win { start: number; keys: Map<string, number[]>; n: number; play: number }

const MATCH_TOL = 0.14;
const SIM_MIN = 0.55;
const MAX_GROUP = 12;
const BAR_LEN = 4;

function median(vals: number[]): number {
  const a = vals.slice().sort((x, y) => x - y);
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

function toV(e: E): VNote {
  return { t: e.t, d: e.d, m: e.m, v: e.v };
}

function buildBars(notes: readonly VNote[]): Map<number, Bar> {
  const bars = new Map<number, Bar>();
  for (const n of notes) {
    const b = Math.floor((n.t + 0.06) / BAR_LEN);
    const x = n.t - BAR_LEN * b;
    let bar = bars.get(b);
    if (!bar) {
      bar = { b, notes: [], byPitch: new Map(), n: 0 };
      bars.set(b, bar);
    }
    bar.notes.push({ t: n.t, d: n.d, m: n.m, v: n.v, x });
  }
  for (const bar of bars.values()) {
    bar.n = bar.notes.length;
    for (let i = 0; i < bar.n; i++) {
      const m = bar.notes[i].m;
      let arr = bar.byPitch.get(m);
      if (!arr) { arr = []; bar.byPitch.set(m, arr); }
      arr.push(i);
    }
    for (const arr of bar.byPitch.values()) {
      arr.sort((i, j) => bar.notes[i].x - bar.notes[j].x || i - j);
    }
  }
  return bars;
}

function countMatches(a: Bar, b: Bar): number {
  let count = 0;
  for (const [m, ia] of a.byPitch) {
    const ib = b.byPitch.get(m);
    if (!ib) continue;
    let p = 0, q = 0;
    while (p < ia.length && q < ib.length) {
      const dx = a.notes[ia[p]].x - b.notes[ib[q]].x;
      if (Math.abs(dx) <= MATCH_TOL) { count++; p++; q++; }
      else if (dx < 0) p++;
      else q++;
    }
  }
  return count;
}

function matchBars(a: Bar, b: Bar): { pairs: [number, number][] } {
  const pairs: [number, number][] = [];
  for (const [m, ia] of a.byPitch) {
    const ib = b.byPitch.get(m);
    if (!ib) continue;
    let p = 0, q = 0;
    while (p < ia.length && q < ib.length) {
      const dx = a.notes[ia[p]].x - b.notes[ib[q]].x;
      if (Math.abs(dx) <= MATCH_TOL) { pairs.push([ia[p], ib[q]]); p++; q++; }
      else if (dx < 0) p++;
      else q++;
    }
  }
  return { pairs };
}

function isWeak(bar: Bar, k: number, drums: boolean): boolean {
  const e = bar.notes[k];
  if (e.v >= 0.55) return false;
  if (drums) return true;
  if (e.d < 0.6) return true;
  for (let j = 0; j < bar.n; j++) {
    if (j === k) continue;
    const o = bar.notes[j];
    const dm = Math.abs(o.m - e.m);
    if ((dm === 12 || dm === 24) && o.v > e.v &&
        Math.abs(o.x - e.x) <= MATCH_TOL && o.d >= e.d) return true;
  }
  return false;
}

function covers(bar: Bar, m: number, x: number): boolean {
  for (const n of bar.notes) {
    if (n.m === m && n.x < x && n.x + n.d > x) return true;
  }
  return false;
}

function clusterCandidates(arr: Cand[]): Cand[][] {
  const sorted = arr.slice().sort((a, b) => a.x - b.x || a.bar - b.bar);
  const clusters: Cand[][] = [];
  for (const c of sorted) {
    if (clusters.length === 0) { clusters.push([c]); continue; }
    const last = clusters[clusters.length - 1];
    const med = median(last.map(v => v.x));
    if (Math.abs(c.x - med) <= MATCH_TOL) last.push(c);
    else clusters.push([c]);
  }
  return clusters;
}

function processBar(
  bar: Bar,
  grp: { bar: Bar; sim: number }[],
  drums: boolean
): { notes: VNote[]; removed: number; added: number; kept: E[] } {
  const sumSim = grp.reduce((s, g) => s + g.sim, 0);
  const support = new Array<number>(bar.n).fill(0);
  const cands: Cand[] = [];
  for (const g of grp) {
    const { pairs } = matchBars(bar, g.bar);
    const matched = new Set<number>();
    for (const [ai, bj] of pairs) {
      support[ai] += g.sim;
      matched.add(bj);
    }
    for (let k = 0; k < g.bar.n; k++) {
      if (matched.has(k)) continue;
      const e = g.bar.notes[k];
      cands.push({ bar: g.bar.b, sim: g.sim, x: e.x, d: e.d, m: e.m, v: e.v });
    }
  }

  const removedSet = new Set<number>();
  if (sumSim > 0) {
    for (let k = 0; k < bar.n; k++) {
      const sup = support[k] / sumSim;
      if (sup < 0.2 && isWeak(bar, k, drums)) removedSet.add(k);
    }
  }

  const added: VNote[] = [];
  if (sumSim > 0) {
    let allow = true;
    if (!drums) {
      const medN = median(grp.map(g => g.bar.n));
      if (bar.n < medN / 2) allow = false;
    }
    if (allow) {
      const byM = new Map<number, Cand[]>();
      for (const c of cands) {
        let arr = byM.get(c.m);
        if (!arr) { arr = []; byM.set(c.m, arr); }
        arr.push(c);
      }
      for (const [m, arr] of byM) {
        const clusters = clusterCandidates(arr);
        for (const cl of clusters) {
          const seen = new Set<number>();
          let ssum = 0;
          for (const c of cl) {
            if (seen.has(c.bar)) continue;
            seen.add(c.bar);
            ssum += c.sim;
          }
          if (ssum / sumSim >= 0.7 && seen.size >= 3) {
            const mx = median(cl.map(c => c.x));
            if (!drums && covers(bar, m, mx)) continue;
            if (!drums && bar.notes.some((e, k) => !removedSet.has(k) && support[k] / sumSim < 0.2 && Math.abs(e.x - mx) <= MATCH_TOL)) continue; // another note was played there this time: a variation, not a hole
            added.push({
              t: BAR_LEN * bar.b + mx,
              d: median(cl.map(c => c.d)),
              m,
              v: 0.9 * median(cl.map(c => c.v))
            });
          }
        }
      }
    }
  }

  const kept: E[] = [];
  const out: VNote[] = [];
  for (let k = 0; k < bar.n; k++) {
    if (removedSet.has(k)) continue;
    const e = bar.notes[k];
    kept.push(e);
    out.push(toV(e));
  }
  for (const n of added) out.push(n);
  return { notes: out, removed: removedSet.size, added: added.length, kept };
}

export function vote(notes: readonly VNote[], o: { drums: boolean }): Voted {
  const all = buildBars(notes);
  const eligible: Bar[] = [];
  for (const bar of all.values()) if (bar.n >= 2) eligible.push(bar);
  eligible.sort((a, b) => a.b - b.b);

  const E = eligible.length;
  const sims: number[][] = Array.from({ length: E }, () => new Array<number>(E).fill(0));
  for (let i = 0; i < E; i++) {
    for (let j = i + 1; j < E; j++) {
      const c = countMatches(eligible[i], eligible[j]);
      const s = 2 * c / (eligible[i].n + eligible[j].n);
      sims[i][j] = s;
      sims[j][i] = s;
    }
  }

  const groups: number[][] = Array.from({ length: E }, () => []);
  for (let i = 0; i < E; i++) {
    const bi = eligible[i].b;
    const g: number[] = [];
    for (let j = 0; j < E; j++) {
      if (j !== i && sims[i][j] >= SIM_MIN) g.push(j);
    }
    g.sort((a, b) => {
      const ds = sims[i][b] - sims[i][a];
      if (ds !== 0) return ds;
      const da = Math.abs(eligible[a].b - bi);
      const db = Math.abs(eligible[b].b - bi);
      if (da !== db) return da - db;
      return eligible[a].b - eligible[b].b;
    });
    groups[i] = g.slice(0, MAX_GROUP);
  }

  const idxByBar = new Map<number, number>();
  eligible.forEach((bar, i) => idxByBar.set(bar.b, i));

  const resultByBar = new Map<number, VNote[]>();
  const keptAll: { b: number; x: number; m: number }[] = [];
  let removed = 0;
  let added = 0;

  for (const bar of all.values()) {
    const i = idxByBar.get(bar.b);
    if (i === undefined || groups[i].length < 3) {
      resultByBar.set(bar.b, bar.notes.map(e => toV(e)));
      for (const e of bar.notes) keptAll.push({ b: bar.b, x: e.x, m: e.m });
      continue;
    }
    const grp = groups[i].map(j => ({ bar: eligible[j], sim: sims[i][j] }));
    const res = processBar(bar, grp, o.drums);
    resultByBar.set(bar.b, res.notes);
    removed += res.removed;
    added += res.added;
    for (const e of res.kept) keptAll.push({ b: bar.b, x: e.x, m: e.m });
  }

  const out: VNote[] = [];
  for (const arr of resultByBar.values()) for (const n of arr) out.push(n);
  out.sort((a, b) => a.t - b.t || a.m - b.m || a.d - b.d || a.v - b.v);

  let backed = 0;
  if (keptAll.length > 0) {
    const allByPitch = new Map<number, { b: number; x: number }[]>();
    for (const bar of all.values()) {
      for (const e of bar.notes) {
        let arr = allByPitch.get(e.m);
        if (!arr) { arr = []; allByPitch.set(e.m, arr); }
        arr.push({ b: bar.b, x: e.x });
      }
    }
    for (const arr of allByPitch.values()) arr.sort((a, b) => a.x - b.x || a.b - b.b);

    let confirmed = 0;
    for (const k of keptAll) {
      const arr = allByPitch.get(k.m);
      if (!arr) continue;
      let lo = 0, hi = arr.length;
      const low = k.x - MATCH_TOL;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr[mid].x < low) lo = mid + 1;
        else hi = mid;
      }
      let ok = false;
      for (let p = lo; p < arr.length && arr[p].x <= k.x + MATCH_TOL; p++) {
        if (arr[p].b !== k.b) { ok = true; break; }
      }
      if (ok) confirmed++;
    }
    backed = confirmed / keptAll.length;
  }

  return { notes: out, removed, added, backed };
}

function countSorted(xs: number[], ys: number[]): number {
  let i = 0, j = 0, n = 0;
  while (i < xs.length && j < ys.length) {
    const dx = xs[i] - ys[j];
    if (Math.abs(dx) <= MATCH_TOL) { n++; i++; j++; }
    else if (dx < 0) i++;
    else j++;
  }
  return n;
}

function simWin(a: Win, b: Win): number {
  const denom = a.n + b.n;
  if (denom === 0) return 0;
  let matches = 0;
  const small = a.keys.size <= b.keys.size ? a : b;
  const large = small === a ? b : a;
  for (const [key, xs] of small.keys) {
    const ys = large.keys.get(key);
    if (ys) matches += countSorted(xs, ys);
  }
  return 2 * matches / denom;
}

export function bestLoop(
  parts: { role: string; notes: VNote[] }[],
  bars = 4
): { start: number; notes: VNote[][] } | null {
  if (parts.length === 0) return null;
  let minT = Infinity;
  let maxT = -Infinity;
  let total = 0;
  for (const p of parts) {
    for (const n of p.notes) {
      total++;
      if (n.t < minT) minT = n.t;
      if (n.t > maxT) maxT = n.t;
    }
  }
  if (total === 0) return null;
  const L = bars * BAR_LEN;
  if (!(L > 0)) return null;

  const startMin = Math.floor(minT / L) * L;
  const startMax = Math.floor(maxT / L) * L;
  const wins: Win[] = [], span = (startMax - startMin) / L + 1, weight = parts.reduce((a, p) => a + Math.sqrt(p.notes.length), 0);

  for (let s = startMin; s <= startMax; s += L) {
    const keys = new Map<string, number[]>();
    const inWin = new Array<number>(parts.length).fill(0);
    let count = 0;
    const end = s + L;
    for (let pi = 0; pi < parts.length; pi++) {
      for (const n of parts[pi].notes) {
        if (n.t < s || n.t >= end) continue;
        count++;
        inWin[pi]++;
        const key = pi + ":" + n.m;
        let arr = keys.get(key);
        if (!arr) { arr = []; keys.set(key, arr); }
        arr.push(n.t - s);
      }
    }
    if (count === 0) continue;
    for (const arr of keys.values()) arr.sort((a, b) => a - b);
    wins.push({ start: s, keys, n: count, play: parts.reduce((a, p, pi) => a + Math.sqrt(p.notes.length) * Math.min(1, inWin[pi] / (p.notes.length / span)), 0) / weight }); // each part as full as it usually is; one of ten notes does not choose the passage
  }
  if (wins.length === 0) return null;

  const W = wins.length;
  const sums = new Array<number>(W).fill(0);
  for (let i = 0; i < W; i++) {
    for (let j = i + 1; j < W; j++) {
      const s = simWin(wins[i], wins[j]);
      sums[i] += s;
      sums[j] += s;
    }
  }

  let best = 0;
  let bestScore = sums[0] * wins[0].play;
  for (let i = 1; i < W; i++) {
    const sc = sums[i] * wins[i].play;
    if (sc > bestScore) { bestScore = sc; best = i; }
  }

  const start = wins[best].start;
  const end = start + L;
  const out: VNote[][] = parts.map(p => {
    const arr: VNote[] = [];
    for (const n of p.notes) {
      if (n.t < start || n.t >= end) continue;
      arr.push({
        t: n.t - start,
        d: Math.min(n.d, end - n.t),
        m: n.m,
        v: n.v
      });
    }
    return arr;
  });
  return { start, notes: out };
}

export function selfTest(): void {
  // Repeated 16 bar bass line with one ghost in bar 5 and one hole in bar 9.
  const bass: VNote[] = [];
  for (let b = 0; b < 16; b++) {
    for (let k = 0; k < 4; k++) {
      if (b === 8 && k === 2) continue;
      bass.push({ t: b * 4 + k, d: 1, m: 40, v: 0.8 });
    }
  }
  bass.push({ t: 4 * 4 + 0.5, d: 0.2, m: 40, v: 0.35 });
  const r1 = vote(bass, { drums: false });
  if (r1.removed !== 1 || r1.added !== 1 || r1.notes.length !== bass.length) {
    throw new Error("selfTest: repeated bass ghost/hole was not repaired exactly");
  }

  // Strong different note in bar 7 must never be removed.
  const strong: VNote[] = [];
  for (let b = 0; b < 8; b++) {
    for (let k = 0; k < 4; k++) strong.push({ t: b * 4 + k, d: 1, m: 40, v: 0.8 });
  }
  const st = 6 * 4 + 0.5;
  strong.push({ t: st, d: 0.2, m: 50, v: 0.9 });
  const r2 = vote(strong, { drums: false });
  if (r2.removed !== 0 || !r2.notes.some(n => n.m === 50 && Math.abs(n.t - st) < 1e-9)) {
    throw new Error("selfTest: strong different note was removed");
  }

  // A song of 3 different bars must not be changed.
  const diff: VNote[] = [
    { t: 0, d: 1, m: 60, v: 0.8 }, { t: 1, d: 1, m: 60, v: 0.8 }, { t: 2, d: 1, m: 60, v: 0.8 },
    { t: 4.5, d: 1, m: 62, v: 0.8 }, { t: 5.5, d: 1, m: 62, v: 0.8 }, { t: 6.5, d: 1, m: 62, v: 0.8 },
    { t: 8.25, d: 1, m: 64, v: 0.8 }, { t: 9.25, d: 1, m: 64, v: 0.8 }, { t: 10.25, d: 1, m: 64, v: 0.8 }
  ];
  const r3 = vote(diff, { drums: false });
  if (r3.removed !== 0 || r3.added !== 0 || r3.notes.length !== diff.length) {
    throw new Error("selfTest: song of 3 different bars was changed");
  }

  // A A A B (4 bars each): best loop must start in an A.
  const loopNotes: VNote[] = [];
  for (let b = 0; b < 16; b++) {
    const m = b < 12 ? 40 : 50;
    for (let k = 0; k < 4; k++) loopNotes.push({ t: b * 4 + k, d: 0.5, m, v: 0.8 });
  }
  const bl = bestLoop([{ role: "bass", notes: loopNotes }], 4);
  if (!bl) throw new Error("selfTest: bestLoop returned null for A A A B");
  if (!(bl.start === 0 || bl.start === 16 || bl.start === 32)) {
    throw new Error("selfTest: bestLoop of A A A B did not start in an A");
  }
}
