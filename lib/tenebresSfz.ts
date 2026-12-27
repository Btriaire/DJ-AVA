// Minimal SFZ reader for the FreePats bagpipe bank (CC0) plus the pure helpers
// used to map a keyboard note onto the chanter range.
// The parser never throws: any malformed value falls back to its default.

export interface SfzRegion {
  sample: string;        // relative path as written in the SFZ
  lokey: number;
  hikey: number;
  keycenter: number;     // pitch_keycenter
  tune: number;          // cents
  volume: number;        // dB
  loop: boolean;
  loopStart: number;     // in frames of the FLAC (44100 Hz)
  loopEnd: number;       // in frames
  ampegRelease: number;  // seconds
  seqLength: number;     // round robin length, 1 if none
  seqPosition: number;   // 1-based round robin slot
}

export const CHANTER_LOW = 65;   // F4, midi
export const CHANTER_HIGH = 79;  // G5, midi

const DEFAULT_LOKEY = 0;
const DEFAULT_HIKEY = 127;
const DEFAULT_KEYCENTER = 60;
const DEFAULT_TUNE = 0;
const DEFAULT_VOLUME = 0;
const DEFAULT_LOOP_START = 0;
const DEFAULT_LOOP_END = 0;
const DEFAULT_AMPEG_RELEASE = 0.5;
const DEFAULT_SEQ_LENGTH = 1;
const DEFAULT_SEQ_POSITION = 1;

type OpcodeMap = Record<string, string>;
type Section = 'none' | 'global' | 'group' | 'region' | 'other';

// Everything after a double slash on a line is a comment.
function stripComment(line: string): string {
  const index = line.indexOf('//');
  return index === -1 ? line : line.slice(0, index);
}

// Splits a cleaned line into an optional header name and the remaining text.
function splitHeader(line: string): { header: string | null; rest: string } {
  const trimmed = line.trim();
  if (!trimmed.startsWith('<')) return { header: null, rest: trimmed };
  const close = trimmed.indexOf('>');
  if (close === -1) return { header: null, rest: trimmed };
  return {
    header: trimmed.slice(1, close).trim().toLowerCase(),
    rest: trimmed.slice(close + 1).trim(),
  };
}

function readNumber(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const trimmed = value.trim();
  if (trimmed.length === 0) return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readInteger(value: string | undefined, fallback: number): number {
  const parsed = readNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
}

function isLoopMode(value: string | undefined): boolean {
  if (value === undefined) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === 'loop_continuous' || normalized === 'loop_sustain';
}

// Merges every `name=value` pair of a fragment into the target map.
function applyOpcodes(target: OpcodeMap, text: string): void {
  const tokens = text.split(/\s+/);
  for (const token of tokens) {
    if (token.length === 0) continue;
    const separator = token.indexOf('=');
    if (separator <= 0) continue;
    const name = token.slice(0, separator).trim().toLowerCase();
    if (name.length === 0) continue;
    target[name] = token.slice(separator + 1).trim();
  }
}

function buildRegion(opcodes: OpcodeMap): SfzRegion | null {
  const rawSample = opcodes.sample;
  if (rawSample === undefined) return null;
  const sample = rawSample.trim();
  if (sample.length === 0) return null;

  const keyValue = readInteger(opcodes.key, Number.NaN);
  const hasKey = Number.isFinite(keyValue);

  let lokey = hasKey ? keyValue : DEFAULT_LOKEY;
  let hikey = hasKey ? keyValue : DEFAULT_HIKEY;
  let keycenter = hasKey ? keyValue : DEFAULT_KEYCENTER;

  lokey = readInteger(opcodes.lokey, lokey);
  hikey = readInteger(opcodes.hikey, hikey);
  keycenter = readInteger(opcodes.pitch_keycenter, keycenter);

  const tune = readNumber(opcodes.tune, DEFAULT_TUNE);
  const volume = readNumber(opcodes.volume, DEFAULT_VOLUME);
  const loop = isLoopMode(opcodes.loop_mode);
  const loopStart = readInteger(opcodes.loop_start, DEFAULT_LOOP_START);
  const loopEnd = readInteger(opcodes.loop_end, DEFAULT_LOOP_END);
  const ampegRelease = readNumber(opcodes.ampeg_release, DEFAULT_AMPEG_RELEASE);
  const seqLength = readInteger(opcodes.seq_length, DEFAULT_SEQ_LENGTH);
  const seqPosition = readInteger(opcodes.seq_position, DEFAULT_SEQ_POSITION);

  return {
    sample,
    lokey,
    hikey,
    keycenter,
    tune,
    volume,
    loop,
    loopStart,
    loopEnd,
    ampegRelease,
    seqLength: seqLength < 1 ? 1 : seqLength,
    seqPosition: seqPosition < 1 ? 1 : seqPosition,
  };
}

export function parseSfz(text: string): SfzRegion[] {
  const regions: SfzRegion[] = [];
  if (typeof text !== 'string' || text.length === 0) return regions;

  const globalOpcodes: OpcodeMap = {};
  let groupOpcodes: OpcodeMap = {};
  let regionOpcodes: OpcodeMap = {};
  let section: Section = 'none';
  let regionOpen = false;

  // A region is emitted when the next header is met, or at the end of the file,
  // because its opcodes may be spread over several lines.
  const flushRegion = (): void => {
    if (!regionOpen) return;
    regionOpen = false;
    const merged: OpcodeMap = { ...globalOpcodes, ...groupOpcodes, ...regionOpcodes };
    const region = buildRegion(merged);
    if (region !== null) regions.push(region);
    regionOpcodes = {};
  };

  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = stripComment(rawLine);
    const { header, rest } = splitHeader(line);

    if (header === null) {
      if (rest.length === 0) continue;
      if (section === 'global') {
        applyOpcodes(globalOpcodes, rest);
      } else if (section === 'group') {
        applyOpcodes(groupOpcodes, rest);
      } else if (section === 'region') {
        applyOpcodes(regionOpcodes, rest);
      }
      continue;
    }

    flushRegion();

    if (header === 'global') {
      section = 'global';
      applyOpcodes(globalOpcodes, rest);
    } else if (header === 'group') {
      section = 'group';
      groupOpcodes = {};
      applyOpcodes(groupOpcodes, rest);
    } else if (header === 'region') {
      section = 'region';
      regionOpen = true;
      regionOpcodes = {};
      applyOpcodes(regionOpcodes, rest);
    } else {
      section = 'other';
    }
  }

  flushRegion();
  return regions;
}

// Rounds to an integer, then shifts by octaves (12) until it is in
// [CHANTER_LOW, CHANTER_HIGH]. Non-finite input returns 69 before folding.
export function foldToChanter(midi: number): number {
  if (!Number.isFinite(midi)) return 69;
  let note = Math.round(midi);

  // Jump straight to the nearest octave first so huge inputs stay cheap.
  if (note < CHANTER_LOW) {
    note += Math.ceil((CHANTER_LOW - note) / 12) * 12;
  } else if (note > CHANTER_HIGH) {
    note -= Math.ceil((note - CHANTER_HIGH) / 12) * 12;
  }

  let guard = 0;
  while (note < CHANTER_LOW && guard < 32) {
    note += 12;
    guard += 1;
  }
  guard = 0;
  while (note > CHANTER_HIGH && guard < 32) {
    note -= 12;
    guard += 1;
  }
  return note;
}

// Returns the region covering `midi`, honouring round robin slots.
// `counter` is the number of notes already played for that key: the slot is
// `(counter mod seq_length) + 1`. Returns null when nothing matches.
export function pickRegion(regions: SfzRegion[], midi: number, counter: number): SfzRegion | null {
  if (!Array.isArray(regions) || regions.length === 0) return null;
  if (!Number.isFinite(midi)) return null;

  const key = Math.round(midi);
  const matches = regions.filter((region) => region.lokey <= key && key <= region.hikey);
  if (matches.length === 0) return null;

  let length = 1;
  for (const match of matches) {
    if (match.seqLength > length) length = match.seqLength;
  }

  const index = Number.isFinite(counter) ? Math.floor(counter) : 0;
  const slot = (((index % length) + length) % length) + 1;

  for (const match of matches) {
    if (match.seqPosition === slot) return match;
  }
  for (const match of matches) {
    if (match.seqPosition === 1) return match;
  }
  return matches[0] ?? null;
}

// Playback speed for a note: equal temperament around keycenter, plus tune in cents.
export function playbackRate(region: SfzRegion, midi: number): number {
  return Math.pow(2, ((midi - region.keycenter) * 100 + region.tune) / 1200);
}

// Linear gain of a region from its volume in dB.
export function regionGain(region: SfzRegion): number {
  return Math.pow(10, region.volume / 20);
}
