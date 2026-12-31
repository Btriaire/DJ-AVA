import type { DrumStep } from "./audio/vstDrumCore";

// ---- conditions de jeu (par tour) ----
export type When = "" | "2:1" | "2:2" | "3:1" | "4:1" | "4:2" | "4:3" | "4:4" | "8:8" | "fill" | "nofill" | "first";

export const WHENS: readonly [When, string][] = [
  ["", "Toujours"], ["2:1", "1er tour sur 2"], ["2:2", "2e tour sur 2"], ["3:1", "1er tour sur 3"],
  ["4:1", "1er tour sur 4"], ["4:2", "2e tour sur 4"], ["4:3", "3e tour sur 4"], ["4:4", "4e tour sur 4"],
  ["8:8", "8e tour sur 8"], ["fill", "Pendant un break"], ["nofill", "Jamais pendant un break"], ["first", "Premier tour seulement"],
];

const mod = (n: number, m: number): number => ((n % m) + m) % m;
const clampInt = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.round(n)));
const lvl = (n: number): 0 | 1 | 2 | 3 => clampInt(n, 0, 3) as 0 | 1 | 2 | 3;
const tn = (n: number): number => clampInt(n, -12, 12);

export function plays(when: When | undefined, turn: number, filling: boolean): boolean {
  if (!when) return true;
  if (when === "fill") return filling;
  if (when === "nofill") return !filling;
  if (when === "first") return turn === 0;
  const parts = when.split(":");
  const a = Number(parts[0]), b = Number(parts[1]);
  return mod(turn, a) === b - 1;
}

// ---- pas de base ----
export const OFF: DrumStep = { level: 0, flam: 1, prob: 100 };
const ON: DrumStep = { level: 2, flam: 1, prob: 100 };
const GHOST: DrumStep = { level: 1, flam: 1, prob: 100 };

// ---- rythmes euclidiens ----
export function euclid(hits: number, len: number, turn = 0): boolean[] {
  const L = Math.max(0, Math.floor(len)), H = Math.max(0, Math.min(L, Math.floor(hits)));
  const out: boolean[] = [];
  for (let i = 0; i < L; i++) out.push(L > 0 && mod((i - turn) * H, L) < H);
  return out;
}

export function euclidRow(row: DrumStep[], hits: number, len: number, turn = 0): DrumStep[] {
  const pat = euclid(hits, len, turn), out = row.slice();
  let first = true;
  for (let i = 0; i < pat.length && i < out.length; i++) {
    if (!pat[i]) { out[i] = OFF; continue; }
    const s: DrumStep = out[i].level > 0 ? { ...out[i] } : { ...ON };
    if (first) { s.level = 3; first = false; }
    out[i] = s;
  }
  return out;
}

// ---- transformations de ligne (1er len pas seulement) ----
export function turned(row: DrumStep[], by: number, len: number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length);
  for (let i = 0; i < n; i++) out[i] = row[mod(i - by, n)];
  return out;
}

export function backwards(row: DrumStep[], len: number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length);
  for (let i = 0; i < n; i++) out[i] = row[n - 1 - i];
  return out;
}

export function twice(row: DrumStep[], len: number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length);
  for (let i = 0; i < n; i++) {
    const a = mod(2 * i, n), b = mod(2 * i + 1, n);
    out[i] = row[a].level > 0 ? row[a] : row[b].level > 0 ? row[b] : OFF;
  }
  return out;
}

export function half(row: DrumStep[], len: number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length);
  for (let i = 0; i < n; i++) out[i] = i % 2 === 0 ? row[i >> 1] : OFF;
  return out;
}

// ---- densite ----
export function thinner(row: DrumStep[], len: number, rnd: () => number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length), on: number[] = [];
  for (let i = 0; i < n; i++) if (row[i].level > 0) on.push(i);
  if (on.length === 0) return out;
  let pool = on.filter((i) => i !== 0);
  if (pool.length === 0) pool = on; // step 0 only when it is the last hit left
  const min = Math.min(...pool.map((i) => row[i].level));
  const weak = pool.filter((i) => row[i].level === min);
  const pick = weak[Math.min(weak.length - 1, Math.floor(rnd() * weak.length))];
  out[pick] = OFF;
  return out;
}

export function thicker(row: DrumStep[], len: number, rnd: () => number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length), free: number[] = [];
  for (let i = 0; i < n; i++) if (row[i].level === 0) free.push(i);
  if (free.length === 0) return out;
  const odd = free.filter((i) => i % 2 === 1);
  const pool = odd.length > 0 ? odd : free; // odd steps first
  const pick = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
  out[pick] = { ...GHOST };
  return out;
}

// ---- humanisation ----
export function humane(row: DrumStep[], len: number, amount: number, rnd: () => number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length), amt = Math.max(0, Math.min(1, amount));
  if (amt === 0) return out;
  for (let i = 0; i < n; i++) {
    const s = row[i];
    if (s.level === 0) continue;
    const shift = Math.round((rnd() - 0.5) * 0.36 * amt * 100) / 100;
    let level: 0 | 1 | 2 | 3 = s.level;
    if (s.level === 2 && i % 4 !== 0 && rnd() < 0.15 * amt) level = 1; // normal hit may fall to ghost
    out[i] = { ...s, level, shift };
  }
  return out;
}

export function straight(row: DrumStep[], len: number): DrumStep[] {
  const out = row.slice(), n = Math.min(len, out.length);
  for (let i = 0; i < n; i++) {
    if (row[i].shift === undefined) continue;
    const c: DrumStep = { ...row[i] };
    delete c.shift;
    out[i] = c;
  }
  return out;
}

// ---- grille ----
export function blend(a: DrumStep[][], b: DrumStep[][], x: number, rnd: () => number): DrumStep[][] {
  const px = Math.max(0, Math.min(1, x)), out: DrumStep[][] = [], rows = Math.max(a.length, b.length);
  for (let v = 0; v < rows; v++) {
    const ra = a[v] ?? [], rb = b[v] ?? [], n = Math.max(ra.length, rb.length), r: DrumStep[] = [];
    for (let i = 0; i < n; i++) r.push(rnd() < px ? rb[i] ?? OFF : ra[i] ?? OFF);
    out.push(r);
  }
  return out;
}

// ---- fills ----
export type FillKind = "toms" | "roll" | "rise" | "drop" | "break" | "stutter";

export const FILLS: readonly [FillKind, string, string][] = [
  ["toms", "Toms", "Toms et caisse claire alternes, hauteur qui descend."],
  ["roll", "Roulement", "Caisse claire en rafale, du fantome a l'accent."],
  ["rise", "Montée", "La caisse claire s'accelere et monte en hauteur."],
  ["drop", "Coupure", "Tout se tait, sauf un kick pour relancer."],
  ["break", "Casse", "Kick et caisse claire en rythme syncope."],
  ["stutter", "Bégaiement", "Le dernier coup est repete en rafale."],
];

export function fillOf(grid: DrumStep[][], kind: FillKind, len: number, long: 4 | 8 | 16, rnd: () => number): DrumStep[][] {
  void rnd;
  const L = Math.max(1, Math.min(Math.floor(long), len)), start = len - L;
  const fill: DrumStep[][] = [];
  for (let v = 0; v < 8; v++) { const r: DrumStep[] = []; for (let j = 0; j < L; j++) r.push(OFF); fill.push(r); }

  if (kind === "toms") {
    // kick kept, snare/tom on 16ths, tom tune 7 -> -7, accent on last
    for (let j = 0; j < L; j++) {
      const f = L > 1 ? j / (L - 1) : 0;
      if (j % 2 === 0) fill[1][j] = { level: 2, flam: 1, prob: 100 };
      else fill[6][j] = { level: 2, flam: 1, prob: 100, tune: tn(7 - 14 * f) };
    }
    const lr = fill[1][L - 1].level > 0 ? 1 : 6;
    fill[lr][L - 1] = { ...fill[lr][L - 1], level: 3 };
  } else if (kind === "roll") {
    // snare every 16th, level 1 -> 3, flam 2 on last quarter
    const q = Math.max(1, Math.ceil(L / 4));
    for (let j = 0; j < L; j++) fill[1][j] = { level: lvl(1 + Math.floor((j * 3) / L)), flam: j >= L - q ? 2 : 1, prob: 100 };
  } else if (kind === "rise") {
    // hats kept, snare density growing, tune 0 -> 12
    for (const v of [4, 5]) for (let j = 0; j < L; j++) fill[v][j] = (grid[v] ?? [])[start + j] ?? OFF;
    const seg = Math.max(1, Math.floor(L / 4));
    for (let j = 0; j < L; j++) {
      const q = Math.min(3, Math.floor(j / seg)), local = j % seg;
      const hit = q === 0 ? local === 0 : q === 1 ? local % 2 === 0 : true;
      if (!hit) continue;
      fill[1][j] = { level: j === L - 1 ? 3 : 2, flam: q === 3 ? 2 : 1, prob: 100, tune: tn((12 * j) / Math.max(1, L - 1)) };
    }
  } else if (kind === "drop") {
    // silence, one kick at the first step of the fill, no cymbal
    fill[0][0] = { level: 2, flam: 1, prob: 100 };
  } else if (kind === "break") {
    // syncopated euclidean kick + slightly pushed snare
    const kh = euclid(Math.max(2, Math.round((L * 5) / 16)), L, 0), sh = euclid(Math.max(1, Math.round(L / 4)), L, 1);
    for (let j = 0; j < L; j++) {
      if (kh[j]) fill[0][j] = { level: 2, flam: 1, prob: 100 };
      if (sh[j]) fill[1][j] = { level: 2, flam: 1, prob: 100, shift: 0.06 };
    }
  } else {
    // stutter: repeat the last hit found before the fill, ghost on odd steps, flam on last quarter
    let k = start - 1;
    while (k >= 0 && !grid.some((r) => (r?.[k]?.level ?? 0) > 0)) k--;
    const col: DrumStep[] = k >= 0 ? grid.map((r) => r?.[k] ?? OFF) : [];
    const q = Math.max(1, Math.ceil(L / 4));
    if (col.every((s) => s.level === 0)) {
      for (let j = 0; j < L; j++) fill[1][j] = { level: j % 2 === 0 ? 2 : 1, flam: j >= L - q ? 2 : 1, prob: 100 };
    } else {
      for (let j = 0; j < L; j++) for (let v = 0; v < 8; v++) {
        const s = col[v];
        if (!s || s.level === 0) continue;
        fill[v][j] = { ...s, level: lvl(j % 2 === 0 ? s.level : Math.max(1, s.level - 1)), flam: j >= L - q ? 2 : 1 };
      }
    }
  }

  const out: DrumStep[][] = [];
  for (let v = 0; v < 8; v++) {
    const r = grid[v] ?? [];
    out.push([...r.slice(0, start), ...fill[v], ...r.slice(len)]);
  }
  return out;
}

export function chainAt(i: number, chain: readonly number[], bars: readonly number[]): { pat: number; step: number; turn: number } {
  const c = chain.length ? chain : [0], lens: number[] = [];
  let total = 0;
  for (const p of c) {
    const L = Math.max(1, Math.round((bars[p] || 1))) * 16;
    lens.push(L);
    total += L;
  }
  const turn = Math.floor(i / total);
  const r = mod(i, total); let acc = 0;
  for (let k = 0; k < c.length; k++) {
    const L = lens[k];
    if (r < acc + L) return { pat: c[k], step: r - acc, turn };
    acc += L;
  }
  return { pat: c[0], step: 0, turn };
}

export function rollTimes(i: number, div: number): number[] {
  const EPS = 1e-6, out: number[] = [];
  if (!(div > 0)) return out;
  const k0 = Math.ceil((i - EPS) / div), k1 = Math.floor((i + 1 - EPS) / div);
  for (let k = k0; k <= k1; k++) {
    let x = k * div - i;
    if (x < -EPS || x >= 1 - EPS) continue;
    if (x < 0) x = 0;
    out.push(x);
  }
  return out;
}

export function midiOf(grid: readonly (readonly DrumStep[])[], len: number, bpm: number, swing: number): Uint8Array {
  const DRUMS = [36, 38, 39, 37, 42, 46, 45, 49];
  const VEL = [0, 45, 90, 120];
  const n = Math.max(0, Math.floor(len));
  const stepTick = (s: number): number => Math.max(0, Math.round(s * 120 + ((s & 1) ? swing * 0.48 * 120 : 0)));
  type On = { t: number; lane: number; note: number; vel: number };
  type Ev = { t: number; p: number; b: number[] };
  const ons: On[] = [];
  for (let lane = 0; lane < Math.min(8, grid.length); lane++) {
    const row = grid[lane] || [];
    for (let s = 0; s < n && s < row.length; s++) {
      const st = row[s];
      if (!st || st.level <= 0) continue;
      const lv = Math.max(0, Math.min(3, Math.round(st.level)));
      const vel = VEL[lv];
      if (vel <= 0) continue;
      const base = stepTick(s);
      const total = Math.max(1, Math.floor(st.flam || 1));
      ons.push({ t: base, lane, note: DRUMS[lane], vel });
      for (let k = 1; k < total; k++) {
        ons.push({ t: base + Math.round((k / total) * 120), lane, note: DRUMS[lane], vel: Math.round(vel * 0.78) });
      }
    }
  }
  ons.sort((a, b) => a.t - b.t || a.lane - b.lane);
  const nextTick: number[] = new Array(ons.length).fill(-1);
  const last = new Array(8).fill(-1);
  for (let idx = ons.length - 1; idx >= 0; idx--) {
    const o = ons[idx];
    if (last[o.lane] >= 0) nextTick[idx] = last[o.lane];
    last[o.lane] = o.t;
  }
  const evs: Ev[] = [];
  const us = Math.max(1, Math.round(60000000 / Math.max(1, bpm)));
  evs.push({ t: 0, p: 0, b: [0xFF, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255] });
  for (let idx = 0; idx < ons.length; idx++) {
    const o = ons[idx], nt = nextTick[idx];
    let dur = 60;
    if (nt > o.t) dur = Math.min(60, nt - o.t);
    evs.push({ t: o.t, p: 2, b: [0x99, o.note, Math.max(1, Math.min(127, o.vel))] });
    evs.push({ t: o.t + dur, p: 1, b: [0x89, o.note, 0] });
  }
  evs.sort((a, b) => a.t - b.t || a.p - b.p);
  const vlq = (v: number): number[] => {
    let x = Math.max(0, Math.floor(v));
    const a: number[] = [];
    do { let b = x & 0x7f; x >>>= 7; if (x > 0) b |= 0x80; a.unshift(b); } while (x > 0);
    return a;
  };
  const track: number[] = [];
  let lastT = 0;
  for (const e of evs) {
    const d = Math.max(0, e.t - lastT);
    track.push(...vlq(d), ...e.b);
    lastT = e.t;
  }
  track.push(0, 0xFF, 0x2F, 0x00);
  const hdr = [0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xE0];
  const trk = [0x4D, 0x54, 0x72, 0x6B, (track.length >> 24) & 255, (track.length >> 16) & 255, (track.length >> 8) & 255, track.length & 255, ...track];
  return new Uint8Array([...hdr, ...trk]);
}

export function selfTest(): void {
  const ok = (c: boolean, m: string): void => { if (!c) throw new Error("drumTools: " + m); };
  const eq = (a: boolean[], b: boolean[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
  const rot = (a: boolean[], k: number): boolean[] => a.map((_, i) => a[mod(i - k, a.length)]);
  const rev = (a: boolean[]): boolean[] => a.slice().reverse();
  const cnt = (a: boolean[]): number => a.filter(Boolean).length;
  const even = (h: number, l: number): void => {
    const p = euclid(h, l), idx: number[] = [];
    p.forEach((v, i) => { if (v) idx.push(i); });
    ok(idx.length === h, "euclid count");
    if (h > 0 && h < l) {
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < idx.length; j++) {
        const g = (j + 1 < idx.length ? idx[j + 1] : idx[0] + l) - idx[j];
        lo = Math.min(lo, g); hi = Math.max(hi, g);
      }
      ok(hi - lo <= 1, "euclid evenness");
    }
  };
  for (const [h, l] of [[3, 8], [5, 16], [4, 12], [2, 5], [7, 16], [6, 10]]) even(h, l);
  const base = euclid(5, 16, 0);
  ok(eq(euclid(5, 16, 5), rot(base, 5)), "euclid turn");
  ok(eq(rot(rot(base, 5), -5), base), "turned back and forth");
  ok(eq(rev(rev(base)), base), "backwards twice");
  const c = (i: number) => chainAt(i, [0, 1, 0], [1, 2]);
  ok(c(0).pat === 0 && c(0).step === 0 && c(0).turn === 0, "chain 0");
  ok(c(16).pat === 1 && c(16).step === 0 && c(16).turn === 0, "chain 16");
  ok(c(48).pat === 0 && c(48).step === 0 && c(48).turn === 0, "chain 48");
  ok(c(64).pat === 0 && c(64).step === 0 && c(64).turn === 1, "chain 64");
  const neg = c(-1);
  ok(neg.pat === 0 && neg.step === 15 && neg.turn === -1, "chain negative");
  const rt = (div: number): number => {
    let hits = 0;
    for (let i = 0; i < 12; i++) {
      const xs = rollTimes(i, div);
      for (const x of xs) ok(x >= 0 && x < 1, "roll range");
      hits += xs.length;
    }
    return hits;
  };
  ok(rt(4 / 3) === 9, "roll 4/3");
  ok(rt(0.5) === 24, "roll 0.5");
  ok(rollTimes(-1, 0.5).length === 2, "roll negative");
  ok(plays("", 0, false), "plays empty");
  ok(plays("2:1", 0, false) && !plays("2:1", 1, false), "plays 2:1");
  ok(plays("4:3", 2, false) && !plays("4:3", 3, false), "plays 4:3");
  ok(plays("fill", 0, true) && !plays("fill", 0, false), "plays fill");
  ok(plays("nofill", 0, false) && !plays("nofill", 0, true), "plays nofill");
  ok(plays("first", 0, false) && !plays("first", 1, false), "plays first");
  const g = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => OFF));
  g[0][0] = ON; g[1][1] = GHOST; g[2][2] = { level: 3, flam: 1, prob: 100 };
  const m = midiOf(g, 8, 120, 0);
  ok(m[0] === 0x4D && m[1] === 0x54 && m[2] === 0x68 && m[3] === 0x64, "midi header");
  let no = 0;
  for (const b of m) if (b === 0x99) no++;
  ok(no === 3, "midi note-ons");
  ok(cnt(euclid(3, 8)) === cnt(euclid(4, 8)) - 1 && cnt(euclid(5, 8)) === cnt(euclid(4, 8)) + 1, "thinner/thicker");
}
