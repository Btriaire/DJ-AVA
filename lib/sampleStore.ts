// A sample the user retouched lives in the browser's own store: its notes in 16 bits behind a short header. Recipes point to it by name (lib/keptSounds.ts).
import type { Sound, Zone } from "./audio/vstCuts";
import { idbDelBlob, idbGetBlob, idbListBlobIds, idbPutBlob } from "./library";

const PRE = "smp:";
type Head = Omit<Sound, "l" | "r" | "more" | "recipe"> & { zones: (Omit<Zone, "l" | "r"> & { n: number })[] };
const bare = ({ l, r, rate, root, v, hold, lo, hi, from, to, xf }: Zone) => ({ n: Math.min(l.length, r.length), rate, root, v, hold, lo, hi, from, to, xf });
export function pack(s: Sound): ArrayBuffer {
  const all: Zone[] = [s, ...(s.more ?? [])], head: Head = { ...bare(s), name: s.name, loop: s.loop, bands: s.bands, beats: s.beats, bpm: s.bpm, key: s.key, zones: all.map(bare) };
  const text = new TextEncoder().encode(JSON.stringify(head)), at = 4 + text.length + (text.length % 2), out = new ArrayBuffer(at + 4 * all.reduce((n, z) => n + Math.min(z.l.length, z.r.length), 0));
  new DataView(out).setUint32(0, text.length, true); new Uint8Array(out).set(text, 4); const pcm = new Int16Array(out, at); let i = 0;
  for (const z of all) for (const c of [z.l, z.r]) for (let k = 0, n = Math.min(z.l.length, z.r.length); k < n; k++) pcm[i++] = Math.max(-1, Math.min(1, c[k])) * 32767;
  return out;
}
export function unpack(b: ArrayBuffer): Sound {
  const len = new DataView(b).getUint32(0, true), { zones, ...head } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, len))) as Head, pcm = new Int16Array(b, 4 + len + (len % 2)); let i = 0;
  const read = (n: number) => { const x = new Float32Array(n); for (let k = 0; k < n; k++) x[k] = pcm[i++] / 32767; return x; };
  const all = zones.map(({ n, ...z }): Zone => ({ ...z, l: read(n), r: read(n) }));
  return { ...head, ...all[0], more: all.length > 1 ? all.slice(1) : undefined };
}
export async function saveSample(s: Sound): Promise<string> { const id = `${PRE}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; await idbPutBlob(id, new Blob([pack(s)])); void sweep(); return id; }
export async function openSample(id: string): Promise<Sound | null> { const b = await idbGetBlob(id); return b && unpack(await b.arrayBuffer()); }

// Each retouch writes a new sample, so that a track can go back to an earlier one. Once a session, those of the days before that no kept sound and no composition names go away.
let swept = false;
export const orphans = (ids: readonly string[], used: string, now: number): string[] => ids.filter((id) => id.startsWith(PRE) && now - parseInt(id.slice(PRE.length), 36) > 86_400_000 && !used.includes(id));
async function sweep(): Promise<void> {
  if (swept) return; swept = true;
  try {
    const ids = await idbListBlobIds(); if (!ids.some((id) => id.startsWith(PRE))) return;
    let used = ""; for (let i = 0; i < localStorage.length; i++) used += localStorage.getItem(localStorage.key(i)!) ?? "";
    for (const id of ids) if (id.startsWith("studio-composition:")) used += await (await idbGetBlob(id))?.text() ?? "";
    for (const id of orphans(ids, used, Date.now())) await idbDelBlob(id);
  } catch { /* one place could not be read: nothing is erased */ }
}
export function selfTest(): void {
  const wave = (n: number, k: number) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * k)), s: Sound = { l: wave(301, 0.1), r: wave(301, 0.2), rate: 44100, root: 60.25, name: "Été · 1", loop: true, hold: { ls: 40, le: 280, xf: 20, flat: true }, more: [{ l: wave(77, 0.3), r: wave(77, 0.4), rate: 32000, root: 72, lo: 70, hi: 74, hold: null }] }, b = unpack(pack(s));
  const near = (x: Float32Array, y: Float32Array) => x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < 1e-4);
  if (!near(b.l, s.l) || !near(b.r, s.r) || !near(b.more![0].r, s.more![0].r)) throw new Error("sampleStore: the sound comes back as it was");
  if (b.root !== 60.25 || b.name !== s.name || b.hold?.le !== 280 || b.more![0].hold !== null || b.more![0].rate !== 32000 || !b.loop) throw new Error("sampleStore: its notes and its loop too");
  const old = `${PRE}${(1e12).toString(36)}-aaaaa`, kept = `${PRE}${(1e12 + 1).toString(36)}-bbbbb`, fresh = `${PRE}${(1e12 + 9e7).toString(36)}-ccccc`;
  if (orphans([old, kept, fresh, "track"], `{"file":"${kept}"}`, 1e12 + 1e8).join() !== old) throw new Error("sampleStore: only old samples nobody names go away");
}
