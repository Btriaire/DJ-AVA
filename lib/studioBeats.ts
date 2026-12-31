import type { Note } from "./studioClips";
import { WORLD_BEATS } from "./worldBeats";
import { STYLES, BREAKS, LEN } from "./breakPatterns";
import { SEQ_NAMES, SEQ_PRESETS } from "./beatPresets";

const STEP = 0.25;
const NOTE_LEN = 0.2;
const BAR_BEATS = 4;

export interface Beat {
  id: string;
  style: string;
  label: string;
  bpm: number;
  kit: string | null;
  swing: number;
  bars: number;
  notes: Note[];
}

export const rowsToNotes = (rows: readonly string[], swing: number): Note[] => {
  const notes: Note[] = [];
  const maxRows = Math.min(rows.length, 8);

  for (let midi = 0; midi < maxRows; midi++) {
    const row = rows[midi];
    if (row === undefined) continue;

    for (let j = 0; j < row.length; j++) {
      const ch = row.charAt(j);
      if (ch === "-" || ch === " ") continue;

      const base = j * STEP + (j % 2 === 1 ? swing * 0.125 : 0);

      if (ch === "A") {
        notes.push({ at: base, len: NOTE_LEN, midi, vel: 1 });
      } else if (ch === "x") {
        notes.push({ at: base, len: NOTE_LEN, midi, vel: 0.75 });
      } else if (ch === ".") {
        notes.push({ at: base, len: NOTE_LEN, midi, vel: 0.35 });
      } else if (ch === "f") {
        notes.push({ at: base, len: NOTE_LEN, midi, vel: 0.7 });
        notes.push({ at: base + STEP / 2, len: NOTE_LEN, midi, vel: 0.7 });
      } else if (ch === "r") {
        notes.push({ at: base, len: NOTE_LEN, midi, vel: 0.7 });
        notes.push({ at: base + STEP / 3, len: NOTE_LEN, midi, vel: 0.7 });
        notes.push({ at: base + (STEP * 2) / 3, len: NOTE_LEN, midi, vel: 0.7 });
      }
    }
  }

  notes.sort((a, b) => a.at - b.at || a.midi - b.midi);
  return notes;
};

const barsFromRows = (rows: readonly string[]): number => {
  let maxLen = 0;
  for (const row of rows) {
    if (row.length > maxLen) maxLen = row.length;
  }
  return Math.max(1, Math.ceil(maxLen / 16));
};

const capFirst = (name: string): string =>
  name.length === 0 ? name : name.charAt(0).toUpperCase() + name.slice(1);

const styleName = (id: string): string => {
  for (const [sid, name] of STYLES) {
    if (sid === id) return name;
  }
  return id;
};

const extraVoiceMidi = (voice: "ride" | "tom" | "rim" | "perc"): number => {
  if (voice === "ride") return 7;
  if (voice === "tom") return 6;
  return 3;
};

type BreakRowKey = "kick" | "snare" | "hat" | "extra";

const breakRowsToLines = (
  rows: Readonly<Record<BreakRowKey, string>>,
  extraVoice: "ride" | "tom" | "rim"
): string[] => {
  const length = Math.max(1, LEN);
  const empty = "-".repeat(length);
  const lines: string[] = [empty, empty, empty, empty, empty, empty, empty, empty];

  const map: readonly [BreakRowKey, number][] = [
    ["kick", 0],
    ["snare", 1],
    ["hat", 4],
    ["extra", extraVoiceMidi(extraVoice)],
  ];

  for (const [key, midi] of map) {
    const src = rows[key];
    if (src === undefined) continue;

    let out = "";
    for (let i = 0; i < length; i++) {
      const ch = src.charAt(i);
      if (ch === "x" || ch === "X") out += "x";
      else if (ch === "A") out += "A";
      else if (ch === "g" || ch === "G") out += ".";
      else out += "-";
    }
    lines[midi] = out;
  }

  return lines;
};

const fitNotes = (notes: Note[], bars: number): Note[] => {
  const limit = bars * BAR_BEATS;
  return notes.filter(
    (n) => n.at >= 0 && n.at < limit - 1e-9 && n.midi >= 0 && n.midi <= 7
  );
};

const uniqueId = (base: string, used: Set<string>): string => {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let i = 2;
  while (used.has(`${base}:${i}`)) i++;
  const id = `${base}:${i}`;
  used.add(id);
  return id;
};

type SeqInst = "kick" | "snare" | "clap" | "hat" | "open" | "tom" | "perc";
type SeqPreset = Record<SeqInst, number[]>;

const SEQ_MAP: readonly [SeqInst, number][] = [
  ["kick", 0],
  ["snare", 1],
  ["clap", 2],
  ["hat", 4],
  ["open", 5],
  ["tom", 6],
  ["perc", 3],
];

const seqPresetToNotes = (preset: SeqPreset): Note[] => {
  const notes: Note[] = [];

  for (const [inst, midi] of SEQ_MAP) {
    const steps = preset[inst];
    if (steps === undefined) continue;

    for (const step of steps) {
      if (!Number.isFinite(step)) continue;
      const at = step * STEP;
      if (at < 0 || at >= BAR_BEATS) continue;

      const vel = step % 4 === 0 ? 1 : 0.7;
      notes.push({ at, len: NOTE_LEN, midi, vel });
    }
  }

  notes.sort((a, b) => a.at - b.at || a.midi - b.midi);
  return notes;
};

export function beatList(
  own: readonly { id: string; label: string; rows: readonly string[]; dm?: boolean }[]
): Beat[] {
  const out: Beat[] = [];
  const used = new Set<string>();

  for (const o of own) {
    const bars = barsFromRows(o.rows);
    const notes = fitNotes(rowsToNotes(o.rows, 0), bars);
    out.push({
      id: uniqueId(`own:${o.id}`, used),
      style: o.dm ? "DM" : "Électronique",
      label: o.label,
      bpm: 120,
      kit: null,
      swing: 0,
      bars,
      notes,
    });
  }

  for (const [key, w] of Object.entries(WORLD_BEATS)) {
    const bars = barsFromRows(w.rows);
    const notes = fitNotes(rowsToNotes(w.rows, w.swing), bars);
    out.push({
      id: uniqueId(`world:${key}`, used),
      style: w.style,
      label: w.label,
      bpm: w.bpm,
      kit: w.kit,
      swing: w.swing,
      bars,
      notes,
    });
  }

  const breakBars = Math.max(1, Math.ceil(LEN / 16));

  for (const br of BREAKS) {
    const lines = breakRowsToLines(br.rows, br.extraVoice);
    const notes = fitNotes(rowsToNotes(lines, 0), breakBars);
    out.push({
      id: uniqueId(`break:${br.id}`, used),
      style: `Breaks · ${styleName(br.style)}`,
      label: br.name,
      bpm: 170,
      kit: null,
      swing: 0,
      bars: breakBars,
      notes,
    });
  }

  for (const name of SEQ_NAMES) {
    const preset = SEQ_PRESETS[name];
    if (preset === undefined) continue;

    const notes = fitNotes(seqPresetToNotes(preset), 1);
    out.push({
      id: uniqueId(`seq:${name}`, used),
      style: "Classiques",
      label: capFirst(name),
      bpm: 120,
      kit: null,
      swing: 0,
      bars: 1,
      notes,
    });
  }

  return out;
}

export const stylesOf = (list: Beat[]): string[] => {
  const out: string[] = [];
  const seen = new Set<string>();
  let hasDM = false;

  for (const b of list) {
    if (b.style === "DM") {
      hasDM = true;
      continue;
    }
    if (!seen.has(b.style)) {
      seen.add(b.style);
      out.push(b.style);
    }
  }

  if (hasDM) out.push("DM");
  return out;
};

export type Shape = {
  bars: 1 | 2 | 4 | 8;
  busy: number;
  loud: number;
  human: number;
  fill: 0 | 2 | 4 | 8;
  half: boolean;
};

const clamp = (n: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, n));

// Deterministic PRNG
const mulberry32 = (seed: number): (() => number) => {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffleIndices = (arr: number[], rng: () => number): void => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a === undefined || b === undefined) continue;
    arr[i] = b;
    arr[j] = a;
  }
};

const isOffBeat = (within: number): boolean => {
  const frac = within - Math.floor(within + 1e-9);
  return frac > 1e-6 && frac < 1 - 1e-6;
};

type WorkNote = {
  at: number;
  len: number;
  midi: number;
  vel: number;
  m: number;
  within: number;
};

export function perform(b: Beat, s: Shape, seed: number): Note[] {
  const rng = mulberry32(seed);
  const totalBars = s.bars;
  const totalBeats = totalBars * BAR_BEATS;
  const patternBars = Math.max(1, b.bars);

  let work: WorkNote[] = [];

  for (let m = 0; m < totalBars; m++) {
    const srcM = m % patternBars;
    const srcStart = srcM * BAR_BEATS;

    for (const n of b.notes) {
      if (n.midi < 0 || n.midi > 7) continue;
      if (n.at < srcStart || n.at >= srcStart + BAR_BEATS) continue;

      const within = n.at - srcStart;

      if (s.half && (n.midi === 1 || n.midi === 2)) {
        if (Math.abs(within - 2) > 1e-6) continue;
      }

      work.push({
        at: m * BAR_BEATS + within,
        len: n.len,
        midi: n.midi,
        vel: n.vel,
        m,
        within,
      });
    }
  }

  if (s.busy < 0.5) {
    const amount = clamp((0.5 - s.busy) / 0.5, 0, 1);

    const ghostIdx: number[] = [];
    work.forEach((w, i) => {
      if (w.vel <= 0.4) ghostIdx.push(i);
    });

    const removeGhost = new Set<number>();
    if (amount > 0 && ghostIdx.length > 0) {
      shuffleIndices(ghostIdx, rng);
      const count = Math.round(amount * ghostIdx.length);
      for (let i = 0; i < count; i++) {
        const idx = ghostIdx[i];
        if (idx !== undefined) removeGhost.add(idx);
      }
    }
    if (removeGhost.size > 0) {
      work = work.filter((_, i) => !removeGhost.has(i));
    }

    const weakIdx: number[] = [];
    work.forEach((w, i) => {
      if (
        (w.midi === 3 || w.midi === 4 || w.midi === 6) &&
        w.vel > 0.4 &&
        w.vel < 0.9 &&
        isOffBeat(w.within)
      ) {
        weakIdx.push(i);
      }
    });

    const removeWeak = new Set<number>();
    if (amount > 0 && weakIdx.length > 0) {
      shuffleIndices(weakIdx, rng);
      const count = Math.round(amount * weakIdx.length);
      for (let i = 0; i < count; i++) {
        const idx = weakIdx[i];
        if (idx !== undefined) removeWeak.add(idx);
      }
    }
    if (removeWeak.size > 0) {
      work = work.filter((_, i) => !removeWeak.has(i));
    }
  } else if (s.busy > 0.5) {
    const amount = clamp((s.busy - 0.5) / 0.5, 0, 1);
    const additions: WorkNote[] = [];

    if (!s.half) {
      for (let m = 0; m < totalBars; m++) {
        for (let step = 0; step < 16; step++) {
          if (step % 4 === 0) continue;
          const within = step * STEP;

          let occupied = false;
          for (const w of work) {
            if (w.m === m && w.midi === 1 && Math.abs(w.within - within) < 1e-6) {
              occupied = true;
              break;
            }
          }
          if (occupied) continue;

          if (rng() < amount) {
            additions.push({
              at: m * BAR_BEATS + within,
              len: NOTE_LEN,
              midi: 1,
              vel: 0.35,
              m,
              within,
            });
          }
        }
      }
    }

    const hats = work.filter((w) => w.midi === 4);
    for (const h of hats) {
      const within = h.within + STEP / 2;
      if (within >= BAR_BEATS - 1e-9) continue;

      if (rng() < amount) {
        additions.push({
          at: h.m * BAR_BEATS + within,
          len: NOTE_LEN,
          midi: 4,
          vel: 0.35,
          m: h.m,
          within,
        });
      }
    }

    if (additions.length > 0) work = work.concat(additions);
  }

  if (s.fill > 0) {
    const fillN = s.fill;

    for (let groupStart = 0; groupStart < totalBars; groupStart += fillN) {
      const fillM = Math.min(groupStart + fillN - 1, totalBars - 1);

      work = work.filter((w) => !(w.m === fillM && w.within >= 2 - 1e-9));

      for (let i = 0; i < 8; i++) {
        const within = 2 + i * STEP;
        const isTom = i >= 4;
        const midi = isTom ? 6 : 1;
        const vel = isTom
          ? Math.min(1, 0.6 + (i - 4) * 0.12)
          : Math.min(1, 0.55 + i * 0.1);

        work.push({
          at: fillM * BAR_BEATS + within,
          len: NOTE_LEN,
          midi,
          vel,
          m: fillM,
          within,
        });
      }

      const cm = (fillM + 1) % totalBars; // the pattern turns: the crash of the last fill opens it again
      work = work.filter((w) => !(w.m === cm && w.midi === 7 && w.within < 1e-9));
      work.push({ at: cm * BAR_BEATS, len: NOTE_LEN, midi: 7, vel: 1, m: cm, within: 0 });
    }
  }

  const loudFactor = 0.5 + clamp(s.loud, 0, 1) * 0.8;
  const human = clamp(s.human, 0, 1);
  const maxAt = Math.max(0, totalBeats - 1e-4);
  const notes: Note[] = [];

  for (const w of work) {
    let at = w.at;
    let vel = w.vel * loudFactor;

    if (human > 0) {
      at += (rng() * 2 - 1) * 0.02 * human;
      vel += (rng() * 2 - 1) * 0.15 * human;
    }

    at = clamp(at, 0, maxAt);
    vel = clamp(vel, 0, 1);

    notes.push({ at, len: w.len, midi: w.midi, vel });
  }

  notes.sort((a, b) => a.at - b.at || a.midi - b.midi);
  return notes;
}

const sameNotes = (a: readonly Note[], b: readonly Note[]): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x === undefined || y === undefined) return false;
    if (x.at !== y.at || x.len !== y.len || x.midi !== y.midi || x.vel !== y.vel) {
      return false;
    }
  }
  return true;
};

export function selfTest(): void {
  const houseRows: readonly string[] = [
    "x...x...x...x...",
    "....x.......x...",
    "................",
    "................",
    "x.x.x.x.x.x.x.x.",
    "................",
    "................",
    "................",
  ];

  const list = beatList([{ id: "house", label: "House", rows: houseRows }]);

  if (list.length <= 60) {
    throw new Error("studioBeats: beat catalogue too small");
  }

  const ids = new Set<string>();
  for (const beat of list) {
    if (ids.has(beat.id)) {
      throw new Error(`studioBeats: duplicate id ${beat.id}`);
    }
    ids.add(beat.id);

    const limit = beat.bars * BAR_BEATS;
    for (const n of beat.notes) {
      if (!Number.isInteger(n.midi) || n.midi < 0 || n.midi > 7) {
        throw new Error(`studioBeats: invalid midi in ${beat.id}`);
      }
      if (n.at < 0 || n.at >= limit) {
        throw new Error(`studioBeats: note outside bars in ${beat.id}`);
      }
    }
  }

  const beat = list[0];
  if (beat === undefined) {
    throw new Error("studioBeats: empty beat list");
  }

  const shape: Shape = {
    bars: 4,
    busy: 0.5,
    loud: 0.5,
    human: 0.5,
    fill: 0,
    half: false,
  };

  const a = perform(beat, shape, 12345);
  const b = perform(beat, shape, 12345);
  if (!sameNotes(a, b)) {
    throw new Error("studioBeats: perform is not deterministic");
  }

  const busy0 = perform(beat, { ...shape, busy: 0 }, 12345);
  const busy1 = perform(beat, { ...shape, busy: 1 }, 12345);
  if (!(busy0.length < busy1.length)) {
    throw new Error("studioBeats: busy response is not monotonic");
  }

  const withFill = perform(beat, { ...shape, bars: 4, fill: 2 }, 12345);

  const countCymbal = (ns: readonly Note[]): number => {
    let count = 0;
    for (const n of ns) {
      if (n.midi === 7) count++;
    }
    return count;
  };

  if (!withFill.some((n) => n.midi === 7 && Math.abs(n.at - 8) < 0.1) || !(countCymbal(withFill) >= 2)) {
    throw new Error("studioBeats: fill did not add a cymbal");
  }
}
