// The deep reading of the stems (lib/stemPrepRemix.ts), kept in the browser's database for each song: made once, at preparation or when the song is first played, then read at once.
import type { Deck } from "./Deck";
import { idbGetBlob, idbPutBlob } from "../library";
import { computeRemixPrep, usable, type RemixPrepData } from "../stemPrepRemix";

const KEY = (hash: string) => `remixprep:v1:${hash}`;
const mem = new Map<string, RemixPrepData>();
const pending = new Map<string, Promise<RemixPrepData | null>>();
const pause = () => new Promise<void>((r) => setTimeout(r, 0));
const listeners = new Set<() => void>();
export function onPrepChange(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function prepOf(hash: string): RemixPrepData | null { return mem.get(hash) ?? null; }

export function monoOf(b: AudioBuffer): Float32Array {
  const n = b.numberOfChannels;
  if (n === 1) return b.getChannelData(0);
  const out = new Float32Array(b.length);
  for (let c = 0; c < n; c++) { const d = b.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / n; }
  return out;
}

export async function loadPrep(hash: string, bpm = 0): Promise<RemixPrepData | null> {
  const hit = mem.get(hash);
  if (hit && usable(hit, bpm)) return hit;
  try {
    const blob = await idbGetBlob(KEY(hash));
    if (!blob) return null;
    const data = JSON.parse(await blob.text()) as RemixPrepData;
    if (!usable(data, bpm)) return null;
    mem.set(hash, data);
    return data;
  } catch { return null; }
}

// is a reading kept for this song (for the pill of the preparation)
export async function hasPrep(hash: string): Promise<boolean> { return (await loadPrep(hash)) !== null; }

async function save(hash: string, data: RemixPrepData): Promise<void> {
  mem.set(hash, data);
  listeners.forEach((f) => f());
  try { await idbPutBlob(KEY(hash), new Blob([JSON.stringify(data)], { type: "application/json" })); } catch { /* the browser's database is full or blocked: the reading holds for this visit */ }
}

// the reading of the song on a deck: from the database, else made from the deck's stems (in pieces, so the page stays alive) and kept
export function ensurePrep(d: Deck): Promise<RemixPrepData | null> {
  if (!d.stemReady || d.stemNames.length === 0) return Promise.resolve(null);
  const hash = d.stemHash || d.name;
  const bpm = d.bpm;
  const have = mem.get(hash);
  if (have && usable(have, bpm)) return Promise.resolve(have);
  const running = pending.get(hash);
  if (running) return running;
  const job = (async () => {
    const stored = await loadPrep(hash, bpm);
    if (stored) return stored;
    const stems: Record<string, { x: Float32Array; sr: number }> = {};
    d.stemNames.forEach((n, i) => { const b = d.getStemBuffer(i); if (b) stems[n] = { get x() { return monoOf(b); }, sr: b.sampleRate }; }); // the mono copy (44 MB) is made when its stem is read, then dropped: six at once weighed 260 MB
    const data = await computeRemixPrep(stems, bpm, d.beatGridOffset, pause);
    await save(hash, data);
    return data;
  })().catch(() => null).finally(() => { pending.delete(hash); });
  pending.set(hash, job);
  return job;
}

// the reading of a song that is not loaded (the Préparation): its stems are fetched from the server cache, decoded, read and kept
export async function prepareFromServer(hash: string, model: string, qs: string, bpm: number): Promise<boolean> {
  const done = await loadPrep(hash, bpm);
  if (done) return true;
  const running = pending.get(hash);
  if (running) return (await running) !== null;
  const job = (async () => {
    const st = (await fetch(`/api/stems/status?hash=${hash}&model=${model}${qs}`).then((r) => r.json())) as { cached: boolean; stems?: string[] };
    const names = st.stems ?? [];
    if (!st.cached || names.length === 0) return null;
    const ctx = new OfflineAudioContext(1, 1, 44100);
    const stems: Record<string, { x: Float32Array; sr: number }> = {};
    for (const n of names.filter((x) => ["drums", "bass", "other", "vocals"].includes(x))) {
      const r = await fetch(`/api/stems/${hash}/${n}?model=${model}${qs}`);
      if (!r.ok) continue;
      const b = await ctx.decodeAudioData(await r.arrayBuffer());
      stems[n] = { x: monoOf(b), sr: b.sampleRate };
      await pause();
    }
    const data = await computeRemixPrep(stems, bpm, null, pause);
    await save(hash, data);
    return data;
  })().catch(() => null).finally(() => { pending.delete(hash); });
  pending.set(hash, job);
  return (await job) !== null;
}
