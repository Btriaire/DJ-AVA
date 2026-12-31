import type { Clip, Lane, Note } from "./studioClips";
import { cut, passes } from "./studioClips";

export type ChordKind = "maj" | "min" | "7" | "maj7" | "m7" | "dim" | "sus4" | "5";

export const KINDS: readonly { id: ChordKind; label: string; tones: readonly number[] }[] = [
  { id: "maj", label: "majeur", tones: [0, 4, 7] },
  { id: "min", label: "mineur", tones: [0, 3, 7] },
  { id: "7", label: "septième", tones: [0, 4, 7, 10] },
  { id: "maj7", label: "majeur 7", tones: [0, 4, 7, 11] },
  { id: "m7", label: "mineur 7", tones: [0, 3, 7, 10] },
  { id: "dim", label: "diminué", tones: [0, 3, 6] },
  { id: "sus4", label: "suspendu", tones: [0, 5, 7] },
  { id: "5", label: "quinte", tones: [0, 7] },
];

export interface Chord {
  root: number;
  kind: ChordKind;
}

export interface Span extends Chord {
  at: number;
  len: number;
  sure: number;
}

export const ROOTS = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"];

const NAME_SUFFIX: Record<ChordKind, string> = {
  maj: "",
  min: "m",
  "7": "7",
  maj7: "maj7",
  m7: "m7",
  dim: " dim",
  sus4: " sus4",
  "5": " 5",
};

const EPS = 1e-9;
const LOWEST_BONUS_RATIO = 0.15;
const ROOT_ABSENT_PENALTY = 0.35;
const SEVENTH_RATIO = 0.12;

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function tonesOf(kind: ChordKind): readonly number[] {
  const k = KINDS.find((x) => x.id === kind);
  if (!k) throw new Error("unknown chord kind");
  return k.tones;
}

export const chordName = (c: Chord): string => {
  const rootName = ROOTS[mod(c.root, 12)] ?? "";
  return rootName + NAME_SUFFIX[c.kind];
};

interface HeardNote {
  start: number;
  end: number;
  midi: number;
  vel: number;
}

function collectNotes(lanes: Lane[]): HeardNote[] {
  const out: HeardNote[] = [];
  for (const lane of lanes) {
    for (const clip of lane.clips) {
      if (clip.mute) continue;
      const notes = clip.notes;
      if (!notes || notes.length === 0) continue;
      const ps = passes(clip);
      if (ps.length === 0) continue;
      const up = Math.round(clip.up ?? 0);
      for (const p of ps) {
        const passAt = p.at - p.skip;
        const passLen = p.skip + p.len;
        for (const n of notes) {
          if (n.at < p.skip - 1e-6 || n.at >= passLen) continue; // a block that was cut keeps, unheard, the notes outside its edges
          const usable = Math.min(n.len, passLen - n.at);
          if (usable <= 0) continue;
          const start = passAt + n.at;
          out.push({
            start,
            end: start + usable,
            midi: n.midi + up,
            vel: n.vel,
          });
        }
      }
    }
  }
  return out;
}

interface BestChord {
  root: number;
  kind: ChordKind;
  inWeight: number;
}

function bestChord(weights: readonly number[], total: number): BestChord | null {
  let best: { root: number; kind: ChordKind; inWeight: number; score: number } | null = null;

  for (let root = 0; root < 12; root++) {
    for (const k of KINDS) {
      const tones = k.tones;

      if (k.id === "5") {
        const thirdOrFourth =
          (weights[(root + 3) % 12] ?? 0) +
          (weights[(root + 4) % 12] ?? 0) +
          (weights[(root + 5) % 12] ?? 0);
        if (thirdOrFourth > EPS) continue;
      } else if (k.id === "dim") {
        const third = weights[(root + 3) % 12] ?? 0;
        const fifth = weights[(root + 6) % 12] ?? 0;
        if (third <= EPS || fifth <= EPS) continue;
      } else {
        const thirdIv = tones.find((t) => t === 3 || t === 4 || t === 5);
        if (thirdIv === undefined) continue;
        if ((weights[(root + thirdIv) % 12] ?? 0) <= EPS) continue;
      }

      if (tones.length === 4) {
        const seventhIv = tones[3];
        if (seventhIv === undefined) continue;
        const w7 = weights[(root + seventhIv) % 12] ?? 0;
        if (w7 <= EPS || w7 < SEVENTH_RATIO * total) continue;
      }

      let inWeight = 0;
      let outWeight = 0;
      for (let pc = 0; pc < 12; pc++) {
        const rel = mod(pc - root, 12);
        const w = weights[pc] ?? 0;
        if (tones.includes(rel)) inWeight += w;
        else outWeight += w;
      }

      const rootWeight = weights[root] ?? 0;
      const penalty = rootWeight <= EPS ? ROOT_ABSENT_PENALTY * total : 0;
      const score = inWeight - outWeight - penalty;

      if (
        best === null ||
        score > best.score + EPS ||
        (Math.abs(score - best.score) <= EPS && inWeight > best.inWeight + EPS)
      ) {
        best = { root, kind: k.id, inWeight, score };
      }
    }
  }

  if (!best) return null;
  return { root: best.root, kind: best.kind, inWeight: best.inWeight };
}

export function chordsOf(lanes: Lane[], size: number, bar = 4): Span[] {
  const heard = collectNotes(lanes);
  const spans: Span[] = [];
  if (size <= 0 || bar <= 0) return spans;

  for (let start = 0; start < size; start += bar) {
    const end = Math.min(start + bar, size);
    const weights = new Array<number>(12).fill(0);
    let baseTotal = 0;
    let lowestPitch = Number.POSITIVE_INFINITY;
    let lowestPc = -1;

    for (const hn of heard) {
      const overlap = Math.min(hn.end, end) - Math.max(hn.start, start);
      if (overlap <= 0) continue;
      const w = overlap * hn.vel;
      const pc = mod(hn.midi, 12);
      weights[pc] = (weights[pc] ?? 0) + w;
      baseTotal += w;
      if (hn.midi < lowestPitch) {
        lowestPitch = hn.midi;
        lowestPc = pc;
      }
    }

    if (baseTotal <= EPS || lowestPc < 0) continue;

    weights[lowestPc] = (weights[lowestPc] ?? 0) + baseTotal * LOWEST_BONUS_RATIO;
    const total = weights.reduce((a, b) => a + b, 0);
    const best = bestChord(weights, total);
    if (!best) continue;

    const sure = clamp01(best.inWeight / total);
    const len = end - start;
    const last = spans.length > 0 ? spans[spans.length - 1] : undefined;

    if (
      last !== undefined &&
      last.root === best.root &&
      last.kind === best.kind &&
      Math.abs(last.at + last.len - start) <= 1e-9
    ) {
      const newLen = last.len + len;
      last.sure = (last.sure * last.len + sure * len) / newLen;
      last.len = newLen;
    } else {
      spans.push({ root: best.root, kind: best.kind, at: start, len, sure });
    }
  }

  return spans;
}

function nearestTo(midi: number, pc: number): number {
  const normalized = mod(pc, 12);
  const base = Math.floor(midi / 12) * 12;
  let best = base + normalized;
  let bestDiff = Math.abs(best - midi);
  for (const shift of [-12, 12]) {
    const cand = base + normalized + shift;
    const d = Math.abs(cand - midi);
    if (d < bestDiff || (d === bestDiff && cand < best)) {
      best = cand;
      bestDiff = d;
    }
  }
  return best;
}

function roleOfInterval(iv: number): number {
  if (iv === 0) return 0;
  if (iv === 3 || iv === 4 || iv === 5) return 1;
  if (iv === 6 || iv === 7 || iv === 8) return 2;
  if (iv === 10 || iv === 11) return 3;
  return -1;
}

function targetIntervalForRole(role: number, toKind: ChordKind): number {
  const toTones = tonesOf(toKind);
  if (role === 0) return 0;
  if (role === 1) {
    const t = toTones.find((x) => x === 3 || x === 4 || x === 5);
    return t === undefined ? 0 : t;
  }
  if (role === 2) {
    const t = toTones.find((x) => x === 6 || x === 7 || x === 8);
    return t === undefined ? 0 : t;
  }
  if (role === 3) {
    const t = toTones.find((x) => x === 10 || x === 11);
    return t === undefined ? 0 : t;
  }
  return 0;
}

export function refit(midi: number, from: Chord, to: Chord): number {
  if (from.root === to.root && from.kind === to.kind) return midi;

  const fromTones = tonesOf(from.kind);
  const iv = mod(midi - from.root, 12);

  if (fromTones.includes(iv)) {
    const role = roleOfInterval(iv);
    const targetIv = targetIntervalForRole(role, to.kind);
    return nearestTo(midi, mod(to.root + targetIv, 12));
  }

  // Passing note: keep its gap above the closest from-chord tone below.
  let below = 0;
  for (const t of fromTones) {
    if (t <= iv && t >= below) below = t;
  }
  const belowRole = roleOfInterval(below);
  const targetIv = targetIntervalForRole(belowRole, to.kind);
  const gap = iv - below;
  return nearestTo(midi, mod(to.root + targetIv + gap, 12));
}

function rewriteClipNotes(c: Clip, from: Chord, to: Chord): { clip: Clip; changed: boolean } {
  if (!c.notes || c.notes.length === 0) return { clip: c, changed: false };
  const up = Math.round(c.up ?? 0);
  let changed = false;
  const notes: Note[] = c.notes.map((n) => {
    const heard = n.midi + up;
    const mapped = refit(heard, from, to);
    const newMidi = mapped - up;
    if (newMidi !== n.midi) changed = true;
    return newMidi === n.midi ? n : { ...n, midi: newMidi };
  });
  if (!changed) return { clip: c, changed: false };
  return { clip: { ...c, notes }, changed: true };
}

function rechordClip(
  c: Clip,
  a: number,
  b: number,
  from: Chord,
  to: Chord,
): { clips: Clip[]; changed: boolean } {
  const cEnd = c.at + c.len;
  if (cEnd <= a || c.at >= b) return { clips: [c], changed: false };

  const out: Clip[] = [];
  let changed = false;
  const partsA = cut(c, a);

  for (const p of partsA) {
    const pEnd = p.at + p.len;
    if (pEnd <= a) {
      out.push(p);
      if (p !== c) changed = true;
      continue;
    }
    if (p.at >= b) {
      out.push(p);
      if (p !== c) changed = true;
      continue;
    }

    const partsB = cut(p, b);
    for (const q of partsB) {
      const qEnd = q.at + q.len;
      const inMiddle = q.at >= a && q.at < b && qEnd > a;
      if (inMiddle) {
        const res = rewriteClipNotes(q, from, to);
        out.push(res.clip);
        if (res.changed || q !== c) changed = true;
      } else {
        out.push(q);
        if (q !== c) changed = true;
      }
    }
  }

  return { clips: out, changed };
}

export function rechord(lanes: Lane[], span: Span, to: Chord): Lane[] {
  const from: Chord = { root: span.root, kind: span.kind };
  if (from.root === to.root && from.kind === to.kind) return lanes;

  const a = span.at;
  const b = span.at + span.len;
  if (b <= a) return lanes;

  let anyLaneChanged = false;
  const result: Lane[] = [];

  for (const lane of lanes) {
    let laneChanged = false;
    const newClips: Clip[] = [];

    for (const c of lane.clips) {
      const res = rechordClip(c, a, b, from, to);
      if (res.changed) laneChanged = true;
      for (const nc of res.clips) newClips.push(nc);
    }

    if (laneChanged) {
      anyLaneChanged = true;
      result.push({ ...lane, clips: newClips });
    } else {
      result.push(lane);
    }
  }

  return anyLaneChanged ? result : lanes;
}

export function chordNotes(c: Chord, low = 48): number[] {
  const tones = tonesOf(c.kind);
  const rootPc = mod(c.root, 12);
  const lowPc = mod(low, 12);
  const root = low + mod(rootPc - lowPc, 12);
  return tones.map((t) => root + t);
}

export function writeChords(list: readonly Chord[], bars: number, bar = 4): Note[] {
  if (bars <= 0 || bar <= 0) return [];
  const out: Note[] = [];
  const dur = bars * bar;

  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!c) continue;
    const at = i * dur;
    const pitches = chordNotes(c, 48);
    const root = pitches[0];
    if (root === undefined) continue;
    out.push({ at, len: dur, midi: root - 12, vel: 0.9 });
    for (const midi of pitches) {
      out.push({ at, len: dur, midi, vel: 0.7 });
    }
  }

  return out;
}

export const SUITES: readonly {
  id: string;
  label: string;
  degrees: readonly (readonly [number, ChordKind])[];
}[] = [
  {
    id: "pop",
    label: "Pop",
    degrees: [
      [0, "maj"],
      [7, "maj"],
      [9, "min"],
      [5, "maj"],
    ],
  },
  {
    id: "melancolique",
    label: "Mélancolique",
    degrees: [
      [0, "min"],
      [8, "maj"],
      [3, "maj"],
      [10, "maj"],
    ],
  },
  {
    id: "synthpop",
    label: "Synthpop sombre",
    degrees: [
      [0, "min"],
      [8, "maj"],
      [5, "min"],
      [7, "maj"],
    ],
  },
  {
    id: "annees50",
    label: "Années 50",
    degrees: [
      [0, "maj"],
      [9, "min"],
      [5, "maj"],
      [7, "maj"],
    ],
  },
  {
    id: "epique",
    label: "Épique",
    degrees: [
      [0, "maj"],
      [7, "maj"],
      [9, "min"],
      [5, "maj"],
      [0, "maj"],
      [7, "maj"],
      [5, "maj"],
      [7, "maj"],
    ],
  },
  {
    id: "blues",
    label: "Blues",
    degrees: [
      [0, "7"],
      [5, "7"],
      [0, "7"],
      [7, "7"],
    ],
  },
  {
    id: "house",
    label: "House",
    degrees: [
      [9, "min"],
      [5, "maj"],
      [0, "maj"],
      [7, "maj"],
    ],
  },
  {
    id: "suspendue",
    label: "Suspendue",
    degrees: [
      [0, "sus4"],
      [0, "maj"],
      [7, "sus4"],
      [7, "maj"],
    ],
  },
];

export function suiteIn(id: string, key: number): Chord[] {
  const s = SUITES.find((x) => x.id === id);
  if (!s) return [];
  const k = mod(key, 12);
  return s.degrees.map(([semis, kind]) => ({
    root: mod(k + semis, 12),
    kind,
  }));
}

function assert(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

export function selfTest(): void {
  { // a chord that was replaced reads back as the new one, and its neighbour does not move
    const notes = [[57, 0], [60, 0], [64, 0], [53, 4], [57, 4], [60, 4]].map(([midi, at]) => ({ at: at!, len: 4, midi: midi!, vel: 0.8 }));
    const l: Lane[] = [{ id: "a", clips: [{ id: "a", at: 0, len: 8, turn: 8, name: "a", notes }] }], now = chordsOf(rechord(l, chordsOf(l, 8)[0]!, { root: 7, kind: "min" }), 8).map(chordName).join(" ");
    if (now !== "Solm Fa") throw new Error(`replaced chord reads ${now}`);
  }
  const bar = 4;

  const cMaj: Chord = { root: 0, kind: "maj" };
  const aMin: Chord = { root: 9, kind: "min" };
  const g7: Chord = { root: 7, kind: "7" };
  const c5: Chord = { root: 0, kind: "5" };

  const mkNotes = (c: Chord, low: number, len: number): Note[] =>
    chordNotes(c, low).map((m) => ({ at: 0, len, midi: m, vel: 0.8 }));

  // Do majeur
  const cNotes = mkNotes(cMaj, 60, bar);
  const cClip: Clip = { id: "c", at: 0, len: bar, turn: bar, notes: cNotes };
  const cSpans = chordsOf([{ id: "lc", clips: [cClip] }], bar, bar);
  const c0 = cSpans[0];
  assert(cSpans.length === 1, "C major: one span");
  assert(c0 !== undefined, "C major: span exists");
  assert(c0.root === 0 && c0.kind === "maj", "C major detected");

  // La mineur
  const aNotes = mkNotes(aMin, 57, bar);
  const aClip: Clip = { id: "a", at: 0, len: bar, turn: bar, notes: aNotes };
  const aSpans = chordsOf([{ id: "la", clips: [aClip] }], bar, bar);
  const a0 = aSpans[0];
  assert(aSpans.length === 1, "A minor: one span");
  assert(a0 !== undefined, "A minor: span exists");
  assert(a0.root === 9 && a0.kind === "min", "A minor detected");

  // Sol 7
  const gNotes = mkNotes(g7, 55, bar);
  const gClip: Clip = { id: "g", at: 0, len: bar, turn: bar, notes: gNotes };
  const gSpans = chordsOf([{ id: "lg", clips: [gClip] }], bar, bar);
  const g0 = gSpans[0];
  assert(gSpans.length === 1, "G7: one span");
  assert(g0 !== undefined, "G7: span exists");
  assert(g0.root === 7 && g0.kind === "7", "G7 detected");

  // Quinte seule
  const fiveNotes = mkNotes(c5, 60, bar);
  const fiveClip: Clip = { id: "c5", at: 0, len: bar, turn: bar, notes: fiveNotes };
  const fiveSpans = chordsOf([{ id: "l5", clips: [fiveClip] }], bar, bar);
  const f0 = fiveSpans[0];
  assert(fiveSpans.length === 1, "C5: one span");
  assert(f0 !== undefined, "C5: span exists");
  assert(f0.root === 0 && f0.kind === "5", "C5 detected");

  // Clip répété
  const repClip: Clip = { id: "rep", at: 0, len: 8, turn: bar, notes: cNotes };
  const repSpans = chordsOf([{ id: "lr", clips: [repClip] }], 8, bar);
  const r0 = repSpans[0];
  assert(repSpans.length === 1, "Repeated clip: one merged span");
  assert(r0 !== undefined && r0.at === 0 && r0.len === 8, "Repeated clip length");
  assert(r0.root === 0 && r0.kind === "maj", "Repeated clip chord");

  // up=12
  const upNotes: Note[] = cNotes.map((n) => ({ ...n, midi: n.midi - 12 }));
  const upClip: Clip = { id: "up", at: 0, len: bar, turn: bar, up: 12, notes: upNotes };
  const upSpans = chordsOf([{ id: "lu", clips: [upClip] }], bar, bar);
  const u0 = upSpans[0];
  assert(upSpans.length === 1 && u0 !== undefined, "up=12: span exists");
  assert(u0.root === 0 && u0.kind === "maj", "up=12 applied to heard pitch");

  // refit Do -> Lam
  const rRoot = refit(60, cMaj, aMin);
  const rThird = refit(64, cMaj, aMin);
  const rFifth = refit(67, cMaj, aMin);
  assert(mod(rRoot, 12) === 9 && Math.abs(rRoot - 60) <= 6, "refit root");
  assert(mod(rThird, 12) === 0 && Math.abs(rThird - 64) <= 6, "refit third");
  assert(mod(rFifth, 12) === 4 && Math.abs(rFifth - 67) <= 6, "refit fifth");
  for (let m = 48; m <= 84; m++) {
    const r = refit(m, cMaj, aMin);
    assert(Math.abs(r - m) <= 6, "refit octave distance");
  }

  // rechord repeated 8-bar clip on measure 3 only
  const totalBars = 8;
  const longClip: Clip = {
    id: "long",
    at: 0,
    len: totalBars * bar,
    turn: bar,
    notes: cNotes,
  };
  const longLane: Lane = { id: "ll", clips: [longClip] };
  const before = chordsOf([longLane], totalBars * bar, bar);
  const b0 = before[0];
  assert(before.length === 1 && b0 !== undefined, "rechord before");
  assert(b0.root === 0 && b0.kind === "maj" && b0.len === totalBars * bar, "rechord before chord");

  const target: Span = { root: 0, kind: "maj", at: 2 * bar, len: bar, sure: 1 };
  const afterLanes = rechord([longLane], target, aMin);
  const after = chordsOf(afterLanes, totalBars * bar, bar);
  assert(after.length === 3, "rechord after: three spans");
  const a1 = after[0];
  const a2 = after[1];
  const a3 = after[2];
  assert(a1 !== undefined && a2 !== undefined && a3 !== undefined, "rechord spans exist");
  assert(a1.root === 0 && a1.kind === "maj" && a1.at === 0 && a1.len === 2 * bar, "rechord old before");
  assert(a2.root === 9 && a2.kind === "min" && a2.at === 2 * bar && a2.len === bar, "rechord new middle");
  assert(
    a3.root === 0 && a3.kind === "maj" && a3.at === 3 * bar && a3.len === 5 * bar,
    "rechord old after",
  );

  // mute
  const muteClip: Clip = { id: "mute", at: 0, len: bar, turn: bar, mute: true, notes: cNotes };
  const muted = chordsOf([{ id: "lm", clips: [muteClip] }], bar, bar);
  assert(muted.length === 0, "muted clip ignored");

  // empty lane
  const empty = chordsOf([{ id: "empty", clips: [] }], bar, bar);
  assert(empty.length === 0, "empty lane");
}
