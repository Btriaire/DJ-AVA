// The notes the 33 synthesizers play by themselves: their 16 steps, and what they read in the stems of the song.
// Pure: the live clock, the exports and scripts/check-vst.ts all use the same functions.
import { cleanNotes, monoBass } from "./audio/jamReplay";
import { voiceNotes } from "./audio/jamVoiceNotes";
import type { ArpRate, ChordVoicing, StepPresetCell, VstParams } from "./vstPresets";

// at and d in seconds, or in steps where it is said; c: how the pitch moves around m, one value every s seconds
export interface Play { at: number; m: number; v: number; d: number; a?: number; l?: number; c?: number[]; s?: number; q?: number } // q: how sure the reading is of this note, v being how loud it is
export interface Scale { rootMidi: number; intervals: readonly number[] }
export type StemRole = "drums" | "bass" | "melody" | "synths" | "guitar" | "piano" | "vocals" | "chords"; // melody: synths, guitar and piano together
type Note = [number, number, number, number]; // start, end, midi, how sure; from rev 11 of the reading a fifth: how loud
export const loudOf = (n: Note): Pick<Play, "v" | "q"> => { const q = 0.4 + 0.6 * Math.min(1, n[3]), f = (n as readonly number[])[4]; return f === undefined ? { v: q } : { v: 0.2 + 0.8 * Math.min(1, f), q }; };
export interface SongNotes { bass?: Note[]; other?: Note[]; drums?: number[][] } // drums: time, strength, 0 kick 1 snare 2 hat

export const RATE_BEATS: Record<ArpRate, number> = { "1/4": 1, "1/8": 0.5, "1/16": 0.25, "3/16": 0.75 };
const CHORD: Record<ChordVoicing, number[]> = { triad: [0, 2, 4], seventh: [0, 2, 4, 6], ninth: [0, 2, 4, 6, 8], power: [0, 4, 7], octave: [0, 7] };
const mod = (x: number, n: number) => ((x % n) + n) % n;
export const degree = (sc: Scale, d: number) => sc.rootMidi + sc.intervals[mod(d, sc.intervals.length)] + 12 * Math.floor(d / sc.intervals.length);
export const swingOf = (i: number, swing: number) => (mod(i, 2) ? swing * 0.48 : 0); // in steps

// the steps of u seconds that start in [from, to[, counted from the first beat of the song
export function gridSteps(first: number, u: number, from: number, to: number): number[] { const out: number[] = []; for (let i = Math.ceil((from - first) / u - 1e-7); first + i * u < to - 1e-9; i++) out.push(i); return out; }

// what step i of the sequencer plays; lengths in steps. shift: the degree of the chord the song is on.
export function stepNotes(steps: readonly StepPresetCell[], i: number, p: VstParams, sc: Scale, shift = 0, rnd: () => number = Math.random): Omit<Play, "at">[] {
  const k = mod(i, 16), cell = steps[k]; if (!cell?.active) return [];
  const next = steps[(k + 1) % 16], up = shift > 3 ? shift - 7 : shift, d0 = cell.degree + up + cell.oct * 7, v = cell.accent ? 0.96 : 0.68, a = cell.accent ? 1 : 0, l = cell.slide ? 1 : 0;
  let gap = 1; while (gap < 16 && !steps[(k + gap) % 16].active) gap++;
  const d = p.attack > 0.12 ? gap * 0.98 : next.active && next.slide ? 1.05 : 0.78; // a slow sound is held until the next step, a slide takes over a note still held
  if (p.arpMode === "chord") return CHORD[p.chordVoicing].map((x, j) => ({ m: degree(sc, d0 + x), v: v * (j ? 0.78 : 0.88), d, a, l: 0 }));
  const walk = p.arpMode === "up" ? [0, 2, 4, 7][k % 4] : p.arpMode === "down" ? [7, 4, 2, 0][k % 4] : p.arpMode === "updown" ? [0, 2, 4, 7, 4, 2][k % 6] : p.arpMode === "random" ? [0, 2, 4, 7, 9][Math.floor(rnd() * 5)] : 0;
  return [{ m: degree(sc, d0 + walk), v, d, a, l }];
}
// the sixteen steps, several times over, in seconds
export function loopPlays(steps: readonly StepPresetCell[], p: VstParams, sc: Scale, bpm: number, times: number, shiftAt: (step: number) => number = () => 0): { plays: Play[]; sec: number } {
  const u = (60 / bpm) * RATE_BEATS[p.arpRate], plays: Play[] = [];
  for (let i = 0; i < 16 * times; i++) for (const n of stepNotes(steps, i, p, sc, shiftAt(i))) plays.push({ ...n, at: (i + swingOf(i, p.swing)) * u, d: n.d * u });
  return { plays, sec: 16 * times * u };
}

const ALL = [0.05, 0.15, 8] as const; // almost every note counts: eight at once, short and soft ones too
// what one stem plays, from its start to its end, in seconds of the song. Drums: m is 0 for a kick, 1 for a snare, 2 for a hat.
export function stemPart(role: Exclude<StemRole, "chords">, notes: SongNotes | null, voice?: { contour: number[]; step: number } | null, own?: Note[] | null): Play[] { // own: the notes of one instrument alone (lib/audio/stemGraft.ts)
  const plain = (n: Note): Play => ({ at: n[0], d: Math.max(0.08, n[1] - n[0]), m: n[2], ...loudOf(n) });
  if (role === "bass") return monoBass(notes?.bass ?? []).map(plain);
  if (role === "melody") return cleanNotes(notes?.other ?? [], ...ALL).map(plain);
  if (role === "synths" || role === "guitar" || role === "piano") return cleanNotes(own ?? [], ...ALL).map(plain);
  if (role === "drums") return (notes?.drums ?? []).filter((h) => h[1] > 0.12 || h[2] < 2).map((h) => ({ at: h[0], d: 0.14, m: h[2], v: 0.45 + 0.5 * Math.min(1, h[1]) }));
  if (!voice?.contour.length) return [];
  const { contour, step } = voice;
  return voiceNotes(contour, step).map(({ k0, k1, midi }) => { // the slides and the vibrato of the singer stay in the note
    let last = 0; const c: number[] = [];
    for (let k = k0; k < k1; k++) { const x = contour[k] < 0 ? last : contour[k] - midi; last = Math.abs(x) > 2.5 ? last : x; c.push(last); }
    return { at: k0 * step, d: (k1 - k0) * step, m: midi, v: 0.85, c, s: step };
  });
}
// the notes of a sorted part that start in [from, to[
export function between<T extends { at: number }>(part: readonly T[], from: number, to: number): T[] {
  let a = 0, b = part.length; while (a < b) { const m = (a + b) >> 1; if (part[m].at < from) a = m + 1; else b = m; }
  let z = a; while (z < part.length && part[z].at < to) z++;
  return part.slice(a, z);
}
export function snapTo(m: number, sc: Scale): number { // nearest note of the key
  for (let d = 0; d <= 6; d++) for (const x of [m - d, m + d]) if (sc.intervals.includes(mod(x - sc.rootMidi, 12))) return x;
  return m;
}
// a note as a step of the sequencer: the degree of the key it is, and its octave
export const cellOf = (m: number, sc: Scale) => { const d = snapTo(Math.round(m), sc) - sc.rootMidi; return { degree: Math.max(0, sc.intervals.indexOf(mod(d, 12))), oct: Math.floor(d / 12) }; };
// one note of the song becomes a note, a chord of the key built on it, or one note of that chord after the other
export function harmonize(m: number, mode: "note" | "chord" | "arp", sc: Scale, n: number): number[] {
  if (mode === "note") return [m];
  const at = snapTo(m, sc), len = sc.intervals.length, d = sc.intervals.indexOf(mod(at - sc.rootMidi, 12)) + len * Math.floor((at - sc.rootMidi) / 12);
  return mode === "chord" ? [0, 2, 4].map((x) => degree(sc, d + x)) : [degree(sc, d + [0, 2, 4, 7][n % 4])];
}

// a passage of the song written in the sixteen steps. start: the time of step 0 on the beat grid; when nothing plays there, the busiest passage is taken.
export function toSteps(part: readonly Play[], start: number, stepSec: number, sc: Scale): { steps: StepPresetCell[]; moved: boolean } | null {
  if (!part.length) return null;
  const long = 16 * stepSec, half = stepSec / 2, count = new Map<number, number>();
  for (const n of part) { const w = Math.floor((n.at - start + half) / long); count.set(w, (count.get(w) ?? 0) + 1); }
  const w = count.has(0) ? 0 : [...count].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0][0], t0 = start + w * long;
  const here = between(part, t0 - half, t0 + long - half), mid = here.map((n) => n.m).sort((a, b) => a - b)[here.length >> 1], oct = 12 * Math.round((sc.rootMidi + 6 - mid) / 12); // brought to the octave of the sequencer
  const steps = Array.from({ length: 16 }, (): StepPresetCell => ({ active: false, degree: 0, accent: false, slide: false, oct: 0 })), who: (Play | null)[] = steps.map(() => null);
  for (const n of here) { const k = Math.min(15, Math.max(0, Math.round((n.at - t0) / stepSec))); if (!who[k] || n.v > who[k]!.v) who[k] = n; }
  const loud = here.reduce((s, n) => s + n.v, 0) / here.length;
  who.forEach((n, k) => {
    if (!n) return;
    const before = who[mod(k - 1, 16)];
    steps[k] = { active: true, ...cellOf(n.m + oct, sc), accent: n.v > loud + 0.06, slide: !!before && k > 0 && before.at + before.d > n.at + 0.02 && before.m !== n.m };
  });
  return { steps, moved: w !== 0 };
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`vstSeq: ${m}`); };
  const sc: Scale = { rootMidi: 57, intervals: [0, 2, 3, 5, 7, 8, 10] }, cell = (o: Partial<StepPresetCell> = {}): StepPresetCell => ({ active: false, degree: 0, accent: false, slide: false, oct: 0, ...o });
  const p = { attack: 0.002, arpMode: "off", arpRate: "1/16", swing: 0.5, chordVoicing: "triad" } as VstParams;
  ok(gridSteps(0.31, 0.125, 0.3, 0.56).join() === "0,1" && gridSteps(0.31, 0.125, 0.56, 0.7).join() === "2,3", "two windows in a row give each step once");
  ok(degree(sc, 7) === 69 && degree(sc, -1) === 55, "degrees run over the octaves");
  const steps = Array.from({ length: 16 }, () => cell()); steps[0] = cell({ active: true }); steps[1] = cell({ active: true, degree: 2, slide: true }); steps[8] = cell({ active: true, oct: 1, accent: true });
  const loop = loopPlays(steps, p, sc, 120, 2);
  ok(loop.sec === 4 && loop.plays.length === 6, "two bars at 120");
  ok(loop.plays[0].d > 0.125 && loop.plays[1].l === 1 && Math.abs(loop.plays[1].at - 0.155) < 1e-9, "a slide takes over a held note, and swing delays the odd steps");
  ok(loop.plays[2].m === 69 && loop.plays[3].at === 2, "octave, and the second bar on its beat");
  ok(stepNotes(steps, 8, { ...p, attack: 0.9 }, sc)[0].d > 7.8, "a pad is held until the next step");
  ok(stepNotes(steps, 0, { ...p, arpMode: "chord" }, sc).map((n) => n.m).join() === "57,60,64", "a minor chord");
  ok(stepNotes(steps, 0, p, sc, 5)[0].m === 53 && stepNotes(steps, 0, p, sc, 3)[0].m === 62, "the pattern follows the chord by the short way");
  // written from a song at 120 whose grid starts at 0.31 s: the steps fall in the right boxes, even when played a little early
  const part = [0, 3, 6, 10].map((k, i) => ({ at: 0.31 + 8 + k * 0.125 - 0.02, d: i === 1 ? 0.45 : 0.1, m: 33 + [0, 3, 7, 12][i], v: i ? 0.6 : 0.95 }));
  const got = toSteps(part, 0.31 + 8, 0.125, sc)!;
  ok(got.steps.map((s, k) => (s.active ? k : -1)).filter((k) => k >= 0).join() === "0,3,6,10" && !got.moved, "on the grid");
  ok(got.steps[3].degree === 2 && got.steps[6].degree === 4 && got.steps[10].oct === 1 && got.steps[0].accent, "the notes themselves");
  ok(toSteps(part, 0.31, 0.125, sc)!.moved && toSteps([], 0, 0.125, sc) === null, "an empty passage gives the busiest one");
  ok(harmonize(60, "chord", sc, 0).join() === "60,64,67" && harmonize(57, "arp", sc, 1)[0] === 60 && harmonize(61, "note", sc, 0)[0] === 61, "harmony");
  ok(cellOf(69, sc).oct === 1 && cellOf(55, sc).degree === 6 && cellOf(55, sc).oct === -1 && cellOf(61, sc).degree === 2, "a key pressed becomes a step");
  ok(between([{ at: 1 }, { at: 2 }, { at: 3 }], 2, 3).length === 1, "window");
  const sung = stemPart("vocals", null, { contour: [-1, 60, 60.3, 60.1, 59.9, 60, -1, -1, -1, 64, 64, 64.5, 64, -1], step: 0.064 });
  ok(sung.length === 2 && sung[0].m === 60 && Math.abs(sung[0].c![1] - 0.3) < 1e-9 && sung[1].m === 64, "a sung note keeps its movement");
}
