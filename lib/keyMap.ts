import {
  BANK_NAME,
  bankOf,
  openCut,
  type BankKind,
  type Cut,
  type SongRef,
  type Sound,
  type Zone,
} from "./audio/vstCuts";
import { fitted, level } from "./audio/vstMorph";

export interface Band { lo: number; hi: number; hue: number; name: string }
export interface KeyPart { lo: number; hi: number; ref: SongRef; bank?: BankKind; cut?: Cut; oct: number }
export type Layout = "two" | "three" | "four" | "keys";

export const HUES: number[] = [25, 200, 85, 150, 110, 235, 55, 175];
export const hueOf = (i: number): number => HUES[((i % HUES.length) + HUES.length) % HUES.length];

export function spots(l: Layout): [number, number][] {
  if (l === "two") return [[24, 59], [60, 96]];
  if (l === "three") return [[24, 47], [48, 71], [72, 96]];
  if (l === "four") return [[24, 47], [48, 59], [60, 71], [72, 96]];
  const out: [number, number][] = [];
  for (let m = 48; m <= 83; m++) out.push([m, m]);
  return out;
}

export function moveEdge(
  parts: readonly KeyPart[],
  spotsNow: readonly [number, number][],
  i: number,
  m: number,
): { parts: KeyPart[]; spots: [number, number][] } {
  const sp = spotsNow.map(([a, b]) => [a, b] as [number, number]);
  if (i < 0 || i + 1 >= sp.length) return { parts: parts.map((p) => ({ ...p })), spots: sp };
  const a = sp[i];
  const b = sp[i + 1];
  const minM = a[0] + 3;
  const maxM = b[1] - 2;
  const mm = maxM >= minM ? Math.max(minM, Math.min(maxM, m)) : b[0];
  const nA: [number, number] = [a[0], mm - 1];
  const nB: [number, number] = [mm, b[1]];
  sp[i] = nA;
  sp[i + 1] = nB;
  const oldALo = a[0];
  const oldBLo = b[0];
  const outParts = parts.map((p) => {
    if (p.lo === oldALo) return { ...p, lo: nA[0], hi: nA[1] };
    if (p.lo === oldBLo) return { ...p, lo: nB[0], hi: nB[1] };
    return { ...p };
  });
  return { parts: outParts, spots: sp };
}

function median(xs: readonly number[]): number {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const mid = a.length >> 1;
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

export function octaveFor(roots: readonly number[], lo: number, hi: number): number {
  const med = median(roots);
  const mid = (lo + hi) / 2;
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  for (let k = -4; k <= 4; k++) {
    const d = Math.abs(med + 12 * k - mid);
    if (
      d < bestD - 1e-9 ||
      (Math.abs(d - bestD) <= 1e-9 && Math.abs(k) < Math.abs(best))
    ) {
      best = k;
      bestD = d;
    }
  }
  return best;
}

export function placed(
  zones: readonly Zone[],
  p: { lo: number; hi: number; oct: number },
  single: boolean,
): Zone[] {
  if (!zones.length) return [];
  if (single) {
    const z = zones[0];
    return [{ ...z, root: p.lo - 12 * p.oct, lo: p.lo, hi: p.hi }];
  }
  const roots = zones.map((z) => z.root);
  const shift = 12 * octaveFor(roots, p.lo, p.hi);
  const newRoots = zones.map((z) => z.root + shift - 12 * p.oct);
  const keep = new Array<boolean>(zones.length).fill(false);
  if (p.lo <= p.hi) {
    for (let m = p.lo; m <= p.hi; m++) {
      let minD = Number.POSITIVE_INFINITY;
      for (let j = 0; j < zones.length; j++) {
        const d = Math.abs(m - newRoots[j]);
        if (d < minD) minD = d;
      }
      for (let j = 0; j < zones.length; j++) {
        const d = Math.abs(m - newRoots[j]);
        if (d <= minD + 0.5 + 1e-9) keep[j] = true;
      }
    }
  }
  const out: Zone[] = [];
  for (let j = 0; j < zones.length; j++) {
    if (keep[j]) out.push({ ...zones[j], root: newRoots[j], lo: p.lo, hi: p.hi });
  }
  return out;
}

function copyZone(z: Zone, holdNull: boolean, target: number): Zone {
  const c: Zone = { l: z.l.slice(), r: z.r.slice(), rate: z.rate, root: z.root };
  if (z.v !== undefined) c.v = z.v;
  if (holdNull) c.hold = null;
  else if (z.hold !== undefined) c.hold = z.hold;
  if (z.from !== undefined) c.from = z.from;
  if (z.to !== undefined) c.to = z.to;
  if (z.xf !== undefined) c.xf = z.xf;
  level([c.l, c.r], target);
  return c;
}

interface PartCache { zones: Zone[] }
const partCache = new Map<string, PartCache>();

function cacheKey(part: KeyPart, bpm: number): string {
  const c = part.cut;
  return JSON.stringify([
    part.ref.hash,
    part.ref.model,
    part.ref.span ?? null,
    part.bank ?? null,
    c ? [c.at, c.kind, c.stem ?? null] : null,
    part.lo,
    part.hi,
    part.oct,
    c?.beats ? bpm : null,
  ]);
}

function cacheGet(key: string): Zone[] | null {
  const e = partCache.get(key);
  return e ? e.zones.map((z) => ({ ...z })) : null;
}

function cachePut(key: string, zones: readonly Zone[]): void {
  if (partCache.has(key)) partCache.delete(key);
  partCache.set(key, { zones: zones.map((z) => ({ ...z })) });
  while (partCache.size > 40) {
    const it = partCache.keys().next();
    if (it.done) break;
    partCache.delete(it.value);
  }
}

async function partZones(part: KeyPart, bpm: number): Promise<Zone[] | null> {
  const key = cacheKey(part, bpm);
  const hit = cacheGet(key);
  if (hit) return hit;

  const bank = part.bank;
  const cut = bank === undefined ? part.cut : undefined;
  let s: Sound | null = null;

  if (bank !== undefined) {
    s = await bankOf(part.ref, bank);
  } else if (cut !== undefined) {
    let cs: Sound = await openCut(part.ref, cut);
    if (cut.beats && bpm > 0) cs = await fitted(cs, bpm, 0);
    s = cs;
  } else {
    return null;
  }
  if (!s) return null;

  const isCut = cut !== undefined;
  const holdNull = isCut && s.loop === false;
  const target = cut && (cut.kind === "hit" || cut.kind === "fx") ? 0.16 : 0.12;
  const src: Zone[] = [s, ...(s.more ?? [])];
  const copies = src.map((z) => copyZone(z, holdNull, target));
  const done = placed(copies, { lo: part.lo, hi: part.hi, oct: part.oct }, isCut);
  if (!done.length) return null;
  cachePut(key, done);
  return done;
}

function partLabel(p: KeyPart): string {
  const tail = p.bank !== undefined ? BANK_NAME[p.bank] : (p.cut?.label ?? "");
  return `${p.ref.name} · ${tail}`;
}

export async function buildMap(parts: readonly KeyPart[], bpm = 0): Promise<Sound | null> {
  if (!parts.length) return null;
  let ok = 0;
  const zones: Zone[] = [];
  const bands: Band[] = [];
  const names: string[] = [];
  let total = 0;
  let full = false;

  for (let idx = 0; idx < parts.length; idx++) {
    const part = parts[idx];
    let pz: Zone[] | null = null;
    try {
      pz = await partZones(part, bpm);
    } catch {
      pz = null;
    }
    if (!pz || !pz.length) continue;
    ok++;
    let added = false;
    for (const z of pz) {
      if (full) break;
      const rate = z.rate > 0 ? z.rate : 1;
      const dur = z.l.length / rate;
      if (total + dur > 130) {
        full = true;
        break;
      }
      zones.push(z);
      total += dur;
      added = true;
    }
    if (added) {
      bands.push({ lo: part.lo, hi: part.hi, hue: hueOf(idx), name: partLabel(part) });
      if (!names.includes(part.ref.name)) names.push(part.ref.name);
    }
    if (full) break;
  }

  if (ok === 0) throw new Error("Aucun de ces sons n'a pu être lu.");
  if (!zones.length) return null;
  const shown = names.slice(0, 3).join(" + ");
  const name = names.length > 3 ? shown + "…" : shown;
  return { ...zones[0], more: zones.slice(1), name, loop: true, bands, recipe: { ref: parts[0].ref, map: [...parts], morphs: [] } };
}

type SavedMap = { layout: Layout; spots: [number, number][]; parts: KeyPart[] };

const LAYOUTS: readonly Layout[] = ["two", "three", "four", "keys"];
const BANK_KINDS: readonly BankKind[] = ["pad", "note", "bass", "voice", "held"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}
function isArr(v: unknown): v is unknown[] {
  return Array.isArray(v);
}
function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
function isStr(v: unknown): v is string {
  return typeof v === "string";
}

function isSongRef(v: unknown): v is SongRef {
  if (!isRecord(v)) return false;
  const id = v.id;
  const name = v.name;
  const hash = v.hash;
  const model = v.model;
  if (!isStr(id) || !isStr(name) || !isStr(hash) || !isStr(model)) return false;
  const qs = v.qs;
  if (qs === undefined || qs === null) return false;
  const key = v.key;
  if (key !== undefined && !isStr(key)) return false;
  return true;
}

function isCut(v: unknown): v is Cut {
  if (!isRecord(v)) return false;
  const kind = v.kind;
  const at = v.at;
  const sec = v.sec;
  const m = v.m;
  const label = v.label;
  if (!isStr(kind) || !isNum(at) || !isNum(sec) || !isNum(m) || !isStr(label)) return false;
  const stem = v.stem;
  if (stem !== undefined && !isStr(stem)) return false;
  const beats = v.beats;
  if (beats !== undefined && typeof beats !== "number" && typeof beats !== "boolean") return false;
  const bpm = v.bpm;
  if (bpm !== undefined && !isNum(bpm)) return false;
  const val = v.v;
  if (val !== undefined && !isNum(val)) return false;
  return true;
}

function isKeyPart(v: unknown): v is KeyPart {
  if (!isRecord(v)) return false;
  const lo = v.lo;
  const hi = v.hi;
  const oct = v.oct;
  if (!isNum(lo) || !isNum(hi) || !isNum(oct)) return false;
  if (lo > hi || !Number.isInteger(oct)) return false;
  const ref = v.ref;
  if (!isSongRef(ref)) return false;
  const bank = v.bank;
  if (bank !== undefined && !BANK_KINDS.includes(bank as BankKind)) return false;
  const cut = v.cut;
  if (cut !== undefined && !isCut(cut)) return false;
  return true;
}

function isSpot(v: unknown): v is [number, number] {
  if (!isArr(v) || v.length !== 2) return false;
  const a = v[0];
  const b = v[1];
  return isNum(a) && isNum(b) && a <= b;
}

function isSpots(v: unknown): v is [number, number][] {
  if (!isArr(v)) return false;
  return v.every(isSpot);
}

function validateMap(v: unknown): SavedMap | null {
  if (!isRecord(v)) return null;
  const layout = v.layout;
  if (!isStr(layout) || !LAYOUTS.includes(layout as Layout)) return null;
  const sp = v.spots;
  if (!isSpots(sp)) return null;
  const ps = v.parts;
  if (!isArr(ps)) return null;
  if (!ps.every(isKeyPart)) return null;
  return { layout: layout as Layout, spots: sp, parts: ps as KeyPart[] };
}

interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}

function storage(): StorageLike | null {
  const g = globalThis as unknown as { localStorage?: StorageLike };
  return g.localStorage ?? null;
}

function lsKey(vst: string): string {
  return "djsynth.keymap." + vst;
}

export function loadMap(vst: string): SavedMap | null {
  try {
    const st = storage();
    if (!st) return null;
    const raw = st.getItem(lsKey(vst));
    if (!raw) return null;
    return validateMap(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveMap(vst: string, x: SavedMap | null): void {
  try {
    const st = storage();
    if (!st) return;
    const key = lsKey(vst);
    if (x === null) {
      if (st.removeItem) st.removeItem(key);
      else st.setItem(key, "");
      return;
    }
    const v = validateMap(x);
    if (!v) return;
    st.setItem(key, JSON.stringify(v));
  } catch {
    // ignore storage failures
  }
}

function assert(c: boolean, m: string): void {
  if (!c) throw new Error("keyMap selfTest: " + m);
}

export function selfTest(): string {
  const layouts: Layout[] = ["two", "three", "four", "keys"];
  for (const l of layouts) {
    const sp = spots(l);
    assert(sp.length > 0, "spots empty");
    for (let i = 0; i < sp.length; i++) {
      assert(sp[i][0] <= sp[i][1], "spot range");
      if (i > 0) assert(sp[i][0] === sp[i - 1][1] + 1, "spots not contiguous");
    }
    if (l === "keys") assert(sp[0][0] === 48 && sp[sp.length - 1][1] === 83, "keys range");
    else assert(sp[0][0] === 24 && sp[sp.length - 1][1] === 96, "layout range");
  }

  const ref = { id: "t", name: "Test", hash: "h", model: "m", qs: 0 } as unknown as SongRef;
  const parts: KeyPart[] = [
    { lo: 24, hi: 59, ref, oct: 0 },
    { lo: 60, hi: 96, ref, oct: 0 },
  ];
  const sp0 = spots("two");
  const low = moveEdge(parts, sp0, 0, 0);
  assert(low.spots[0][1] === 26 && low.spots[1][0] === 27, "moveEdge min clamp");
  assert(low.parts[0].hi === 26 && low.parts[1].lo === 27, "moveEdge parts follow");
  assert(sp0[0][1] === 59 && sp0[1][0] === 60, "moveEdge no spot mutation");
  assert(parts[0].hi === 59 && parts[1].lo === 60, "moveEdge no part mutation");
  const high = moveEdge(parts, sp0, 0, 999);
  assert(high.spots[0][1] === 93 && high.spots[1][0] === 94, "moveEdge max clamp");

  assert(octaveFor([40, 43, 45], 60, 83) === 2, "octaveFor median");

  const mkZone = (root: number): Zone => ({
    l: new Float32Array([0.1]),
    r: new Float32Array([0.1]),
    rate: 44100,
    root,
  });
  const zs = [mkZone(60), mkZone(72)];
  const one = placed(zs, { lo: 48, hi: 59, oct: 1 }, true);
  assert(one.length === 1 && one[0].root === 36 && one[0].lo === 48 && one[0].hi === 59, "placed single");
  const multi = placed(zs, { lo: 60, hi: 63, oct: 0 }, false);
  assert(multi.length === 1 && multi[0].root === 60 && multi[0].lo === 60 && multi[0].hi === 63, "placed multi filter");
  assert(zs[0].lo === undefined && zs[1].lo === undefined, "placed no mutation");

  return "keyMap ok";
}
