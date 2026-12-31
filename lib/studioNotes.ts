import type { Note } from "./studioClips";

export type Pick = ReadonlySet<number>;

export type ArpMode = "up" | "down" | "updown" | "rand";

const EPS = 1e-9;
const CHORD_TOL = 0.02;
const DUP_TOL = 0.001;
const GAP_TOL = 0.05;
const MIN_LEN = 0.05;
const MIN_VEL = 0.05;

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function isPicked(pick: Pick, index: number): boolean {
  return pick.size === 0 || pick.has(index);
}

function cloneNote(n: Note): Note {
  return { at: n.at, len: n.len, midi: n.midi, vel: n.vel };
}

function copyAll(l: readonly Note[]): Note[] {
  const out: Note[] = [];
  for (const n of l) out.push(cloneNote(n));
  return out;
}

function mapPicked(
  l: readonly Note[],
  pick: Pick,
  fn: (n: Note, i: number) => Note
): Note[] {
  const out: Note[] = [];
  for (let i = 0; i < l.length; i++) {
    out.push(isPicked(pick, i) ? fn(l[i], i) : cloneNote(l[i]));
  }
  return out;
}

interface ChordGroup {
  indices: number[];
  start: number;
}

// Group selected notes whose onsets are within 0.02 beats.
function selectedChordGroups(l: readonly Note[], pick: Pick): ChordGroup[] {
  const idx: number[] = [];
  for (let i = 0; i < l.length; i++) {
    if (isPicked(pick, i)) idx.push(i);
  }
  idx.sort((a, b) => l[a].at - l[b].at || a - b);

  const groups: ChordGroup[] = [];
  let current: number[] = [];
  let groupStart = 0;

  for (const i of idx) {
    const at = l[i].at;
    if (current.length === 0) {
      current = [i];
      groupStart = at;
    } else if (at - groupStart <= CHORD_TOL + EPS) {
      current.push(i);
    } else {
      groups.push({ indices: current, start: groupStart });
      current = [i];
      groupStart = at;
    }
  }
  if (current.length > 0) {
    groups.push({ indices: current, start: groupStart });
  }
  return groups;
}

function hasAtMidi(notes: readonly Note[], at: number, midi: number): boolean {
  for (const n of notes) {
    if (n.midi === midi && Math.abs(n.at - at) <= DUP_TOL + EPS) {
      return true;
    }
  }
  return false;
}

export function quantize(
  l: readonly Note[],
  pick: Pick,
  step: number,
  strength = 1,
  swing = 0
): Note[] {
  if (step <= 0) return copyAll(l);
  const s = clamp(strength, 0, 1);
  return mapPicked(l, pick, (n) => {
    const grid = Math.round(n.at / step);
    const odd = Math.abs(grid % 2) === 1;
    const target = grid * step + (odd ? (swing * step) / 2 : 0);
    return {
      at: Math.max(0, n.at + (target - n.at) * s),
      len: n.len,
      midi: n.midi,
      vel: n.vel,
    };
  });
}

export function lengths(l: readonly Note[], pick: Pick, step: number): Note[] {
  if (step <= 0) return copyAll(l);
  return mapPicked(l, pick, (n) => {
    const q = Math.round(n.len / step) * step;
    return {
      at: n.at,
      len: Math.max(step, q),
      midi: n.midi,
      vel: n.vel,
    };
  });
}

export function legato(l: readonly Note[], pick: Pick, size: number): Note[] {
  const groups = selectedChordGroups(l, pick);
  const result = copyAll(l);

  for (let g = 0; g < groups.length; g++) {
    const end = g + 1 < groups.length ? groups[g + 1].start : size;
    for (const i of groups[g].indices) {
      result[i] = {
        at: l[i].at,
        len: Math.max(0, end - l[i].at),
        midi: l[i].midi,
        vel: l[i].vel,
      };
    }
  }
  return result;
}

export function staccato(
  l: readonly Note[],
  pick: Pick,
  part: number
): Note[] {
  return mapPicked(l, pick, (n) => ({
    at: n.at,
    len: Math.max(MIN_LEN, n.len * part),
    midi: n.midi,
    vel: n.vel,
  }));
}

export function transpose(
  l: readonly Note[],
  pick: Pick,
  st: number
): Note[] {
  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    const m = l[i].midi + st;
    if (m < 0 || m > 127) return copyAll(l);
  }
  return mapPicked(l, pick, (n) => ({
    at: n.at,
    len: n.len,
    midi: n.midi + st,
    vel: n.vel,
  }));
}

export function scaleFit(
  l: readonly Note[],
  pick: Pick,
  has: (m: number) => boolean
): Note[] {
  return mapPicked(l, pick, (n) => {
    if (has(n.midi)) return cloneNote(n);

    let found: number | null = null;
    for (let d = 1; d <= 127; d++) {
      const lo = n.midi - d;
      if (lo >= 0 && has(lo)) {
        found = lo;
        break;
      }
      const hi = n.midi + d;
      if (hi <= 127 && has(hi)) {
        found = hi;
        break;
      }
    }
    return {
      at: n.at,
      len: n.len,
      midi: found === null ? n.midi : found,
      vel: n.vel,
    };
  });
}

export function loud(l: readonly Note[], pick: Pick, add: number): Note[] {
  return mapPicked(l, pick, (n) => ({
    at: n.at,
    len: n.len,
    midi: n.midi,
    vel: clamp(n.vel + add, MIN_VEL, 1),
  }));
}

export function level(l: readonly Note[], pick: Pick, vel: number): Note[] {
  return mapPicked(l, pick, (n) => ({
    at: n.at,
    len: n.len,
    midi: n.midi,
    vel: clamp(vel, 0, 1),
  }));
}

export function ramp(
  l: readonly Note[],
  pick: Pick,
  from: number,
  to: number
): Note[] {
  let minAt = Infinity;
  let maxAt = -Infinity;
  let any = false;

  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    any = true;
    if (l[i].at < minAt) minAt = l[i].at;
    if (l[i].at > maxAt) maxAt = l[i].at;
  }

  const result = copyAll(l);
  if (!any) return result;

  const span = maxAt - minAt;
  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    const n = l[i];
    const t = span <= 0 ? 0 : (n.at - minAt) / span;
    result[i] = {
      at: n.at,
      len: n.len,
      midi: n.midi,
      vel: clamp(from + (to - from) * t, 0, 1),
    };
  }
  return result;
}

export function humanize(
  l: readonly Note[],
  pick: Pick,
  time: number,
  vel: number,
  rand: () => number
): Note[] {
  return mapPicked(l, pick, (n) => {
    const dt = (rand() - 0.5) * 2 * time;
    const dv = (rand() - 0.5) * 2 * vel;
    return {
      at: Math.max(0, n.at + dt),
      len: n.len,
      midi: n.midi,
      vel: clamp(n.vel + dv, MIN_VEL, 1),
    };
  });
}

export function backwards(
  l: readonly Note[],
  pick: Pick,
  size: number
): Note[] {
  return mapPicked(l, pick, (n) => ({
    at: Math.max(0, size - n.at - n.len),
    len: n.len,
    midi: n.midi,
    vel: n.vel,
  }));
}

export function mirror(l: readonly Note[], pick: Pick): Note[] {
  let min = Infinity;
  let max = -Infinity;
  let any = false;

  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    any = true;
    if (l[i].midi < min) min = l[i].midi;
    if (l[i].midi > max) max = l[i].midi;
  }
  if (!any) return copyAll(l);

  const sum = min + max;
  return mapPicked(l, pick, (n) => ({
    at: n.at,
    len: n.len,
    midi: sum - n.midi,
    vel: n.vel,
  }));
}

export function strum(
  l: readonly Note[],
  pick: Pick,
  step: number
): Note[] {
  const result = copyAll(l);
  const groups = selectedChordGroups(l, pick);

  for (const group of groups) {
    const order = [...group.indices].sort(
      (a, b) => l[a].midi - l[b].midi || a - b
    );
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      const n = l[i];
      const newAt = n.at + k * step;
      const oldEnd = n.at + n.len;
      result[i] = {
        at: newAt,
        len: Math.max(MIN_LEN, oldEnd - newAt),
        midi: n.midi,
        vel: n.vel,
      };
    }
  }
  return result;
}

export function faster(
  l: readonly Note[],
  pick: Pick,
  k: number
): Note[] {
  const result = copyAll(l);
  let minAt = Infinity;
  let any = false;

  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    any = true;
    if (l[i].at < minAt) minAt = l[i].at;
  }
  if (!any) return result;

  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    const n = l[i];
    result[i] = {
      at: Math.max(0, minAt + (n.at - minAt) * k),
      len: n.len * k,
      midi: n.midi,
      vel: n.vel,
    };
  }
  return result;
}

export function arpeggio(
  l: readonly Note[],
  pick: Pick,
  step: number,
  mode: ArpMode,
  rand: () => number
): Note[] {
  if (step <= 0) return copyAll(l);

  const groups = selectedChordGroups(l, pick);
  const replaceAt = new Map<number, Note[]>();
  const removed = new Set<number>();

  for (const group of groups) {
    if (group.indices.length < 2) continue;

    const pitches = group.indices.map((i) => l[i].midi).sort((a, b) => a - b);
    const velByMidi = new Map<number, number>();
    const firstVel = l[group.indices[0]].vel;
    let chordStart = Infinity;
    let chordEnd = -Infinity;

    for (const i of group.indices) {
      const n = l[i];
      if (n.at < chordStart) chordStart = n.at;
      const end = n.at + n.len;
      if (end > chordEnd) chordEnd = end;
      if (!velByMidi.has(n.midi)) velByMidi.set(n.midi, n.vel);
    }

    if (chordStart === Infinity) continue;

    const duration = chordEnd - chordStart;
    const count = Math.max(1, Math.ceil(duration / step - 1e-9));
    const pn = pitches.length;
    const generated: Note[] = [];

    for (let j = 0; j < count; j++) {
      let pIndex = 0;
      if (mode === "up") {
        pIndex = j % pn;
      } else if (mode === "down") {
        pIndex = pn - 1 - (j % pn);
      } else if (mode === "updown") {
        const period = 2 * pn - 2;
        const k = j % period;
        pIndex = k < pn ? k : period - k;
      } else {
        const r = rand();
        pIndex = Math.min(pn - 1, Math.max(0, Math.floor(r * pn)));
      }

      const midi = pitches[pIndex];
      const v = velByMidi.get(midi);
      generated.push({
        at: chordStart + j * step,
        len: step * 0.9,
        midi,
        vel: v === undefined ? firstVel : v,
      });
    }

    let first = group.indices[0];
    for (const i of group.indices) {
      if (i < first) first = i;
    }

    replaceAt.set(first, generated);
    for (const i of group.indices) {
      if (i !== first) removed.add(i);
    }
  }

  const result: Note[] = [];
  for (let i = 0; i < l.length; i++) {
    const rep = replaceAt.get(i);
    if (rep !== undefined) {
      for (const n of rep) result.push(cloneNote(n));
      continue;
    }
    if (removed.has(i)) continue;
    result.push(cloneNote(l[i]));
  }
  return result;
}

export function chords(
  l: readonly Note[],
  pick: Pick,
  build: (m: number) => number[]
): Note[] {
  const result = copyAll(l);

  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    const src = l[i];
    const built = build(src.midi);

    for (const target of built) {
      if (target < 0 || target > 127) continue;
      if (target === src.midi) continue;
      if (hasAtMidi(result, src.at, target)) continue;
      result.push({
        at: src.at,
        len: src.len,
        midi: target,
        vel: src.vel * 0.9,
      });
    }
  }
  return result;
}

export function double(
  l: readonly Note[],
  pick: Pick,
  st: number
): Note[] {
  const result = copyAll(l);
  for (let i = 0; i < l.length; i++) {
    if (!isPicked(pick, i)) continue;
    const src = l[i];
    const midi = src.midi + st;
    if (midi < 0 || midi > 127) continue;
    result.push({
      at: src.at,
      len: src.len,
      midi,
      vel: src.vel,
    });
  }
  return result;
}

export function once(l: readonly Note[]): Note[] {
  const result: Note[] = [];
  for (let i = 0; i < l.length; i++) {
    let duplicateLater = false;
    for (let j = i + 1; j < l.length; j++) {
      if (
        l[j].midi === l[i].midi &&
        Math.abs(l[j].at - l[i].at) <= DUP_TOL + EPS
      ) {
        duplicateLater = true;
        break;
      }
    }
    if (!duplicateLater) result.push(cloneNote(l[i]));
  }
  return result;
}

export function split(
  l: readonly Note[],
  pick: Pick,
  at: number
): Note[] {
  const result: Note[] = [];

  for (let i = 0; i < l.length; i++) {
    const n = l[i];
    const end = n.at + n.len;
    const picked = isPicked(pick, i);

    if (picked && n.at < at && end > at) {
      result.push({
        at: n.at,
        len: at - n.at,
        midi: n.midi,
        vel: n.vel,
      });
      result.push({
        at,
        len: end - at,
        midi: n.midi,
        vel: n.vel,
      });
    } else {
      result.push(cloneNote(n));
    }
  }
  return result;
}

export function glue(l: readonly Note[], pick: Pick): Note[] {
  const idx: number[] = [];
  for (let i = 0; i < l.length; i++) {
    if (isPicked(pick, i)) idx.push(i);
  }
  if (idx.length === 0) return copyAll(l);

  idx.sort((a, b) => l[a].midi - l[b].midi || l[a].at - l[b].at || a - b);

  const mergedAt = new Map<number, Note>();
  const skip = new Set<number>();

  let groupIndices: number[] = [];
  let groupMidi = l[idx[0]].midi;
  let groupStart = l[idx[0]].at;
  let groupEnd = l[idx[0]].at + l[idx[0]].len;
  let groupVel = l[idx[0]].vel;

  const flush = (): void => {
    if (groupIndices.length === 0) return;

    let leader = groupIndices[0];
    for (const gi of groupIndices) {
      if (gi < leader) leader = gi;
    }

    mergedAt.set(leader, {
      at: groupStart,
      len: groupEnd - groupStart,
      midi: groupMidi,
      vel: groupVel,
    });

    for (const gi of groupIndices) {
      if (gi !== leader) skip.add(gi);
    }
    groupIndices = [];
  };

  for (const i of idx) {
    const n = l[i];

    if (groupIndices.length === 0) {
      groupIndices = [i];
      groupMidi = n.midi;
      groupStart = n.at;
      groupEnd = n.at + n.len;
      groupVel = n.vel;
    } else if (n.midi === groupMidi && n.at <= groupEnd + GAP_TOL + EPS) {
      groupIndices.push(i);
      const end = n.at + n.len;
      if (end > groupEnd) groupEnd = end;
    } else {
      flush();
      groupIndices = [i];
      groupMidi = n.midi;
      groupStart = n.at;
      groupEnd = n.at + n.len;
      groupVel = n.vel;
    }
  }
  flush();

  const result: Note[] = [];
  for (let i = 0; i < l.length; i++) {
    const merged = mergedAt.get(i);
    if (merged !== undefined) {
      result.push(cloneNote(merged));
      continue;
    }
    if (skip.has(i)) continue;
    result.push(cloneNote(l[i]));
  }
  return result;
}

export function repeat(
  l: readonly Note[],
  pick: Pick,
  n: number
): Note[] {
  const result: Note[] = [];
  const count = Math.floor(n);

  for (let i = 0; i < l.length; i++) {
    const src = l[i];
    if (!isPicked(pick, i) || count <= 1) {
      result.push(cloneNote(src));
      continue;
    }

    const part = src.len / count;
    for (let k = 0; k < count; k++) {
      result.push({
        at: src.at + k * part,
        len: part,
        midi: src.midi,
        vel: src.vel,
      });
    }
  }
  return result;
}

const NOTE_NAMES: readonly string[] = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

interface ChordQuality {
  readonly intervals: readonly number[];
  readonly suffix: string;
}

const CHORD_QUALITIES: readonly ChordQuality[] = [
  { intervals: [0, 4, 7], suffix: "" },
  { intervals: [0, 3, 7], suffix: "m" },
  { intervals: [0, 3, 6], suffix: "dim" },
  { intervals: [0, 4, 8], suffix: "aug" },
  { intervals: [0, 2, 7], suffix: "sus2" },
  { intervals: [0, 5, 7], suffix: "sus4" },
  { intervals: [0, 4, 7, 10], suffix: "7" },
  { intervals: [0, 4, 7, 11], suffix: "maj7" },
  { intervals: [0, 3, 7, 10], suffix: "m7" },
  { intervals: [0, 3, 6, 9], suffix: "dim7" },
  { intervals: [0, 3, 6, 10], suffix: "m7b5" },
  { intervals: [0, 3, 7, 11], suffix: "mMaj7" },
  { intervals: [0, 4, 7, 9], suffix: "6" },
  { intervals: [0, 3, 7, 9], suffix: "m6" },
  { intervals: [0, 5, 7, 10], suffix: "7sus4" },
  { intervals: [0, 2, 4, 7], suffix: "add9" },
  { intervals: [0, 2, 3, 7], suffix: "madd9" },
  { intervals: [0, 2, 4, 7, 10], suffix: "9" },
  { intervals: [0, 2, 4, 7, 11], suffix: "maj9" },
  { intervals: [0, 2, 3, 7, 10], suffix: "m9" },
];

function matchChordQuality(intervals: readonly number[]): string | null {
  for (const q of CHORD_QUALITIES) {
    if (q.intervals.length !== intervals.length) continue;
    let ok = true;
    for (let i = 0; i < intervals.length; i++) {
      if (q.intervals[i] !== intervals[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return q.suffix;
  }
  return null;
}

export const chordName = (midis: readonly number[]): string => {
  if (midis.length === 0) return "";

  const pcs = new Set<number>();
  for (const m of midis) {
    pcs.add(((m % 12) + 12) % 12);
  }
  if (pcs.size === 0) return "";

  const sortedMidi = [...midis].sort((a, b) => a - b);
  const roots: number[] = [];
  for (const m of sortedMidi) {
    const pc = ((m % 12) + 12) % 12;
    if (roots.indexOf(pc) === -1) roots.push(pc);
  }

  const pcsArr = Array.from(pcs).sort((a, b) => a - b);

  for (const root of roots) {
    const intervals = pcsArr
      .map((pc) => (pc - root + 12) % 12)
      .sort((a, b) => a - b);

    const suffix = matchChordQuality(intervals);
    if (suffix !== null) return NOTE_NAMES[root] + suffix;
  }

  return "";
};

export function selfTest(): void {
  const fail = (msg: string): never => {
    throw new Error("studioNotes: " + msg);
  };
  const ok = (cond: boolean, msg: string): void => {
    if (!cond) fail(msg);
  };
  const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-7;
  const n = (midi: number, at = 0, len = 1, vel = 1): Note => ({
    at,
    len,
    midi,
    vel,
  });
  const all: Pick = new Set<number>();

  const q0 = quantize([n(60, 0.24), n(62, 0.76)], all, 0.5);
  ok(close(q0[0].at, 0) && close(q0[1].at, 1), "quantize grid");

  const q1 = quantize([n(60, 0.5)], all, 0.5, 1, 0.5);
  ok(close(q1[0].at, 0.625), "quantize swing");

  const q2 = quantize([n(60, 0.24)], all, 0.5, 0.5);
  ok(close(q2[0].at, 0.12), "quantize strength");

  const le = lengths(
    [n(60, 0, 0.26), n(62, 0, 0.74), n(64, 0, 0.1)],
    all,
    0.25
  );
  ok(
    close(le[0].len, 0.25) &&
      close(le[1].len, 0.75) &&
      close(le[2].len, 0.25),
    "lengths"
  );

  const lg = legato([n(60, 0, 0.1), n(64, 0, 0.1), n(62, 1, 0.2)], all, 2);
  ok(
    close(lg[0].len, 1) && close(lg[1].len, 1) && close(lg[2].len, 1),
    "legato"
  );

  const st = staccato([n(60, 0, 1)], all, 0.25);
  ok(close(st[0].len, 0.25), "staccato");

  const st2 = staccato([n(60, 0, 0.1)], all, 0.1);
  ok(close(st2[0].len, 0.05), "staccato floor");

  const tr0 = transpose([n(60), n(127, 1)], all, 1);
  ok(tr0[0].midi === 60 && tr0[1].midi === 127, "transpose all-or-nothing");

  const tr1 = transpose([n(60), n(127, 1)], new Set<number>([0]), 2);
  ok(tr1[0].midi === 62 && tr1[1].midi === 127, "transpose selected");

  const scale = (m: number): boolean => {
    const pc = ((m % 12) + 12) % 12;
    return (
      pc === 0 ||
      pc === 2 ||
      pc === 4 ||
      pc === 5 ||
      pc === 7 ||
      pc === 9 ||
      pc === 11
    );
  };
  const sf = scaleFit([n(61), n(64)], all, scale);
  ok(sf[0].midi === 60 && sf[1].midi === 64, "scaleFit");

  const lo = loud([n(60, 0, 1, 0.9), n(62, 0, 1, 0.1)], all, 0.2);
  ok(close(lo[0].vel, 1) && close(lo[1].vel, 0.3), "loud upper");

  const lo2 = loud([n(60, 0, 1, 0.1)], all, -0.5);
  ok(close(lo2[0].vel, 0.05), "loud lower");

  const lv = level([n(60, 0, 1, 0.5)], all, 0.25);
  ok(close(lv[0].vel, 0.25), "level");

  const rp = ramp(
    [n(60, 0, 1, 0.5), n(62, 1, 1, 0.5), n(64, 2, 1, 0.5)],
    all,
    0.2,
    0.8
  );
  ok(
    close(rp[0].vel, 0.2) &&
      close(rp[1].vel, 0.5) &&
      close(rp[2].vel, 0.8),
    "ramp"
  );

  const seq = [0.75, 0.25];
  const rand = (): number => {
    const v = seq.shift();
    return v === undefined ? 0.5 : v;
  };
  const hu = humanize([n(60, 0.5, 1, 0.5)], all, 0.1, 0.1, rand);
  ok(close(hu[0].at, 0.55) && close(hu[0].vel, 0.45), "humanize");

  const seq2 = [0, 0.5];
  const rand2 = (): number => {
    const v = seq2.shift();
    return v === undefined ? 0.5 : v;
  };
  const hu2 = humanize([n(60, 0, 1, 0.5)], all, 0.5, 0.1, rand2);
  ok(close(hu2[0].at, 0) && close(hu2[0].vel, 0.5), "humanize floor");

  const bw = backwards([n(60, 1, 1)], all, 4);
  ok(close(bw[0].at, 2), "backwards");

  const bw2 = backwards([n(60, 10, 1)], all, 4);
  ok(close(bw2[0].at, 0), "backwards floor");

  const mi = mirror([n(60), n(64), n(67)], all);
  ok(
    mi[0].midi === 67 && mi[1].midi === 63 && mi[2].midi === 60,
    "mirror"
  );

  const sr = strum([n(60, 1, 1), n(64, 1, 1), n(67, 1, 1)], all, 0.1);
  ok(
    close(sr[0].at, 1) &&
      close(sr[0].len, 1) &&
      close(sr[1].at, 1.1) &&
      close(sr[1].len, 0.9) &&
      close(sr[2].at, 1.2) &&
      close(sr[2].len, 0.8),
    "strum"
  );

  const fa = faster([n(60, 1, 1), n(62, 3, 2)], all, 0.5);
  ok(
    close(fa[0].at, 1) &&
      close(fa[0].len, 0.5) &&
      close(fa[1].at, 2) &&
      close(fa[1].len, 1),
    "faster"
  );

  const ar = arpeggio(
    [n(60, 0, 1), n(64, 0, 1), n(67, 0, 1)],
    all,
    0.5,
    "up",
    () => 0
  );
  ok(
    ar.length === 2 &&
      close(ar[0].at, 0) &&
      close(ar[1].at, 0.5) &&
      ar[0].midi === 60 &&
      ar[1].midi === 64 &&
      close(ar[0].len, 0.45) &&
      close(ar[1].len, 0.45),
    "arpeggio"
  );

  const ch = chords([n(60, 0, 1, 1)], all, (m: number): number[] => [
    m,
    m + 4,
    m + 7,
  ]);
  ok(
    ch.length === 3 &&
      ch[1].midi === 64 &&
      ch[2].midi === 67 &&
      close(ch[1].vel, 0.9) &&
      close(ch[2].vel, 0.9),
    "chords"
  );

  const ch2 = chords([n(60, 0, 1, 1)], all, (m: number): number[] => [
    m,
    m + 4,
    m + 4,
    m + 7,
  ]);
  ok(ch2.length === 3, "chords duplicate");

  const db = double([n(60, 0, 1, 1)], all, 12);
  ok(
    db.length === 2 &&
      db[1].midi === 72 &&
      db[1].at === 0 &&
      db[1].len === 1 &&
      db[1].vel === 1,
    "double"
  );

  const on = once([n(60, 0, 1, 1), n(60, 0.0005, 2, 0.5), n(62, 1, 1, 1)]);
  ok(on.length === 2 && close(on[0].len, 2) && on[1].midi === 62, "once");

  const sp = split([n(60, 0, 2, 1)], all, 1);
  ok(
    sp.length === 2 &&
      close(sp[0].at, 0) &&
      close(sp[0].len, 1) &&
      close(sp[1].at, 1) &&
      close(sp[1].len, 1),
    "split"
  );

  const gl = glue([n(60, 0, 1, 1), n(60, 1.04, 1, 0.5)], all);
  ok(
    gl.length === 1 &&
      close(gl[0].at, 0) &&
      close(gl[0].len, 2.04) &&
      close(gl[0].vel, 1),
    "glue"
  );

  const re = repeat([n(60, 0, 2, 1)], all, 4);
  ok(
    re.length === 4 &&
      close(re[0].at, 0) &&
      close(re[1].at, 0.5) &&
      close(re[2].at, 1) &&
      close(re[3].at, 1.5) &&
      close(re[0].len, 0.5),
    "repeat"
  );

  ok(chordName([60, 64, 67]) === "C", "chordName C");
  ok(chordName([57, 60, 64]) === "Am", "chordName Am");
  ok(chordName([55, 59, 62, 65]) === "G7", "chordName G7");
  ok(chordName([62, 67, 69]) === "Dsus4", "chordName Dsus4");
  ok(chordName([59, 62, 65]) === "Bdim", "chordName Bdim");
  ok(chordName([65, 69, 72, 76]) === "Fmaj7", "chordName Fmaj7");
  ok(chordName([60, 61, 62]) === "", "chordName unknown");
  ok(chordName([57, 60, 64, 67]) === "Am7", "chordName Am7");
}
