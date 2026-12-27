// The piano roll of the studio: notes in sixteenths on small synths made here, laid on the real beats of the song.
import { bell, notesOf, pluck, random, rootOf, type Play } from "@/lib/studioMelody";
import type { Stereo } from "@/lib/studioSong";

export const LOW = 24, HIGH = 96; // C1 to C7
export const VOICES = [["lead", "Lead"], ["bass", "Basse"], ["acid", "Acid"], ["pad", "Nappe"], ["organ", "Orgue"], ["keys", "Piano électrique"], ["pluck", "Corde pincée"], ["bell", "Cloche"]] as const;
export type RollVoice = (typeof VOICES)[number][0];
export interface RollNote { at: number; len: number; midi: number; vel: number; on?: boolean } // at, len: whole sixteenths; on: picked. ponytail: no triplets, a finer unit when someone needs them
export interface Roll { notes: RollNote[]; bars: number; voice: RollVoice; tune: number } // tune: hundredths of a semitone away from 440 Hz, as the song may be

const between = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const midiOf = (hz: number) => Math.round(69 + 12 * Math.log2(hz / 440));
export const hzOf = (midi: number, tune = 0) => 440 * 2 ** ((midi - 69 + tune / 100) / 12);

// ---- the scale of the song
export function scaleOf(key: string | null | undefined) {
  const { hz, minor } = rootOf(key), root = midiOf(hz) % 12, has = (m: number) => [0, 2, 4, 5, 7, 9, 11].includes((((m - root) % 12) + 12) % 12);
  const up = (m: number, steps: number) => { let x = m; for (let k = 0; k < steps; ) if (has(++x)) k++; return x; };
  return { home: (root + (minor ? 9 : 0)) % 12, has, fit: (m: number) => (has(m) ? m : m - 1), chord: (m: number) => [m, up(m, 2), up(m, 4)] }; // under a note out of the scale there is always one of the scale
}

// ---- the synths
// saws, their spread in hundredths, a sine at the note; the filter rests at `cut` times the note, opens by `env` and falls back in `decay` seconds; q: 0 round, 1 whistling
const SAWS = {
  lead: { n: 3, spread: 18, sub: 0, cut: 5, env: 9, decay: 0.22, q: 0.2 }, bass: { n: 1, spread: 0, sub: 0.9, cut: 2.5, env: 8, decay: 0.12, q: 0.35 },
  acid: { n: 1, spread: 0, sub: 0, cut: 1.6, env: 20, decay: 0.14, q: 0.9 }, pad: { n: 5, spread: 26, sub: 0, cut: 6, env: 0, decay: 1, q: 0.1 },
};
const ATTACK: Partial<Record<RollVoice, number>> = { pad: 0.25 }, TAIL: Record<RollVoice, number> = { lead: 0.14, bass: 0.05, acid: 0.04, pad: 0.8, organ: 0.06, keys: 0.2, pluck: 0.15, bell: 0.9 }; // seconds

function saws(v: (typeof SAWS)["lead"], hz: number, vel: number, n: number, rate: number, side: number): Float32Array {
  const o = new Float32Array(n), k = 2 - 1.92 * v.q, place = Array.from({ length: v.n }, (_, i) => (i * 0.37 + side * 0.21) % 1), turn = place.map((_, i) => (hz * 2 ** (((v.n > 1 ? (2 * i) / (v.n - 1) - 1 : 0) * v.spread * (side ? -0.8 : 1)) / 1200)) / rate);
  for (let i = 0, a = 0, b = 0, g = 0, h = 0; i < n; i++) {
    if (i % 16 === 0) { g = Math.tan(Math.PI * Math.min(0.45, (hz * (v.cut + v.env * vel * Math.exp(-i / (v.decay * rate)))) / rate)); h = 1 / (1 + g * (g + k)); }
    let x = 0;
    for (let j = 0; j < v.n; j++) { // the jump of each saw is rounded (PolyBLEP): no false notes up high
      const d = turn[j], p = (place[j] = (place[j] + d) % 1);
      x += 2 * p - 1;
      if (p < d) { const t = p / d; x -= t + t - t * t - 1; } else if (p > 1 - d) { const t = (p - 1) / d; x -= t * t + t + t + 1; }
    }
    const v1 = h * (a + g * (x - b)), v2 = b + g * v1;
    a = 2 * v1 - a; b = 2 * v2 - b;
    o[i] = v2 + v.sub * Math.sin((2 * Math.PI * hz * i) / rate);
  }
  return o;
}

export function tone(voice: RollVoice, hz: number, vel: number, hold: number, rate: number): Stereo { // one note, held for `hold` seconds
  const n = Math.ceil((hold + TAIL[voice]) * rate), stop = Math.floor(hold * rate), rise = (ATTACK[voice] ?? 0.003) * rate, natural = { at: 0, hz, seconds: 2.4, velocity: vel, pan: 0 };
  const make = (side: number): Float32Array => {
    if (voice === "lead" || voice === "bass" || voice === "acid" || voice === "pad") return saws(SAWS[voice], hz, vel, n, rate, side);
    const o = new Float32Array(n);
    if (voice === "pluck" || voice === "bell") o.set((voice === "pluck" ? pluck(natural, rate, random(midiOf(hz))) : bell(natural, rate)).subarray(0, n));
    else for (let i = 0; i < n; i++) {
      const t = i / rate, w = 2 * Math.PI * hz * t;
      o[i] = voice === "organ" ? Math.sin(w) + 0.6 * Math.sin(2 * w) + (0.3 + Math.exp(-t / 0.08)) * Math.sin(3 * w) + 0.2 * Math.sin(4 * w)
        : Math.sin(w + 1.5 * vel * Math.exp(-t / 0.5) * Math.sin(w)) * Math.exp(-t / 1.1) + (14 * hz < rate * 0.45 ? 0.2 * vel * Math.exp(-t / 0.05) * Math.sin(14 * w) : 0);
    }
    return o;
  };
  const left = make(0), out: Stereo = [left, voice === "lead" || voice === "pad" ? make(1) : left], each = new Set(out);
  let top = 1e-6;
  for (const c of each) for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(c[i]));
  for (const c of each) for (let i = 0; i < n; i++) c[i] *= ((0.1 + 0.4 * vel) / top) * Math.min(1, i / rise) * (i > stop ? ((n - i) / (n - stop)) ** 2 : 1);
  return out;
}

export function renderRoll(r: Roll, beat: number, rate: number, turning: boolean): Stereo { // one turn; turning: what still sounds at the end comes back at the start
  const step = (beat / 4) * rate, n = Math.round(r.bars * 16 * step), out: Stereo = [new Float32Array(n), new Float32Array(n)], made = new Map<string, Stereo>();
  for (const x of r.notes) {
    const id = `${x.midi} ${x.len} ${x.vel}`, s = made.get(id) ?? tone(r.voice, hzOf(x.midi, r.tune), x.vel, (x.len * beat) / 4, rate);
    made.set(id, s);
    for (let c = 0; c < 2; c++) for (let i = 0, k = Math.round(x.at * step); i < s[c].length; i++, k++) { if (k >= n) { if (!turning) break; k -= n; } out[c][k] += s[c][i]; }
  }
  for (const c of out) for (let i = 0; i < n; i++) c[i] = Math.tanh(c[i]);
  return out;
}

export function layRoll(r: Roll, beat: number, bars: number, rate: number): Stereo { // turn after turn: what rings at the end of one goes on over the next
  const n = Math.round(bars * 4 * beat * rate), out: Stereo = [new Float32Array(n), new Float32Array(n)], one = renderRoll(r, beat, rate, false), next = bars > r.bars ? renderRoll(r, beat, rate, true) : one, edge = Math.min(n, Math.round(0.005 * rate));
  out.forEach((c, k) => {
    for (let at = 0; at < n; at += one[k].length) c.set((at ? next : one)[k].subarray(0, n - at), at);
    for (let i = 0; i < edge; i++) c[n - 1 - i] *= i / edge;
  });
  return out;
}

// ---- where notes come from
// notes [start, end, midi, strength] in seconds, put on the grid from `from` on; mono: one at a time, the longest wins
export function toRoll(list: readonly (readonly number[])[], from: number, beat: number, bars: number, mono = false): RollNote[] {
  const step = beat / 4, size = bars * 16, kept = new Map<string, RollNote>();
  for (const [a, b, note, vel] of list) {
    const at = Math.round((a - from) / step);
    if (at < 0 || at >= size) continue;
    let midi = Math.round(note);
    while (midi < LOW) midi += 12;
    while (midi > HIGH) midi -= 12;
    const n = { at, len: between(Math.round((b - a) / step), 1, size - at), midi, vel: +between(vel, 0.1, 1).toFixed(2) }, id = mono ? String(at) : `${at} ${midi}`;
    if ((kept.get(id)?.len ?? 0) < n.len) kept.set(id, n);
  }
  const out = [...kept.values()].sort((x, y) => x.at - y.at || x.midi - y.midi), top = Math.max(0.1, ...out.map((n) => n.vel));
  return out.map((n, i) => ({ ...n, vel: +between((0.95 * n.vel) / top, 0.1, 1).toFixed(2), len: Math.min(n.len, (out.find((m, k) => k > i && (mono || m.midi === n.midi))?.at ?? size) - n.at) })); // the strongest one plays full; a note struck again stops the one before
}

export function invent(play: Play, key: string | null | undefined, beat: number, bars: number, seed: number): RollNote[] { // each note lasts until the next one
  const end = bars * 4 * beat, l = notesOf(play, key ?? "", 60 / beat, end, seed);
  return toRoll(l.map((n) => [n.at, Math.min(n.at + n.seconds, l.find((x) => x.at > n.at + 0.01)?.at ?? end), midiOf(n.hz), n.velocity]), 0, beat, bars);
}

export const twiceRoll = (r: Roll): Roll => (r.bars > 4 ? r : { ...r, bars: r.bars * 2, notes: [...r.notes, ...r.notes.map((n) => ({ ...n, at: n.at + r.bars * 16 }))] });

export function cleanRoll(v: unknown): Roll { // what was kept from the last visit
  const r = (v && typeof v === "object" ? v : {}) as Partial<Roll>, ok = (x: unknown) => typeof x === "number" && Number.isFinite(x), bars = [1, 2, 4, 8].find((b) => b === r.bars) ?? 2, size = bars * 16;
  const notes = (Array.isArray(r.notes) ? r.notes : []).filter((n) => n && ok(n.at) && ok(n.len) && ok(n.midi) && ok(n.vel) && n.at >= 0 && n.at < size).slice(0, 2000);
  return { bars, voice: VOICES.find(([k]) => k === r.voice)?.[0] ?? "lead", tune: ok(r.tune) ? between(Math.round(r.tune!), -50, 50) : 0, notes: notes.map((n) => { const at = Math.floor(n.at); return { at, len: between(Math.round(n.len), 1, size - at), midi: between(Math.round(n.midi), LOW, HIGH), vel: between(n.vel, 0.1, 1) }; }) };
}

export function selfTest(): void {
  const is = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`studioRoll ${what}: ${JSON.stringify(a)}`); };
  const am = scaleOf("A minor"), rate = 48000, roll = (notes: RollNote[], p: Partial<Roll> = {}): Roll => ({ notes, bars: 1, voice: "organ", tune: 0, ...p });
  is([am.home, am.has(60), am.has(61), am.fit(61), am.chord(57), scaleOf("Eb").home], [9, true, false, 60, [57, 60, 64], 3], "scale");
  const loud = (c: Float32Array) => { let s = 0; for (const x of c) s += x * x; return Math.sqrt(s / c.length); };
  for (const [voice] of VOICES) for (const midi of [33, 60, 84]) { // each voice sounds the note asked, within 8 hundredths and at its octave, at a sane level, and ends silent
    const hz = hzOf(midi), x = tone(voice, hz, 0.8, 1.5, rate)[0], a = Math.floor(rate * 0.8), like = (lag: number) => { const k = Math.floor(lag), f = lag - k; let s = 0; for (let i = a; i < a + 16000; i += 3) s += x[i] * (x[i + k] * (1 - f) + x[i + k + 1] * f); return s; };
    let best = 0, top = -Infinity;
    for (let c = -30; c <= 30; c += 2) { const s = like((5 * rate) / (hz * 2 ** (c / 1200))); if (s > top) { top = s; best = c; } }
    if (Math.abs(best) > 8) throw new Error(`studioRoll ${voice} ${midi} is ${best} hundredths away`);
    if (like(rate / hz) < 0.9 * like((2 * rate) / hz)) throw new Error(`studioRoll ${voice} ${midi} is heard an octave below`);
    let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
    if (peak < 0.15 || peak > 0.6 || Math.abs(x[x.length - 1]) > 0.001) throw new Error(`studioRoll ${voice} ${midi} level ${peak}`);
  }
  const first = (c: Float32Array, from: number) => { for (let i = from; i < c.length; i++) if (Math.abs(c[i]) > 0.01) return i; return -1; };
  const one = layRoll(roll([{ at: 4, len: 1, midi: 69, vel: 1 }]), 0.5, 2, 8000)[0]; // the pattern comes back every bar, on the beat
  is([one.length, Math.abs(first(one, 0) - 4000) < 30, Math.abs(first(one, 8000) - 20000) < 30, loud(one.subarray(6000, 19900)) < 1e-6], [32000, true, true, true], "on the beat");
  const late = [{ at: 15, len: 1, midi: 69, vel: 1 }], round = renderRoll(roll(late, { voice: "bell" }), 0.5, 8000, true)[0], long = layRoll(roll(late, { voice: "bell" }), 0.5, 3, 8000)[0];
  is([loud(round.subarray(0, 2000)) > 0.01, loud(long.subarray(0, 2000)) < 1e-6, loud(long.subarray(16000, 18000)) > 0.01, long[long.length - 1]], [true, true, true, 0], "what rings goes on over the next turn");
  is(toRoll([[10.02, 10.49, 40, 0.4], [10.5, 10.6, 45, 0.2], [10.52, 11.02, 47, 0.8], [9, 9.4, 50, 1], [12.1, 13, 50, 1], [11.5, 14, 12, 0.4]], 10, 0.5, 1, true), [{ at: 0, len: 4, midi: 40, vel: 0.47 }, { at: 4, len: 4, midi: 47, vel: 0.95 }, { at: 12, len: 4, midi: 24, vel: 0.47 }], "from the song"); is(toRoll([[0, 1, 60, 1], [0.5, 1, 60, 1], [0, 1, 64, 1]], 0, 0.5, 1).map((n) => [n.at, n.len, n.midi]), [[0, 4, 60], [0, 8, 64], [4, 4, 60]], "struck again");
  for (const play of ["melody", "arp", "bass"] as const) { const l = invent(play, "A minor", 0.4839, 4, 3); if (l.length < 12 || l.some((n) => !am.has(n.midi) || n.at + n.len > 64)) throw new Error(`studioRoll ${play}`); }
  is(invent("bass", "C", 0.5, 1, 1).map((n) => [n.at, n.len]), [[0, 6], [6, 4], [10, 4], [14, 2]], "until the next");
  const two = twiceRoll(roll(late)); is([two.bars, two.notes.map((n) => n.at)], [2, [15, 31]], "twice");
  is(cleanRoll(JSON.parse(JSON.stringify(two))), cleanRoll(two), "kept"); is(cleanRoll(two).notes, two.notes, "kept as written"); is(cleanRoll({ bars: 3, voice: "x", notes: [{ at: 1 }, { at: 31, len: 9, midi: 200, vel: 3 }, null] }), { bars: 2, voice: "lead", tune: 0, notes: [{ at: 31, len: 1, midi: 96, vel: 1 }] }, "clean");
}
