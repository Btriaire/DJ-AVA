// One finger, a whole chord of the key: the shapes, the ways of striking them, and which notes go on when fingers overlap. Pure.
import { degree, snapTo, type Scale } from "./vstSeq";

export type ChordShape = "one" | "octave" | "fifth" | "triad" | "open" | "sus" | "seventh" | "ninth";
export type ChordStyle = "block" | "strum" | "roll";

export const SHAPES: readonly [ChordShape, string, string][] = [
  ["one", "Note", "Une seule note"],
  ["octave", "Octave", "Note et octave"],
  ["fifth", "Quinte", "Note, quinte, octave"],
  ["triad", "Accord", "Triade"],
  ["open", "Ouvert", "Accord ouvert"],
  ["sus", "Suspendu", "Accord suspendu"],
  ["seventh", "Septième", "Accord de septième"],
  ["ninth", "Neuvième", "Accord de neuvième"],
];

export const STYLES: readonly [ChordStyle, string, string][] = [
  ["block", "Ensemble", "Toutes les notes d'un coup"],
  ["strum", "Gratté", "Très vite l'une après l'autre, comme une guitare"],
  ["roll", "Déroulé", "Une note par double croche, puis tenues"],
];

// the degree of the key nearest to this note, octaves counted: 0 is the root, 7 the root an octave higher
export function degreeOf(m: number, sc: Scale): number {
  const up = snapTo(m, sc) - sc.rootMidi, oct = Math.floor(up / 12);
  return oct * sc.intervals.length + sc.intervals.indexOf(up - oct * 12);
}

const OFFSETS: Record<Exclude<ChordShape, "one">, readonly number[]> = { octave: [0, 7], fifth: [0, 4, 7], triad: [0, 2, 4], open: [0, 4, 9], sus: [0, 3, 4], seventh: [0, 2, 4, 6], ninth: [0, 2, 4, 6, 8] };
// the chord of the key on this note. After another chord, the inversion that moves the fingers least
export function chordOn(m: number, shape: ChordShape, sc: Scale, last?: readonly number[] | null): number[] {
  if (shape === "one") return [m];
  const d = degreeOf(m, sc), root = OFFSETS[shape].map((x) => degree(sc, d + x));
  if (!last?.length || shape === "octave" || shape === "fifth" || shape === "open") return root;
  const far = (l: readonly number[]) => l.reduce((s, n) => s + Math.min(...last.map((x) => Math.abs(n - x))), 0);
  let best = root, up = root, down = root;
  for (let k = 1; k < root.length; k++) {
    up = [...up.slice(1), up[0] + 12].sort((a, b) => a - b); down = [down[down.length - 1] - 12, ...down.slice(0, -1)].sort((a, b) => a - b);
    for (const l of [up, down]) if (Math.abs(l[0] - m) <= 9 && far(l) < far(best)) best = l;
  }
  return best;
}

export function delays(n: number, style: ChordStyle, beat: number): number[] {
  if (style === "block") return Array.from({ length: n }, () => 0);
  if (style === "strum") return Array.from({ length: n }, (_, i) => 0.022 * i);
  return Array.from({ length: n }, (_, i) => i * (beat / 4));
}

export interface Progression {
  id: string;
  name: string;
  degrees: readonly number[];
}

export const PROGRESSIONS: readonly Progression[] = [
  { id: "sombre", name: "Sombre et lente", degrees: [0, 5, 3, 4] },
  { id: "hymne", name: "Hymne", degrees: [0, 4, 5, 3] },
  { id: "ballade", name: "Ballade", degrees: [0, 3, 4, 0] },
  { id: "montee", name: "Montée", degrees: [0, 3, 4, 5] },
  { id: "marche", name: "Marche", degrees: [0, 4, 0, 5] },
  { id: "melancolie", name: "Mélancolie", degrees: [0, 2, 3, 4] },
  { id: "espoir", name: "Espoir", degrees: [5, 3, 0, 4] },
  { id: "tension", name: "Tension", degrees: [0, 6, 4, 5] },
  { id: "nuit", name: "Nuit", degrees: [0, 3, 6, 4] },
  { id: "retour", name: "Retour", degrees: [0, 4, 5, 0] },
];

export interface Sounding {
  m: number;
  v: number;
  after: number;
}

export class Hand {
  shape: ChordShape = "one";
  style: ChordStyle = "block";
  inKey = false;
  split = false;
  private held = new Map<string, number[]>();
  private lastChord: readonly number[] | null = null;

  // the notes to strike for this key: those another finger already holds go on
  down(key: number, v: number, sc: Scale, beat: number): Sounding[] {
    const m = this.inKey ? snapTo(key, sc) : key;
    return this.play(String(key), this.split && m >= 60 ? [snapTo(m, sc)] : chordOn(m, this.shape, sc, this.lastChord), v, beat);
  }

  play(id: string, notes: readonly number[], v: number, beat: number): Sounding[] {
    if (this.held.has(id)) return [];
    const fresh = notes.filter((n) => !this.isHeldByOther(n, id)), ds = delays(fresh.length, this.style, beat), loud = notes.length > 3 ? v * 0.92 : v;
    this.held.set(id, [...notes]); if (notes.length >= 3) this.lastChord = notes;
    return fresh.map((m, i) => ({ m, v: i ? loud * 0.86 : loud, after: ds[i] }));
  }

  up(key: number | string): number[] {
    const keyStr = String(key);
    const notes = this.held.get(keyStr);
    if (!notes) return [];
    this.held.delete(keyStr);
    return notes.filter((n) => !this.isHeldByOther(n, keyStr));
  }

  clear(): number[] {
    const all = new Set<number>();
    for (const notes of this.held.values()) {
      for (const n of notes) all.add(n);
    }
    this.held.clear();
    this.lastChord = null;
    return [...all].sort((a, b) => a - b);
  }

  private isHeldByOther(note: number, excludeKey: string): boolean {
    for (const [k, notes] of this.held) {
      if (k === excludeKey) continue;
      if (notes.includes(note)) return true;
    }
    return false;
  }
}

export function selfTest(): void {
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`vstChords: ${m}`); };
  const minor: Scale = { rootMidi: 57, intervals: [0, 2, 3, 5, 7, 8, 10] }, major: Scale = { rootMidi: 60, intervals: [0, 2, 4, 5, 7, 9, 11] };
  for (const sc of [minor, major]) for (let m = 36; m < 84; m++) for (const [s] of SHAPES.slice(1)) {
    const l = chordOn(m, s, sc, chordOn(m + 5, s, sc)); ok(new Set(l).size === OFFSETS[s as "triad"].length && l.every((n) => sc.intervals.includes((((n - sc.rootMidi) % 12) + 12) % 12)), `${s} on ${m}: ${l}`);
  }
  ok(degreeOf(57, minor) === 0 && degreeOf(69, minor) === 7 && degreeOf(55, minor) === -1 && chordOn(57, "triad", minor).join() === "57,60,64", "degrees");
  const near = chordOn(62, "triad", minor, [57, 60, 64]); ok(near.map((n) => n % 12).sort().join() === [2, 5, 9].sort().join() && near.join() === "57,62,65", `the shortest way: ${near}`);
  const h = new Hand(); h.shape = "triad"; h.down(57, 1, minor, 0.5); const more = h.down(60, 1, minor, 0.5);
  ok(more.every((n) => n.m !== 60 && n.m !== 64), "a note already held is not struck again"); ok(!h.up(57).includes(60) && h.up(60).includes(60) && h.up(60).length === 0, "a note shared by two chords stays until both are let go");
  ok(delays(4, "block", 0.5).every((d) => d === 0) && Math.abs(delays(4, "roll", 0.5)[2] - 0.25) < 1e-9, "delays");
  const two = new Hand(); two.shape = "triad"; two.split = true; ok(two.down(62, 1, minor, 0.5).length === 1 && two.down(50, 1, minor, 0.5).length === 3, "chords on the left, a melody on the right");
  const right = new Hand(); right.inKey = true; ok(minor.intervals.includes((right.down(58, 1, minor, 0.5)[0].m - 57 + 12) % 12), "a wrong note goes to the key");
  ok(right.clear().length === 1 && right.clear().length === 0, "all let go");
  ok(new Set(PROGRESSIONS.map((p) => p.degrees.join())).size === PROGRESSIONS.length && PROGRESSIONS.every((p) => p.degrees.length === 4 && p.degrees.every((d) => d >= 0 && d < 7)), "the suites");
}
