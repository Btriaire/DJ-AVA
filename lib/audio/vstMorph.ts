// What the band did with a tape and a sampler: a sound turned round, slowed down, frozen, stuttered, thrown into a hall. Each one takes a real
// sound (lib/audio/vstCuts.ts) and gives another one, on the same key.
import { buildReverbImpulse } from "../studioStrip";
import { stretchBuffer } from "./stretch";
import type { Sound } from "./vstCuts";

export type Morph = "freeze" | "cloud" | "swell" | "back" | "half" | "boom" | "stutter";
export const MORPHS: [Morph, string, string][] = [
  ["freeze", "Sans fin", "Un instant du son tenu pour toujours : une vraie nappe"], ["cloud", "Nuage", "Le passage ralenti jusqu'à devenir une brume"], ["swell", "Montée", "Le son retourné dans sa réverbe : il gonfle, puis s'arrête net"],
  ["back", "À l'envers", "La bande jouée à l'envers"], ["half", "Demi-vitesse", "La bande à moitié de sa vitesse, une octave plus bas"], ["boom", "Impact", "Une octave plus bas, saturé, dans un grand hall"], ["stutter", "Bégaiement", "Le début répété, de plus en plus vite"],
];
type Two = [Float32Array, Float32Array];
export const reversed = (x: Float32Array): Float32Array => x.slice().reverse();
export function level(b: Two, rms: number): Two { // as loud as the other sounds, never over the top
  let e = 0, p = 1e-6; for (const c of b) for (const v of c) { e += v * v; p = Math.max(p, Math.abs(v)); }
  const g = Math.min(rms / Math.sqrt(e / Math.max(1, 2 * b[0].length) + 1e-12), 0.95 / p); for (const c of b) for (let i = 0; i < c.length; i++) c[i] *= g;
  return b;
}
const edges = (b: Two, rate: number): Two => { const f = Math.min(b[0].length >> 1, Math.round(rate * 0.004)); for (const c of b) for (let i = 0; i < f; i++) { c[i] *= i / f; c[c.length - 1 - i] *= i / f; } return b; };
// the first sixteenth again and again: two quavers, four sixteenths, eight thirty-seconds, rising. One bar.
export function stuttered(x: Float32Array, rate: number, bpm: number): Float32Array {
  const six = Math.round((15 / bpm) * rate), out = new Float32Array(16 * six), lens = [2, 2, 1, 1, 1, 1, ...Array<number>(16).fill(0.5)]; let at = 0;
  lens.forEach((k, j) => { const n = Math.min(Math.round(k * six), out.length - Math.round(at)), f = Math.min(n >> 2, Math.round(rate * 0.003)), g = 0.55 + (0.45 * j) / lens.length; for (let i = 0; i < n; i++) out[Math.round(at) + i] = (x[i] ?? 0) * g * Math.min(1, i / f, (n - i) / f); at += k * six; });
  return out;
}

let worker: Worker | null = null, jobs = 0;
const wait = new Map<number, (d: { l?: Float32Array; r?: Float32Array }) => void>();
function paulstretch(mode: "geler" | "etirer", [l, r]: Two, sampleRate: number): Promise<Two> { // the worker of the Gel module
  if (!worker) {
    worker = new Worker(new URL("./gelWorker.ts", import.meta.url));
    worker.onmessage = ({ data }) => { wait.get(data.id)?.(data); wait.delete(data.id); };
    worker.onerror = () => { for (const f of wait.values()) f({}); wait.clear(); worker?.terminate(); worker = null; };
  }
  const id = ++jobs; return new Promise((ok, no) => { wait.set(id, (d) => (d.l && d.r ? ok([d.l, d.r]) : no(new Error("Cette transformation n'a pas pu se calculer.")))); worker!.postMessage({ id, mode, l, r, sampleRate }, [l.buffer, r.buffer]); });
}
async function hall([l, r]: Two, rate: number, sec: number, tail: number, more?: (c: OfflineAudioContext, s: AudioBufferSourceNode) => AudioNode): Promise<Two> {
  const c = new OfflineAudioContext(2, Math.round((sec + tail) * rate), rate), b = c.createBuffer(2, l.length, rate), s = c.createBufferSource(), v = c.createConvolver(), dry = c.createGain(), wet = c.createGain();
  b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1); s.buffer = b; v.buffer = buildReverbImpulse(c, tail, 2.4); dry.gain.value = 0.7; wet.gain.value = 0.9;
  const x = more?.(c, s) ?? s; x.connect(dry).connect(c.destination); x.connect(v).connect(wet).connect(c.destination); s.start(); const o = await c.startRendering(); return [o.getChannelData(0), o.getChannelData(1)];
}
export async function morph(s: Sound, kind: Morph, bpm: number): Promise<Sound> {
  const { rate } = s, a = s.from ?? 0, cut = (sec: number): Two => [s.l.slice(a, a + Math.round(sec * rate)), s.r.slice(a, a + Math.round(sec * rate))], long = (s.l.length - a) / rate;
  const name = `${s.name} · ${MORPHS.find((m) => m[0] === kind)![1]}`, made = (b: Two, o: Partial<Sound> = {}): Sound => ({ l: b[0], r: b[1], rate, root: s.root, name, loop: false, ...o });
  if (kind === "freeze" || kind === "cloud") { // it joins its own beginning: held for ever without a seam
    const [l, r] = await paulstretch(kind === "freeze" ? "geler" : "etirer", cut(Math.min(long, kind === "freeze" ? 2.5 : 4)), rate), n = l.length, more = (x: Float32Array) => { const y = new Float32Array(n + 4); y.set(x); y.set(x.subarray(0, 4), n); return y; };
    return made(level([more(l), more(r)], 0.2), { loop: true, from: 0, to: n, xf: 0 });
  }
  if (kind === "half") return { ...s, more: undefined, beats: s.beats && s.beats * 2, rate: s.rate / 2, name }; // the same samples, read half as fast
  if (kind === "back") return made(edges([reversed(cut(long)[0]), reversed(cut(long)[1])], rate), { beats: s.beats, bpm: s.bpm, key: s.key });
  if (kind === "swell") { const b = await hall(edges(cut(Math.min(long, 1.6)), rate), rate, Math.min(long, 1.6), 2.6); return made(edges(level([reversed(b[0]), reversed(b[1])], 0.2), rate)); }
  if (kind === "boom") return made(edges(level(await hall(edges(cut(Math.min(long, 1.2)), rate), rate, Math.min(long, 1.2) * 2, 3.4, (c, x) => {
    const w = c.createWaveShaper(), f = c.createBiquadFilter(); x.playbackRate.value = 0.5; w.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 4)); f.type = "lowpass"; f.frequency.value = 2400; x.connect(w).connect(f); return f;
  }), 0.2), rate));
  const [l, r] = cut(Math.min(long, 2)); return made(level([stuttered(l, rate, bpm), stuttered(r, rate, bpm)], 0.2), { beats: 4, bpm });
}

// ---------- a loop of a record brought to the tempo and the key of the song on the deck ----------
// how many beats of the song it lasts, and how much longer it becomes. A record read at half or twice its tempo falls back on its feet.
export function fitTo(beats: number, bpm: number, to: number): { beats: number; factor: number } { let b = beats, f = bpm / to; while (f > 1.42) { f /= 2; b /= 2; } while (f < 0.71) { f *= 2; b *= 2; } return { beats: b, factor: f }; }
export async function fitted(s: Sound, bpm: number, semis: number): Promise<Sound> {
  if (!s.beats || !s.bpm) return s; const fit = fitTo(s.beats, s.bpm, bpm), { factor } = fit, lead = s.from ?? 0, n = Math.round((s.to ?? s.l.length) - lead), beats = Math.max(1, fit.beats);
  if (Math.abs(factor - 1) < 0.003 && !semis) return { ...s, beats };
  const c = new OfflineAudioContext(2, 1, s.rate), b = c.createBuffer(2, n, s.rate); b.copyToChannel(s.l.subarray(lead, lead + n) as Float32Array<ArrayBuffer>, 0); b.copyToChannel(s.r.subarray(lead, lead + n) as Float32Array<ArrayBuffer>, 1);
  const o = await stretchBuffer(c, b, factor, () => false, semis); if (!o) return s; return { ...s, l: o.getChannelData(0), r: o.getChannelData(1), more: undefined, beats, bpm, from: 0, to: undefined, loop: false };
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`vstMorph: ${m}`); };
  const a = fitTo(16, 113, 120), b = fitTo(16, 166, 83), c = fitTo(4, 70, 140); ok(a.beats === 16 && Math.abs(a.factor - 113 / 120) < 1e-9, "the same number of bars"); ok(b.beats === 8 && b.factor === 1 && c.beats === 8 && c.factor === 1, "half and double tempo are the same music");
  const x = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i * 0.05)), y = stuttered(x, 44100, 120); ok(y.length === 16 * Math.round(0.125 * 44100) && y.some((v) => Math.abs(v) > 0.5) && Math.abs(y[Math.round(0.25 * 44100)]) < 0.05, "one bar, each repeat starts from nothing");
  const l = level([x.slice(), x.slice()], 0.2)[0]; ok(Math.abs(Math.sqrt(l.reduce((s, v) => s + v * v, 0) / l.length) - 0.2) < 0.01, "level"); ok(reversed(x)[0] === x[44099], "backwards");
}
