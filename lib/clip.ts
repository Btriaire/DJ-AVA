// A minute and a half from the heart of a YouTube song, kept on disk. It is what the Explorer plays, and what the tempo and the key are read from:
// one short download instead of two. YouTube refuses an address now and then (403): a second one is asked for, it works. yt-dlp only gives the address, ffmpeg jumps straight to the place.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { audioAddress, bin } from "./youtube";
import { clipStart, CLIP_SEC } from "./explore";

const DIR = join(process.cwd(), ".audio-cache", "clips");
const KEEP = 300; // about 500 MB
const busy = new Map<string, Promise<string | null>>();

export function clipFile(id: string, durationSec: number): Promise<string | null> {
  const file = join(DIR, `${id}.mp3`);
  if (existsSync(file)) return Promise.resolve(file);
  let p = busy.get(id);
  if (!p) { p = cut(id, durationSec, file).then((f) => f ?? cut(id, durationSec, file)).catch(() => null).finally(() => busy.delete(id)); busy.set(id, p); }
  return p;
}
async function cut(id: string, durationSec: number, file: string): Promise<string | null> {
  const url = await audioAddress(id);
  if (!url) return null;
  mkdirSync(DIR, { recursive: true });
  const part = `${file}.part`;
  const ok = await new Promise<boolean>((resolve) => {
    const ff = spawn(bin("ffmpeg", "FFMPEG_PATH"), ["-y", "-loglevel", "error", "-ss", String(clipStart(durationSec)), "-t", String(CLIP_SEC), "-i", url, "-vn", "-b:a", "160k", "-f", "mp3", part], { stdio: "ignore", timeout: 45_000 });
    ff.on("error", () => resolve(false));
    ff.on("close", (code) => resolve(code === 0));
  });
  if (!ok || !existsSync(part) || statSync(part).size < 50_000) { rmSync(part, { force: true }); return null; }
  renameSync(part, file);
  const all = readdirSync(DIR).filter((n) => n.endsWith(".mp3")).map((n) => ({ n, at: statSync(join(DIR, n)).mtimeMs })).sort((a, b) => a.at - b.at);
  for (const f of all.slice(0, Math.max(0, all.length - KEEP))) rmSync(join(DIR, f.n), { force: true });
  return file;
}
