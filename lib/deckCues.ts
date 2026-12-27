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
export function saveCues(name: string, cues: Cues): void {
  if (typeof localStorage === "undefined" || !name) return;
  const rest = readAll().filter((e) => Array.isArray(e) && e[0] !== name);
  if (cues.some((c) => c !== null)) rest.push([name, [...cues]]);
  try { localStorage.setItem(KEY, JSON.stringify(rest.slice(-MAX))); } catch { /* storage full: the markers stay on the deck */ }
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
  const top = (a: Float32Array) => [...a].sort((x, y) => x - y)[Math.floor(n * 0.9)] || 1;
  const loud = top(full), deep = top(bass);
  const mean = (from: number, to: number) => { const a = Math.max(0, from), z = Math.min(n, to); let s = 0; for (let i = a; i < z; i++) s += bass[i]; return z > a ? s / (z - a) / deep : 0; };
  const start = Math.max(0, full.findIndex((x) => x > loud * 0.1));
  const steepest = (from: number, to: number, sign: 1 | -1) => {
    let best = -1, most = 0.25; // a quarter of the bass must come or go
    for (let i = from; i < to; i++) { const d = sign * (mean(i, i + 4) - mean(i - 4, i)); if (d > most * (best < 0 ? 1 : 1.05)) { most = d; best = i; } } // of two equal moments, the first
    return best;
  };
  const drop = steepest(start + 4, Math.floor(n * 0.75), 1);
  const pause = steepest(Math.max(start, drop) + 8, Math.floor(n * 0.85), -1);
  let end = steepest(Math.floor(n * 0.75), n - 2, -1);
  if (end < 0) end = Math.max(start + 1, n - 16); // no fall of the bass: sixteen bars before the end
  return [start, drop, pause, end].map((b) => (b < 0 ? null : (b * size) / rate));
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
}
