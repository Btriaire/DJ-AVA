// Putting a machine in the place of a stem for good: which notes belong to which stem, how loud the original was, and the new stem laid in the deck.
import type { Deck } from "./Deck";
import { fillNotes } from "./noteFill";
import { wavOf } from "../studioClient";

export type Note = [number, number, number, number]; // start, end, midi, strength

// ---------- one list of notes for the synthesizers, the guitar and the piano: each note goes to the stem that sings it the loudest ----------
export interface Pcm { l: Float32Array; rate: number }
const STEP = 4; // one sample in four: a note of the staff stays well under 5 kHz
function tone(p: Pcm, at: number, d: number, m: number): number { // how much of this pitch, and of its octave, is there
  const from = Math.max(0, Math.round((at + 0.02) * p.rate)), n = Math.min(Math.round(Math.min(0.3, Math.max(0.08, d)) * p.rate), p.l.length - from); if (n < 400) return 0; let e = 0;
  for (const h of [1, 2]) { const w = (2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * h * STEP) / p.rate; if (w > 2.6) break; const c = 2 * Math.cos(w); let a = 0, b = 0; for (let i = 0; i < n; i += STEP) { const x = p.l[from + i] + c * a - b; b = a; a = x; } e += a * a + b * b - c * a * b; }
  return e;
}
export function splitNotes(notes: readonly Note[], stems: readonly (Pcm | null)[]): Note[][] {
  const out: Note[][] = stems.map(() => []);
  for (const n of notes) { let best = 0, top = -1; stems.forEach((s, i) => { const e = s ? tone(s, n[0], n[1] - n[0], n[2]) : -1; if (e > top) { top = e; best = i; } }); out[best].push(n); }
  return out;
}
export const TUNED = ["other", "guitar", "piano"];
const shared = new WeakMap<object, { of: unknown[]; parts: Note[][] }>();
export function notesOf(d: Deck, stem: string): Note[] | null { // null: the song has no such stem, or its notes are not read
  const all = d.stemNotes?.other, i = TUNED.indexOf(stem); if (!all || i < 0 || !d.stemReady) return null;
  const buffers = TUNED.map((n) => { const k = d.stemIndex(n); return k < 0 ? null : d.getStemBuffer(k); }); if (!buffers[i]) return null;
  const had = shared.get(all); if (had && had.of.every((b, k) => b === buffers[k])) return had.parts[i];
  if (had && buffers.some((b, k) => b && d.engraved.has(d.stemIndex(TUNED[k])))) return had.parts[i]; // the notes are those of the record, not of the machine that replaced it
  const parts = splitNotes(all, buffers.map((b) => b && { l: b.getChannelData(0), rate: b.sampleRate })); shared.set(all, { of: buffers, parts }); return parts[i];
}

// the same list with the notes the reading missed, taken from the sound of the stem. Measured on seven songs: a bass silent 2 to 44 % of the time falls to 1 to 8 %
const whole = new WeakMap<object, Note[]>();
export function filled(d: Deck, stem: string, notes: Note[] | null | undefined): Note[] | null {
  if (!notes) return null; const had = whole.get(notes), k = d.stemIndex(stem), b = k < 0 || !d.stemReady || d.engraved.has(k) ? null : d.getStemBuffer(k); if (had || !b || !notes.length) return had ?? notes;
  const all = fillNotes(notes, { l: b.getChannelData(0), rate: b.sampleRate }, stem === "bass" ? { lo: 26, hi: 60, mono: true, tuning: d.stemNotes?.tuning } : { lo: 45, hi: 88, mono: false, tuning: d.stemNotes?.tuning }); whole.set(notes, all); return all;
}

// ---------- as loud as the original ----------
export function rmsOf(chans: readonly Float32Array[], a = 0, z = chans[0]?.length ?? 0): number { let s = 0, n = 0; for (const c of chans) for (let i = Math.max(0, a); i < Math.min(z, c.length); i += 3) { s += c[i] * c[i]; n++; } return Math.sqrt(s / Math.max(1, n)); }
export const matched = (original: number, machine: number): number => (original < 0.002 || machine < 0.0005 ? 1 : Math.max(0.2, Math.min(4, original / machine))); // nothing to compare with: as it is

// ---------- laid in the deck ----------
export interface Dip { at: number; depth: number; sec: number }
// the original, lowered or dipped at each hit replaced, and the machine over it: one new stem, as long as the old one
export async function graft(d: Deck, idx: readonly number[], part: readonly [Float32Array, Float32Array], keep: number, gain: number, dips: readonly Dip[] = [], rate = 44100): Promise<void> {
  const old = idx.map((i) => d.getStemBuffer(i)); if (!old.length || old.some((b) => !b)) throw new Error("Les stems de ce morceau ne sont pas chargés.");
  const hash = d.stemHash, [b0] = old as AudioBuffer[], c = new OfflineAudioContext(2, b0.length, b0.sampleRate), left = c.createGain(), new1 = c.createBuffer(2, Math.max(1, part[0].length), rate), s = c.createBufferSource(), g = c.createGain();
  left.gain.value = keep; for (const x of dips) { left.gain.setValueAtTime(keep, Math.max(0, x.at - 0.004)); left.gain.linearRampToValueAtTime(keep * (1 - x.depth), Math.max(0.001, x.at)); left.gain.setValueAtTime(keep * (1 - x.depth), x.at + x.sec * 0.6); left.gain.linearRampToValueAtTime(keep, x.at + x.sec); }
  if (keep > 0) for (const b of old) { const o = c.createBufferSource(); o.buffer = b; o.connect(left); o.start(); } left.connect(c.destination);
  new1.copyToChannel(part[0] as Float32Array<ArrayBuffer>, 0); new1.copyToChannel(part[1] as Float32Array<ArrayBuffer>, 1); s.buffer = new1; g.gain.value = gain; s.connect(g).connect(c.destination); s.start();
  const made = await c.startRendering(); if (d.stemHash !== hash || !d.stemReady) throw new Error("Le morceau a changé pendant le calcul."); // never on another song
  d.engrave(idx.map((i, k) => [i, k ? new AudioBuffer({ numberOfChannels: 1, length: b0.length, sampleRate: b0.sampleRate }) : made]));
}
// close hits: a dip ends where the next one starts, so that their curves never cross
export function dipsOf(hits: readonly { at: number; kind: number }[], depth: number): Dip[] { const x = [...hits].sort((a, b) => a.at - b.at).filter((h, i, l) => !i || h.at - l[i - 1].at > 0.012); return x.map((h, i) => ({ at: h.at, depth, sec: Math.min([0.16, 0.2, 0.09][h.kind] ?? 0.1, (x[i + 1]?.at ?? Infinity) - h.at - 0.006) })); }

// the whole song put back together from its stems, as they are now
export async function rebuilt(d: Deck): Promise<Blob> {
  if (!d.stemReady) throw new Error("Ce morceau n'a pas encore de stems : prépare-le dans Préparation.");
  const b0 = d.getStemBuffer(0)!, c = new OfflineAudioContext(2, b0.length, b0.sampleRate), sum = c.createGain(); sum.connect(c.destination);
  d.stemNames.forEach((_, i) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = d.getStemBuffer(i); g.gain.value = d.stemSettledVol(i); s.connect(g).connect(sum); s.start(); });
  const o = await c.startRendering(), l = o.getChannelData(0), r = o.getChannelData(1); let p = 0; for (const x of [l, r]) for (const v of x) p = Math.max(p, Math.abs(v));
  if (p > 0.98) for (const x of [l, r]) for (let i = 0; i < x.length; i++) x[i] *= 0.98 / p; return wavOf([l, r], b0.sampleRate);
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`stemGraft: ${m}`); }, rate = 44100, sing = (list: [number, number][]) => { const l = new Float32Array(rate * 3); for (const [at, m] of list) for (let i = 0; i < rate * 0.4; i++) l[Math.round(at * rate) + i] += 0.3 * Math.sin((2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * i) / rate); return { l, rate }; };
  const notes: Note[] = [[0.1, 0.5, 60, 1], [0.1, 0.5, 64, 1], [1, 1.4, 67, 1], [2, 2.4, 60, 1]], [keys, guitar, piano] = splitNotes(notes, [sing([[0.1, 60]]), sing([[1, 67], [2, 60]]), sing([[0.1, 64]])]);
  ok(keys.length === 1 && keys[0][2] === 60 && guitar.length === 2 && piano[0][2] === 64, "each note goes to the stem that plays it"); ok(splitNotes(notes, [null, sing([]), null])[1].length === 4, "a stem that is missing gets nothing");
  ok(Math.abs(matched(0.1, 0.05) - 2) < 1e-9 && matched(0, 0.1) === 1 && matched(1, 0.01) === 4, "level"); const e = dipsOf([{ at: 1, kind: 0 }, { at: 1.004, kind: 2 }, { at: 1.1, kind: 1 }], 1); ok(e.length === 2 && e[0].at + e[0].sec <= e[1].at - 0.005, "dips never cross");
}
