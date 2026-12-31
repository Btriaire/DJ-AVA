// The four markers of a song, kept from one day to the next, and markers placed by listening to the song.
const KEY = "djsynth.cues.v1";
const MAX = 400; // songs remembered, the oldest forgotten first
export type Cues = (number | null)[];
const EMPTY = (): Cues => [null, null, null, null];
export const CUE_LABELS = ["Entrée", "Drop", "Pause", "Sortie"] as const;

const readAll = (): [string, Cues][] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? (v as [string, Cues][]) : []; } catch { return []; }
};
export function loadCues(name: string): Cues {
  if (typeof localStorage === "undefined" || !name) return EMPTY();
  const c = readAll().find((e) => Array.isArray(e) && e[0] === name)?.[1];
  return EMPTY().map((_, i) => (typeof c?.[i] === "number" ? c[i] : null));
}
// a deck that plays this song learns at once that its markers changed elsewhere
const readers = new Set<(name: string, cues: Cues) => void>();
export function onCues(cb: (name: string, cues: Cues) => void, signal: AbortSignal): void { readers.add(cb); signal.addEventListener("abort", () => readers.delete(cb)); }
// the nearest start of a bar (step 4) or beat (step 1), or that many of them further
export function onGrid(t: number, grid: { bpm: number; offset: number }, step: 1 | 4 = 4, move = 0): number {
  const u = (step * 60) / grid.bpm, v = grid.offset + (Math.round((t - grid.offset) / u) + move) * u;
  return Math.max(0, v < 0 ? v + Math.ceil(-v / u) * u : v);
}
export function saveCues(name: string, cues: Cues): void {
  if (typeof localStorage === "undefined" || !name) return;
  readers.forEach((r) => r(name, [...cues]));
  const rest = readAll().filter((e) => Array.isArray(e) && e[0] !== name);
  if (cues.some((c) => c !== null)) rest.push([name, [...cues]]);
  try { localStorage.setItem(KEY, JSON.stringify(rest.slice(-MAX))); } catch { /* storage full: the markers stay on the deck */ }
}

// the four bars, from the level of the song and of its bass in each bar (-1: nothing found)
function cuesOfBars(full: ArrayLike<number>, bass: ArrayLike<number>): number[] {
  const n = full.length;
  const top = (a: ArrayLike<number>) => Array.from(a).sort((x, y) => x - y)[Math.floor(n * 0.9)] || 1;
  const loud = top(full), deep = top(bass);
  const mean = (from: number, to: number) => { const a = Math.max(0, from), z = Math.min(n, to); let s = 0; for (let i = a; i < z; i++) s += bass[i]; return z > a ? s / (z - a) / deep : 0; };
  const start = Math.max(0, Array.from(full).findIndex((x) => x > loud * 0.1));
  const steepest = (from: number, to: number, sign: 1 | -1) => {
    const d = (i: number) => sign * (mean(i, i + 4) - mean(i - 4, i));
    let most = 0.25; // a quarter of the bass must come or go
    for (let i = from; i < to; i++) most = Math.max(most, d(i));
    for (let i = from; i < to; i++) if (d(i) >= most * 0.8 && d(i) > 0.25 && !(i + 1 < to && d(i + 1) > d(i))) return i; // the first great moment, not the greatest: a song that comes back louder still drops the first time
    return -1;
  };
  const drop = steepest(start + 4, Math.floor(n * 0.75), 1);
  const pause = steepest(Math.max(start, drop) + 8, Math.floor(n * 0.85), -1);
  let end = steepest(Math.floor(n * 0.75), n - 2, -1);
  if (end < 0) end = Math.max(start + 1, n - 16); // no fall of the bass: sixteen bars before the end
  return [start, drop, pause, end];
}

// The same markers without opening the audio: from the levels per bar kept by the deep reading of the stems (dB under each stem's loud level).
export function cuesFromStrips(p: { bpm: number; offset: number; strips: Record<string, number[]> }): Cues {
  const all = Object.values(p.strips).filter((s) => s.length), n = Math.min(...all.map((s) => s.length));
  if (!(p.bpm > 0) || !all.length || n < 24 || !p.strips.bass?.length) return EMPTY();
  const amp = (db: number) => (db <= -59 ? 0 : 10 ** (db / 20));
  const full = Array.from({ length: n }, (_, b) => Math.hypot(...all.map((s) => amp(s[b]))));
  return cuesOfBars(full, p.strips.bass.slice(0, n).map(amp)).map((b) => (b < 0 ? null : p.offset + (b * 240) / p.bpm));
}

// the songs that have at least one marker
export function cuedNames(): Set<string> {
  return typeof localStorage === "undefined" ? new Set() : new Set(readAll().filter((e) => Array.isArray(e) && Array.isArray(e[1]) && e[1].some((c) => typeof c === "number")).map((e) => e[0]));
}

// Markers placed in the Préparation used to stay there, no deck read them: each goes to its place on the decks, if that place is free.
const OLD_LABEL: Record<string, number> = { Intro: 0, Drop: 1, Break: 2, Outro: 3 };
export function adoptMarks<T extends { timeSec: number; label: string }>(marks: readonly T[], cues: Cues): { cues: Cues; rest: T[] } {
  const next = [...cues];
  const rest = marks.filter((m) => { const i = OLD_LABEL[m.label]; if (i === undefined || next[i] !== null) return true; next[i] = m.timeSec; return false; });
  return { cues: next, rest };
}

// Where the music comes in, where the bass lands, where it leaves, where the end begins. Measured bar by bar on the bass.
export function findCues(pcm: Float32Array, rate: number, bpm: number): Cues {
  const bar = 240 / (bpm > 40 ? bpm : 120);
  const size = Math.floor(bar * rate);
  const n = Math.floor(pcm.length / size);
  if (n < 24) return EMPTY();
  const k = 1 - Math.exp((-2 * Math.PI * 150) / (rate / 8)); // the signal is read one sample out of eight
  const full = new Float32Array(n), bass = new Float32Array(n);
  let low = 0;
  for (let b = 0; b < n; b++) {
    let f = 0, l = 0;
    for (let i = b * size; i < (b + 1) * size; i += 8) { const x = pcm[i]; low += k * (x - low); f += x * x; l += low * low; }
    full[b] = Math.sqrt(f); bass[b] = Math.sqrt(l);
  }
  return cuesOfBars(full, bass).map((b) => (b < 0 ? null : (b * size) / rate));
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`deckCues: ${what}`); };
  const rate = 8000, bar = 2; // 120 BPM
  const pcm = new Float32Array(rate * bar * 80);
  for (let i = 0; i < pcm.length; i++) { // 2 silent bars, hats, bass at 16, gone 40-48, back, gone for good at 68
    const b = i / rate / bar;
    if (b >= 2) pcm[i] += 0.1 * Math.sin(i * 1.9);
    if ((b >= 16 && b < 40) || (b >= 48 && b < 68)) pcm[i] += 0.6 * Math.sin((2 * Math.PI * 60 * i) / rate);
  }
  const c = findCues(pcm, rate, 120);
  const near = (x: number | null, bars: number) => x !== null && Math.abs(x - bars * bar) <= bar * 1.01;
  must(near(c[0], 2) && near(c[1], 16) && near(c[2], 40) && near(c[3], 68), `markers ${c.map((x) => (x === null ? "-" : x / bar)).join(" ")}`);
  must(findCues(new Float32Array(rate * 10), rate, 120).every((x) => x === null), "too short: nothing");
  const at = (from: number, to: number, v = -6) => Array.from({ length: 80 }, (_, b) => (b >= from && b < to ? v : -60));
  const bassDb = at(16, 68).map((v, b) => (b >= 40 && b < 48 ? -60 : v));
  const d = cuesFromStrips({ bpm: 120, offset: 0.5, strips: { drums: at(2, 72), bass: bassDb } });
  const by = (x: number | null, bars: number) => x !== null && Math.abs(x - 0.5 - bars * bar) <= bar * 1.01;
  must(by(d[0], 2) && by(d[1], 16) && by(d[2], 40) && by(d[3], 68), `from the strips ${d.join(" ")}`);
  const louder = cuesFromStrips({ bpm: 120, offset: 0, strips: { drums: at(2, 72), bass: bassDb.map((v, b) => (b >= 48 && v > -60 ? -5 : v)) } });
  must(louder[1] === 32 && louder[2] === 80, `the first drop, even when the second is a little louder: ${louder.join(" ")}`);
  const g = { bpm: 120, offset: 0.5 };
  must(onGrid(9.4, g) === 8.5 && onGrid(9.4, g, 1) === 9.5 && onGrid(8.5, g, 4, -1) === 6.5 && onGrid(0.1, g, 4, -1) === 0.5, "the grid");
  must(cuesFromStrips({ bpm: 0, offset: 0, strips: {} }).every((x) => x === null), "no reading: nothing");
  const m = adoptMarks([{ timeSec: 3, label: "Intro" }, { timeSec: 9, label: "Drop" }, { timeSec: 20, label: "Vocal" }, { timeSec: 30, label: "Drop" }], [null, 50, null, null]);
  must(m.cues.join() === "3,50,," && m.rest.map((r) => r.timeSec).join() === "9,20,30", `adopted ${m.cues.join()} / ${m.rest.length}`);
}
