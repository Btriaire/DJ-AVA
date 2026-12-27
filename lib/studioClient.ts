// What the screen of ACE Music Studio asks the server, and the sounds it prepares itself.
import { HEADERS } from "@/lib/musicGenClient";
import { encodeWav } from "@/lib/soundBank";
import { mixParts, type Song, type Stereo } from "@/lib/studioSong";

const json = async <T,>(r: Response): Promise<T> => { const d = await r.json(); if (!r.ok) throw new Error(d.error ?? "Le studio ne répond pas."); return d as T; };
export const songList = () => fetch("/api/studio", { headers: HEADERS }).then((r) => json<{ songs: Song[]; encoder: boolean }>(r));
export const changeSong = (id: string, p: Partial<Pick<Song, "title" | "liked" | "style" | "lyrics" | "sources">>) => fetch(`/api/studio?id=${id}`, { method: "PATCH", headers: { ...HEADERS, "Content-Type": "application/json" }, body: JSON.stringify(p) }).then((r) => json<{ song: Song }>(r));
export const removeSong = (id: string) => fetch(`/api/studio?id=${id}`, { method: "DELETE", headers: HEADERS }).then((r) => json<{ ok: boolean }>(r));
export async function songSound(ctx: BaseAudioContext, id: string): Promise<AudioBuffer> {
  const r = await fetch(`/api/studio?wav=${id}`, { headers: HEADERS });
  if (!r.ok) throw new Error("Cette chanson ne se lit pas.");
  return ctx.decodeAudioData(await r.arrayBuffer());
}
export async function addSong(sound: Blob, about: Partial<Song>): Promise<Song> {
  const form = new FormData();
  form.set("about", JSON.stringify(about)); form.set("sound", sound);
  return (await fetch("/api/studio", { method: "POST", headers: HEADERS, body: form }).then((r) => json<{ song: Song }>(r))).song;
}

export const stereo = (b: AudioBuffer): Stereo => [b.getChannelData(0), b.getChannelData(b.numberOfChannels > 1 ? 1 : 0)];
export const toBuffer = (ctx: BaseAudioContext, s: Stereo): AudioBuffer => { const b = ctx.createBuffer(2, Math.max(1, s[0].length), ctx.sampleRate); s.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); return b; };
export const wavOf = (s: Stereo, rate: number) => new Blob([encodeWav(s, rate)], { type: "audio/wav" });
// tracks between two places, as one sound
export function mixdown(parts: { buf: AudioBuffer; start: number; gain: number }[], from: number, to: number, rate: number): Stereo {
  const s = mixParts(parts.map(({ buf, start, gain }) => {
    const skip = Math.max(0, Math.round((from - start) * rate)), room = Math.max(0, Math.round((to - Math.max(from, start)) * rate));
    return { data: stereo(buf).map((c) => c.subarray(skip, skip + room)) as Stereo, gain, at: Math.max(0, Math.round((start - from) * rate)) };
  }).filter((p) => p.data[0].length));
  const n = Math.round((to - from) * rate);
  return s.map((c) => { if (c.length >= n) return c.subarray(0, n); const out = new Float32Array(n); out.set(c); return out; }) as Stereo;
}
