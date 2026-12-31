// The conversion of stems into MIDI, against a song whose real notes are known: it is played by our own instruments, each stem dirtied by the others, read by scripts/midi_notes.py, then compared.
//   tsx scripts/midi-bench.ts make DIR [a|b]   writes the stems and truth.json
//   ~/.djsynth-midi/bin/python scripts/midi_notes.py DIR parts > DIR/read.json
//   tsx scripts/midi-bench.ts score DIR   right notes among those read (precision) and among those played (recall), before and after the cleaning
import { readFileSync, writeFileSync } from "node:fs";
import { patchFor } from "../lib/vstModels";
import { VST_PRESETS } from "../lib/vstPresets";
import { gridOf, midiNotes } from "../lib/songMidi";
import { loudOf } from "../lib/vstSeq";
import { play, SR } from "./check-vst";

type N = [number, number, number, number]; // start, end, pitch, strength
const BPM = 118, BARS = 32, S16 = 15 / BPM, PARTS = ["bass", "guitar", "piano", "other"] as const;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function song(): Record<(typeof PARTS)[number], N[]> {
  const A = [45, 41, 48, 43], B = [38, 45, 40, 40], out = { bass: [], guitar: [], piano: [], other: [] } as Record<(typeof PARTS)[number], N[]>;
  const put = (p: (typeof PARTS)[number], bar: number, step: number, len: number, m: number, v: number) => { const at = (bar * 16 + step) * S16 + 0.5 + (rnd() - 0.5) * 0.016; out[p].push([at, at + len * S16 * 0.92, m, Math.min(1, v * (0.85 + rnd() * 0.3))]); };
  for (let b = 0; b < BARS; b++) {
    const mid = b >= 16 && b < 24, root = (mid ? B : A)[b % 4], minor = mid ? [1, 1, 0, 0][b % 4] : [1, 0, 0, 0][b % 4], third = minor ? 3 : 4, fill = b % 8 === 7;
    for (const s of mid ? [0, 6, 8, 14] : [0, 3, 6, 8, 11, 14]) put("bass", b, s, 2, root - 12 + (s === 14 && fill ? 7 : 0), 0.8);
    for (const s of mid ? [0] : [0, 8]) for (const i of [0, third, 7]) put("piano", b, s, mid ? 14 : 6, root + 12 + i, 0.6);
    [0, 7, 12, 12 + third, 12, 7].forEach((i, k) => { if (!(fill && k > 3)) put("guitar", b, k * 2 + (mid ? 2 : 0), 2, root + 12 + i, 0.65); });
    const top = root + 24; [[0, 4, 7], [4, 2, 12], [6, 2, 12 + third], [10, 5, 7 + (fill ? 5 : 0)]].forEach(([s, l, i]) => put("other", b, s, l, top + i, 0.75));
  }
  return out;
}
const SOUND = { a: { bass: "gtr-pbass-31", guitar: "gtr-dread-21", piano: "stage73-suitcase", other: "juno-warm-keys" }, b: { bass: "r-sh101-1", guitar: "gtr-strat-0", piano: "stage73-gospel", other: "prophet-warm-poly" } } as const; // a to tune the reading, b to check it on other sounds
function wav(f: string, x: Float32Array): void {
  const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2)); writeFileSync(f, b);
}
export const marks = (truth: readonly N[], read: readonly { at: number; m: number }[]) => { // a note is right at its pitch and within 60 ms
  const free = truth.map(() => true); let ok = 0;
  for (const r of read) { const i = truth.findIndex((t, k) => free[k] && t[2] === r.m && Math.abs(t[0] - r.at) < 0.06); if (i >= 0) { free[i] = false; ok++; } }
  const p = ok / Math.max(1, read.length), q = ok / Math.max(1, truth.length); return { p, q, f: (2 * p * q) / Math.max(1e-9, p + q), n: read.length };
};
// the notes that are right: how long they are beside the real ones, and does their strength follow the real one
const shape = (truth: readonly N[], read: readonly { at: number; m: number; d: number; v: number }[]): string => {
  const l = truth.flatMap((t) => { const r = read.find((x) => x.m === t[2] && Math.abs(x.at - t[0]) < 0.06); return r ? [[r.d / (t[1] - t[0]), t[3], r.v]] : []; }), mean = (k: number) => l.reduce((a, x) => a + x[k], 0) / l.length, a = mean(1), b = mean(2);
  const s = l.reduce((o, x) => [o[0] + (x[1] - a) * (x[2] - b), o[1] + (x[1] - a) ** 2, o[2] + (x[2] - b) ** 2], [0, 0, 0]);
  return `| longueurs justes à 40 % près ${Math.round((100 * l.filter((x) => x[0] > 0.7 && x[0] < 1.4).length) / l.length)} %, force ${(s[0] / Math.sqrt(s[1] * s[2] || 1)).toFixed(2)}`;
};
const [what, dir, set = "a"] = process.argv.slice(2);
if (what === "make") {
  const s = song(), sec = BARS * 16 * S16 + 2, raw = PARTS.map((p) => { const x = VST_PRESETS.find((y) => y.id === SOUND[set as "a" | "b"][p])!, o = play({ ...patchFor(x.vst, { ...x.params, octave: 0, subLevel: 0, unison: 1 }, x.id), semi: 0, tune: 0 }, s[p].map((n) => ({ k: "on" as const, at: n[0], m: n[2], v: n[3], d: n[1] - n[0] })), sec, BPM), y = o.l.map((v, i) => (v + o.r[i]) / 2), e = Math.sqrt(y.reduce((a, v) => a + v * v, 0) / y.length); return y.map((v) => (v * 0.1) / e); });
  PARTS.forEach((p, i) => wav(`${dir}/${p}.wav`, raw[i].map((v, k) => v + raw.reduce((a, x, j) => a + (j === i ? 0 : x[k] * 0.07), 0) + (rnd() - 0.5) * 0.002)));
  writeFileSync(`${dir}/truth.json`, JSON.stringify(s));
} else if (what === "score") {
  const truth = JSON.parse(readFileSync(`${dir}/truth.json`, "utf8")) as Record<string, N[]>, got = JSON.parse(readFileSync(`${dir}/read.json`, "utf8")) as Record<string, N[]>;
  const own = new Set([...got.guitar, ...got.piano].map((n) => n.slice(0, 3).join())), read = { ...got, other: got.other.filter((n) => !own.has(n.slice(0, 3).join())) } as Record<string, N[]>;
  const grid = gridOf(Array.from({ length: BARS + 1 }, (_, i) => 0.5 + i * 16 * S16), BPM, []), pct = (x: number) => `${Math.round(x * 100)} %`.padStart(5);
  const tracks = PARTS.map((p) => ({ id: p, role: p === "bass" ? "bass" as const : p === "other" ? "melody" as const : p, name: p, plays: read[p].map((n) => ({ at: n[0], d: n[1] - n[0], m: n[2], ...loudOf(n) })) }));
  const clean = midiNotes({ name: "x", bpm: BPM, grid: 4, sec: 70, key: null, year: 0, from: "stems", tracks }, grid, { snap: 0, div: 4, key: false, vote: true });
  for (const [i, p] of PARTS.entries()) { const a = marks(truth[p], tracks[i].plays), b = marks(truth[p], clean[i].notes.map((n) => ({ at: ((n.t - grid.beat(0)) * 60) / BPM, m: n.m }))); console.log(p.padEnd(7), "lu", pct(a.p), pct(a.q), "note", pct(a.f), "| nettoyé", pct(b.p), pct(b.q), "note", pct(b.f), `(${truth[p].length} jouées, ${a.n} lues, ${b.n} gardées)`, shape(truth[p], tracks[i].plays)); }
}
