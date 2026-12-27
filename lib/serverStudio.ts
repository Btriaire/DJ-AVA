// The songs of ACE Music Studio on the disk: one folder each, with its card (song.json), its sound (audio.f32) and, for the songs the engine can go on from, its state.
import { spawn } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { ffmpegPath } from "@/lib/stems";
import { STUDIO } from "@/lib/serverMusicGen";
import { isSongId } from "@/lib/musicGenPlan";
import { peaksOf, RATE, wavHeader, type Song } from "@/lib/studioSong";

const card = (id: string) => join(STUDIO, id, "song.json");
const floats = (b: Buffer) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength - (b.byteLength % 8)));

export const cleanSources = (v: unknown): string[] => [...new Set(Array.isArray(v) ? v : [])].filter((h): h is string => typeof h === "string" && /^[a-f0-9]{16}$/.test(h)).slice(0, 6);

export async function readSong(id: string): Promise<Song | null> {
  if (!isSongId(id)) return null;
  try { return { ...JSON.parse(await readFile(card(id), "utf8")), editable: existsSync(join(STUDIO, id, "state.npz")) }; } catch { return null; }
}

export async function listSongs(): Promise<Song[]> {
  const all = await readdir(STUDIO).catch(() => [] as string[]), songs = await Promise.all(all.map(readSong));
  return songs.filter((s): s is Song => !!s).sort((a, b) => b.created - a.created);
}

export async function songWav(id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!(await readSong(id))) return null;
  const pcm = floats(await readFile(join(STUDIO, id, "audio.f32"))), out = new Uint8Array(44 + pcm.length * 2), v = new Int16Array(out.buffer, 44);
  out.set(wavHeader(pcm.length / 2));
  for (let i = 0; i < pcm.length; i++) v[i] = Math.max(-1, Math.min(1, pcm[i])) * 32767;
  return out;
}

async function save(id: string, song: Partial<Song>): Promise<void> {
  const tmp = join(STUDIO, id, "card.tmp");
  await writeFile(tmp, JSON.stringify(song));
  await rename(tmp, card(id));
}

export async function changeSong(id: string, p: { title?: unknown; liked?: unknown; style?: unknown; lyrics?: unknown; sources?: unknown }): Promise<Song | null> {
  const s = await readSong(id);
  if (!s) return null;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/<\|/g, "").slice(0, max) : undefined);
  const next = { ...s, title: text(p.title, 80)?.trim() || s.title, liked: typeof p.liked === "boolean" ? p.liked : s.liked, style: text(p.style, 400) ?? s.style, lyrics: text(p.lyrics, 2000) ?? s.lyrics, sources: p.sources === undefined ? s.sources : cleanSources(p.sources) };
  await save(id, next);
  return next;
}

export async function removeSong(id: string): Promise<boolean> {
  if (!(await readSong(id))) return false;
  await rm(join(STUDIO, id), { recursive: true, force: true });
  return true;
}

// a real song, or a mix made on screen: any sound file ffmpeg reads
export async function addSong(bytes: Buffer, about: Pick<Song, "title" | "op" | "parent" | "style" | "lyrics" | "language" | "bpm" | "key" | "sources" | "sourceAt">): Promise<Song> {
  const id = randomUUID().replace(/-/g, ""), dir = join(STUDIO, id), out = join(dir, "audio.f32");
  await mkdir(dir, { recursive: true });
  try {
    await new Promise<void>((ok, no) => {
      const p = spawn(ffmpegPath(), ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-t", "600", "-vn", "-ac", "2", "-ar", String(RATE), "-f", "f32le", "pipe:1"]), file = createWriteStream(out);
      let err = "", code: number | null = null, written = false;
      const end = () => { if (code !== null && written) { if (code === 0) ok(); else no(new Error(err || "ffmpeg")); } };
      p.stderr.on("data", (d) => { err = (err + d).slice(-500); });
      p.on("error", no); file.on("error", no);
      p.on("close", (c) => { code = c ?? 1; end(); });
      file.on("finish", () => { written = true; end(); });
      p.stdout.pipe(file);
      p.stdin.on("error", () => {});
      p.stdin.end(bytes);
    });
    const pcm = floats(await readFile(out));
    if (pcm.length < RATE) throw new Error("trop court");
    const song = { ...about, id, seconds: Math.round((pcm.length / 2 / RATE) * 100) / 100, created: Date.now(), liked: false, score: false, peaks: peaksOf(pcm) };
    await save(id, song);
    return { ...song, editable: false };
  } catch (e) { await rm(dir, { recursive: true, force: true }); throw e; }
}
