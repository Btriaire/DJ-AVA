export interface SfzRegion {
  sample: string;
  lokey: number;
  hikey: number;
  lovel: number;
  hivel: number;
  center: number;
  volume: number;
  tune: number;
  seqLength: number;
  seqPosition: number;
  release: number | null;
  offset: number;
  path: string;
  // what the user's own instruments also say (instrumentParse.ts); absent: the defaults
  rate?: number; // frames per second of the file: offset and loop are counted in them
  loop?: [number, number] | null; // frames; null: never looped
  wrap?: boolean; // looped from end to end when no loop is written
  attack?: number;
  decay?: number;
  sustain?: number;
  cutoff?: number;
  pan?: number; // -1..1
  track?: number; // 1: the pitch follows the keys (default), 0: it never moves
  rand?: [number, number]; // played when a throw of the dice falls in it
  oneShot?: boolean;
  group?: number;
  offBy?: number; // cut by a new note of that group (a closed hi-hat stops the open one)
  label?: string;
}

// global, then group, then region opcodes (later wins), read into one region each
const NOTES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
// 60, C4, F#3, Bb-1 (C4 is 60)
export function noteOf(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string" || !v.trim()) return undefined;
  if (Number.isFinite(Number(v))) return Number(v);
  const m = /^\s*([a-g])([#♯b♭]?)(-?\d+)\s*$/i.exec(v);
  return m ? NOTES[m[1].toLowerCase()] + (m[2] ? (/[#♯]/.test(m[2]) ? 1 : -1) : 0) + 12 * (Number(m[3]) + 1) : undefined;
}

export function parseWebSfz(json: unknown): { name: string; baseUrl: string; regions: SfzRegion[] } {
    const result = { name: "", baseUrl: "", regions: [] as SfzRegion[] };
    if (typeof json !== "object" || json === null) return result;
    const { meta, global, groups } = json as { meta?: { name?: string; baseUrl?: string }, global?: Record<string, unknown>, groups?: { regions?: Record<string, unknown>[], [opcode: string]: unknown }[] };
    if (typeof meta?.name === "string") result.name = meta.name;
    if (typeof meta?.baseUrl === "string") result.baseUrl = meta.baseUrl;
    if (!Array.isArray(groups)) return result;
    const num = (v: unknown): number | undefined => {
        if (typeof v === "number" && Number.isFinite(v)) return v;
        if (typeof v === "string" && !isNaN(Number(v)) && Number.isFinite(Number(v))) return Number(v);
        return undefined;
    };
    for (const group of groups) {
        if (typeof group !== "object" || group === null) continue;
        const { regions: groupRegions, ...groupWithoutRegions } = group;
        if (!Array.isArray(groupRegions)) continue;
        for (const region of groupRegions) {
            if (typeof region !== "object" || region === null) continue;
            const o = { ...global, ...groupWithoutRegions, ...region };
            if (typeof o.sample !== "string") continue;
            if (o.trigger === "release") continue; // release-trigger samples (damper noise) are not played
            if (Object.keys(o).some((k) => /^locc\d+$/.test(k) && (num(o[k as keyof typeof o]) ?? 0) > 0)) continue; // needs a pedal or controller we do not send
            const key = noteOf(o.key);
            const lokey = noteOf(o.lokey) ?? key ?? 0;
            const hikey = noteOf(o.hikey) ?? key ?? 127;
            const lovel = num(o.lovel) ?? 0;
            const hivel = num(o.hivel) ?? 127;
            const center = noteOf(o.pitch_keycenter) ?? key ?? noteOf(o.lokey) ?? 60;
            const volume = (num(o.volume) ?? 0) + (num(o.group_volume) ?? 0);
            const tune = (num(o.tune) ?? 0) + 100 * (num(o.transpose) ?? 0);
            const seqLength = num(o.seq_length) ?? 1;
            const seqPosition = num(o.seq_position) ?? 1;
            const release = num(o.ampeg_release) ?? null;
            const offset = num(o.offset) ?? 0;
            const path = typeof o.default_path === "string" ? o.default_path : "";
            result.regions.push({ sample: o.sample, lokey, hikey, lovel, hivel, center, volume, tune, seqLength, seqPosition, release, offset, path });
        }
    }
    return result;
}

// each path segment encoded on its own: "#" in note names (A#3) and "," in folder names must not end the URL
export function sampleUrl(baseUrl: string, r: SfzRegion, ext = "ogg"): string {
  const base = baseUrl.replace(/\/+$/, "");
  const rel = `${r.path}${r.sample}.${ext}`.replace(/\\/g, "/").replace(/^\/+/, "");
  return `${/%[0-9A-Fa-f]{2}/.test(base) ? base : encodeURI(base)}/${rel.split("/").map(encodeURIComponent).join("/")}`;
}

// 0 inside [lo, hi], else how far x is from the range
function dist(lo: number, hi: number, x: number): number {
  return x < lo ? lo - x : x > hi ? x - hi : 0;
}

// the regions of `list` whose range is nearest to x (0 = inside)
function nearest(list: SfzRegion[], range: (r: SfzRegion) => [number, number], x: number): SfzRegion[] {
  let best = Infinity, out: SfzRegion[] = [];
  for (const r of list) {
    const d = dist(...range(r), x);
    if (d < best) { best = d; out = [r]; } else if (d === best) out.push(r);
  }
  return out;
}

const keys = (r: SfzRegion): [number, number] => [r.lokey, r.hikey];
const vels = (r: SfzRegion): [number, number] => [r.lovel, r.hivel];

// the sample to play: exact key and velocity, else the nearest key in this velocity layer, else the nearest layer;
// round robin among equal candidates (two hits of the same drum never sound quite the same)
export function pickRegion(regions: SfzRegion[], midi: number, vel: number, rr: number): SfzRegion | null {
  vel = Math.max(1, Math.min(127, vel));
  let c = regions.filter((r) => dist(r.lokey, r.hikey, midi) === 0 && dist(r.lovel, r.hivel, vel) === 0);
  if (!c.length) {
    const layer = regions.filter((r) => dist(r.lovel, r.hivel, vel) === 0);
    c = layer.length ? nearest(layer, keys, midi) : nearest(nearest(regions, keys, midi), vels, vel);
  }
  if (!c.length) return null;
  const n = c[0].seqLength;
  return (n > 1 && c.find((r) => r.seqPosition === (rr % n) + 1)) || c[0];
}

// every region a note sets off (a stereo pair, two microphones, a doubled layer); on a lightened bank the nearest ones stand in
export function pickAll(regions: SfzRegion[], midi: number, vel: number, rr: number, dice: number, light = false): SfzRegion[] {
  vel = Math.max(1, Math.min(127, vel));
  let c = regions.filter((r) => dist(r.lokey, r.hikey, midi) === 0 && dist(r.lovel, r.hivel, vel) === 0);
  if (!c.length && light) c = nearest(nearest(regions, keys, midi), vels, vel);
  return c.filter((r) => (r.seqLength <= 1 || r.seqPosition === (rr % r.seqLength) + 1) && (!r.rand || (dice >= r.rand[0] && dice < r.rand[1]))).slice(0, 8);
}

export function regionRate(r: SfzRegion, midi: number): number {
  return 2 ** (((midi - r.center) * (r.track ?? 1) + r.tune / 100) / 12);
}

export { selfTest } from "./websfzTest";

// a bank too big for the memory plays with fewer takes, then fewer velocity layers, then fewer sampled keys; the nearest one replaces what is missing
export function lighten(regions: SfzRegion[], bytes: (sample: string) => number, budget: number): { regions: SfzRegion[]; light: boolean; bytes: number } {
  const weigh = (l: SfzRegion[]) => [...new Set(l.map((r) => r.sample))].reduce((t, s) => t + bytes(s), 0);
  let now = regions, total = weigh(now), light = false;
  const keep = (next: SfzRegion[]) => { const less = next.length > 0 && next.length < now.length; if (less) { now = next; total = weigh(now); light = true; } return less; };
  if (total > budget) keep(now.filter((r) => r.seqPosition === 1 && !(r.rand && r.rand[0] > 0)).map((r) => ({ ...r, seqLength: 1, rand: undefined })));
  for (let turn = 0; total > budget && turn < 12; turn++) {
    const vels = new Map<string, number[]>();
    for (const r of now) { const k = `${r.lokey}-${r.hikey}`, l = vels.get(k) ?? []; if (!l.includes(r.hivel)) l.push(r.hivel); vels.set(k, l.sort((a, b) => b - a)); }
    const layers = keep(now.filter((r) => vels.get(`${r.lokey}-${r.hikey}`)!.indexOf(r.hivel) % 2 === 0));
    if (total <= budget) break;
    const centers = new Map<number, number[]>(); // layer by layer: each may have its own sampled keys
    for (const r of now) if (r.track !== 0 && !r.oneShot) { const l = centers.get(r.hivel) ?? []; if (!l.includes(r.center)) l.push(r.center); centers.set(r.hivel, l.sort((a, b) => a - b)); }
    const fewer = keep(now.filter((r) => { const l = centers.get(r.hivel); return r.track === 0 || r.oneShot || !l || l.length <= 6 || l.indexOf(r.center) % 2 === 0; }));
    if (!layers && !fewer) break;
  }
  return { regions: now, light, bytes: total };
}
