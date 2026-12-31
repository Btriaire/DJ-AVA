// Pure helpers for the sound bank: WAV encoding, tempo maths, filtering and
// bundle packing. No dependency, no browser access except btoa/atob.

import { normalizeText } from "./trackSearch";

export type SoundKind = "loop" | "shot";

export interface SoundMeta {
  id: string;
  name: string;
  kind: SoundKind;
  stem: string;
  bars: number;
  bpm: number;
  sampleRate: number;
  channels: number;
  seconds: number;
  keepPitch: boolean;
  tags: string[];
  song?: string; // the title it was cut from
  createdAt: number;
}

export interface SoundFilter {
  stem?: string;
  kind?: SoundKind;
  tag?: string;
  query?: string;
}

export interface BundleItem {
  meta: SoundMeta;
  wav: ArrayBuffer;
}

const WAV_HEADER_BYTES = 44;
const WAV_BITS_PER_SAMPLE = 16;
const WAV_BYTES_PER_SAMPLE = WAV_BITS_PER_SAMPLE / 8;
const MAX_TAGS = 12;
const MAX_TAG_LENGTH = 24;
const BUNDLE_APP = "ruche-soundbank";
const BUNDLE_VERSION = 1;
const BASE64_CHUNK = 0x8000;
const DEFAULT_SAMPLE_RATE = 44100;

/* --------------------------------------------------------------- WAV ---- */

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const data: Float32Array[] = [];
  for (const channel of channels) {
    if (channel instanceof Float32Array) {
      data.push(channel);
    }
  }
  const channelCount = data.length;
  let frames = 0;
  for (const channel of data) {
    if (channel.length > frames) {
      frames = channel.length;
    }
  }
  const rate =
    Number.isFinite(sampleRate) && sampleRate > 0 ? Math.round(sampleRate) : DEFAULT_SAMPLE_RATE;
  const dataBytes = frames * channelCount * WAV_BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, WAV_HEADER_BYTES - 8 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channelCount * WAV_BYTES_PER_SAMPLE, true);
  view.setUint16(32, channelCount * WAV_BYTES_PER_SAMPLE, true);
  view.setUint16(34, WAV_BITS_PER_SAMPLE, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = WAV_HEADER_BYTES;
  for (let frame = 0; frame < frames; frame += 1) {
    for (const channel of data) {
      const raw = channel[frame];
      const sample = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
      const clamped = sample > 1 ? 1 : sample < -1 ? -1 : sample;
      const scaled = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, Math.round(scaled), true);
      offset += WAV_BYTES_PER_SAMPLE;
    }
  }
  return buffer;
}

/* -------------------------------------------------------------- tempo ---- */

export function tempoRatio(savedBpm: number, targetBpm: number, keepPitch: boolean): number {
  if (keepPitch) {
    return 1;
  }
  if (!Number.isFinite(savedBpm) || savedBpm <= 0) {
    return 1;
  }
  if (!Number.isFinite(targetBpm) || targetBpm <= 0) {
    return 1;
  }
  const ratio = targetBpm / savedBpm;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}

/* --------------------------------------------------------------- noms ---- */

export function uniqueName(name: string, taken: string[]): string {
  const trimmed = name.trim();
  const base = trimmed.length > 0 ? trimmed : "Son";
  const used = new Set<string>();
  for (const value of taken) {
    used.add(value.trim().toLowerCase());
  }
  if (!used.has(base.toLowerCase())) {
    return base;
  }
  let index = 2;
  while (used.has(`${base} ${index}`.toLowerCase())) {
    index += 1;
  }
  return `${base} ${index}`;
}

export function cleanTags(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const parts = text.split(/[,;\n\r\t]+/);
  for (const part of parts) {
    const tag = part.trim().replace(/\s+/g, " ");
    if (tag.length === 0 || tag.length > MAX_TAG_LENGTH) {
      continue;
    }
    const key = tag.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(tag);
    if (out.length >= MAX_TAGS) {
      break;
    }
  }
  return out;
}

/* ------------------------------------------------------------ filtre ---- */

export function filterSounds(list: SoundMeta[], filter: SoundFilter): SoundMeta[] {
  const stem = (filter.stem ?? "").trim();
  const tag = (filter.tag ?? "").trim().toLowerCase();
  const words = normalizeText(filter.query ?? "").split(" ").filter(Boolean);

  return list.filter((meta) => {
    if (filter.kind !== undefined && meta.kind !== filter.kind) {
      return false;
    }
    if (stem.length > 0 && meta.stem !== stem) {
      return false;
    }
    if (tag.length > 0 && !meta.tags.some((value) => value.toLowerCase() === tag)) {
      return false;
    }
    if (words.length > 0) {
      // every word, in any order, without minding accents or capitals
      const haystack = normalizeText(`${meta.name} ${meta.tags.join(" ")} ${meta.stem}`);
      if (!words.every((word) => haystack.includes(word))) {
        return false;
      }
    }
    return true;
  });
}

export type SoundSort = "recent" | "name" | "bpm" | "length";

export function sortSounds(list: SoundMeta[], by: SoundSort): SoundMeta[] {
  const byName = (a: SoundMeta, b: SoundMeta) => a.name.localeCompare(b.name, "fr", { numeric: true });
  return [...list].sort((a, b) =>
    by === "name" ? byName(a, b)
    : by === "bpm" ? a.bpm - b.bpm || byName(a, b)
    : by === "length" ? a.seconds - b.seconds || byName(a, b)
    : b.createdAt - a.createdAt,
  );
}

// The outline of a stored sound, 0..1 per bar, read straight from its samples: drawing the library decodes no audio.
export function wavPeaks(wav: ArrayBuffer, bars: number): number[] | null {
  if (wav.byteLength <= WAV_HEADER_BYTES) return null;
  const view = new DataView(wav);
  if (view.getUint32(36) !== 0x64617461 || view.getUint16(34, true) !== WAV_BITS_PER_SAMPLE) return null; // not written by encodeWav
  const count = Math.floor((wav.byteLength - WAV_HEADER_BYTES) / 2);
  const step = Math.max(1, Math.floor(count / bars / 400)); // 400 readings a bar are plenty for the eye
  const out = new Array<number>(bars).fill(0);
  for (let i = 0; i < count; i += step) {
    const b = Math.min(bars - 1, Math.floor((i / count) * bars));
    out[b] = Math.max(out[b], Math.abs(view.getInt16(WAV_HEADER_BYTES + i * 2, true)));
  }
  const top = Math.max(...out);
  return top > 0 ? out.map((v) => v / top) : out;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`soundBank: ${what}`); };
  const S = (id: string, x: Partial<SoundMeta>): SoundMeta => ({ id, name: id, kind: "loop", stem: "drums", bars: 1, bpm: 120, sampleRate: 100, channels: 1, seconds: 1, keepPitch: true, tags: [], createdAt: 0, ...x });
  const all = [S("a", { name: "Été chaud 10", createdAt: 1, bpm: 130 }), S("b", { name: "Été chaud 2", createdAt: 2, tags: ["Vinyle"], seconds: 3 })];
  const ids = (l: SoundMeta[]) => l.map((m) => m.id).join("");
  must(ids(filterSounds(all, { query: "chaud ete" })) === "ab" && ids(filterSounds(all, { query: "vinyle drums" })) === "b", "search by words");
  must(ids(sortSounds(all, "recent")) === "ba" && ids(sortSounds(all, "name")) === "ba" && ids(sortSounds(all, "bpm")) === "ba" && ids(sortSounds(all, "length")) === "ab", "sorts");
  const half = Float32Array.from({ length: 4000 }, (_, i) => (i < 2000 ? 0.1 : 0.8) * (i % 2 ? 1 : -1));
  const p = wavPeaks(encodeWav([half, half], 100), 4);
  must(!!p && Math.abs(p[0] - 0.125) < 0.01 && p[3] === 1, "outline");
  must(wavPeaks(new ArrayBuffer(200), 4) === null, "a file that is not ours has no outline");
}

/* -------------------------------------------------------------- bundle ---- */

interface BundleSoundRecord {
  meta: SoundMeta;
  wav: string;
}

interface BundleRecord {
  app: string;
  version: number;
  sounds: BundleSoundRecord[];
}

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK) {
    const end = Math.min(start + BASE64_CHUNK, bytes.length);
    let binary = "";
    for (let i = start; i < end; i += 1) {
      const byte = bytes[i];
      binary += String.fromCharCode(typeof byte === "number" ? byte : 0);
    }
    parts.push(binary);
  }
  return btoa(parts.join(""));
}

function base64ToBytes(text: string): ArrayBuffer | null {
  let binary = "";
  try {
    binary = atob(text);
  } catch {
    return null;
  }
  const buffer = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    view[i] = binary.charCodeAt(i);
  }
  return buffer;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function readTags(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      out.push(item);
    }
  }
  return out;
}

function parseMeta(value: unknown): SoundMeta | null {
  if (!isRecord(value)) {
    return null;
  }
  const id = value.id;
  if (typeof id !== "string" || id.length === 0) {
    return null;
  }
  return {
    id,
    name: readString(value.name, id),
    kind: value.kind === "shot" ? "shot" : "loop",
    stem: readString(value.stem, ""),
    bars: readNumber(value.bars, 1),
    bpm: readNumber(value.bpm, 120),
    sampleRate: readNumber(value.sampleRate, DEFAULT_SAMPLE_RATE),
    channels: readNumber(value.channels, 1),
    seconds: readNumber(value.seconds, 0),
    keepPitch: value.keepPitch === true,
    tags: readTags(value.tags),
    createdAt: readNumber(value.createdAt, 0),
  };
}

export function packBundle(items: BundleItem[]): string {
  const sounds: BundleSoundRecord[] = [];
  for (const item of items) {
    sounds.push({ meta: item.meta, wav: bytesToBase64(item.wav) });
  }
  const payload: BundleRecord = { app: BUNDLE_APP, version: BUNDLE_VERSION, sounds };
  return JSON.stringify(payload);
}

/** a recalled sound wins over the found sample of its cell */
export function cellPad<T extends { sound?: string }>(found: T | undefined, own: T | null | undefined): T | undefined {
  if (own && own.sound) return own;
  if (found) return found;
  if (own) return own;
  return undefined;
}
// detected samples are kept once each
export function keepKey(hash: string, stem: string, start: number, end: number): string {
  return `${hash}|${stem}|${start.toFixed(2)}|${end.toFixed(2)}`;
}
export function nextUnkept<T extends { key: string }>(list: T[], kept: ReadonlySet<string>): T | null {
  for (const item of list) {
    if (!kept.has(item.key)) {
      return item;
    }
  }
  return null;
}
export function unpackBundle(text: string): BundleItem[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  if (parsed.app !== BUNDLE_APP) {
    return null;
  }
  const version = parsed.version;
  if (typeof version !== "number" || !Number.isFinite(version) || version > BUNDLE_VERSION) {
    return null;
  }
  const rawSounds = parsed.sounds;
  if (!Array.isArray(rawSounds)) {
    return null;
  }
  const items: BundleItem[] = [];
  for (const raw of rawSounds) {
    if (!isRecord(raw)) {
      return null;
    }
    const meta = parseMeta(raw.meta);
    if (meta === null) {
      return null;
    }
    const wavText = raw.wav;
    if (typeof wavText !== "string") {
      return null;
    }
    const wav = base64ToBytes(wavText);
    if (wav === null) {
      return null;
    }
    items.push({ meta, wav });
  }
  return items;
}
