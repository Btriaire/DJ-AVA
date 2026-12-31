// Stems already made anywhere in DJSynth (decks, Préparation, library), found again for a song of the studio instead of being separated twice.
import { loadStemsByHash } from "@/lib/atelier/separate";
import type { Stem, StemModel } from "@/lib/atelier/types";
import { loadLibrary } from "@/lib/library";
import { getPrepState } from "@/lib/stemPrep";
import type { Song } from "@/lib/studioSong";

export interface StemsReady { hash: string; model: StemModel; qs: string }
const FOUR = ["drums", "bass", "other", "vocals"], SIX = [...FOUR, "guitar", "piano"];

export const titleOf = (name: string) => name.replace(/\.(mp3|wav|flac|aiff?|m4a|ogg|opus|aac)$/i, "").slice(0, 80).trim(); // how the studio names a song it takes in

export async function findStems(song: Song): Promise<StemsReady[]> {
  const same = song.op === "import" ? loadLibrary().tracks.filter((t) => titleOf(t.name) === song.title) : [], ready = getPrepState().ready; // a song brought before its origin was kept: by its name, and its sound is checked below
  const all = [...new Set([...(song.sources ?? []), ...same.flatMap((t) => [t.stemHash, ...ready.filter((r) => r.trackId === t.id).map((r) => r.hash)])])].filter((h): h is string => !!h && /^[a-f0-9]{16}$/.test(h)).slice(0, 12);
  if (!all.length) return [];
  try { return (await fetch(`/api/stems/status?find=${all.join()}`).then((r) => r.json())).found ?? []; } catch { return []; }
}

// what the ears of DJSynth wrote down for these stems: their notes, or the line of the voice. Read once and for all when they never were.
export async function stemList(s: StemsReady, list: "notes" | "pitch") {
  const get = async (more: string) => (await (await fetch(`/api/stems/${list}?hash=${s.hash}&model=${s.model}${s.qs}${more}`)).json())[list];
  return (await get("&read=1")) ?? (await get(""));
}

// where `b` lies in `a`, in samples, at most `reach` away from `guess`, and how alike they are there (1: the same). Compared on `n` samples of b.
export function align(a: Float32Array, b: Float32Array, guess: number, reach: number, n: number): { lag: number; like: number } {
  let from = 0, best = -1;
  for (let k = 0; k < 9; k++) { const s = Math.floor((Math.max(0, b.length - n) * k) / 8); let e = 0; for (let i = s; i < Math.min(b.length, s + n); i += 16) e += b[i] ** 2; if (e > best) { best = e; from = s; } } // where it is loud
  const end = Math.min(b.length, from + n), at = (lag: number, step: number) => { let ab = 0, aa = 0, bb = 0; for (let i = from; i < end; i += step) { const x = a[i + lag] ?? 0, y = b[i]; ab += x * y; aa += x * x; bb += y * y; } return aa && bb ? ab / Math.sqrt(aa * bb) : 0; };
  let lag = guess, like = -1;
  const look = (l: number, step: number) => { const v = at(l, step); if (v > like) { like = v; lag = l; } };
  look(guess, 1);
  if (like < 0.9) { like = -1; for (let l = guess - reach; l <= guess + reach; l++) look(l, 23); like = at(lag, 1); }
  return { lag, like };
}

// The stems of one passage, or null when none are ready or when they turn out to belong to another sound.
export async function openStems(ctx: BaseAudioContext, ready: StemsReady[], six: boolean, song: AudioBuffer, from: number, to: number, shift: number, signal: AbortSignal): Promise<Stem[] | null> {
  const rate = ctx.sampleRate, s0 = Math.round(from * rate), n = Math.round((to - from) * rate);
  for (const r of ready.filter((x) => (six ? x.model === "htdemucs_6s" : true)).sort((a, b) => +(a.model === "htdemucs_6s") - +(b.model === "htdemucs_6s"))) {
    let stems: Stem[];
    try { stems = await loadStemsByHash(ctx, r.hash, r.model, r.model === "htdemucs_6s" ? SIX : FOUR, signal, r.qs); } catch (e) { if (signal.aborted) throw e; continue; }
    const sum = new Float32Array(Math.max(...stems.map((s) => s.buf.length)));
    for (const { buf } of stems) { const c = buf.getChannelData(0); for (let i = 0; i < c.length; i++) sum[i] += c[i]; }
    const { lag, like } = align(sum, song.getChannelData(0), Math.round(shift * rate), Math.round(rate / 10), rate * 3);
    if (like < 0.7) continue;
    if (!six && r.model === "htdemucs_6s") { // four asked, six ready: the guitar and the piano go back with the others
      const other = stems[2].buf;
      for (const s of stems.splice(4)) for (let c = 0; c < other.numberOfChannels; c++) { const o = other.getChannelData(c), x = s.buf.getChannelData(Math.min(c, s.buf.numberOfChannels - 1)); for (let i = 0; i < Math.min(o.length, x.length); i++) o[i] += x[i]; }
    }
    return stems.map(({ name, buf }) => {
      const start = s0 + lag, out = ctx.createBuffer(2, n, rate);
      for (let c = 0; c < 2; c++) { const x = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)); out.copyToChannel(x.subarray(Math.max(0, start), Math.max(0, start + n)) as Float32Array<ArrayBuffer>, c, Math.max(0, -start)); }
      return { name, buf: out };
    });
  }
  return null;
}

export function selfTest(): void {
  if (titleOf("Personal Jesus.mp3") !== "Personal Jesus" || titleOf("Mr. Fingers") !== "Mr. Fingers") throw new Error("studioStems title");
  let s = 1;
  const noise = Float32Array.from({ length: 60000 }, () => { s = (s * 16807) % 2147483647; return s / 1073741823 - 1; });
  for (let k = 0; k < 6; k++) for (let i = noise.length - 1; i > 0; i--) noise[i] = (noise[i] + noise[i - 1]) / 2; // like music: no jump from one sample to the next
  const is = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`studioStems ${what}: ${JSON.stringify(a)}`); };
  const near = align(noise, noise.slice(1105), 0, 2000, 20000), far = align(noise, noise.slice(30500, 55000), 30000, 1000, 20000), not = align(noise, noise.slice().reverse(), 0, 2000, 20000);
  is([near.lag, near.like > 0.99, far.lag, not.like < 0.5], [1105, true, 30500, true], "align");
}
