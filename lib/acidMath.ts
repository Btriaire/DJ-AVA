// The acid line: knobs, sounds and first patterns come from Ravebench (Guillaume Monet, MIT);
// the invented patterns from the model of Aicd (Michael Ganss, MIT), rewritten step by step in public/acid/model.json.
export const SHAPES = [["soft", "Douce"], ["hard", "Dure"], ["tube", "Lampe"], ["fold", "Repliée"], ["crush", "Écrasée"]] as const;
export type Shape = (typeof SHAPES)[number][0];
const curves = new Map<string, Float32Array<ArrayBuffer>>();
export function distCurve(amount: number, shape: Shape): Float32Array<ArrayBuffer> {
  const n = Math.round(amount * 50), key = `${shape}:${n}`, hit = curves.get(key);
  if (hit) return hit;
  const a = n / 50, k = 1 + a * a * 60, levels = Math.max(2, Math.round(2 + (1 - a) ** 2 * 60));
  const f: Record<Shape, (x: number) => number> = {
    soft: (x) => Math.tanh(k * x) / Math.tanh(k),
    hard: (x) => Math.max(-1, Math.min(1, k * x)),
    tube: (x) => (x >= 0 ? Math.tanh(k * x) : Math.tanh(k * 0.45 * x) * 0.8) + 0.1 * a * x * x,
    fold: (x) => Math.sin((x * (1 + a * 7) * Math.PI) / 2),
    crush: (x) => Math.round(Math.tanh((1 + a * 6) * x) * levels) / levels,
  };
  const c = Float32Array.from({ length: 2048 }, (_, i) => f[shape]((i / 2047) * 2 - 1));
  const peak = c.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  const out = c.map((v) => v / peak);
  curves.set(key, out);
  return out;
}

const pct = (v: number) => `${Math.round(v * 100)} %`;
const time = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
// knob positions 0..1 and what they mean
export const KNOBS = {
  cutoff: { name: "Coupure", def: 0.35, val: (p: number) => 60 * Math.pow(7000 / 60, p), fmt: (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`) },
  reso: { name: "Résonance", def: 0.65, val: (p: number) => p, fmt: pct },
  env: { name: "Enveloppe", def: 0.6, val: (p: number) => p, fmt: pct },
  decay: { name: "Chute", def: 0.35, val: (p: number) => 0.06 * Math.pow(2 / 0.06, p), fmt: time },
  accent: { name: "Accent", def: 0.6, val: (p: number) => p, fmt: pct },
  slide: { name: "Glissé", def: 0.46, val: (p: number) => 0.015 * Math.pow(20, p), fmt: time },
  drive: { name: "Saturation", def: 0.35, val: (p: number) => p, fmt: pct },
  echo: { name: "Écho", def: 0.2, val: (p: number) => p, fmt: pct },
  volume: { name: "Volume", def: 0.7, val: (p: number) => p, fmt: pct },
} as const;
export type KnobId = keyof typeof KNOBS;
export const KNOB_IDS = Object.keys(KNOBS) as KnobId[];
export type Wave = "sawtooth" | "square";
export interface Sound { id: string; name: string; wave: Wave; oct: number; shape: Shape; v: Partial<Record<KnobId, number>> }
const S = (id: string, name: string, wave: Wave, v: Sound["v"], shape: Shape = "tube", oct = 0): Sound => ({ id, name, wave, oct, shape, v });
export const SOUNDS: Sound[] = [
  S("classic", "Classique", "sawtooth", {}),
  S("squelch", "Squelch", "sawtooth", { cutoff: 0.25, reso: 0.85, env: 0.8, decay: 0.3, accent: 0.75, drive: 0.3, slide: 0.5 }),
  S("screamer", "Hurleur", "sawtooth", { cutoff: 0.45, reso: 0.95, env: 0.9, decay: 0.22, accent: 0.9, drive: 0.75, slide: 0.4 }, "hard"),
  S("rotterdam", "Rotterdam", "sawtooth", { cutoff: 0.3, reso: 0.7, env: 0.7, decay: 0.28, accent: 0.8, drive: 0.9 }),
  S("hoover", "Hoover", "square", { cutoff: 0.4, reso: 0.6, env: 0.5, decay: 0.6, accent: 0.5, drive: 0.55, slide: 0.8 }, "fold"),
  S("rubber", "Caoutchouc", "square", { cutoff: 0.2, reso: 0.35, env: 0.35, decay: 0.5, accent: 0.4, drive: 0.15, slide: 0.4 }, "soft"),
  S("sub", "Sub", "square", { cutoff: 0.1, reso: 0.15, env: 0.15, decay: 0.7, accent: 0.3, drive: 0.1, echo: 0 }, "soft"),
  S("dark", "Sombre", "sawtooth", { cutoff: 0.18, reso: 0.55, env: 0.45, decay: 0.3, accent: 0.55, drive: 0.4 }),
  S("squeal", "Crissant", "sawtooth", { cutoff: 0.5, reso: 0.95, env: 0.85, decay: 0.4, accent: 0.8, drive: 0.5, volume: 0.55 }, "hard", 1),
  S("alarm", "Alarme", "square", { cutoff: 0.6, reso: 0.5, env: 0.3, decay: 0.8, accent: 0.5, drive: 0.85, slide: 0.9, volume: 0.5 }, "hard", 1),
];
export const soundKnobs = (s: Sound): Record<KnobId, number> => ({ ...(Object.fromEntries(KNOB_IDS.map((k) => [k, KNOBS[k].def])) as Record<KnobId, number>), ...s.v });

// note: semitones above the root of the song
export interface Step { note: number; oct: -1 | 0 | 1; gate: boolean; acc: boolean; slide: boolean }
export type Pattern = Step[];
export const STEPS = 16, TOP = 12;
const rest = (): Step => ({ note: 0, oct: 0, gate: false, acc: false, slide: false });
export const emptyPattern = (): Pattern => Array.from({ length: STEPS }, rest);
const read = (text: string): Pattern => text.trim().split(/\s+/).map((t) => { // "3as+": note, accent, slide, octave; "." is silence
  if (t === ".") return rest();
  return { note: parseInt(t, 10), oct: t.includes("+") ? 1 : t.includes("-") ? -1 : 0, gate: true, acc: t.includes("a"), slide: t.includes("s") };
});
export const FIRST: Pattern[] = [
  read("0a 0 12 0 3a 0s 3 0 0a 7 12s 10 3a 0 10s 12"),
  read("0 0 0a 0+ 0 0 0a 0 0 0 0a 0+ 0 3 0a 5"),
  read("0as 3s 7 . 12a 10s 7s 3 0a . 3s 5s 7a . 8s 7"),
  read(". . 0a . . . 0a+ . . . 0a . . 3 0a+ 12"),
];
export const SLOTS = 8;

export interface Model { steps: string[]; next: Record<string, number[]> }
// one step after two others. `wild` 1 follows the model; lower keeps to its first choices, higher opens the door to the rare ones
function follow(m: Model, a: number, b: number, wild: number, rand: () => number): number | null {
  const row = m.next[`${a},${b}`];
  if (!row) return null;
  const w: number[] = [];
  for (let i = 1; i < row.length; i += 2) w.push(Math.pow(Math.max(row[i], 1e-4), 1 / Math.max(0.2, wild)));
  let x = rand() * w.reduce((s, v) => s + v, 0);
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return row[i * 2]; }
  return row[(w.length - 1) * 2];
}
export const minorOf = (mode?: string): number[] => (mode === "major" ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]);
export const toScale = (n: number, scale: number[]): number => { const pc = ((n % 12) + 12) % 12, best = scale.concat(12).reduce((b, s) => (Math.abs(s - pc) < Math.abs(b - pc) ? s : b), 0); return n - pc + best; };
// a new pattern: the model gives notes in any key, so the note played most becomes the root of the song
export function invent(m: Model, wild = 1, scale: number[] | null = null, rand: () => number = Math.random): Pattern {
  const star = m.steps.indexOf("*"), sep = m.steps.indexOf("~"), got: string[] = [];
  let a = star, b = sep;
  for (let guard = 0; got.length < STEPS && guard < 200; guard++) {
    const c = follow(m, a, b, wild, rand);
    if (c === null) { a = star; b = sep; continue; } // a pair the model never saw: start again from an opening
    if (c !== sep) got.push(m.steps[c]);
    a = c === sep ? star : b; b = c;
  }
  while (got.length < STEPS) got.push("0:000");
  const raw = got.map((t) => { const [n, f] = t.split(":"); return { n: +n, acc: f[0] === "1", slide: f[1] === "1", gate: f[2] === "1" }; });
  const count = new Map<number, number>();
  for (const s of raw) if (s.gate) { const pc = ((s.n % 12) + 12) % 12; count.set(pc, (count.get(pc) ?? 0) + 1); }
  const root = [...count].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0, played = raw.filter((s) => s.gate).map((s) => s.n).sort((x, y) => x - y);
  const mid = played[Math.floor(played.length / 2)] ?? 0, low = root + 12 * Math.round((mid - root) / 12 - 0.25);
  return raw.map((s) => {
    const d = scale ? toScale(s.n - low, scale) : s.n - low, oct = Math.max(-1, Math.min(1, Math.floor(d / 12))) as -1 | 0 | 1;
    return { note: ((d % 12) + 12) % 12, oct, gate: s.gate, acc: s.acc, slide: s.slide };
  });
}
// the same line with a few steps changed
export function vary(p: Pattern, scale: number[], rand: () => number = Math.random): Pattern {
  const out = p.map((s) => ({ ...s }));
  for (let i = 0; i < 3; i++) {
    const s = out[Math.floor(rand() * STEPS)], r = rand();
    if (!s.gate) s.gate = true;
    else if (r < 0.4) s.note = scale[Math.floor(rand() * scale.length)];
    else if (r < 0.6) s.acc = !s.acc;
    else if (r < 0.8) s.slide = !s.slide;
    else s.oct = s.oct ? 0 : 1;
  }
  return out;
}
// which sixteenth of the bar an audio time falls on, from the position of the song itself
export const absStep = (nextBeat: number, toNextBeat: number, ahead: number, bpm: number, perBeat = 4): number => Math.round((nextBeat + ((ahead - toNextBeat) * bpm) / 60) * perBeat);
export const mod = (n: number, m: number): number => ((n % m) + m) % m;
export const stepAt = (nextBeat: number, toNextBeat: number, ahead: number, bpm: number): number => mod(absStep(nextBeat, toNextBeat, ahead, bpm), STEPS);
export const rootMidi = (pc: number, low = 33): number => low + ((((pc - low) % 12) + 12) % 12);

export function cleanPattern(x: unknown): Pattern | null {
  if (!Array.isArray(x) || x.length !== STEPS) return null;
  return x.map((s: Partial<Step> | null) => ({ note: Number.isInteger(s?.note) ? Math.max(0, Math.min(TOP, s!.note!)) : 0, oct: s?.oct === 1 || s?.oct === -1 ? s.oct : 0, gate: s?.gate === true, acc: s?.acc === true, slide: s?.slide === true }));
}

export function selfTest(model?: Model): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`acidMath: ${what}`); };
  must(FIRST.every((p) => p.length === STEPS && p.every((s) => s.note >= 0 && s.note <= TOP)), "first patterns");
  must(FIRST[0][5].slide && FIRST[1][3].oct === 1 && !FIRST[2][3].gate, "pattern notation");
  must(rootMidi(9) === 33 && rootMidi(8) === 44 && rootMidi(0) === 36, "root note");
  must(stepAt(4, 0.5, 0.5, 120) === 0 && stepAt(5, 0.25, 0, 120) === 2 && stepAt(1, 0.5, 0, 120) === 0 && stepAt(0, 0.125, 0, 120) === 15, "step from the song");
  must(toScale(1, minorOf()) !== 1 && toScale(-2, minorOf()) === -2 && toScale(12, minorOf()) === 12, "scale");
  must(cleanPattern([1]) === null && cleanPattern(Array(16).fill({ note: 99, gate: true }))![0].note === TOP, "saved pattern");
  const c = distCurve(0.8, "hard"); must(c.length === 2048 && Math.max(...c) <= 1 && c === distCurve(0.8, "hard"), "curve");
  if (!model) return;
  let x = 7; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const many = Array.from({ length: 200 }, () => invent(model, 1, minorOf(), rand));
  must(many.every((p) => p.length === STEPS && p.every((s) => s.note >= 0 && s.note < 12 && minorOf().includes(s.note))), "invented notes stay in the scale");
  must(many.filter((p) => p.filter((s) => s.gate).length >= 6).length > 150, "invented patterns are played");
  must(new Set(many.map((p) => JSON.stringify(p))).size > 150, "invented patterns differ");
  must(many.reduce((n, p) => n + p.filter((s) => s.gate && s.note === 0).length, 0) > many.length * 3, "the root leads");
}
