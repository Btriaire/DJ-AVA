import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanFixes, type Fixes } from "./midiFix";
import type { MidiInfo } from "./midiPrep";

export interface MidiEntry {
  song: string;
  hash: string | null;
  bpm: number;
  files: string[];
  at: number;
  shift?: number;
  rev?: number; // which reading of the notes it was made from (NOTES_REV)
  fixes?: Fixes; // what the user corrected by hand
  tracks?: MidiInfo[]; // written by the app: how many notes, how sure, a small drawing
}

const isMidiName = (name: string): boolean => /\.(mid|midi)$/i.test(name);

export const midiDir = (): string => {
  const dir =
    process.env.MIDI_DIR?.trim() ||
    path.join(os.homedir(), "Music", "DJSynth MIDI");
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // keep returning the configured path
  }
  return dir;
};

const clean = (s: string): string => {
  const out = s
    .normalize("NFC")
    .replace(/[\/\\:*?"<>|\x00-\x1f]/g, "-")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 90)
    .trim();
  return out || "Morceau";
};

const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
export const tracksOf = (x: unknown): MidiInfo[] => (Array.isArray(x) ? x : []).slice(0, 16).flatMap((t: Partial<MidiInfo> | null) => (t && typeof t.name === "string"
  ? [{ name: t.name.slice(0, 40), notes: num(t.notes), sure: num(t.sure), lane: (Array.isArray(t.lane) ? t.lane : []).slice(0, 400).flatMap((n: unknown) => (Array.isArray(n) ? [[num(n[0]), num(n[1]), num(n[2])] as [number, number, number]] : [])) }] : []));

const readMeta = (dir: string): { hash: string | null; bpm: number; shift?: number; rev?: number; fixes?: Fixes; tracks?: MidiInfo[]; files?: string[] } => {
  const metaPath = path.join(dir, "morceau.json");
  try {
    if (!fs.existsSync(metaPath)) {
      return { hash: null, bpm: 0 };
    }
    const raw = fs.readFileSync(metaPath, "utf8");
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) {
      return { hash: null, bpm: 0 };
    }
    const rec = data as Record<string, unknown>;
    const hash =
      typeof rec.hash === "string" && rec.hash.length > 0 ? rec.hash : null;
    const bpm =
      typeof rec.bpm === "number" && Number.isFinite(rec.bpm) ? rec.bpm : 0;
    const files = Array.isArray(rec.files) ? rec.files.filter((f): f is string => typeof f === "string") : [];
    return { hash, bpm, shift: typeof rec.shift === "number" ? rec.shift : undefined, rev: typeof rec.rev === "number" ? rec.rev : undefined, fixes: cleanFixes(rec.fixes), tracks: tracksOf(rec.tracks), files };
  } catch {
    return { hash: null, bpm: 0 };
  }
};

export function listMidi(): MidiEntry[] {
  const entries: MidiEntry[] = [];
  const root = midiDir();

  try {
    const dirents = fs.readdirSync(root, { withFileTypes: true });

    for (const d of dirents) {
      try {
        const full = path.join(root, d.name);

        if (d.isDirectory() && !d.name.startsWith(".")) {
          const files = fs
            .readdirSync(full, { withFileTypes: true })
            .filter((f) => f.isFile() && isMidiName(f.name))
            .map((f) => f.name)
            .sort();

          if (files.length === 0) {
            continue;
          }

          const meta = readMeta(full);
          const at = fs.statSync(full).mtimeMs;
          entries.push({
            song: d.name,
            hash: meta.hash,
            bpm: meta.bpm,
            shift: meta.shift,
            rev: meta.rev,
            fixes: meta.fixes,
            tracks: meta.tracks,
            files,
            at,
          });
        } else if (d.isFile() && isMidiName(d.name)) {
          const at = fs.statSync(full).mtimeMs;
          const song = path.basename(d.name, path.extname(d.name));
          entries.push({
            song,
            hash: null,
            bpm: 0,
            files: [d.name],
            at,
          });
        }
      } catch {
        // skip unreadable entry
      }
    }
  } catch {
    return [];
  }

  entries.sort((a, b) => b.at - a.at);
  return entries;
}

export function saveMidi(
  song: string,
  info: { hash: string; bpm: number; shift?: number; rev?: number; fixes?: Fixes; tracks?: MidiInfo[]; others?: string[] }, // others: the stems of the other songs of this name, whose folder is not this song's
  files: { file: string; bytes: Uint8Array }[]
): string {
  const root = midiDir();
  const base = clean(song);
  let name = base;
  let n = 2;

  for (;;) {
    const candidate = path.join(root, name);
    if (!fs.existsSync(candidate)) {
      break;
    }

    let isDir = false;
    try {
      isDir = fs.statSync(candidate).isDirectory();
    } catch {
      isDir = false;
    }

    if (isDir) {
      const meta = readMeta(candidate);
      if (meta.hash === info.hash || (meta.hash && meta.shift !== undefined && info.others && !info.others.includes(meta.hash))) { // the second: our own conversion of this song from stems that were not its own // a folder of the user is never written into
        break;
      }
    }

    const suffix = ` (${n})`;
    const cut = Math.max(1, 90 - suffix.length);
    name = clean(base.slice(0, cut) + suffix);
    n += 1;
  }

  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });

  const had = readMeta(dir), before = had.files ?? [], names = files.map((f) => `${clean(path.basename(f.file).replace(/\.(mid|midi)$/i, ""))}.mid`);
  files.forEach((f, i) => fs.writeFileSync(path.join(dir, names[i]), f.bytes));
  for (const old of before) if (!names.includes(old) && isMidiName(old)) fs.rmSync(path.join(dir, path.basename(old)), { force: true }); // only what the app wrote itself last time

  fs.writeFileSync(
    path.join(dir, "morceau.json"),
    JSON.stringify({ hash: info.hash, bpm: info.bpm, shift: info.shift, rev: info.rev ?? (had.hash === info.hash ? had.rev : undefined), fixes: info.fixes ?? (had.hash === info.hash ? had.fixes : undefined), files: names, tracks: info.tracks ?? [] })
  );

  return name;
}

export function readMidiFile(song: string, file: string): Uint8Array | null {
  try {
    const root = midiDir();
    const rootReal = fs.realpathSync(root);
    const songDir = path.join(root, song);

    let candidate = path.join(songDir, file);

    if (!fs.existsSync(candidate)) {
      const base = path.basename(file, path.extname(file));
      if (song === base && !fs.existsSync(songDir)) {
        candidate = path.join(root, file);
      } else {
        return null;
      }
    }

    const real = fs.realpathSync(candidate);
    const rel = path.relative(rootReal, real);

    if (
      rel === "" ||
      rel === ".." ||
      rel.startsWith(`..${path.sep}`) ||
      path.isAbsolute(rel)
    ) {
      return null;
    }

    if (!isMidiName(path.basename(real))) {
      return null;
    }

    const st = fs.statSync(real);
    if (!st.isFile() || st.size > 4 * 1024 * 1024) {
      return null;
    }

    return new Uint8Array(fs.readFileSync(real));
  } catch {
    return null;
  }
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`serverMidi: ${m}`); };
  const had = process.env.MIDI_DIR, dir = fs.mkdtempSync(path.join(os.tmpdir(), "midi-")), one = [{ file: "00 Tout.mid", bytes: new Uint8Array([77, 84, 104, 100]) }];
  process.env.MIDI_DIR = path.join(dir, "in");
  try {
    fs.writeFileSync(path.join(dir, "secret.mid"), "x"); fs.mkdirSync(path.join(midiDir(), "A - B")); fs.writeFileSync(path.join(midiDir(), "A - B", "mine.mid"), "x");
    const a = saveMidi("A / B", { hash: "h1", bpm: 120 }, one), b = saveMidi("A / B", { hash: "h1", bpm: 121 }, one);
    ok(a !== "A - B" && a === b, `the user's own folder is left alone, the same song goes back to its own: ${a}, ${b}`);
    saveMidi("C", { hash: "wrong", bpm: 100, shift: 0, rev: 1 }, one); saveMidi("D", { hash: "import", bpm: 100 }, one);
    ok(saveMidi("C", { hash: "right", bpm: 100, shift: 0, others: [] }, one) === "C" && saveMidi("C", { hash: "third", bpm: 100, shift: 0, others: ["right"] }, one) === "C (2)" && saveMidi("D", { hash: "x", bpm: 100, others: [] }, one) === "D (2)", "a conversion from the wrong stems is replaced; another song of the same name and a file brought by the user are not");
    ok(listMidi().find((e) => e.song === a)?.bpm === 121 && readMidiFile(a, "00 Tout.mid")?.length === 4, "saved, listed, read");
    for (const [s, f] of [["..", "secret.mid"], [a, "../../secret.mid"], [a, "morceau.json"]]) ok(readMidiFile(s, f) === null, `out of the folder: ${s} ${f}`);
  } finally { fs.rmSync(dir, { recursive: true }); if (had === undefined) delete process.env.MIDI_DIR; else process.env.MIDI_DIR = had; }
}
