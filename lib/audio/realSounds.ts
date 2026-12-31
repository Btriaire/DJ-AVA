// Real recorded instrument loader and shaper.
import { onFreeMemory } from "@/lib/memory";
import { ampOf, type Amp } from "./guitarModel";
import type { Sound, Zone } from "./vstCuts";

export const RATE = 32000;
const FROM_APP = { headers: { "x-djsynth-ram": "1" } };

export interface RealAsk {
  real: string;
  gtr: string;
  gtrAmp: Amp;
  gtrMute: number;
  gtrHand: number;
  gtrHard: number;
}

type Hold = { ls: number; le: number; xf: number; flat: boolean };

interface RawZone {
  l: Float32Array<ArrayBuffer>;
  r: Float32Array<ArrayBuffer>;
  root: number;
  v: number;
  hold: Hold | null;
}

interface RawInstrument {
  name: string;
  zones: RawZone[];
}

interface RawMetaZone {
  f: string;
  root: number;
  v: number;
  ls?: number;
  le?: number;
  xf?: number;
}

interface SoundPlan {
  id: string;
  key: string;
  amp: Amp | null;
  mute: number;
  tilt: number;
}

onFreeMemory(() => { rawCache.clear(); doneCache.clear(); });
const rawCache = new Map<string, RawInstrument>();
const doneCache = new Map<string, Sound>();
const failUntil = new Map<string, number>();
const rawInflight = new Map<string, Promise<RawInstrument | null>>();
const doneInflight = new Map<string, Promise<Sound | null>>();

function clamp(v: number, lo: number, hi: number): number {
  if (Number.isNaN(v)) return 0;
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

function round1(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

function sampleAt(a: Float32Array, i: number): number {
  if (i < 0 || i >= a.length) return 0;
  const v = a[i];
  return Number.isFinite(v) ? v : 0;
}

function setCache<K, V>(map: Map<K, V>, key: K, value: V, max: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > max) {
    const it = map.keys().next();
    if (it.done) break;
    map.delete(it.value);
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function realIdFor(p: Pick<RealAsk, "real" | "gtr" | "gtrAmp">): string {
  const real = typeof p.real === "string" ? p.real : "";
  if (real.length > 0) return real;
  const g = typeof p.gtr === "string" ? p.gtr : "";
  const amp = typeof p.gtrAmp === "string" ? p.gtrAmp : "";
  switch (g) {
    case "strat":
    case "jazzmaster":
    case "tele":
    case "ricken":
      return amp === "lead" ? "eg-dist" : "eg-shiny";
    case "lespaul":
    case "gretsch":
      return amp === "lead" ? "eg-dist" : "eg-clean";
    case "es335":
      return amp === "lead" ? "eg-dist" : "eg-jazz";
    case "dread":
      return "gt-steel";
    case "jumbo":
      return "gt-emily";
    case "nylon":
      return "gt-nylon";
    case "pbass":
    case "stingray":
      return "bs-finger";
    case "jbass":
      return "bs-pick";
    case "upright":
      return "bass-pizz";
    default:
      return "";
  }
}

export function shapeZone(
  l: Float32Array,
  r: Float32Array,
  o: { amp: Amp | null; mute: number; tilt: number },
  sr: number
): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.max(l.length, r.length);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  if (n === 0) return [a, b];
  const srSafe = Number.isFinite(sr) && sr > 0 ? sr : RATE;
  if (o.amp !== null) {
    const mono = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const lv = i < l.length ? l[i] : 0;
      const rv = i < r.length ? r[i] : 0;
      const m = (lv + rv) * 0.5;
      mono[i] = Number.isFinite(m) ? m : 0;
    }
    const res = ampOf(mono, o.amp, srSafe);
    const al = res[0];
    const ar = res[1];
    for (let i = 0; i < n; i++) {
      const vl = i < al.length ? al[i] : 0;
      const vr = i < ar.length ? ar[i] : 0;
      a[i] = Number.isFinite(vl) ? vl : 0;
      b[i] = Number.isFinite(vr) ? vr : 0;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const vl = i < l.length ? l[i] : 0;
      const vr = i < r.length ? r[i] : 0;
      a[i] = Number.isFinite(vl) ? vl : 0;
      b[i] = Number.isFinite(vr) ? vr : 0;
    }
  }
  const tilt = clamp(o.tilt, -1, 1);
  if (tilt !== 0) {
    const coef = Math.exp((-2 * Math.PI * 1500) / srSafe);
    const alpha = 1 - coef;
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < n; i++) {
      const xl = a[i];
      const xr = b[i];
      lpL += alpha * (xl - lpL);
      lpR += alpha * (xr - lpR);
      const yl = xl + tilt * 0.8 * (xl - lpL);
      const yr = xr + tilt * 0.8 * (xr - lpR);
      a[i] = Number.isFinite(yl) ? yl : 0;
      b[i] = Number.isFinite(yr) ? yr : 0;
    }
  }
  const mute = clamp(o.mute, 0, 1);
  if (mute > 0.05) {
    for (let i = 0; i < n; i++) {
      const g = Math.exp(-(i / srSafe) * 14 * mute);
      const vl = a[i] * g;
      const vr = b[i] * g;
      a[i] = Number.isFinite(vl) ? vl : 0;
      b[i] = Number.isFinite(vr) ? vr : 0;
    }
  }
  return [a, b];
}

export function level(zones: { l: Float32Array; r: Float32Array }[], sr: number, target = 0.16): number {
  const srSafe = Number.isFinite(sr) && sr > 0 ? sr : RATE;
  const win = Math.max(1, Math.floor(srSafe * 0.4));
  let maxRms = 0;
  let peak = 0;
  for (const z of zones) {
    const l = z.l;
    const r = z.r;
    const n = Math.max(l.length, r.length);
    if (n === 0) continue;
    const w = Math.min(win, n);
    let sum = 0;
    for (let i = 0; i < w; i++) {
      const lv = sampleAt(l, i);
      const rv = sampleAt(r, i);
      const al = Math.abs(lv);
      const ar = Math.abs(rv);
      if (al > peak) peak = al;
      if (ar > peak) peak = ar;
      sum += 0.5 * (lv * lv + rv * rv);
    }
    let maxSum = sum;
    if (n > w) {
      for (let i = w; i < n; i++) {
        const lv = sampleAt(l, i);
        const rv = sampleAt(r, i);
        const ol = sampleAt(l, i - w);
        const orv = sampleAt(r, i - w);
        const al = Math.abs(lv);
        const ar = Math.abs(rv);
        if (al > peak) peak = al;
        if (ar > peak) peak = ar;
        sum += 0.5 * (lv * lv + rv * rv - ol * ol - orv * orv);
        if (sum > maxSum) maxSum = sum;
      }
    }
    const rms = Math.sqrt(maxSum / w);
    if (rms > maxRms) maxRms = rms;
  }
  if (!(maxRms > 1e-12)) return 1;
  const t = Number.isFinite(target) ? target : 0.16;
  let gain = t / maxRms;
  if (peak > 0) {
    const pg = 0.95 / peak;
    if (pg < gain) gain = pg;
  }
  if (!Number.isFinite(gain)) return 1;
  if (gain < 0) return 0;
  return gain;
}

function planFor(p: RealAsk): SoundPlan | null {
  const id = realIdFor(p);
  if (id === "") return null;
  const real = typeof p.real === "string" ? p.real : "";
  if (real.length > 0) {
    return { id, key: id, amp: null, mute: 0, tilt: 0 };
  }
  let amp: Amp | null = p.gtrAmp;
  if (id === "eg-dist" && p.gtrAmp === "lead") amp = "di";
  if (amp === "di") amp = null;
  const tilt = round1(clamp((0.4 - p.gtrHand) + (p.gtrHard - 0.6) * 0.6, -1, 1));
  const mute = round1(p.gtrMute);
  const key = `${id}|${amp === null ? "none" : amp}|${mute}|${tilt}`;
  return { id, key, amp, mute, tilt };
}

export function realSound(p: RealAsk): Sound | null {
  let plan: SoundPlan | null;
  try {
    plan = planFor(p);
  } catch {
    return null;
  }
  if (!plan) return null;
  const s = doneCache.get(plan.key);
  return s ?? null;
}

async function pool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let stopped = false;
  const count = Math.max(1, Math.min(limit, items.length));
  const runners: Promise<void>[] = [];
  for (let k = 0; k < count; k++) {
    runners.push(
      (async () => {
        while (!stopped) {
          const i = next++;
          if (i >= items.length) return;
          try {
            results[i] = await worker(items[i], i);
          } catch (e) {
            stopped = true;
            throw e;
          }
        }
      })()
    );
  }
  await Promise.all(runners);
  return results;
}

async function fetchMeta(id: string): Promise<{ name: string; zones: RawMetaZone[] }> {
  const res = await fetch(`/api/real-sounds?id=${encodeURIComponent(id)}`, FROM_APP);
  if (!res.ok) throw new Error("metadata");
  const data: unknown = await res.json();
  if (!isRecord(data)) throw new Error("metadata");
  const name = data.name;
  const zraw = data.zones;
  if (typeof name !== "string" || !Array.isArray(zraw) || zraw.length === 0) {
    throw new Error("metadata");
  }
  const zones: RawMetaZone[] = [];
  for (const item of zraw) {
    if (!isRecord(item)) throw new Error("metadata");
    const f = item.f;
    const root = item.root;
    const v = item.v;
    if (
      typeof f !== "string" ||
      typeof root !== "number" ||
      typeof v !== "number" ||
      !Number.isFinite(root) ||
      !Number.isFinite(v)
    ) {
      throw new Error("metadata");
    }
    const m: RawMetaZone = { f, root, v };
    if (typeof item.ls === "number" && Number.isFinite(item.ls)) m.ls = item.ls;
    if (typeof item.le === "number" && Number.isFinite(item.le)) m.le = item.le;
    if (typeof item.xf === "number" && Number.isFinite(item.xf)) m.xf = item.xf;
    zones.push(m);
  }
  return { name, zones };
}

function toRawZone(buf: AudioBuffer, meta: RawMetaZone): RawZone {
  const length = buf.length;
  if (length <= 0) throw new Error("empty");
  const l = new Float32Array(length);
  const r = new Float32Array(length);
  const c0 = buf.numberOfChannels > 0 ? buf.getChannelData(0) : null;
  const c1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : c0;
  for (let i = 0; i < length; i++) {
    const lv = c0 ? c0[i] : 0;
    const rv = c1 ? c1[i] : 0;
    l[i] = Number.isFinite(lv) ? lv : 0;
    r[i] = Number.isFinite(rv) ? rv : 0;
  }
  const scale = RATE / 44100;
  let hold: Hold | null = null;
  if (meta.ls !== undefined && meta.le !== undefined) {
    const lsR = Math.round(meta.ls * scale);
    const leR = Math.round(meta.le * scale);
    const ls = Math.max(0, Math.min(length - 1, Number.isFinite(lsR) ? lsR : 0));
    const le = Math.max(0, Math.min(length - 1, Number.isFinite(leR) ? leR : 0));
    const xfR = meta.xf !== undefined ? Math.round(meta.xf * scale) : 0;
    const xf = Math.max(0, Number.isFinite(xfR) ? xfR : 0);
    hold = { ls, le, xf, flat: false };
  }
  return { l, r, root: meta.root, v: meta.v, hold };
}

async function loadRawFromServer(id: string): Promise<RawInstrument> {
  const meta = await fetchMeta(id);
  const buffers = await pool(meta.zones, 6, async (z) => {
    const res = await fetch(`/api/real-sounds?f=${encodeURIComponent(z.f)}`, FROM_APP);
    if (!res.ok) throw new Error("file");
    const ab = await res.arrayBuffer();
    const ctx = new OfflineAudioContext(2, 1, RATE);
    return await ctx.decodeAudioData(ab);
  });
  const zones: RawZone[] = [];
  for (let i = 0; i < meta.zones.length; i++) {
    zones.push(toRawZone(buffers[i], meta.zones[i]));
  }
  return { name: meta.name, zones };
}

function getRaw(id: string): Promise<RawInstrument | null> {
  const cached = rawCache.get(id);
  if (cached) return Promise.resolve(cached);
  const until = failUntil.get(id);
  if (until !== undefined) {
    if (Date.now() < until) return Promise.resolve(null);
    failUntil.delete(id);
  }
  const existing = rawInflight.get(id);
  if (existing) return existing;
  const promise = (async (): Promise<RawInstrument | null> => {
    try {
      const raw = await loadRawFromServer(id);
      setCache(rawCache, id, raw, 2);
      failUntil.delete(id);
      return raw;
    } catch {
      failUntil.set(id, Date.now() + 60000);
      return null;
    } finally {
      rawInflight.delete(id);
    }
  })();
  rawInflight.set(id, promise);
  return promise;
}

async function buildSound(raw: RawInstrument, plan: SoundPlan): Promise<Sound> {
  const sh: { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> }[] = [];
  for (let i = 0; i < raw.zones.length; i++) {
    const z = raw.zones[i];
    const pair = shapeZone(z.l, z.r, { amp: plan.amp, mute: plan.mute, tilt: plan.tilt }, RATE);
    sh.push({ l: pair[0], r: pair[1] });
    if ((i + 1) % 4 === 0 && i + 1 < raw.zones.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  if (sh.length === 0) throw new Error("no zones");
  const gain = level(sh, RATE);
  if (gain !== 1) {
    for (const s of sh) {
      for (let i = 0; i < s.l.length; i++) {
        const v = s.l[i] * gain;
        s.l[i] = Number.isFinite(v) ? v : 0;
      }
      for (let i = 0; i < s.r.length; i++) {
        const v = s.r[i] * gain;
        s.r[i] = Number.isFinite(v) ? v : 0;
      }
    }
  }
  const out: Zone[] = raw.zones.map((z, i) => ({
    l: sh[i].l,
    r: sh[i].r,
    rate: RATE,
    root: z.root,
    v: z.v,
    hold: z.hold ? { ls: z.hold.ls, le: z.hold.le, xf: z.hold.xf, flat: z.hold.flat } : null
  }));
  const first = out[0];
  const rest = out.slice(1);
  const loop = raw.zones.some((z) => z.hold !== null);
  return {
    name: raw.name,
    loop,
    l: first.l,
    r: first.r,
    rate: first.rate,
    root: first.root,
    v: first.v,
    hold: first.hold,
    more: rest
  };
}

export function loadReal(p: RealAsk): Promise<Sound | null> {
  let plan: SoundPlan | null;
  try {
    plan = planFor(p);
  } catch {
    return Promise.resolve(null);
  }
  if (!plan) return Promise.resolve(null);
  const pl = plan;
  const cached = doneCache.get(pl.key);
  if (cached) return Promise.resolve(cached);
  const existing = doneInflight.get(pl.key);
  if (existing) return existing;
  const promise = (async (): Promise<Sound | null> => {
    try {
      const raw = await getRaw(pl.id);
      if (!raw) return null;
      const sound = await buildSound(raw, pl);
      setCache(doneCache, pl.key, sound, 3);
      return sound;
    } catch {
      failUntil.set(pl.id, Date.now() + 60000);
      return null;
    } finally {
      doneInflight.delete(pl.key);
    }
  })();
  doneInflight.set(pl.key, promise);
  return promise;
}

export function selfTest(): void {
  const cases: [Pick<RealAsk, "real" | "gtr" | "gtrAmp">, string][] = [
    [{ real: "custom-1", gtr: "strat", gtrAmp: "clean" }, "custom-1"],
    [{ real: "", gtr: "strat", gtrAmp: "lead" }, "eg-dist"],
    [{ real: "", gtr: "lespaul", gtrAmp: "clean" }, "eg-clean"],
    [{ real: "", gtr: "es335", gtrAmp: "crunch" }, "eg-jazz"],
    [{ real: "", gtr: "dread", gtrAmp: "clean" }, "gt-steel"],
    [{ real: "", gtr: "twelve", gtrAmp: "clean" }, ""]
  ];
  for (const [input, expected] of cases) {
    const got = realIdFor(input);
    if (got !== expected) throw new Error(`selfTest realIdFor expected ${expected} got ${got}`);
  }
  const n = Math.floor(RATE / 2);
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = 0.5 * Math.sin((2 * Math.PI * 330 * i) / RATE);
    l[i] = v;
    r[i] = v;
  }
  const muted = shapeZone(l, r, { amp: null, mute: 1, tilt: 0 }, RATE);
  const seg = Math.min(500, n);
  let start = 0;
  let end = 0;
  for (let i = 0; i < seg; i++) {
    start += muted[0][i] * muted[0][i];
    const j = n - 1 - i;
    end += muted[0][j] * muted[0][j];
  }
  start = Math.sqrt(start / seg);
  end = Math.sqrt(end / seg);
  if (!(start > 0 && end < start * 0.1)) throw new Error("selfTest mute");
  const tilted = shapeZone(l, r, { amp: null, mute: 0, tilt: 1 }, RATE);
  if (tilted[0].length !== n || tilted[1].length !== n) throw new Error("selfTest tilt length");
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(tilted[0][i]) || !Number.isFinite(tilted[1][i])) {
      throw new Error("selfTest tilt finite");
    }
  }
  const sine = new Float32Array(RATE);
  for (let i = 0; i < sine.length; i++) {
    sine[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / RATE);
  }
  const g = level([{ l: sine, r: sine }], RATE);
  if (!(g > 0) || !Number.isFinite(g)) throw new Error("selfTest level gain");
  let peak = 0;
  for (let i = 0; i < sine.length; i++) {
    const a = Math.abs(sine[i] * g);
    if (a > peak) peak = a;
  }
  if (!(peak <= 0.950001)) throw new Error("selfTest level peak");
  const zero = new Float32Array(1000);
  if (level([{ l: zero, r: zero }], RATE) !== 1) throw new Error("selfTest level silence");
}
