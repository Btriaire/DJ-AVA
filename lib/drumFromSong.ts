import type { Groove } from "./microStems";
import type { DrumRows } from "./audio/DrumMachine";
import { SEQ_NAMES, SEQ_PRESETS, SEQ_LABELS, type SeqRow } from "./beatPresets";
import { similarity } from "./beatMatch";
import type { Rows } from "./microRhythm";
import { DRUM_PRESETS } from "./audio/DrumMachine";

function toRow(arr: boolean[] | undefined, isAccent: (step: number) => boolean): string {
  let out = "";
  for (let i = 0; i < 16; i++) {
    const hit = arr !== undefined && i < arr.length && arr[i] === true;
    if (!hit) {
      out += ".";
    } else {
      out += isAccent(i) ? "X" : "x";
    }
  }
  return out;
}

export function rowsFromGroove(g: Groove): DrumRows {
  // the beats are where the kick mostly lands (a song grid can sit a sixteenth off): accents go there, the timing is kept as read
  const counts = [0, 1, 2, 3].map((p) => (g.kick ?? []).filter((on, i) => on && i % 4 === p).length);
  const phase = counts.indexOf(Math.max(...counts));
  const kickAccent = (s: number) => s % 4 === phase;
  const snareAccent = (s: number) => s % 4 === phase;
  const hatAccent = () => false;
  const openAccent = () => false;
  const percAccent = () => false;
  const silent = "................";

  return {
    kick: toRow(g.kick, kickAccent),
    snare: toRow(g.snare, snareAccent),
    clap: silent,
    hatc: toRow(g.hat, hatAccent),
    hato: toRow(g.open, openAccent),
    tom: silent,
    rim: silent,
    perc: toRow(g.perc, percAccent),
  };
}

export function swingFromSong(songSwing: number): number {
  if (Number.isNaN(songSwing)) return 0;
  return Math.min(0.6, Math.max(0, songSwing * 1.2));
}

export function drumFromSongTest(): string[] {
  const failures: string[] = [];

  // Test 1: kick on 0,4,8,12 and hat on every odd step
  const g1: Groove = {
    kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
    snare: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    hat: [false, true, false, true, false, true, false, true, false, true, false, true, false, true, false, true],
    open: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    perc: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
  };
  const r1 = rowsFromGroove(g1);
  if (r1.kick !== "X...X...X...X...") failures.push("kick row mismatch");
  if (r1.hatc !== ".x.x.x.x.x.x.x.x") failures.push("hatc row mismatch");
  if (r1.clap !== "................") failures.push("clap row mismatch");
  for (const key of Object.keys(r1) as (keyof DrumRows)[]) {
    if (r1[key].length !== 16) failures.push(`row ${key} length not 16`);
  }

  // Test 2: snare on 4 and 12
  const g2: Groove = {
    kick: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    hat: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    open: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    perc: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
  };
  const r2 = rowsFromGroove(g2);
  if (r2.snare !== "....X.......X...") failures.push("snare row mismatch");

  // Test 3: missing arrays
  const g3 = {} as Groove;
  const r3 = rowsFromGroove(g3);
  const keys = Object.keys(r3) as (keyof DrumRows)[];
  if (keys.length !== 8) failures.push("expected 8 rows");
  for (const key of keys) {
    if (r3[key] !== "................") failures.push(`row ${key} not all dots`);
  }

  // Test 4: swing
  if (swingFromSong(0.25) !== 0.3) failures.push("swing 0.25 mismatch");
  if (swingFromSong(2) !== 0.6) failures.push("swing 2 mismatch");
  if (swingFromSong(NaN) !== 0) failures.push("swing NaN mismatch");

  const late = Array(16).fill(false).map((_, i) => i % 4 === 1);
  const shifted = rowsFromGroove({ kick: late, snare: Array(16).fill(false), hat: Array(16).fill(false), open: Array(16).fill(false), perc: Array(16).fill(false) });
  if (shifted.kick !== ".X...X...X...X..") failures.push(`a kick a sixteenth late keeps its timing and its accents: ${shifted.kick}`);

  return failures;
}

export interface DrumPattern {
  id: string;
  name: string;
  rows: DrumRows;
  from: "machine" | "beatlab";
  bpm: number | null;
}

export function seqToRows(p: Record<SeqRow, number[]>): DrumRows {
  const map = (steps: number[], isDownbeat: boolean): string => {
    const arr: string[] = new Array(16).fill(".");
    for (const s of steps) {
      if (s >= 0 && s < 16) {
        arr[s] = isDownbeat && s % 4 === 0 ? "X" : "x";
      }
    }
    return arr.join("");
  };

  return {
    kick: map(p.kick, true),
    snare: map(p.snare, true),
    clap: map(p.clap, false),
    hatc: map(p.hat, false),
    hato: map(p.open, false),
    tom: map(p.tom, false),
    rim: "................",
    perc: map(p.perc, false),
  };
}

export function rowsToSeq(r: DrumRows): Record<SeqRow, number[]> {
  const extract = (row: string): number[] => {
    const res: number[] = [];
    for (let i = 0; i < 16; i++) {
      if (row[i] !== ".") res.push(i);
    }
    return res;
  };

  return {
    kick: extract(r.kick),
    snare: extract(r.snare),
    clap: extract(r.clap),
    hat: extract(r.hatc),
    open: extract(r.hato),
    tom: extract(r.tom),
    perc: extract(r.perc),
  };
}

export const DRUM_PATTERNS: DrumPattern[] = [
  ...DRUM_PRESETS.map((p) => ({
    id: p.id,
    name: p.name,
    rows: p.rows,
    from: "machine" as const,
    bpm: p.bpm,
  })),
  ...SEQ_NAMES.map((name) => ({
    id: `bl-${name}`,
    name: SEQ_LABELS[name],
    rows: seqToRows(SEQ_PRESETS[name]),
    from: "beatlab" as const,
    bpm: null,
  })),
];

// a pattern moved `k` steps later (wrapping): a song whose grid sits a sixteenth off still matches its pattern, and gets it in phase
export function rotateRows(r: DrumRows, k: number): DrumRows {
  const n = ((k % 16) + 16) % 16;
  const out = { ...r };
  for (const v of Object.keys(r) as (keyof DrumRows)[]) { const row = r[v].padEnd(16, ".").slice(0, 16); out[v] = row.slice(16 - n) + row.slice(0, 16 - n); }
  return out;
}

// the patterns closest to the song, each at the shift that fits it best (shift = steps to move the pattern so it plays in phase with the song)
export function rankPatterns(song: Rows, top = 8): { pattern: DrumPattern; score: number; shift: number }[] {
  return DRUM_PATTERNS
    .map((pattern, index) => {
      let best = -1, shift = 0;
      for (let k = 0; k < 16; k++) {
        const sc = similarity(song, rowsToSeq(rotateRows(pattern.rows, k)));
        if (sc > best + 1e-9) { best = sc; shift = k; }
      }
      return { pattern, score: best, shift, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, top)
    .map(({ pattern, score, shift }) => ({ pattern, score, shift }));
}

export function drumPatternsTest(): string[] {
  const failures: string[] = [];

  if (DRUM_PATTERNS.length !== DRUM_PRESETS.length + SEQ_NAMES.length) {
    failures.push("DRUM_PATTERNS.length mismatch");
  }

  for (const p of DRUM_PATTERNS) {
    for (const key of Object.keys(p.rows) as (keyof DrumRows)[]) {
      if (p.rows[key].length !== 16) {
        failures.push(`Pattern ${p.id} row ${key} length !== 16`);
      }
    }
  }

  const ids = new Set<string>();
  for (const p of DRUM_PATTERNS) {
    if (ids.has(p.id)) {
      failures.push(`Duplicate id ${p.id}`);
    }
    ids.add(p.id);
  }

  const firstPreset = SEQ_PRESETS[SEQ_NAMES[0]];
  const roundTrip = rowsToSeq(seqToRows(firstPreset));
  if (JSON.stringify(roundTrip.kick) !== JSON.stringify(firstPreset.kick)) {
    failures.push("Kick steps mismatch after round trip");
  }

  const song: Rows = {
    kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
    snare: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    clap: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    hat: [false, true, false, false, false, true, false, false, false, true, false, false, false, true, false, false],
    open: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    tom: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    perc: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
  };

  const ranked = rankPatterns(song);
  if (ranked.length === 0 || ranked[0].score < 0.6) {
    failures.push("Top pattern score < 0.6 for four-on-the-floor");
  }

  const top5 = rankPatterns(song, 5);
  if (top5.length !== 5) {
    failures.push("rankPatterns(song, 5).length !== 5");
  }

  const lateKick = Array(16).fill(false).map((_, i) => i % 4 === 1);
  const off = Object.fromEntries(["kick", "snare", "clap", "hat", "open", "tom", "perc"].map((r) => [r, r === "kick" ? lateKick : Array(16).fill(false)])) as Rows;
  const r0 = rankPatterns(off, 1)[0];
  if (!(r0 && r0.score >= 0.4 && r0.shift % 4 === 1)) failures.push(`a song a sixteenth late finds its pattern shifted by one step (${r0?.score} ${r0?.shift})`);
  if (rotateRows({ kick: "X...............", snare: "", clap: "", hatc: "", hato: "", tom: "", rim: "", perc: "" } as DrumRows, 1).kick !== ".X..............") failures.push("rotateRows moves one step later");

  return failures;
}
