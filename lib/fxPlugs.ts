// The effect plug-ins of AVA Studio: what a slot of the console holds, and what the processor (public/fx-worklet.js) is told.
import { FX_CHAINS, FX_DATA } from "./fxPlugsData";
export { FX_CHAINS };

export type FxFam = "eq" | "dyn" | "sat" | "mod" | "echo" | "space" | "beat";
export interface FxParam { k: string; t: string; fr: string; min: number; max: number; def: number; u?: string; log?: boolean; o?: readonly string[] } // t: printed on the panel; fr: what it does; o: names of the positions of a selector, the value is its rank
export interface FxDef { id: string; name: string; fam: FxFam; by: string; what: string; mix?: number; send?: boolean; params: readonly FxParam[]; presets: readonly (readonly [string, Record<string, number>])[] } // send: gives the wet sound alone; a preset may carry "mix"
export interface Insert { uid: string; id: string; on: boolean; mix: number; out: number; p: Record<string, number>; preset?: string } // out: dB
export interface FxClock { at: number; beat: number; bpm: number } // at the moment `at` of the context, the song is at this beat

export const FAMS: readonly [FxFam, string][] = [["eq", "Égaliseurs et filtres"], ["dyn", "Dynamique"], ["sat", "Saturation"], ["mod", "Modulation"], ["echo", "Échos"], ["space", "Réverbérations"], ["beat", "Rythme"]];
const WHITE = "#f4f2ec", INK = "#17181a";
export const DIAL_INK: Record<string, string> = { multi: WHITE, deess: INK, sub: "#e8c36a", excite: INK, fold: INK, comb: WHITE, vinyl: "#f0b06a", taps: INK, freeze: WHITE, gated: WHITE, seqf: WHITE, double: WHITE, sheet: INK, speaker: WHITE, gate: WHITE, trem: INK, ring: WHITE, vowel: WHITE, harmo: WHITE, rotary: "#f0b06a", cloud: "#aebfd6", reverse: INK, shimmer: WHITE, stutter: WHITE, fet: WHITE, opto: INK, vca: WHITE, limit: "#b9bec4", ladder: WHITE, tube: "#f0b06a", tape: WHITE, crush: INK, chorus: WHITE, phaser: "#4a2c16", flanger: INK, techo: WHITE, delay: "#b9bec4", plate: WHITE, spring: WHITE, room: "#aebfd6", env: "#b9bec4", width: "#b9bec4" }; // the colour of the marks around the knobs
export const FX: readonly FxDef[] = FX_DATA;
export const FX_BY = new Map(FX.map((d) => [d.id, d]));
export const FX_FILE = "/fx-worklet.js", MAX_FX = 8;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const homeOf = (d: FxDef): Record<string, number> => Object.fromEntries(d.params.map((q) => [q.k, q.def]));
export function newInsert(id: string, uid: string = crypto.randomUUID()): Insert { const d = FX_BY.get(id)!; return { uid, id, on: true, mix: d.mix ?? 1, out: 0, p: homeOf(d) }; }
export function withPreset(x: Insert, name: string): Insert {
  const d = FX_BY.get(x.id)!, got = d.presets.find(([n]) => n === name); if (!got) return x;
  const { mix = d.mix ?? 1, ...p } = got[1]; return { ...x, mix, out: 0, p: { ...homeOf(d), ...p }, preset: name };
}
export const chainOf = (name: string): Insert[] => (FX_CHAINS.find(([n]) => n === name)?.[1] ?? []).map(([id, p]) => withPreset(newInsert(id), p));
// what comes from outside (a copy, an old song): only known effects, only values in their range
export function cleanInserts(l: unknown): Insert[] {
  if (!Array.isArray(l)) return [];
  return l.flatMap((x: Partial<Insert>) => {
    const d = FX_BY.get(x?.id ?? ""); if (!d) return [];
    const num = (v: unknown, a: number, b: number, home: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : home);
    return [{ uid: String(x.uid ?? crypto.randomUUID()), id: d.id, on: x.on !== false, mix: num(x.mix, 0, 1, d.mix ?? 1), out: num(x.out, -24, 24, 0), p: Object.fromEntries(d.params.map((q) => [q.k, q.o ? Math.round(num(x.p?.[q.k], 0, q.o.length - 1, q.def)) : num(x.p?.[q.k], q.min, q.max, q.def)])), ...(x.preset && { preset: x.preset }) }];
  }).slice(0, MAX_FX);
}
// for the processor: steps: the settings that jump instead of gliding
export const wire = (l: readonly Insert[]) => l.map((x) => { const d = FX_BY.get(x.id)!; return { uid: x.uid, id: x.id, on: x.on, mix: x.mix, out: x.out, send: !!d.send, p: x.p, steps: d.params.filter((q) => q.o).map((q) => q.k) }; });

export const toN = (q: FxParam, v: number) => clamp(q.log ? Math.log(v / q.min) / Math.log(q.max / q.min) : (v - q.min) / (q.max - q.min), 0, 1);
export const fromN = (q: FxParam, n: number) => { const x = clamp(n, 0, 1), v = q.log ? q.min * (q.max / q.min) ** x : q.min + (q.max - q.min) * x; return q.o ? Math.round(v) : v; };
export function sayFx(q: FxParam, v: number): string {
  if (q.o) return q.o[Math.round(v)] ?? "";
  const few = (x: number) => { const a = Math.abs(x); return x.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2).replace(/\.0+$/, "").replace(".", ","); };
  if (q.u === "%") return `${Math.round(v * 100)} %`;
  if (q.u === "Hz") return v >= 1000 ? `${few(v / 1000)} kHz` : `${few(v)} Hz`;
  if (q.u === "s") return v < 1 ? `${few(v * 1000)} ms` : `${few(v)} s`;
  if (q.u === "dB") return `${v > 0 ? "+" : ""}${(Math.round(v * 10) / 10).toFixed(1).replace(".", ",")} dB`;
  return `${few(v)}${q.u ? ` ${q.u}` : ""}`;
}
// how long the sound goes on once the track is over, in seconds: what an export must keep
export function tailOf(l: readonly Insert[] | undefined): number {
  let t = 0;
  for (const x of l ?? []) if (x.on && x.mix > 0) t += x.p.freeze ? 8 : x.p.decay ?? (x.p.fb > 0 && FX_BY.get(x.id)?.fam === "echo" ? Math.min(8, 4 * (x.p.timeL ?? x.p.time ?? 0.4) / Math.max(0.05, 1 - x.p.fb)) : 0);
  return Math.min(12, t);
}

const ready = new WeakMap<BaseAudioContext, Promise<boolean>>();
export function loadFx(ctx: BaseAudioContext): Promise<boolean> { // false: this browser has no processor, the sound goes straight through
  let p = ready.get(ctx);
  if (!p) { p = ctx.audioWorklet ? ctx.audioWorklet.addModule(FX_FILE).then(() => true, (e) => { console.error("[fx]", e); ready.delete(ctx); return false; }) : Promise.resolve(false); ready.set(ctx, p); }
  return p;
}
export interface FxReading { uid: string; gr: number; in: number; out: number } // gr: dB taken off; in, out: peaks
// The slots of one track between two points: a straight wire while there is nothing in them
export class FxChain {
  readonly input: GainNode;
  readonly output: GainNode;
  private node: AudioWorkletNode | null = null;
  private list: readonly Insert[] = [];
  private clocks: FxClock[] = [];
  private dead = false;
  private busy = false;
  reading: FxReading[] = [];
  watched = false;
  private ear: AnalyserNode | null = null;
  constructor(private ctx: BaseAudioContext) { this.input = ctx.createGain(); this.output = ctx.createGain(); this.input.connect(this.output); }
  set(list: readonly Insert[] | undefined): void {
    this.list = list ?? [];
    if (this.node) this.node.port.postMessage({ list: wire(this.list) });
    else if (this.list.length && !this.busy) { this.busy = true; void loadFx(this.ctx).then((ok) => { this.busy = false; if (ok && !this.dead) this.open(); }); }
  }
  // offline the file is loaded before, so that not one sample is missed
  open(): void {
    if (this.node || !this.list.length) return;
    const n = (this.node = new AudioWorkletNode(this.ctx, "ava-fx", { channelCount: 2, channelCountMode: "explicit", outputChannelCount: [2], processorOptions: { list: wire(this.list), clocks: this.clocks, watch: this.watched } }));
    n.port.onmessage = (e) => { this.reading = e.data; };
    this.input.disconnect(); this.input.connect(n); n.connect(this.output);
  }
  clock(c: FxClock): void { this.clocks = [...this.clocks.slice(-7), c]; this.node?.port.postMessage({ clock: c }); }
  watch(on: boolean): void { this.watched = on; this.node?.port.postMessage({ watch: on }); if (!on) this.reading = []; }
  spectrum(into: Uint8Array<ArrayBuffer>): number { if (!this.ear) { this.ear = this.ctx.createAnalyser(); this.ear.fftSize = 2048; this.ear.smoothingTimeConstant = 0.75; this.output.connect(this.ear); } this.ear.getByteFrequencyData(into); return this.ctx.sampleRate; }
  get empty(): boolean { return !this.list.length; }
  close(): void { this.dead = true; this.node?.port.postMessage({ bye: 1 }); this.node?.disconnect(); this.input.disconnect(); this.output.disconnect(); this.node = null; }
}

// what the eight bands do to a frequency, in dB: the same filters as the processor, seen from outside
const RATE = 48000;
function band(type: "lp" | "hp" | "pk" | "ls" | "hs", f: number, q: number, g: number, hz: number): number {
  const w = (2 * Math.PI * Math.min(f, RATE * 0.47)) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (g / 40), r = 2 * Math.sqrt(A) * al, s = type === "ls" ? 1 : -1;
  const [b0, b1, b2, a0, a1, a2] = type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al] : type === "hp" ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al] : type === "pk" ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]
    : [A * (A + 1 - s * (A - 1) * c + r), s * 2 * A * (A - 1 - s * (A + 1) * c), A * (A + 1 - s * (A - 1) * c - r), A + 1 + s * (A - 1) * c + r, -s * 2 * (A - 1 + s * (A + 1) * c), A + 1 + s * (A - 1) * c - r];
  const x = (2 * Math.PI * hz) / RATE, mag = (n0: number, n1: number, n2: number) => (n0 + n1 * Math.cos(x) + n2 * Math.cos(2 * x)) ** 2 + (n1 * Math.sin(x) + n2 * Math.sin(2 * x)) ** 2;
  return 10 * Math.log10(Math.max(1e-12, mag(b0, b1, b2)) / Math.max(1e-12, mag(a0, a1, a2)));
}
export function eqDb(p: Record<string, number>, hz: number): number {
  let d = band("ls", p.lsF, 0.707, p.lsG, hz) + band("hs", p.hsF, 0.707, p.hsG, hz);
  for (let i = 1; i < 5; i++) d += band("pk", p[`b${i}F`], p[`b${i}Q`], p[`b${i}G`], hz);
  if (p.lcOn) for (const q of [0.54, 1.31]) d += band("hp", p.lcF, q, 0, hz);
  if (p.hcOn) for (const q of [0.54, 1.31]) d += band("lp", p.hcF, q, 0, hz);
  return d;
}

export function selfTest(): void {
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`fxPlugs: ${m}`); };
  ok(new Set(FX.map((d) => d.id)).size === FX.length, "an effect written twice");
  for (const d of FX) {
    ok(new Set(d.params.map((q) => q.k)).size === d.params.length && d.presets.length >= 5, `${d.id}: settings or presets`);
    for (const q of d.params) { ok(q.max > q.min && q.def >= q.min && q.def <= q.max && (!q.log || q.min > 0) && (!q.o || (q.min === 0 && q.max === q.o.length - 1)), `${d.id}.${q.k}: its range`); ok(Math.abs(fromN(q, toN(q, q.def)) - q.def) < 1e-6 * Math.max(1, q.max), `${d.id}.${q.k}: there and back`); }
    for (const [n, p] of d.presets) for (const [k, v] of Object.entries(p)) { const q = k === "mix" ? { min: 0, max: 1, o: undefined } : d.params.find((x) => x.k === k); ok(!!q && v >= q.min && v <= q.max && (!q.o || Number.isInteger(v)), `${d.id} « ${n} »: ${k} = ${v}`); }
  }
  const a = cleanInserts([{ id: "nothing" }, { id: "limit", p: { gain: 999, ceil: "x" } }, null]); ok(a.length === 1 && a[0].p.gain === FX_BY.get("limit")!.params.find((q) => q.k === "gain")!.max && a[0].p.ceil < 1, "what comes from outside is cleaned");
  ok(tailOf([newInsert("room", "a")]) > 0.5 && tailOf([newInsert("fet", "a")]) === 0 && tailOf([{ ...newInsert("room", "a"), on: false }]) === 0, "the tails");
  for (const [n, l] of FX_CHAINS) ok(l.length > 1 && l.every(([id, p]) => FX_BY.get(id)?.presets.some(([x]) => x === p)), `the chain ${n}`);
  const flat = homeOf(FX_BY.get("eq")!); ok(Math.abs(eqDb(flat, 1000)) < 0.01 && Math.abs(eqDb({ ...flat, b3G: 6 }, flat.b3F) - 6) < 0.05 && Math.abs(eqDb({ ...flat, lsG: 6 }, 25) - 6) < 0.6 && Math.abs(eqDb({ ...flat, hsG: -6 }, 18000) + 6) < 1 && eqDb({ ...flat, lcOn: 1, lcF: 200 }, 100) < -20, "the curve of the equalizer");
}
