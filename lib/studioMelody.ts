// A melody, an arpeggio or a bass in the key and at the tempo of the song, on a plucked string or a bell: no model, written at once.
// Ported from Lithophone (https://github.com/eyalamirmusic/Lithophone), MIT, Copyright (c) Eyal Amir: makeMelody, the harmony, PluckVoice and BellVoice.
import type { Stereo } from "@/lib/studioSong";

export type Play = "melody" | "arp" | "bass" | "chords";
export type Voice = "pluck" | "bell" | "pad" | "lead";
export interface Note { at: number; hz: number; seconds: number; velocity: number; pan: number }

const DEGREES = [0, 2, 4, 7, 9]; // major pentatonic
const CHORDS = [{ bass: 0, pad: [5, 8, 11, 12] }, { bass: -3, pad: [7, 9, 10, 13] }, { bass: -7, pad: [5, 9, 10, 13] }, { bass: -5, pad: [6, 8, 10, 11] }];
const PROGRESSIONS = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2], [1, 2, 0, 3]];

export function random(seed: number): () => number { // mulberry32
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// small steps are likelier than leaps, at most one repeat, home at the end
export function makeMelody(rnd: () => number, stones: number, length: number): number[] {
  const out: number[] = [], used = new Set<number>();
  let repeated = false;
  for (let pos = 0; pos <= length - 2; pos++) {
    const prev = pos ? out[pos - 1] : -1, mustNew = stones - 1 - used.size >= length - 1 - pos;
    if (pos && !repeated && !mustNew && prev !== 0 && rnd() < 0.12) { repeated = true; out.push(prev); continue; }
    const w = Array.from({ length: stones }, (_, s) => (s === prev || (s === 0 && (!pos || mustNew || pos === length - 2)) || (mustNew && used.has(s)) ? 0 : pos ? stones - Math.abs(s - prev) : 1));
    let roll = rnd() * w.reduce((a, b) => a + b, 0), s = 0;
    while (s < stones - 1 && (roll >= w[s] || !w[s])) roll -= w[s++];
    if (s) used.add(s);
    out.push(s);
  }
  return [...out, 0];
}

// the frequency of the lowest tonic; a minor key plays the scale of its relative major, the same notes
export function rootOf(key: string | null | undefined): { // a song made without a key has none
  hz: number; minor: boolean } {
  const m = /^([A-G])([#♯b♭]?)\s*(m\b|minor|major)?/i.exec((key ?? "").trim()), minor = /^m(inor)?$/i.test(m?.[3] ?? "");
  const pc = m ? [9, 11, 0, 2, 4, 5, 7]["ABCDEFG".indexOf(m[1].toUpperCase())] + (/[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0) + (minor ? 3 : 0) : 2;
  return { hz: 440 * 2 ** ((36 + ((pc + 12) % 12) - 69) / 12), minor };
}

export function notesOf(play: Play, key: string, bpm: number, seconds: number, seed: number): Note[] {
  const rnd = random(seed), { hz, minor } = rootOf(key), beat = 60 / (bpm > 0 ? bpm : 120), bars = Math.ceil(seconds / (4 * beat)), out: Note[] = [];
  const prog = minor ? PROGRESSIONS[3] : PROGRESSIONS[Math.floor(rnd() * 3)], tone = (d: number) => hz * 2 ** (Math.floor(d / 5) + DEGREES[d % 5] / 12);
  const phrases = [makeMelody(rnd, 7, 8), makeMelody(rnd, 7, 8)], steps = [0, 1.5, 2, 3, 4, 5.5, 6, 7]; // two bars; home falls on the last beat
  const add = (at: number, f: number, len: number, velocity: number, pan: number) => { if (at * beat < seconds - 0.05) out.push({ at: at * beat, hz: f, seconds: len, velocity, pan }); };
  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[prog[bar % 4]];
    if (play === "bass") for (const b of [0, 1.5, 2.5, 3.5]) add(bar * 4 + b, hz * 2 ** (chord.bass / 12), 0.8, b ? 0.75 : 1, 0);
    else if (play === "chords") {
      chord.pad.forEach((deg, idx) => add(bar * 4, tone(deg + 5), 3.9 * beat, idx === 0 ? 0.85 : 0.65, (idx - 1.5) * 0.28));
    }
    else if (play === "arp") for (let i = 0; i < 8; i++) add(bar * 4 + i / 2, tone(chord.pad[[0, 1, 2, 3, 2, 1, 3, 2][i]] + 5), 1.6, i % 4 ? 0.7 : 1, i % 2 ? 0.45 : -0.45);
    else if (bar % 2 === 0) phrases[Math.floor(bar / 2) % 4 === 3 ? 1 : 0].forEach((s, i) => add(bar * 4 + steps[i], tone(10 + s), 2.6, i % 4 ? 0.8 : 1, (s - 3) / 8));
  }
  return out;
}

export function pluck(n: Note, rate: number, rnd: () => number): Float32Array { // Karplus-Strong: a shaped noise burst in a tuned, damped loop
  const bright = 0.55, period = rate / Math.max(n.hz, 30), damping = 0.5 + (0.12 - 0.5) * bright, length = Math.max(2, Math.floor(period - damping - 0.2)), fraction = period - damping - length;
  const allpass = (1 - fraction) / (1 + fraction), feedback = 0.001 ** (period / (rate * n.seconds)), share = 1 - Math.exp((-2 * Math.PI * (900 + 5600 * bright * n.velocity)) / rate), loop = new Float32Array(length);
  let a = 0, b = 0;
  for (let i = 0; i < length; i++) { a += (rnd() * 2 - 1 - a) * share; b += (a - b) * share; loop[i] = b; }
  const pick = Math.max(1, Math.floor(length * (0.14 + 0.1 * rnd())));
  for (let i = length - 1; i >= pick; i--) loop[i] -= 0.85 * loop[i - pick];
  const mean = loop.reduce((x, y) => x + y, 0) / length;
  let power = 0;
  for (let i = 0; i < length; i++) { loop[i] -= mean; power += loop[i] * loop[i]; }
  const scale = (0.35 * n.velocity) / (Math.sqrt(power / length) + 1e-9), out = new Float32Array(Math.floor(n.seconds * 1.1 * rate));
  for (let i = 0; i < length; i++) loop[i] *= scale;
  for (let i = 0, k = 0, last = 0, x1 = 0, y1 = 0; i < out.length; i++) {
    const v = loop[k], d = v + (last - v) * damping;
    last = v; y1 = allpass * (d - y1) + x1; x1 = d; loop[k] = y1 * feedback;
    if (++k === length) k = 0;
    out[i] = v;
  }
  return out;
}

export function bell(n: Note, rate: number): Float32Array { // three decaying partials
  const out = new Float32Array(Math.floor(n.seconds * 1.1 * rate));
  [[1, 1, 1], [2.756, 0.42, 0.17], [5.404, 0.16, 0.12]].forEach(([ratio, decay, level]) => {
    const turn = (n.hz * ratio) / rate, fall = 0.001 ** (1 / (n.seconds * decay * rate));
    if (turn >= 0.45) return;
    for (let i = 0, g = level * n.velocity; i < out.length; i++, g *= fall) out[i] += g * Math.sin(2 * Math.PI * turn * i);
  });
  return out;
}

export function pad(n: Note, rate: number): Float32Array { // warm detuned synth pad with soft attack/release
  const len = Math.floor(n.seconds * 1.15 * rate), out = new Float32Array(len);
  const atk = Math.max(1, Math.floor(Math.min(0.28, n.seconds * 0.35) * rate));
  const rel = Math.max(1, Math.floor(Math.min(0.45, n.seconds * 0.4) * rate));
  const w1 = (2 * Math.PI * n.hz * 0.996) / rate, w2 = (2 * Math.PI * n.hz * 1.004) / rate, w3 = (2 * Math.PI * n.hz * 2) / rate;
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / atk, (len - i) / rel);
    const sig = 0.48 * Math.sin(w1 * i) + 0.48 * Math.sin(w2 * i) + 0.14 * Math.sin(w3 * i);
    out[i] = sig * env * 0.45 * n.velocity;
  }
  return out;
}

export function lead(n: Note, rate: number): Float32Array { // soft filtered sawtooth lead with subtle vibrato
  const len = Math.floor(n.seconds * 1.05 * rate), out = new Float32Array(len);
  const atk = Math.max(1, Math.floor(0.015 * rate)), rel = Math.max(1, Math.floor(0.12 * rate));
  const lp = 1 - Math.exp((-2 * Math.PI * Math.min(3400, n.hz * 6)) / rate);
  let phase = 0, y = 0;
  for (let i = 0; i < len; i++) {
    const vib = 1 + 0.0035 * Math.sin((2 * Math.PI * 5.2 * i) / rate);
    phase = (phase + (n.hz * vib) / rate) % 1;
    const saw = 2 * phase - 1;
    y += (saw - y) * lp;
    const env = Math.min(1, i / atk, (len - i) / rel);
    out[i] = y * env * 0.42 * n.velocity;
  }
  return out;
}

export function writeMelody(play: Play, voice: Voice, key: string, bpm: number, seconds: number, seed: number, rate: number, octave = 0): Stereo {
  const rnd = random(seed + 1), n = Math.round(seconds * rate), out: Stereo = [new Float32Array(n), new Float32Array(n)], edge = Math.round(rate * 0.003), fade = Math.round(rate * 0.1);
  const mult = 2 ** Math.max(-2, Math.min(2, octave));
  for (const rawNote of notesOf(play, key, bpm, seconds, seed)) {
    const note: Note = mult === 1 ? rawNote : { ...rawNote, hz: rawNote.hz * mult };
    const v = voice === "pluck" ? pluck(note, rate, rnd) : voice === "bell" ? bell(note, rate) : voice === "pad" ? pad(note, rate) : lead(note, rate);
    const at = Math.round(note.at * rate), angle = ((note.pan + 1) * Math.PI) / 4, l = Math.cos(angle), r = Math.sin(angle);
    for (let i = 0; i < v.length && at + i < n; i++) { const s = v[i] * Math.min(1, i / edge, (v.length - i) / fade, (n - at - i) / fade); out[0][at + i] += s * l; out[1][at + i] += s * r; }
  }
  let top = 1e-6;
  for (const c of out) for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(c[i]));
  for (const c of out) for (let i = 0; i < n; i++) c[i] *= 0.6 / top;
  return out;
}

export function selfTest(): void {
  const ok = (v: boolean, what: string) => { if (!v) throw new Error(`studioMelody ${what}`); };
  for (let seed = 0; seed < 200; seed++) {
    const m = makeMelody(random(seed), 7, 8);
    ok(m.length === 8 && m[7] === 0 && m[0] !== 0 && m[6] !== 0 && m.every((s) => s >= 0 && s < 7), "melody");
    ok(m.filter((s, i) => i > 0 && s === m[i - 1]).length <= 1, "one repeat at most");
  }
  ok(rootOf(null).hz === rootOf("D").hz, "no key");
  ok(Math.abs(rootOf("A minor").hz - rootOf("C major").hz) < 1e-6 && Math.abs(rootOf("A major").hz - 110) < 0.01 && rootOf("Bb").hz === rootOf("A#").hz, "keys");
  const inKey = notesOf("arp", "A minor", 120, 16, 3).every(({ hz }) => [0, 2, 4, 7, 9].includes(((Math.round(12 * Math.log2(hz / 440)) + 9) % 12 + 12) % 12));
  ok(inKey && notesOf("bass", "C", 120, 8, 1).length === 16, "notes of the key");
  for (const v of ["pluck", "bell"] as const) { // the string sounds the note asked, within 6 cents
    const n: Note = { at: 0, hz: 220, seconds: 2, velocity: 1, pan: 0 }, x = v === "pluck" ? pluck(n, 48000, random(4)) : bell(n, 48000);
    const like = (lag: number) => { let s = 0; for (let i = 4800; i < 24000; i++) s += x[i] * x[i + lag]; return s; };
    let best = 0, top = -Infinity;
    for (let lag = 2150; lag < 2215; lag++) { const s = like(lag); if (s > top) { top = s; best = lag; } } // ten periods
    ok(Math.abs(1200 * Math.log2((best / 10) / (48000 / 220))) < 6, `${v} tuned: ${best}`);
  }
  const w = writeMelody("melody", "pluck", "A minor", 124, 4, 7, 8000);
  ok(w[0].length === 32000 && Math.abs(Math.max(...w[0].map(Math.abs), ...w[1].map(Math.abs)) - 0.6) < 0.01, "level");
  const wPad = writeMelody("chords", "pad", "A minor", 124, 4, 7, 8000, 0);
  const wLead = writeMelody("melody", "lead", "A minor", 124, 4, 7, 8000, 1);
  ok(wPad[0].length === 32000 && wLead[0].length === 32000 && Number.isFinite(wPad[0][500]) && Number.isFinite(wLead[0][500]), "pad & lead");
}
