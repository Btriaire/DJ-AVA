import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { heavy } from "@/lib/heavyLane";
import { NOTES_REV } from "@/lib/stemNotesPure";
import { stemPath } from "@/lib/stems";
import type { StemModel, StemOpts } from "@/lib/stems";

export type StemNote = [number, number, number, number]; // start, end, pitch, how sure; from rev 11 a fifth: how loud (lib/vstSeq.ts loudOf)
export interface StemNotes {
  version: 1;
  other?: StemNote[];
  guitar?: StemNote[]; // each on its own, only once the MIDI conversion asked for it
  piano?: StemNote[];
  bass?: StemNote[];
  vocals?: StemNote[];
  drums?: number[][]; // time, strength, family (0 kick, 1 snare, 2 hat), from rev 10 which of the eight drums (DRUM_CHANNELS)
  rev?: number; // 2: cleaned notes (no split held notes), classified drums, tuning
  tuning?: number; // semitones from A440, -0.5..0.5
}

const CACHE_FILE = "notes.json";
const TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

export async function analyseStemNotes(
  hash: string,
  model: StemModel,
  opts?: StemOpts,
  force = false,
  first = false, // someone is waiting for it
  parts = false // guitar and piano each on their own, when the song has six stems
): Promise<StemNotes | null> {
  const vocalsPath = stemPath(hash, model, "vocals", opts);
  const cachePath = join(dirname(vocalsPath), CACHE_FILE);

  // Check cache first
  const cached = readStemNotes(hash, model, opts);
  const apart = !parts || !!cached?.guitar || !existsSync(stemPath(hash, model, "guitar", opts));
  if (cached?.rev === NOTES_REV && !force && apart) return cached;

  // Check if Python script exists
  const python = process.env.NOTES_PYTHON || join(homedir(), ".djsynth-midi/bin/python");
  if (!existsSync(python)) return cached;

  const script = join(process.cwd(), "scripts", "midi_notes.py");
  const stemsDir = dirname(stemPath(hash, model, "vocals", opts));

  try {
    const args = [script, stemsDir, ...(parts ? ["parts"] : [])];

    const result = await heavy(`notes ${stemsDir}`, () => new Promise<string>((resolve, reject) => {
      const child = spawn("nice", ["-n", "19", python, ...args], { timeout: TIMEOUT_MS });

      let stdout = "";
      child.stdout.on("data", (chunk) => (stdout += chunk));
      child.stderr.on("data", () => {}); // Ignore stderr

      child.on("close", (code) => {
        if (code === 0) resolve(stdout);
        else reject(new Error(`Python script exited with code ${code}`));
      });

      child.on("error", reject);
      child.on("timeout", () => {
        child.kill();
        reject(new Error("Python script timeout"));
      });
    }), first);

    const data: StemNotes = JSON.parse(result);
    if (data.version !== 1) return cached;

    writeFileSync(cachePath, JSON.stringify(data));
    return data;
  } catch {
    return cached; // an older reading is better than none
  }
}

// a few seconds of one stem read again, more or less severely (sense -2..2)
export async function readPassage(hash: string, model: StemModel, opts: StemOpts, stem: string, from: number, to: number, sense: number): Promise<number[][]> {
  const python = process.env.NOTES_PYTHON || join(homedir(), ".djsynth-midi/bin/python"), dir = dirname(stemPath(hash, model, "vocals", opts));
  if (!existsSync(python)) throw new Error("le lecteur de notes n'est pas installé");
  return heavy(`passage ${dir} ${stem} ${from} ${to} ${sense}`, () => new Promise<number[][]>((resolve, reject) => {
    const child = spawn(python, [join(process.cwd(), "scripts", "midi_notes.py"), dir, "passage", stem, String(from), String(to), String(sense)], { timeout: 120_000 });
    let out = ""; child.stdout.on("data", (c) => (out += c)); child.stderr.on("data", () => {});
    child.on("error", reject); child.on("close", (code) => { try { if (code) throw new Error(); resolve(JSON.parse(out) as number[][]); } catch { reject(new Error("ce passage n'a pas pu être relu")); } });
  }), true);
}

export function readStemNotes(
  hash: string,
  model: StemModel,
  opts?: StemOpts
): StemNotes | null {
  const vocalsPath = stemPath(hash, model, "vocals", opts);
  const cachePath = join(dirname(vocalsPath), CACHE_FILE);

  if (!existsSync(cachePath)) return null;

  try {
    const data = JSON.parse(readFileSync(cachePath, "utf-8")) as StemNotes;
    return data.version === 1 ? data : null;
  } catch {
    return null;
  }
}

export async function backfillStemNotes(
  hash: string,
  model: StemModel,
  opts?: StemOpts
): Promise<void> {
  if (!existsSync(join(dirname(stemPath(hash, model, "vocals", opts)), CACHE_FILE))) await analyseStemNotes(hash, model, opts);
}

// songs analysed with an older version are redone once, in the background, one at a time
export function upgradeStemNotes(hash: string, model: StemModel, opts?: StemOpts): void {
  const cur = readStemNotes(hash, model, opts);
  if (!cur || cur.rev === NOTES_REV) return;
  void analyseStemNotes(hash, model, opts, true);
}
