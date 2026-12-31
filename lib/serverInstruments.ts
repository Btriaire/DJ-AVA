// The user's own instruments on the disk: one folder, read by the formats of instrumentParse.ts. Nothing outside that folder is ever read.
import { execFile } from "node:child_process";
import { closeSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, join, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { joinPath, parseDecent, parseHydrogen, parseSfz, parseSoundFont, soundInfo, type Parsed, type SoundFont, type SoundInfo } from "./instrumentParse";
import { lighten, type SfzRegion } from "./websfz";

const run = promisify(execFile);
const ARCHIVES = /\.(zip|dslibrary|h2drumkit)$/i, SOUNDS = /\.(wav|flac|ogg|mp3|aiff?|m4a)$/i, UNREAD: Record<string, string> = { ".nki": "Kontakt", ".nkx": "Kontakt", ".nkc": "Kontakt", ".sf3": "SoundFont 3", ".exs": "EXS24", ".dsbundle": "" };
export const IMPORTABLE = /\.(sfz|sfzh|txt|inc|xml|dspreset|sf2|zip|dslibrary|h2drumkit|wav|flac|ogg|mp3|aiff?|m4a)$/i;
export const KONTRA_APP = "/Applications/KONTRA.app";
const BUDGET = 160 * 1024 * 1024; // of decoded sound per instrument: four of them must fit beside the decks on an 8 GB Mac

export interface OwnInstrument { id: string; label: string; file: string; format: "SFZ" | "DecentSampler" | "Hydrogen" | "SoundFont" }
export interface OwnList { dir: string; list: OwnInstrument[]; unread: string[]; app: boolean }
export interface OwnBank { name: string; regions: SfzRegion[]; light: boolean; megabytes: number; missing: number }

export const instrumentsDir = () => { const d = process.env.INSTRUMENTS_DIR || join(homedir(), "Music", "DJSynth Instruments"); mkdirSync(d, { recursive: true }); return d; };
// a path given by a file or by the browser, only when it exists and truly lies inside the folder (symbolic links followed)
function inside(root: string, rel: string): string | null {
  try { const top = realpathSync(root), p = realpathSync(join(top, joinPath("", rel))); return p.startsWith(top + sep) ? p : null; } catch { return null; }
}
const text = (p: string) => { const b = readFileSync(p); return (b[0] === 0xff && b[1] === 0xfe ? b.toString("utf16le") : b.toString("utf8")).replace(/^\uFEFF/, ""); };
function peek<T>(path: string, then: (read: (at: number, n: number) => Buffer, size: number) => T): T {
  const fd = openSync(path, "r");
  try { return then((at, n) => { const b = Buffer.alloc(n); return b.subarray(0, readSync(fd, b, 0, n, at)); }, statSync(path).size); } finally { closeSync(fd); }
}

interface Font extends SoundFont { at: number }
let lastFont: { key: string; font: Font } | null = null;
function font(path: string): Font {
  const key = `${path}:${statSync(path).mtimeMs}`;
  if (lastFont?.key === key) return lastFont.font;
  const f = peek(path, (read, size) => {
    const head = read(0, 12);
    if (head.toString("latin1", 0, 4) !== "RIFF" || head.toString("latin1", 8, 12) !== "sfbk") throw new Error("Ce fichier n'est pas une SoundFont.");
    let at = -1, pdta: Buffer | null = null;
    for (let p = 12; p + 12 <= size; ) {
      const h = read(p, 12), len = h.readUInt32LE(4), kind = h.toString("latin1", 8, 12);
      if (kind === "pdta" && len < 64 * 1024 * 1024) pdta = read(p + 12, len - 4);
      if (kind === "sdta") for (let q = p + 12; q + 8 <= p + 8 + len; ) { const c = read(q, 8), n = c.readUInt32LE(4); if (c.toString("latin1", 0, 4) === "smpl") { at = q + 8; break; } q += 8 + n + (n & 1); }
      p += 8 + len + (len & 1);
    }
    if (!pdta || at < 0) throw new Error("Cette SoundFont est incomplète.");
    return { ...parseSoundFont(pdta), at };
  });
  lastFont = { key, font: f };
  return f;
}

// an archive becomes a folder of the same name beside it, once
async function unpack(path: string): Promise<void> {
  const to = path.replace(ARCHIVES, ""), tmp = `${to}.en-cours-${process.pid}`;
  if (existsSync(to)) return;
  mkdirSync(tmp);
  try { await run("/usr/bin/tar", ["-xf", path, "-C", tmp], { timeout: 280000 }); renameSync(tmp, to); }
  catch (e) { rmSync(tmp, { recursive: true, force: true }); throw e; }
}

export async function listInstruments(root = instrumentsDir()): Promise<OwnList> {
  const list: OwnInstrument[] = [], unread = new Set<string>(), included = new Set<string>();
  let seen = 0;
  const walk = async (rel: string, depth: number): Promise<void> => {
    if (depth > 8) return;
    const entries = readdirSync(join(root, rel), { withFileTypes: true }).filter((e) => !e.name.startsWith(".") && e.name !== "__MACOSX" && !e.name.includes(".en-cours-"));
    for (const e of entries) if (e.isFile() && ARCHIVES.test(e.name) && !entries.some((x) => x.isDirectory() && x.name === e.name.replace(ARCHIVES, ""))) await unpack(join(root, rel, e.name)).catch(() => unread.add(`${e.name} (archive abîmée)`));
    for (const e of readdirSync(join(root, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }))) {
      if (e.name.startsWith(".") || e.name === "__MACOSX" || e.name.includes(".en-cours-") || ++seen > 60000) continue;
      const file = rel ? `${rel}/${e.name}` : e.name, ext = extname(e.name).toLowerCase(), add = (format: OwnInstrument["format"], label: string, id = file) => list.push({ id, label: label.replace(/\|/g, " "), file, format });
      if (e.isDirectory()) { await walk(file, depth + 1); continue; }
      if (!e.isFile()) continue;
      try {
        if (ext === ".sfz") { for (const m of text(join(root, file)).matchAll(/^\s*#include\s+"?([^"\r\n]+)"?/gm)) included.add(joinPath(rel, m[1].trim())); add("SFZ", basename(e.name, extname(e.name))); }
        else if (ext === ".dspreset") add("DecentSampler", basename(e.name, extname(e.name)));
        else if (e.name === "drumkit.xml") add("Hydrogen", parseHydrogen(text(join(root, file)), file).name);
        else if (ext === ".sf2") font(join(root, file)).presets.map((p, i) => ({ ...p, i })).sort((a, b) => a.bank - b.bank || a.program - b.program).forEach((p) => add("SoundFont", p.name || `Son ${p.i + 1}`, `${file}#${p.i}`));
        else if (UNREAD[ext]) unread.add(UNREAD[ext]);
      } catch { unread.add(e.name); }
    }
  };
  await walk("", 0);
  return { dir: root, list: list.filter((i) => !included.has(i.file)), unread: [...unread], app: existsSync(KONTRA_APP) };
}

export function readInstrument(id: string, root = instrumentsDir()): OwnBank {
  const [, file, no] = /^(.*?)(?:#(\d+))?$/.exec(id)!, path = inside(root, file), ext = extname(file).toLowerCase();
  if (!path || !statSync(path).isFile()) throw new Error("Cet instrument n'est plus dans le dossier.");
  const sf = ext === ".sf2" ? font(path) : null;
  const parsed: Parsed = sf ? sf.preset(Number(no ?? 0), file)
    : ext === ".sfz" ? parseSfz(text(path), file, (p) => { const q = inside(root, p); return q && statSync(q).size < 8e6 && !SOUNDS.test(q) ? text(q) : null; })
    : ext === ".dspreset" ? parseDecent(text(path), file) : basename(file) === "drumkit.xml" ? parseHydrogen(text(path), file) : { name: "", regions: [] };
  const infos = new Map<string, SoundInfo | null>();
  const info = (s: string): SoundInfo | null => {
    if (!infos.has(s)) { const q = sf || !SOUNDS.test(s) ? null : inside(root, s); infos.set(s, q ? peek(q, soundInfo) : null); }
    return infos.get(s)!;
  };
  const samples = new Set(parsed.regions.map((r) => r.sample)), found = sf ? parsed.regions : parsed.regions.filter((r) => info(r.sample));
  if (!found.length) throw new Error(parsed.regions.length ? "Les sons de cet instrument sont introuvables : ajoute le dossier entier, pas seulement le fichier." : "Aucun son lisible dans cet instrument.");
  const bytes = (s: string) => { const n = sf ? sf.samples[Number(s.slice(s.lastIndexOf("#") + 1))] : null; return n ? (n.end - n.start) * 4 : info(s)?.bytes ?? 0; };
  const l = lighten(found, bytes, BUDGET);
  // the loop drawn in the sound file serves when the instrument says nothing of its own
  const regions = sf ? l.regions : l.regions.map((r) => { const i = info(r.sample)!; return { ...r, rate: i.rate, loop: r.loop === undefined ? i.loop : r.loop }; });
  return { name: parsed.name, regions, light: l.light, megabytes: Math.round(l.bytes / 1048576), missing: samples.size - new Set(found.map((r) => r.sample)).size };
}

const HEAR: Record<string, string> = { ".wav": "audio/wav", ".flac": "audio/flac", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".m4a": "audio/mp4" };
// the recorded drum machines: every sound two folders deep at most under « Boites a rythmes », as paths inside the instruments folder
export const DRUMS_DIR = "Boites a rythmes";
export function listDrums(root = instrumentsDir()): string[] {
  const out: string[] = [];
  const walk = (rel: string, deep: number) => { for (const e of readdirSync(join(root, rel), { withFileTypes: true })) { if (out.length >= 20000) return; if (e.name.startsWith(".")) continue; const p = `${rel}/${e.name}`; if (e.isDirectory()) { if (deep < 3) walk(p, deep + 1); } else if (e.isFile() && SOUNDS.test(e.name)) out.push(p); } };
  if (existsSync(join(root, DRUMS_DIR))) walk(DRUMS_DIR, 0);
  return out.sort();
}

export async function readSample(sample: string, root = instrumentsDir()): Promise<{ type: string; bytes: Buffer }> {
  const [, file, no] = /^(.*?)(?:#(\d+))?$/.exec(sample)!, inFont = no !== undefined && /\.sf2$/i.test(file), path = inside(root, inFont ? file : sample);
  if (!path || !(inFont || SOUNDS.test(path))) throw new Error("Son introuvable.");
  if (inFont) {
    const f = font(path), s = f.samples[Number(no)];
    if (!s || s.end <= s.start) throw new Error("Son introuvable.");
    const data = peek(path, (read) => read(f.at + s.start * 2, (s.end - s.start) * 2)), h = Buffer.alloc(44);
    h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(s.rate, 24); h.writeUInt32LE(s.rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
    return { type: "audio/wav", bytes: Buffer.concat([h, data]) };
  }
  const type = HEAR[extname(path).toLowerCase()];
  if (type) return { type, bytes: readFileSync(path) };
  // the browser cannot read AIFF: the Mac turns it into WAV
  const dir = mkdtempSync(join(tmpdir(), "djsynth-aiff-"));
  try { await run("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI24", path, join(dir, "s.wav")], { timeout: 60000 }); return { type: "audio/wav", bytes: readFileSync(join(dir, "s.wav")) }; } finally { rmSync(dir, { recursive: true, force: true }); }
}

// one file brought in by the app, under its own relative path; an archive leaves only its folder. A file already there is kept as it is.
export async function importFile(name: string, body: ReadableStream<Uint8Array>, root = instrumentsDir()): Promise<"added" | "kept"> {
  const rel = joinPath("", name), parts = rel.split("/");
  if (!IMPORTABLE.test(rel) || rel.length > 500 || parts.length > 9 || parts.some((p) => p.startsWith(".") || /[\0-\x1f]/.test(p))) throw new Error("Ce type de fichier ne se joue pas ici.");
  const to = join(root, rel), pack = ARCHIVES.test(to);
  if (existsSync(pack ? to.replace(ARCHIVES, "") : to)) return "kept";
  mkdirSync(dirname(to), { recursive: true });
  if (dirname(rel) !== "." && !inside(root, dirname(rel))) throw new Error("Ce dossier mène ailleurs.");
  const tmp = `${to}.en-cours-${process.pid}${pack ? extname(to) : ""}`;
  try {
    await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream), createWriteStream(tmp));
    renameSync(tmp, to);
    if (pack) try { await unpack(to); } finally { rmSync(to, { force: true }); }
    return "added";
  } catch (e) { rmSync(tmp, { force: true }); throw pack ? new Error("Cette archive ne s'ouvre pas.") : e; }
}

export async function selfTest(): Promise<void> {
  const box = mkdtempSync(join(tmpdir(), "djsynth-inst-")), root = join(box, "in"), ok = (c: boolean, m: string) => { if (!c) throw new Error(`serverInstruments: ${m}`); };
  const fails = async (f: () => unknown, m: string) => { let bad = false; try { await f(); } catch { bad = true; } ok(bad, m); };
  try {
    mkdirSync(join(root, "Kit/s"), { recursive: true });
    const wav = Buffer.alloc(244); wav.write("RIFF", 0); wav.writeUInt32LE(236, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(200, 40);
    writeFileSync(join(root, "Kit/s/a.wav"), wav); writeFileSync(join(box, "secret.wav"), wav); symlinkSync(join(box, "secret.wav"), join(root, "Kit/s/link.wav"));
    writeFileSync(join(root, "Kit/main.sfz"), '\uFEFF#include "part.sfz"\n<region> sample=s/link.wav key=62\n<region> sample=../../secret.wav key=63'); writeFileSync(join(root, "Kit/part.sfz"), "<region> sample=s\\a.wav key=60\n<region> sample=gone.wav key=61"); writeFileSync(join(root, "Kit/x.nki"), "");
    const l = await listInstruments(root);
    ok(l.list.map((i) => i.id).join() === "Kit/main.sfz" && l.unread.join() === "Kontakt", "the included part is not an instrument, Kontakt is told");
    const b = readInstrument("Kit/main.sfz", root);
    ok(b.regions.map((r) => `${r.sample}${r.rate}`).join() === "Kit/s/a.wav8000" && b.missing === 3, "links and paths that leave the folder are not sounds");
    ok((await readSample("Kit/s/a.wav", root)).bytes.length === 244, "a sound is served");
    for (const p of ["../secret.wav", "Kit/s/link.wav", "Kit/main.sfz", "/etc/hosts"]) await fails(() => readSample(p, root), `refused: ${p}`);
    const body = (d: Buffer) => new Blob([new Uint8Array(d)]).stream();
    ok(await importFile("../../New/a.wav", body(wav), root) === "added" && existsSync(join(root, "New/a.wav")) && !existsSync(join(box, "New")), "an import stays in the folder");
    ok(await importFile("New/a.wav", body(Buffer.from("x")), root) === "kept" && statSync(join(root, "New/a.wav")).size === 244, "nothing is overwritten");
    await fails(() => importFile("run.sh", body(wav), root), "a script is refused");
    await run("/usr/bin/tar", ["-czf", join(box, "k.tgz"), "-C", join(root, "Kit"), "s/a.wav", "part.sfz"]);
    await importFile("Pack.h2drumkit", body(readFileSync(join(box, "k.tgz"))), root);
    ok(existsSync(join(root, "Pack/part.sfz")) && !existsSync(join(root, "Pack.h2drumkit")), "an archive becomes a folder");
    await fails(() => importFile("Bad.zip", body(Buffer.from("not a zip")), root), "a broken archive says so");
    ok(!readdirSync(root).some((f) => f.startsWith("Bad")), "and leaves nothing behind");
  } finally { rmSync(box, { recursive: true, force: true }); }
}
