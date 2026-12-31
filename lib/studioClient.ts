// What the screen of ACE Music Studio asks the server, and the sounds it prepares itself.
import { HEADERS } from "@/lib/musicGenClient";
import { encodeWav } from "@/lib/soundBank";
import { addSound } from "@/lib/lightSound";
import type { Song, Stereo } from "@/lib/studioSong";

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
  const n = Math.max(0, Math.round((to - from) * rate)), out: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (const { buf, start, gain } of parts) if (gain) addSound(buf, out, Math.round((from - start) * rate), gain); // one track after the other in the same room
  let top = 0;
  for (const c of out) for (let i = 0; i < n; i++) { const v = Math.abs(c[i]); if (v > top) top = v; }
  if (top > 0.98) for (const c of out) for (let i = 0; i < n; i++) c[i] *= 0.98 / top;
  return out;
}
