// lib/midiFix.ts
// Manual correction layer for one MIDI track.
// Time unit: beats (quarter notes); one bar = 4 beats.

export interface FNote { t: number; d: number; m: number; v: number; c?: number } // c: how sure the reading was
export interface Fix { del: FNote[]; add: FNote[] }
export type Fixes = Record<string, Fix>;

const BAR = 4;
const NEAR = 0.15; // beat tolerance when locating del/add targets
const TOL = 0.002; // identity tolerance
const EPS = 1e-9;

export const UNSURE = 0.3; // measured on scripts/midi-bench.ts: 85 % of the notes pointed at are wrong, and nearly half of the wrong ones are found
export const DOUBT = { weak: 0.35, alone: 0.25, off: 0.25, jump: 0.25, shadow: 0.3 };

function cp(n: FNote): FNote {
  return n.c === undefined ? { t: n.t, d: n.d, m: n.m, v: n.v } : { t: n.t, d: n.d, m: n.m, v: n.v, c: n.c };
}

function byTM(a: FNote, b: FNote): number {
  return a.t - b.t || a.m - b.m;
}

function sortTM(notes: readonly FNote[]): FNote[] {
  const out = notes.map(cp);
  out.sort(byTM);
  return out;
}

// Index of the closest note with same pitch within tol, or -1
function closest(list: readonly FNote[], m: number, t: number, tol: number): number {
  let bi = -1;
  let bd = Infinity;
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (n.m !== m) continue;
    const dt = Math.abs(n.t - t);
    if (dt <= tol + EPS && dt < bd) { bd = dt; bi = i; }
  }
  return bi;
}

export function applyFix(notes: readonly FNote[], fix?: Fix): FNote[] {
  const out: FNote[] = notes.map(cp);
  if (fix) {
    for (const dn of fix.del) {
      const i = closest(out, dn.m, dn.t, NEAR);
      if (i >= 0) out.splice(i, 1);
    }
    const add: FNote[] = []; // apart: two repeated notes added close together are two notes
    for (const an of fix.add) {
      const i = closest(out, an.m, an.t, NEAR);
      if (i >= 0) out.splice(i, 1);
      add.push(cp(an));
    }
    out.push(...add);
  }
  out.sort(byTM);
  return out;
}

// Pitch -> sorted indices helper
function pitchIdx(list: readonly FNote[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (let i = 0; i < list.length; i++) {
    const key = list[i].m;
    let a = map.get(key);
    if (!a) { a = []; map.set(key, a); }
    a.push(i);
  }
  map.forEach((a) => a.sort((i, j) => list[i].t - list[j].t || i - j));
  return map;
}

// Find and consume the closest unused matching note (same m, t/d/v within tol)
function takeMatch(idx: Map<number, number[]>, list: readonly FNote[], used: Uint8Array, target: FNote, tol: number): number {
  const a = idx.get(target.m);
  if (!a) return -1;
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[a[mid]].t < target.t - tol) lo = mid + 1;
    else hi = mid;
  }
  let best = -1;
  let bd = Infinity;
  for (let k = lo; k < a.length; k++) {
    const j = a[k];
    const x = list[j];
    if (x.t > target.t + tol) break;
    if (used[j]) continue;
    if (Math.abs(x.d - target.d) > tol) continue;
    if (Math.abs(x.v - target.v) > tol) continue;
    const dt = Math.abs(x.t - target.t);
    if (dt < bd) { bd = dt; best = j; }
  }
  if (best >= 0) used[best] = 1;
  return best;
}

function splitDiff(before: readonly FNote[], after: readonly FNote[]): { gone: FNote[]; fresh: FNote[] } {
  const tol = TOL + EPS;
  const idx = pitchIdx(after);
  const used = new Uint8Array(after.length);
  const ord = before.map((_, i) => i).sort((i, j) => before[i].m - before[j].m || before[i].t - before[j].t || i - j);
  const gone: FNote[] = [];
  for (const i of ord) {
    if (takeMatch(idx, after, used, before[i], tol) < 0) gone.push(before[i]);
  }
  const fresh: FNote[] = [];
  for (let i = 0; i < after.length; i++) if (!used[i]) fresh.push(after[i]);
  return { gone, fresh };
}

export function diffFix(before: readonly FNote[], after: readonly FNote[], old?: Fix): Fix {
  const tol = TOL + EPS;
  const oldDel = old ? old.del : [];
  const oldAdd = old ? old.add : [];
  const { gone, fresh } = splitDiff(before, after);
  const idx = pitchIdx(oldAdd);
  const usedAdd = new Uint8Array(oldAdd.length);
  const delOut: FNote[] = [];
  for (const x of oldDel) delOut.push(cp(x));
  for (const g of gone) {
    // A gone note produced by an old add: just drop that add, do not delete from auto
    if (takeMatch(idx, oldAdd, usedAdd, g, tol) >= 0) continue;
    delOut.push(cp(g));
  }
  const addOut: FNote[] = [];
  for (let i = 0; i < oldAdd.length; i++) if (!usedAdd[i]) addOut.push(cp(oldAdd[i]));
  for (const f of fresh) {
    // A note given back as it was: forget that it had been taken out
    const i = delOut.findIndex((x) => x.m === f.m && Math.abs(x.t - f.t) <= tol && Math.abs(x.d - f.d) <= tol && Math.abs(x.v - f.v) <= tol);
    if (i >= 0) delOut.splice(i, 1);
    else addOut.push(cp(f));
  }
  return { del: delOut, add: addOut };
}

function cleanNote(u: unknown): FNote | null {
  if (typeof u !== "object" || u === null) return null;
  const o = u as Record<string, unknown>;
  const t = o["t"];
  const d = o["d"];
  const m = o["m"];
  const v = o["v"];
  if (typeof t !== "number" || !Number.isFinite(t) || t < 0) return null;
  if (typeof d !== "number" || !Number.isFinite(d) || d < 0) return null;
  if (typeof m !== "number" || !Number.isFinite(m) || Math.floor(m) !== m || m < 0 || m > 127) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return { t, d, m, v: v < 0 ? 0 : v > 1 ? 1 : v };
}

function cleanList(u: unknown): FNote[] {
  const out: FNote[] = [];
  if (!Array.isArray(u)) return out;
  for (const item of u) {
    if (out.length >= 4000) break;
    const n = cleanNote(item);
    if (n) out.push(n);
  }
  return out;
}

const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function cleanFixes(x: unknown): Fixes {
  const out: Fixes = {};
  if (typeof x !== "object" || x === null || Array.isArray(x)) return out;
  const src = x as Record<string, unknown>;
  let count = 0;
  for (const raw of Object.keys(src)) {
    const name = raw.slice(0, 40);
    if (!name || BAD_KEYS.has(raw) || BAD_KEYS.has(name)) continue;
    const val = src[raw];
    if (typeof val !== "object" || val === null) continue;
    const f = val as Record<string, unknown>;
    const del = cleanList(f["del"]);
    const add = cleanList(f["add"]);
    if (del.length === 0 && add.length === 0) continue;
    if (Object.prototype.hasOwnProperty.call(out, name)) {
      out[name] = { del, add };
      continue;
    }
    if (count >= 16) continue;
    out[name] = { del, add };
    count++;
  }
  return out;
}

function med(vals: readonly number[]): number {
  const a = vals.slice().sort((x, y) => x - y);
  const n = a.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? a[(n - 1) >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

function hasNearPos(a: readonly number[], pos: number, tol: number): boolean {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < pos - tol) lo = mid + 1;
    else hi = mid;
  }
  return lo < a.length && a[lo] <= pos + tol + EPS;
}

export function doubts(notes: readonly FNote[], o: { drums: boolean; scale: Set<number> | null }): number[] {
  const n = notes.length;
  const out: number[] = new Array<number>(n).fill(0);
  if (n === 0) return out;
  const weak = new Uint8Array(n);
  const alone = new Uint8Array(n);
  const off = new Uint8Array(n);
  const jump = new Uint8Array(n);
  const shadow = new Uint8Array(n);

  // weak: the reading was less sure than 75 % of its usual (its strength when the file does not say)
  const sure = (x: FNote): number => x.c ?? x.v, medV = med(notes.map(sure));
  const weakT = 0.75 * medV;
  for (let i = 0; i < n; i++) if (sure(notes[i]) < weakT) weak[i] = 1;

  // bar -> pitch -> sorted in-bar positions
  const bars = new Map<number, Map<number, number[]>>();
  for (let i = 0; i < n; i++) {
    const x = notes[i];
    const b = Math.floor(x.t / BAR);
    let bm = bars.get(b);
    if (!bm) { bm = new Map(); bars.set(b, bm); }
    let arr = bm.get(x.m);
    if (!arr) { arr = []; bm.set(x.m, arr); }
    arr.push(x.t - b * BAR);
  }
  bars.forEach((bm) => bm.forEach((arr) => arr.sort((x, y) => x - y)));

  const DIST = [1, 2, 3, 4, 8, 12, 16];
  for (let i = 0; i < n; i++) {
    const x = notes[i];
    const b = Math.floor(x.t / BAR);
    const pos = x.t - b * BAR;
    let found = false;
    for (let k = 0; k < DIST.length && !found; k++) {
      for (const s of [-1, 1]) {
        const bm = bars.get(b + s * DIST[k]);
        if (!bm) continue;
        const arr = bm.get(x.m);
        if (arr && hasNearPos(arr, pos, 0.2)) { found = true; break; }
      }
    }
    if (!found) alone[i] = 1;
    if (!o.drums && o.scale !== null && !o.scale.has(x.m % 12)) off[i] = 1;
  }

  if (!o.drums) {
    // jump: distance to median pitch of 8 previous + 8 next notes
    const ord = notes.map((_, i) => i).sort((a, b) => notes[a].t - notes[b].t || a - b);
    const buf: number[] = [];
    for (let k = 0; k < n; k++) {
      buf.length = 0;
      for (let j = Math.max(0, k - 8); j < k; j++) buf.push(notes[ord[j]].m);
      for (let j = k + 1; j < Math.min(n, k + 9); j++) buf.push(notes[ord[j]].m);
      if (buf.length > 0) {
        const mm = med(buf);
        if (Math.abs(notes[ord[k]].m - mm) > 14) jump[ord[k]] = 1;
      }
    }

    // shadow: quiet note 12/19/24 semitones away from a louder note sounding at its start
    const byPitch = new Map<number, FNote[]>();
    for (const x of notes) {
      let a = byPitch.get(x.m);
      if (!a) { a = []; byPitch.set(x.m, a); }
      a.push(x);
    }
    byPitch.forEach((a) => a.sort((p, q) => p.t - q.t));

    interface Q { t: number; v: number; i: number }
    const qmap = new Map<number, Q[]>();
    const SEMI = [12, 19, 24];
    for (let i = 0; i < n; i++) {
      const x = notes[i];
      for (const d of SEMI) {
        for (const s of [-1, 1]) {
          const p = x.m + s * d;
          if (p < 0 || p > 127) continue;
          let qs = qmap.get(p);
          if (!qs) { qs = []; qmap.set(p, qs); }
          qs.push({ t: x.t, v: sure(x), i });
        }
      }
    }

    // max-heap by velocity with lazy expiration by note end
    const hv: number[] = [];
    const he: number[] = [];
    const hpush = (v: number, e: number): void => {
      let i = hv.length;
      hv.push(v);
      he.push(e);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (hv[p] >= hv[i]) break;
        const tv = hv[p]; hv[p] = hv[i]; hv[i] = tv;
        const te = he[p]; he[p] = he[i]; he[i] = te;
        i = p;
      }
    };
    const hpop = (): void => {
      const last = hv.length - 1;
      hv[0] = hv[last];
      he[0] = he[last];
      hv.pop();
      he.pop();
      let i = 0;
      for (;;) {
        const a = 2 * i + 1;
        const b = a + 1;
        let mm = i;
        if (a < hv.length && hv[a] > hv[mm]) mm = a;
        if (b < hv.length && hv[b] > hv[mm]) mm = b;
        if (mm === i) break;
        const tv = hv[mm]; hv[mm] = hv[i]; hv[i] = tv;
        const te = he[mm]; he[mm] = he[i]; he[i] = te;
        i = mm;
      }
    };
    const TIME_EPS = 1e-6;

    qmap.forEach((qs, p) => {
      const src = byPitch.get(p);
      if (!src) return;
      qs.sort((a, b) => a.t - b.t);
      hv.length = 0;
      he.length = 0;
      let k = 0;
      for (const q of qs) {
        while (k < src.length && src[k].t <= q.t + TIME_EPS) {
          hpush(sure(src[k]), src[k].t + src[k].d);
          k++;
        }
        while (hv.length > 0 && he[0] < q.t - TIME_EPS) hpop();
        if (hv.length > 0 && hv[0] > q.v) shadow[q.i] = 1;
      }
    });
  }

  for (let i = 0; i < n; i++) {
    let s = 0;
    if (weak[i]) s += DOUBT.weak;
    if (alone[i]) s += DOUBT.alone;
    if (off[i]) s += DOUBT.off;
    if (jump[i]) s += DOUBT.jump;
    if (shadow[i]) s += DOUBT.shadow;
    out[i] = s > 1 ? 1 : s;
  }
  return out;
}

export function doubtBars(notes: readonly FNote[], doubt: readonly number[]): number[] {
  const set = new Set<number>();
  const n = Math.min(notes.length, doubt.length);
  for (let i = 0; i < n; i++) {
    if (doubt[i] >= UNSURE) set.add(Math.floor(notes[i].t / BAR));
  }
  const out: number[] = [];
  set.forEach((b) => out.push(b));
  out.sort((a, b) => a - b);
  return out;
}

export function copyBars(notes: readonly FNote[], from: number, to: number, count: number): FNote[] {
  if (count <= 0) return sortTM(notes);
  const srcA = from * BAR;
  const srcB = (from + count) * BAR;
  const dstA = to * BAR;
  const dstB = (to + count) * BAR;
  const shift = dstA - srcA;
  const copied: FNote[] = [];
  for (const n of notes) {
    if (n.t >= srcA && n.t < srcB) {
      const t = n.t + shift;
      const d = Math.min(n.d, dstB - t);
      copied.push({ t, d: d < 0 ? 0 : d, m: n.m, v: n.v });
    }
  }
  const out: FNote[] = [];
  for (const n of notes) {
    if (n.t >= dstA && n.t < dstB) continue; // replaced by the copy
    out.push(cp(n));
  }
  for (const n of copied) out.push(n);
  out.sort(byTM);
  return out;
}

export function shiftNotes(notes: readonly FNote[], a: number, b: number, dm: number): FNote[] {
  const out: FNote[] = [];
  for (const n of notes) {
    if (n.t >= a && n.t < b) {
      const m = n.m + dm;
      if (m >= 0 && m <= 127 && Math.floor(m) === m) {
        out.push({ t: n.t, d: n.d, m, v: n.v });
        continue;
      }
    }
    out.push(cp(n));
  }
  out.sort(byTM);
  return out;
}

export function selfTest(): void {
  { // a part split, given back, split again, through a MIDI file each time: no note twice, none lost, even repeated ones
    const midi = (l: readonly FNote[]) => l.map((n) => ({ t: Math.round(n.t * 480) / 480, d: Math.round(n.d * 480) / 480, m: n.m, v: Math.round(n.v * 127) / 127 }));
    const auto = Array.from({ length: 300 }, (_, i): FNote => ({ t: i * 0.137, d: 0.1013, m: 60 + (i % 9 < 5 ? 0 : i % 9), v: 0.3 + (i % 50) / 100 })), high = (n: FNote) => n.m < 61;
    let here = midi(auto), fix: Fix | undefined, out: Fix | undefined;
    for (let k = 0; k < 3; k++) {
      const left = here.filter((n) => !high(n)), gone = here.filter(high);
      fix = diffFix(here, left, fix); out = diffFix([], gone); here = midi(left);
      const a = applyFix(auto, fix).length, b = applyFix([], out).length;
      if (a !== left.length || b !== gone.length) throw new Error(`midiFix: split ${k}, ${a}/${left.length} left, ${b}/${gone.length} gone`);
      const back = applyFix(here, { del: [], add: gone }); fix = diffFix(here, back, fix); here = midi(back);
      if (applyFix(auto, fix).length !== 300) throw new Error(`midiFix: given back ${k}, ${applyFix(auto, fix).length}/300`);
    }
  }
  const eq = (a: readonly FNote[], b: readonly FNote[], msg: string): void => {
    const x = sortTM(a);
    const y = sortTM(b);
    if (x.length !== y.length) throw new Error(msg + ": length " + x.length + " vs " + y.length);
    for (let i = 0; i < x.length; i++) {
      const p = x[i];
      const q = y[i];
      if (p.m !== q.m || Math.abs(p.t - q.t) > 0.0021 || Math.abs(p.d - q.d) > 0.0021 || Math.abs(p.v - q.v) > 0.0021)
        throw new Error(msg + ": differs at " + i);
    }
  };

  // --- applyFix / diffFix invariant ---
  const auto: FNote[] = [
    { t: 0.5, d: 0.5, m: 60, v: 0.8 },
    { t: 1.0, d: 0.5, m: 64, v: 0.8 },
    { t: 2.0, d: 0.5, m: 67, v: 0.8 },
    { t: 3.0, d: 0.5, m: 72, v: 0.8 },
    { t: 5.0, d: 0.5, m: 62, v: 0.8 },
    { t: 6.0, d: 0.5, m: 65, v: 0.8 },
  ];
  const oldAddNote: FNote = { t: 4.0, d: 0.5, m: 61, v: 0.8 };
  const oldFix: Fix = {
    del: [{ t: 2.0, d: 0, m: 67, v: 0 }],
    add: [oldAddNote],
  };
  const autoSnap = JSON.stringify(auto);
  const before = applyFix(auto, oldFix);
  if (JSON.stringify(auto) !== autoSnap) throw new Error("applyFix mutated input");
  eq(before, [
    { t: 0.5, d: 0.5, m: 60, v: 0.8 },
    { t: 1.0, d: 0.5, m: 64, v: 0.8 },
    { t: 3.0, d: 0.5, m: 72, v: 0.8 },
    { t: 4.0, d: 0.5, m: 61, v: 0.8 },
    { t: 5.0, d: 0.5, m: 62, v: 0.8 },
    { t: 6.0, d: 0.5, m: 65, v: 0.8 },
  ], "applyFix old");

  // add replaces a nearby same-pitch note
  const rep = applyFix(auto, { del: [], add: [{ t: 0.56, d: 0.4, m: 60, v: 0.5 }] });
  eq(rep, auto.map((n) => n.m === 60 ? { t: 0.56, d: 0.4, m: 60, v: 0.5 } : n), "applyFix replace");
  // unmatched del does nothing
  eq(applyFix(auto, { del: [{ t: 9, d: 0, m: 60, v: 0 }], add: [] }), auto, "applyFix noop del");

  // no old fix
  const moved0 = auto.map((n) => n.m === 64 ? { t: 1.3, d: n.d, m: n.m, v: n.v } : n);
  eq(applyFix(auto, diffFix(auto, moved0)), moved0, "diff no old");

  // move a note
  const moved = before.map((n) => n.m === 72 ? { t: 3.2, d: n.d, m: n.m, v: n.v } : n);
  const fixMove = diffFix(before, moved, oldFix);
  eq(applyFix(auto, fixMove), moved, "diff move");

  // add a fresh note
  const added = sortTM([...before.map(cp), { t: 7.0, d: 0.5, m: 70, v: 0.7 }]);
  const fixAdd = diffFix(before, added, oldFix);
  eq(applyFix(auto, fixAdd), added, "diff add");

  // delete that added note again
  const fixUnadd = diffFix(added, before, fixAdd);
  eq(applyFix(auto, fixUnadd), before, "diff add then del");

  // delete the old.add note
  const noOldAdd = before.filter((n) => n.m !== 61).map(cp);
  eq(applyFix(auto, diffFix(before, noOldAdd, oldFix)), noOldAdd, "diff del old add");

  // move the old.add note
  const movedAdd = before.map((n) => n.m === 61 ? { t: 4.4, d: n.d, m: 61, v: n.v } : n);
  eq(applyFix(auto, diffFix(before, movedAdd, oldFix)), movedAdd, "diff move old add");

  // replay when auto notes are shifted by 0.1
  const sh = auto.map((n) => ({ t: n.t + 0.1, d: n.d, m: n.m, v: n.v }));
  eq(applyFix(sh, oldFix), sh.filter((n) => n.m !== 67).concat([cp(oldAddNote)]), "replay shifted old");
  const expMove: FNote = { t: 3.2, d: 0.5, m: 72, v: 0.8 };
  eq(
    applyFix(sh, fixMove),
    sh.filter((n) => n.m !== 67 && n.m !== 72).concat([cp(oldAddNote), expMove]),
    "replay shifted move"
  );

  // --- cleanFixes ---
  const bad: Record<string, unknown> = {};
  Object.defineProperty(bad, "__proto__", {
    value: { del: [{ t: 0, d: 1, m: 60, v: 0.5 }], add: [] },
    enumerable: true,
    configurable: true,
    writable: true,
  });
  bad["constructor"] = { del: [{ t: 0, d: 1, m: 61, v: 0.5 }], add: [] };
  bad["prototype"] = { del: [], add: [{ t: 0, d: 1, m: 62, v: 0.5 }] };
  const longName = "y".repeat(70);
  bad[longName] = {
    del: [
      { t: 1, d: NaN, m: 60, v: 0.5 },
      { t: 2, d: 0.5, m: 60, v: 1.5 },
      { t: -1, d: 1, m: 60, v: 0.5 },
      { t: 3, d: 1, m: 60.5, v: 0.5 },
      { t: 4, d: 1, m: 200, v: 0.5 },
      { t: 5, d: 1, m: 60, v: -2 },
    ],
    add: "nope",
  };
  bad["nosignal"] = { del: [], add: [{ t: 0, d: 1, m: 130, v: 0.5 }] };
  bad["num"] = 42;
  const cf = cleanFixes(bad);
  const ck = Object.keys(cf);
  if (ck.length !== 1 || ck[0] !== "y".repeat(40)) throw new Error("cleanFixes keys");
  const fx = cf[ck[0]];
  if (fx.del.length !== 2 || fx.add.length !== 0) throw new Error("cleanFixes notes");
  if (fx.del[0].t !== 2 || fx.del[0].v !== 1) throw new Error("cleanFixes clamp hi");
  if (fx.del[1].t !== 5 || fx.del[1].v !== 0) throw new Error("cleanFixes clamp lo");
  if (Object.prototype.hasOwnProperty.call(cf, "__proto__")) throw new Error("cleanFixes proto");
  if (Object.keys(cleanFixes(null)).length !== 0) throw new Error("cleanFixes null");
  if (Object.keys(cleanFixes([1, 2])).length !== 0) throw new Error("cleanFixes array");
  if (Object.keys(cleanFixes(3)).length !== 0) throw new Error("cleanFixes scalar");
  const many: Record<string, unknown> = {};
  for (let i = 0; i < 20; i++) many["tr" + i] = { del: [], add: [{ t: 0, d: 1, m: 60, v: 0.5 }] };
  if (Object.keys(cleanFixes(many)).length !== 16) throw new Error("cleanFixes 16 tracks");
  const bigAdd: unknown[] = [];
  for (let i = 0; i < 4500; i++) bigAdd.push({ t: i * 0.01, d: 0.01, m: 60, v: 0.5 });
  const cfBig = cleanFixes({ big: { del: [], add: bigAdd } });
  if (cfBig["big"].add.length !== 4000) throw new Error("cleanFixes 4000");

  // --- doubts ---
  const scale = new Set([0, 2, 4, 5, 7, 9, 11]);
  const pat: FNote[] = [];
  const bp = [60, 62, 64, 65];
  for (let b = 0; b < 32; b++) {
    for (let k = 0; k < 4; k++) pat.push({ t: b * 4 + k + 0.25, d: 0.5, m: bp[k], v: 0.8 });
  }
  pat.push({ t: 160.5, d: 0.5, m: 61, v: 0.3 }); // weak, off-scale, isolated
  const dd = doubts(pat, { drums: false, scale });
  if (dd.length !== pat.length) throw new Error("doubts length");
  const iso = pat.length - 1;
  if (dd[iso] < UNSURE) throw new Error("doubts isolated not flagged: " + dd[iso]);
  for (let i = 0; i < iso; i++) if (dd[i] >= UNSURE) throw new Error("doubts pattern flagged at " + i + ": " + dd[i]);
  const db = doubtBars(pat, dd);
  if (db.length !== 1 || db[0] !== 40) throw new Error("doubtBars");

  // shadow weight, disabled for drums
  const pair: FNote[] = [
    { t: 1, d: 1, m: 60, v: 0.9 },
    { t: 1.2, d: 0.2, m: 72, v: 0.5 },
  ];
  const dA = doubts(pair, { drums: false, scale: null });
  const dB = doubts(pair, { drums: true, scale: null });
  const delta = dA[1] - dB[1];
  if (delta < 0.29 || delta > 0.31) throw new Error("doubts shadow weight: " + delta);

  // off-scale only when not drums
  const single: FNote[] = [{ t: 0.5, d: 0.5, m: 61, v: 0.9 }];
  if (doubts(single, { drums: true, scale })[0] >= UNSURE) throw new Error("doubts drums off");
  if (doubts(single, { drums: false, scale })[0] < UNSURE) throw new Error("doubts off scale");

  // alone: same pitch/place 8 bars apart is not doubtful
  const rep2: FNote[] = [
    { t: 0.5, d: 0.5, m: 60, v: 0.8 },
    { t: 32.5, d: 0.5, m: 60, v: 0.8 },
  ];
  const dr = doubts(rep2, { drums: false, scale });
  if (dr[0] >= UNSURE || dr[1] >= UNSURE) throw new Error("doubts repeated bars");

  // --- copyBars ---
  const cbIn: FNote[] = [
    { t: 0.5, d: 0.5, m: 60, v: 0.5 },
    { t: 1.5, d: 1.0, m: 62, v: 0.5 },
    { t: 3.5, d: 1.5, m: 64, v: 0.5 },
    { t: 4.5, d: 0.5, m: 65, v: 0.5 },
  ];
  eq(copyBars(cbIn, 0, 1, 1), [
    { t: 0.5, d: 0.5, m: 60, v: 0.5 },
    { t: 1.5, d: 1.0, m: 62, v: 0.5 },
    { t: 3.5, d: 1.5, m: 64, v: 0.5 },
    { t: 4.5, d: 0.5, m: 60, v: 0.5 },
    { t: 5.5, d: 1.0, m: 62, v: 0.5 },
    { t: 7.5, d: 0.5, m: 64, v: 0.5 },
  ], "copyBars clip");

  const cbIn2: FNote[] = [
    { t: 0.5, d: 0.5, m: 60, v: 0.8 },
    { t: 4.5, d: 0.5, m: 62, v: 0.8 },
    { t: 8.5, d: 0.5, m: 64, v: 0.8 },
    { t: 12.5, d: 0.5, m: 65, v: 0.8 },
  ];
  eq(copyBars(cbIn2, 0, 1, 2), [
    { t: 0.5, d: 0.5, m: 60, v: 0.8 },
    { t: 4.5, d: 0.5, m: 60, v: 0.8 },
    { t: 8.5, d: 0.5, m: 62, v: 0.8 },
    { t: 12.5, d: 0.5, m: 65, v: 0.8 },
  ], "copyBars overlap");

  // --- shiftNotes ---
  const shIn: FNote[] = [
    { t: 0.5, d: 0.5, m: 60, v: 0.5 },
    { t: 4.5, d: 0.5, m: 62, v: 0.5 },
    { t: 0.5, d: 0.5, m: 126, v: 0.5 },
  ];
  eq(shiftNotes(shIn, 0, 4, 5), [
    { t: 0.5, d: 0.5, m: 65, v: 0.5 },
    { t: 4.5, d: 0.5, m: 62, v: 0.5 },
    { t: 0.5, d: 0.5, m: 126, v: 0.5 },
  ], "shift");
}
