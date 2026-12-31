import { onFreeMemory } from "@/lib/memory";
import { readBank, fetchSample, ownId, type OwnInstrument } from "../ownInstruments";
import { turn, type Sound, type Zone, type Turn } from "./vstCuts";

type Reg = Awaited<ReturnType<typeof readBank>>["regions"][number];

const MAX_REC = 20; // recordings kept per instrument
const MAX_SEC = 6; // seconds kept per recording
const MAX_ALL = 60; // seconds kept for the whole instrument
const FADE_S = 0.015; // fade out at the end of a zone
const PAR = 4; // parallel decodes
onFreeMemory(() => cache.clear());
const cache = new Map<string, Promise<Sound>>(); // last 4 sounds, by ownId

// pure: sorted, unique, spread evenly, first and last kept
export function pickCenters(centers: number[], max: number): number[] {
  const u = [...new Set(centers.filter((c) => Number.isFinite(c)))].sort((a, b) => a - b);
  if (max <= 0) return [];
  if (u.length <= max) return u;
  if (max === 1) return [u[0]];
  const out: number[] = [];
  for (let k = 0; k < max; k++) out.push(u[Math.round((k * (u.length - 1)) / (max - 1))]);
  return out;
}

export function selfTest(): void {
  const bad = (m: string) => { throw new Error("vstBank: " + m); };
  const check = (c: number[], m: number, want: number[]) => {
    const got = pickCenters(c, m);
    if (got.length !== want.length || got.some((x, k) => x !== want[k])) bad(`pickCenters(${c.join(",")}, ${m}) = ${got.join(",")} au lieu de ${want.join(",")}`);
  };
  check([], 5, []);
  check([60, 60, 48, 72], 5, [48, 60, 72]);
  check([72, 48, 60, 36, 84], 2, [36, 84]);
  check([10, 20, 30, 40, 50, 60], 3, [10, 40, 60]);
  check([1, 2, 3], 1, [1]);
  if (pickCenters([50, 60], 0).length !== 0) bad("max 0 doit rendre une liste vide");
  if (pickCenters([Number.NaN, 40, 40, 30], 9).length !== 2) bad("les doublons et NaN doivent disparaitre");
}

function peakOf(a: Float32Array): number {
  let p = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > p) p = v; }
  return p;
}

function scale(a: Float32Array, f: number): void {
  for (let i = 0; i < a.length; i++) a[i] *= f;
}

// one region of a decoded file -> one zone (copies, gain, fade, loop)
function makeZone(buf: AudioBuffer, r: Reg, maxDur: number): Zone | null {
  const sr = buf.sampleRate;
  const k = sr / (r.rate ?? sr); // file frames -> buffer frames
  const off = Math.max(0, Math.round((r.offset ?? 0) * k));
  const avail = buf.length - off;
  if (avail <= 0) return null;
  const len = Math.min(avail, Math.max(1, Math.round(maxDur * sr)));
  const g = Math.min(4, Math.pow(10, (r.volume ?? 0) / 20));
  const mono = buf.numberOfChannels < 2;
  const c0 = buf.getChannelData(0), c1 = mono ? c0 : buf.getChannelData(1);
  const l = new Float32Array(len), rr = mono ? l : new Float32Array(len);
  for (let i = 0; i < len; i++) l[i] = c0[off + i] * g;
  if (!mono) for (let i = 0; i < len; i++) rr[i] = c1[off + i] * g;
  // fade out the last 15 ms
  const fn = Math.min(len, Math.max(1, Math.round(FADE_S * sr)));
  for (let i = 0; i < fn; i++) { const f = (fn - i) / fn, p = len - fn + i; l[p] *= f; if (!mono) rr[p] *= f; }
  let hold: Turn | null = null;
  const lp = r.loop;
  if (Array.isArray(lp)) {
    const ls = Math.round(lp[0] * k) - off, le = Math.round(lp[1] * k) - off;
    if (le - ls > 64 && ls >= 0 && le <= len) hold = { ls, le, xf: Math.min(256, Math.floor((le - ls) / 4), ls), flat: true };
    else hold = turn(l, rr, sr); // loop points outside what was kept: search again
  } else if (r.loop === undefined) hold = turn(l, rr, sr);
  return { l, r: rr, root: r.center - (r.tune ?? 0) / 100, rate: sr, v: 0.7, hold };
}

async function build(i: OwnInstrument, ctx: BaseAudioContext): Promise<Sound> {
  const bank = await readBank(ownId(i));
  const all = bank.regions.filter((r) => !!r.sample);
  // first take only (round-robin takes dropped)
  const has1 = all.some((r) => r.seqPosition === 1);
  const take = has1 || !all.length ? 1 : Math.min(...all.map((r) => r.seqPosition));
  const first = all.filter((r) => r.seqPosition === take);
  // loudest layer (highest hivel) per center note
  const best = new Map<number, Reg>();
  for (const r of first) { const o = best.get(r.center); if (!o || r.hivel > o.hivel) best.set(r.center, r); }
  const keep = new Set(pickCenters([...best.keys()], MAX_REC));
  const chosen = [...best.values()].filter((r) => keep.has(r.center));
  // one fetch per sample file
  const groups = new Map<string, Reg[]>();
  for (const r of chosen) { const a = groups.get(r.sample); if (a) a.push(r); else groups.set(r.sample, [r]); }
  const list = [...groups.entries()];
  if (!list.length) throw new Error("Aucun son lisible dans cet instrument.");
  const maxDur = Math.min(MAX_SEC, MAX_ALL / list.length);
  const zones: Zone[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const k = next++;
      if (k >= list.length) return;
      const [sample, rs] = list[k];
      let buf: AudioBuffer;
      try {
        const raw = await fetchSample(sample);
        buf = await ctx.decodeAudioData(raw.slice(0)); // copy: decode detaches the buffer
      } catch { continue; } // unreadable recording: skipped
      for (const r of rs) { const z = makeZone(buf, r, maxDur); if (z) zones.push(z); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PAR, list.length) }, () => worker()));
  if (!zones.length) throw new Error("Aucun son lisible dans cet instrument.");
  // same gain for all: the loudest zone peaks at 0.8
  let peak = 0;
  for (const z of zones) { peak = Math.max(peak, peakOf(z.l)); if (z.r !== z.l) peak = Math.max(peak, peakOf(z.r)); }
  if (peak > 0) { const f = 0.8 / peak; for (const z of zones) { scale(z.l, f); if (z.r !== z.l) scale(z.r, f); } }
  zones.sort((a, b) => a.root - b.root);
  return { ...zones[0], more: zones.slice(1), name: i.label, loop: zones.some((z) => !!z.hold) };
}

export async function bankSound(i: OwnInstrument, ctx: BaseAudioContext): Promise<Sound> {
  const key = ownId(i);
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; } // refresh recency
  const p = build(i, ctx).catch((e) => { cache.delete(key); throw e; }); // a failure is not kept
  cache.set(key, p);
  while (cache.size > 4) { const k = cache.keys().next().value; if (k === undefined) break; cache.delete(k); }
  return p;
}
