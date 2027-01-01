import { clipFile } from "@/lib/clip";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { downloadAudioClip } from "@/lib/youtube";

// Server-side tempo / key analysis (ffmpeg + scripts/analyze_audio.py), shared by the upload route and the radio.

export async function convertToWav(inputPath: string, outputPath: string): Promise<void> {
  const ffmpegPath = process.env.FFMPEG_PATH || 'ffmpeg';
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath, '-ac', '1', '-ar', '22050', outputPath];

  await new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, args);
    ffmpeg.on('error', reject);
    ffmpeg.on('close', (code) => code === 0 ? resolve(undefined) : reject(new Error(`FFmpeg failed with code ${code}`)));
  });
}

// One analyser stays open and takes the songs one after the other: loading librosa takes about 3 s, reading an excerpt less than one.
// It is closed after 45 s without work (hundreds of MB), and ends by itself with the server (its input closes).
interface Analyser { proc: ChildProcess; jobs: { resolve: (r: Record<string, unknown>) => void; reject: (e: Error) => void }[]; timer?: ReturnType<typeof setTimeout> }
const held = globalThis as { djsynthAnalyser?: Analyser | null };

function analyser(): Analyser {
  if (held.djsynthAnalyser) return held.djsynthAnalyser;
  const python = process.env.PYTHON3_PATH || join(process.cwd(), '.venv-stems', 'bin', 'python');
  const proc = spawn(python, [join(process.cwd(), 'scripts', 'analyze_audio.py'), '--serve'], { stdio: ['pipe', 'pipe', 'ignore'] });
  const me: Analyser = { proc, jobs: [] };
  const end = (e: Error) => { if (held.djsynthAnalyser === me) held.djsynthAnalyser = null; clearTimeout(me.timer); for (const j of me.jobs.splice(0)) j.reject(e); };
  proc.on('error', end);
  proc.on('close', (code) => end(new Error(`Python script ended with code ${code}`)));
  proc.stdin!.on('error', () => {}); // told by 'close'
  createInterface({ input: proc.stdout! }).on('line', (line) => {
    if (!line.startsWith('{')) return;
    const job = me.jobs.shift();
    watch(me);
    try { const r = JSON.parse(line) as Record<string, unknown>; if (r.error) job?.reject(new Error(String(r.error))); else job?.resolve(r); } catch { job?.reject(new Error('Failed to parse JSON output')); }
  });
  return (held.djsynthAnalyser = me);
}
// four minutes for a song, 45 s without any
function watch(me: Analyser) {
  clearTimeout(me.timer);
  me.timer = setTimeout(() => { if (held.djsynthAnalyser === me) held.djsynthAnalyser = null; me.proc.kill(); }, me.jobs.length ? 240_000 : 45_000);
  me.timer.unref();
}

export function analyzeAudio(wavPath: string, gridOnly = false): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const me = analyser();
    me.jobs.push({ resolve, reject });
    if (me.jobs.length === 1) watch(me);
    me.proc.stdin!.write(JSON.stringify(gridOnly ? { grid: wavPath } : wavPath) + '\n');
  });
}

export interface ClipAnalysis {
  bpm: number;
  bpmConfidence: number;
  camelot: string;
  keyName: string;
}

// mostly waiting for the network: the analyser itself takes one song at a time
const MAX_PARALLEL = 4;
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await job();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

// tempo and key of a YouTube video from a 90 s excerpt of the middle of the song; cached by video id
export function analyzeYoutubeClip(id: string, durationSec: number): Promise<ClipAnalysis | null> {
  return slot(() => analyzeClip(id, durationSec));
}

async function analyzeClip(id: string, durationSec: number): Promise<ClipAnalysis | null> {
  const cacheDir = join(process.cwd(), ".analysis-cache");
  const cachePath = join(cacheDir, `yt-${id}.json`);
  await mkdir(cacheDir, { recursive: true });
  const cached = (await readFile(cachePath, "utf-8").then(JSON.parse).catch(() => null)) as ClipAnalysis | null; // absent or half written: analysed again
  if (cached) return cached;

  const dir = await mkdtemp(join(tmpdir(), "radio-"));
  try {
    const start = durationSec > 150 ? Math.min(45, Math.max(0, durationSec / 2 - 45)) : 0;
    const clip = (await clipFile(id, durationSec)) ?? (await downloadAudioClip(id, dir, start, 90));
    if (!clip) return null;
    const wav = join(dir, "clip.wav");
    await convertToWav(clip, wav);
    const raw = (await analyzeAudio(wav)) as { bpm?: number; bpmConfidence?: number; key?: { camelot?: string; name?: string }; error?: string };
    if (!raw || raw.error || !raw.bpm) return null;
    const out: ClipAnalysis = { bpm: raw.bpm, bpmConfidence: raw.bpmConfidence ?? 0, camelot: raw.key?.camelot ?? "", keyName: raw.key?.name ?? "" };
    await writeFile(cachePath, JSON.stringify(out));
    return out;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
