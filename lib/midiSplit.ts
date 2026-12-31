import type { FNote } from "./midiFix";

export interface Zone { a: number; b: number; lo: number; hi: number }

export function inZone(notes: readonly FNote[], z: Zone | null): Set<FNote> {
  const out = new Set<FNote>();
  if (!z) return out;
  for (const n of notes) {
    if (n.t >= z.a && n.t < z.b && n.m >= z.lo && n.m <= z.hi) out.add(n);
  }
  return out;
}

export function bestCut(notes: readonly FNote[]): number | null {
  if (notes.length < 16) return null;
  const W = new Array<number>(128).fill(0);
  const WM = new Array<number>(128).fill(0);
  const WM2 = new Array<number>(128).fill(0);
  const C = new Array<number>(128).fill(0);
  let totalW = 0, totalWM = 0, totalWM2 = 0, totalCnt = 0;
  for (const note of notes) {
    const m = note.m;
    if (m < 0 || m > 127) continue;
    const w = Math.sqrt(Math.max(0, Math.min(4, note.d)));
    W[m] = (W[m] ?? 0) + w;
    WM[m] = (WM[m] ?? 0) + w * m;
    WM2[m] = (WM2[m] ?? 0) + w * m * m;
    C[m] = (C[m] ?? 0) + 1;
    totalW += w;
    totalWM += w * m;
    totalWM2 += w * m * m;
    totalCnt += 1;
  }
  if (totalCnt < 16 || totalW <= 0) return null;
  const occ: number[] = [];
  for (let p = 0; p < 128; p++) if ((C[p] ?? 0) > 0) occ.push(p);
  let bestScore = -1, bestC = 0, bestGap = 0;
  let bestWl = 0, bestSl = 0, bestSql = 0;
  let bestWh = 0, bestSh = 0, bestSqh = 0;
  let wl = 0, sl = 0, sql = 0, cl = 0;
  const minSide = 0.15 * totalCnt;
  for (let i = 0; i + 1 < occ.length; i++) {
    const p = occ[i] as number;
    wl += W[p] ?? 0;
    sl += WM[p] ?? 0;
    sql += WM2[p] ?? 0;
    cl += C[p] ?? 0;
    const q = occ[i + 1] as number;
    const gap = q - p;
    if (gap <= 1) continue; // empty trough required
    const ch = totalCnt - cl;
    if (cl < minSide || ch < minSide) continue;
    const wh = totalW - wl;
    if (wl <= 0 || wh <= 0) continue;
    const sh = totalWM - sl;
    const sqh = totalWM2 - sql;
    const muL = sl / wl;
    const muH = sh / wh;
    const delta = muH - muL;
    const score = (wl * wh / (totalW * totalW)) * delta * delta;
    const eps = 1e-12;
    if (score > bestScore + eps || (Math.abs(score - bestScore) <= eps && gap > bestGap)) {
      bestScore = score;
      bestGap = gap;
      bestC = (p + q) / 2;
      bestWl = wl;
      bestSl = sl;
      bestSql = sql;
      bestWh = wh;
      bestSh = sh;
      bestSqh = sqh;
    }
  }
  if (bestScore < 0 || bestWl <= 0 || bestWh <= 0) return null;
  const muL = bestSl / bestWl;
  const muH = bestSh / bestWh;
  const varL = Math.max(0, bestSql / bestWl - muL * muL);
  const varH = Math.max(0, bestSqh / bestWh - muH * muH);
  const intra = (bestWl * varL + bestWh * varH) / (bestWl + bestWh);
  const std = Math.max(1, Math.sqrt(Math.max(0, intra)));
  if (muH - muL < 2.2 * std) return null;
  return bestC;
}

export function parentOf(name: string): string {
  const m = /^(.*) ([1-9]\d*)$/.exec(name);
  if (m && Number(m[2]) >= 2) return m[1] ?? name;
  return name;
}

export function isChild(name: string): boolean {
  const m = /^(.*) ([1-9]\d*)$/.exec(name);
  return !!m && Number(m[2]) >= 2;
}

export function childName(name: string, used: readonly string[]): string {
  const base = parentOf(name);
  const set = new Set(used);
  for (let k = 2; ; k++) {
    const cand = `${base} ${k}`;
    if (!set.has(cand)) return cand;
  }
}

export interface Heard { t: number; v: number }

export function gaps(notes: readonly FNote[], heard: readonly Heard[], floor = 0.25, min = 1): [number, number][] {
  if (!heard.length) return [];
  const vals = heard.map(h => h.v).sort((a, b) => a - b);
  const idx = Math.min(vals.length - 1, Math.max(0, Math.ceil(vals.length * 0.95) - 1));
  const p95 = vals[idx] ?? 0;
  if (!(p95 > 0)) return [];
  const th = floor * p95;
  const TOL = 0.25;
  const ivs: [number, number][] = notes.map(n => [n.t - TOL, n.t + n.d + TOL]);
  ivs.sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const [s, e] of ivs) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) {
      if (e > last[1]) last[1] = e;
    } else {
      merged.push([s, e]);
    }
  }
  const runs: [number, number][] = [];
  let curStart: number | null = null;
  let curEnd = 0;
  let badCount = 0;
  let badSilent = true;
  const flush = (): void => {
    if (curStart !== null) {
      if (curEnd - curStart >= min) runs.push([curStart, curEnd]);
      curStart = null;
    }
  };
  let pi = 0;
  for (let i = 0; i < heard.length; i++) {
    const h = heard[i] as Heard;
    const a = h.t;
    let b = a;
    const nxt = heard[i + 1];
    if (nxt) {
      b = nxt.t;
    } else {
      const prv = heard[i - 1];
      if (prv) b = h.t + (h.t - prv.t);
    }
    while (pi < merged.length) {
      const cur = merged[pi] as [number, number];
      if (cur[1] <= a) pi++; else break;
    }
    const cur = merged[pi];
    const overlap = !!cur && cur[0] < b && cur[1] > a;
    const loud = h.v > 0 && h.v >= th;
    const good = loud && b > a && !overlap;
    if (good) {
      if (curStart === null) {
        curStart = a; curEnd = b; badCount = 0; badSilent = true;
      } else if (badCount === 0) {
        curEnd = b;
      } else if (badCount === 1 && badSilent) {
        curEnd = b; badCount = 0; badSilent = true;
      } else {
        flush();
        curStart = a; curEnd = b; badCount = 0; badSilent = true;
      }
    } else if (curStart !== null) {
      badCount++;
      const silent = !loud && !overlap;
      if (!silent) badSilent = false;
    }
  }
  flush();
  return runs;
}

export function selfTest(): void {
  const ok = (cond: boolean, msg: string): void => { if (!cond) throw new Error(msg); };

  const low: FNote[] = [];
  for (let i = 0; i < 10; i++) low.push({ t: i, d: 1, m: 39 + (i % 3), v: 0.8 });
  const high: FNote[] = [];
  for (let i = 0; i < 10; i++) high.push({ t: 10 + i, d: 1, m: 71 + (i % 3), v: 0.8 });
  const notes: FNote[] = [...low, ...high];
  const notesSnap = JSON.stringify(notes);

  const cut = bestCut(notes);
  ok(cut !== null && cut > 48 && cut < 68, "bestCut bimodal");
  ok(bestCut(notes.slice(0, 10)) === null, "bestCut ten notes");

  const uniform: FNote[] = [];
  for (let i = 0; i < 20; i++) uniform.push({ t: i, d: 1, m: 40 + i, v: 0.8 });
  const uniformSnap = JSON.stringify(uniform);
  ok(bestCut(uniform) === null, "bestCut uniform");

  const z0: FNote = { t: 1, d: 1, m: 60, v: 0.5 };
  const zNotes: FNote[] = [
    z0,
    { t: 2, d: 1, m: 60, v: 0.5 },
    { t: 1.5, d: 1, m: 61, v: 0.5 },
    { t: 1.5, d: 1, m: 59, v: 0.5 }
  ];
  const zSnap = JSON.stringify(zNotes);
  const zs = inZone(zNotes, { a: 1, b: 2, lo: 60, hi: 60 });
  ok(zs.size === 1 && zs.has(z0), "inZone refs and bounds");
  ok(inZone(zNotes, null).size === 0, "inZone null");

  ok(parentOf("Guitare 2") === "Guitare", "parentOf child");
  ok(parentOf("Guitare") === "Guitare", "parentOf base");
  ok(isChild("Guitare 2") && !isChild("Guitare"), "isChild");
  ok(childName("Guitare", ["Guitare 2"]) === "Guitare 3", "childName next");
  ok(childName("Guitare 2", []) === "Guitare 2", "childName restart");

  const gNotes: FNote[] = [];
  for (let t = 0; t < 8; t++) gNotes.push({ t, d: 1, m: 60, v: 0.5 });
  for (let t = 12; t < 20; t++) gNotes.push({ t, d: 1, m: 60, v: 0.5 });
  const heard: Heard[] = [];
  for (let t = 0; t <= 20; t += 0.5) heard.push({ t, v: 1 });
  const gSnap = JSON.stringify(gNotes);
  const hSnap = JSON.stringify(heard);

  const gp = gaps(gNotes, heard, 0.25, 1);
  const first = gp[0];
  ok(gp.length === 1 && first !== undefined &&
    Math.abs(first[0] - 8.25) <= 0.5 && Math.abs(first[1] - 11.75) <= 0.5, "gaps passage");
  const mute = heard.map(h => ({ t: h.t, v: 0 }));
  ok(gaps(gNotes, mute).length === 0, "gaps mute");
  ok(gaps(gNotes, []).length === 0, "gaps empty heard");

  ok(JSON.stringify(notes) === notesSnap, "notes mutated");
  ok(JSON.stringify(uniform) === uniformSnap, "uniform mutated");
  ok(JSON.stringify(zNotes) === zSnap, "zone notes mutated");
  ok(JSON.stringify(gNotes) === gSnap, "gap notes mutated");
  ok(JSON.stringify(heard) === hSnap, "heard mutated");
}
