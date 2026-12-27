// The deep reading of a song's stems made at preparation time and kept (pure): where the voice rests, what each stem is made of, the strip of bars, and every drum hit with its class.
// The Remix, the Micro-stems and the transitions read it instead of working it out while the song plays.
import { hitsOfChunked, HIT_KINDS, type Hit, type HitKind } from "./microStems";
import { barStrip, profileOf, restsOf, type Rest, type StemProfile } from "./stemProfile";
import { launchablesOf, offsetFromKicks, type Launchable } from "./launchables";

export interface LiteHit { s: number; e: number; k: number; c: number } // start, end, index in HIT_KINDS, score
export interface RemixPrepData {
  v: typeof PREP_VERSION;
  bpm: number;
  offset: number;
  duration: number;
  rests: Rest[]; // where the voice is silent
  profiles: Record<string, StemProfile>;
  strips: Record<string, number[]>; // dB under the stem's loud level, per bar
  hits: LiteHit[]; // every drum hit found
  launch: Launchable[]; // what the song offers to launch: fills, sung phrases, impacts, risers, solo moments
}

export const PREP_VERSION = 3; // 3: mid-bodied techno kicks are kicks (the hit kinds kept in older readings were wrong)
const round = (v: number, n = 3) => Math.round(v * 10 ** n) / 10 ** n;

export function hitsToLite(hits: Hit[]): LiteHit[] {
  return hits.map((h) => ({ s: round(h.start), e: round(h.end), k: Math.max(0, HIT_KINDS.indexOf(h.kind)), c: round(h.score, 2) }));
}
export function liteToHits(l: LiteHit[]): Hit[] {
  return l.map((h) => ({ start: h.s, end: h.e, kind: (HIT_KINDS[h.k] ?? "perc") as HitKind, peak: h.c, prominence: 20, score: h.c, low: 0, mid: 0, high: 0, centroid: 0, decay: Math.max(0.03, h.e - h.s) }));
}

// a prepared reading is good for the song at this tempo (a different tempo or version gets a new one)
export function usable(d: RemixPrepData | null | undefined, bpm: number): d is RemixPrepData {
  return !!d && d.v === PREP_VERSION && Array.isArray(d.rests) && Array.isArray(d.hits) && (!(bpm > 0) || !(d.bpm > 0) || Math.abs(d.bpm - bpm) < 0.5);
}

// offset: the song's beat grid offset, or null to read it from the kicks (a song that is not loaded has none yet)
export async function computeRemixPrep(stems: Record<string, { x: Float32Array; sr: number }>, bpm: number, offset: number | null, pause: () => Promise<void> = async () => {}): Promise<RemixPrepData> {
  const profiles: Record<string, StemProfile> = {}, strips: Record<string, number[]> = {};
  let duration = 0, rests: Rest[] = [], hits: LiteHit[] = [];
  for (const [name, { x, sr }] of Object.entries(stems)) {
    duration = Math.max(duration, x.length / sr);
    profiles[name] = profileOf(name, x, sr);
    if (name === "vocals") rests = restsOf(x, sr);
    if (name === "drums") hits = hitsToLite(await hitsOfChunked(x, sr, 20, pause));
    await pause();
  }
  const off = offset ?? offsetFromKicks(hits, bpm);
  if (bpm > 0) for (const [name, { x, sr }] of Object.entries(stems)) { strips[name] = barStrip(x, sr, bpm, off); await pause(); }
  const launch = launchablesOf({ bpm, offset: off, strips, hits, rests, duration });
  return { v: PREP_VERSION, bpm, offset: round(off), duration: round(duration, 1), rests: rests.map((r) => ({ start: round(r.start, 2), end: round(r.end, 2) })), profiles, strips, hits, launch };
}
