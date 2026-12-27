// Dub techno: a chord in the key of the song, and a tape echo in which the song itself can be thrown.
// The tape (two slow and two fast drifts that never line up, saturation, lost highs) follows rondocode (Vijay Pemmaraju, MIT), rebuilt with Web Audio nodes.
import type { DJEngine } from "./engine";
import { kontra } from "./kontra";
import { perEngine } from "./perEngine";
import { SongSteps } from "./songSteps";
import { mod, rootMidi } from "../acidMath";
import { CHORDS, DUB_KNOBS, MOVES, RIFFS, TIMES, type DubKnob } from "../dubMath";

export const SOURCES = [["mix", "Le morceau"], ["vocals", "La voix"], ["drums", "La batterie"], ["other", "Les synthés"], ["kontra", "Kontra"]] as const;
export type Source = (typeof SOURCES)[number][0];
interface Rig { chord: GainNode; filter: BiquadFilterNode; dry: GainNode; send: GainNode; throwIn: GainNode; delay: DelayNode; hp: BiquadFilterNode; lp: BiquadFilterNode; tape: WaveShaperNode; back: GainNode; wet: GainNode; out: GainNode; wobble: { osc: OscillatorNode; g: GainNode; part: number; fast: boolean }[] }
const SOFT = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(1.6 * ((i / 512) - 1)) / 1.6) as Float32Array<ArrayBuffer>; // under 0.63 whatever comes in: the echo can run away without ever getting louder

export class Dub {
  knobs: Record<DubKnob, number> = Object.fromEntries(Object.entries(DUB_KNOBS).map(([k, v]) => [k, v.def])) as Record<DubKnob, number>;
  chord: string = CHORDS[0].id;
  riff: string[] = [...RIFFS[0].steps];
  move = 0;
  time = 3;
  chords = true; // the chords play; without them the echo is still there for the song
  steps: SongSteps;
  held: Partial<Record<Source, boolean>> = {};
  runaway = false;
  private rig: Rig | null = null;
  private taps = new Map<Source, { from: AudioNode; gate: GainNode }>();
  private stops = new Set<OscillatorNode>();
  constructor(private e: DJEngine) { this.steps = new SongSteps(e, "dub", (n, at, dur) => this.onStep(n, at, dur), () => this.off()); }
  get on(): boolean { return this.steps.on; }
  has(s: Source): boolean { return s === "mix" || s === "kontra" || !!this.steps.stem(s); }
  private k(id: DubKnob): number { return DUB_KNOBS[id].val(this.knobs[id]); }

  put(o: Partial<Pick<Dub, "chord" | "riff" | "move" | "time" | "chords">>): void { Object.assign(this, o); this.apply(); }
  turn(id: DubKnob, v: number): void { this.knobs[id] = v; this.apply(); }
  start(): void { this.rig ??= this.build(); this.apply(); this.steps.start(); }
  stop(): void { this.steps.stop(); }

  private build(): Rig {
    const c = this.e.ctx, g = (v = 0) => { const n = c.createGain(); n.gain.value = v; return n; }, f = (t: BiquadFilterType, hz: number) => { const n = c.createBiquadFilter(); n.type = t; n.frequency.value = hz; return n; };
    const r: Rig = { chord: g(1), filter: f("lowpass", 600), dry: g(), send: g(), throwIn: g(1), delay: c.createDelay(3), hp: f("highpass", 160), lp: f("lowpass", 3000), tape: c.createWaveShaper(), back: g(), wet: g(), out: g(1), wobble: [] };
    r.tape.curve = SOFT; r.tape.oversample = "2x"; r.delay.delayTime.value = this.echoSec();
    r.chord.connect(r.filter); r.filter.connect(r.dry).connect(r.out); r.filter.connect(r.send).connect(r.delay); r.throwIn.connect(r.delay);
    r.delay.connect(r.hp).connect(r.lp).connect(r.tape); r.tape.connect(r.back).connect(r.delay); r.tape.connect(r.wet).connect(r.out); r.out.connect(this.e.mixInput);
    r.wobble = [[0.61, 0.65, false], [1.13, 0.35, false], [6.7, 0.6, true], [11.3, 0.4, true]].map(([hz, part, fast]) => { const osc = c.createOscillator(), w = g(); osc.frequency.value = hz as number; osc.connect(w).connect(r.delay.delayTime); osc.start(); return { osc, g: w, part: part as number, fast: fast as boolean }; });
    return r;
  }
  private echoSec(): number { return Math.min(2.8, (this.steps.beat * TIMES[this.time][0]) / 4); }
  private apply(): void {
    const r = this.rig; if (!r) return;
    const t = this.e.ctx.currentTime, wow = this.k("tape"), sec = this.echoSec();
    if (Math.abs(r.delay.delayTime.value - sec) > 0.01) r.delay.delayTime.setTargetAtTime(sec, t, 0.12); // the pitch bends while the tape changes speed
    r.dry.gain.setTargetAtTime(this.k("volume") * 0.9, t, 0.02); r.send.gain.setTargetAtTime(this.k("send"), t, 0.02); r.wet.gain.setTargetAtTime(this.k("wet"), t, 0.03);
    r.back.gain.setTargetAtTime(this.runaway ? 1.75 : this.k("feedback") * 1.02, t, 0.03);
    r.lp.frequency.setTargetAtTime(this.k("dark"), t, 0.03);
    for (const w of r.wobble) w.g.gain.setTargetAtTime((w.fast ? 0.00009 : 0.0016) * wow * w.part * 1.5, t, 0.1);
  }
  // held: the song (or one of its stems) goes into the echo, and only its repeats stay once it is let go
  throwIn(s: Source, on: boolean): void {
    this.held[s] = on;
    if (on && !this.rig) this.start();
    const r = this.rig, t = this.e.ctx.currentTime; if (!r) return;
    const from = s === "mix" ? this.steps.deck.output : s === "kontra" ? kontra(this.e).out : this.steps.stem(s), had = this.taps.get(s);
    if (had && (!on || had.from !== from)) { had.gate.gain.cancelScheduledValues(t); had.gate.gain.setTargetAtTime(0, t, 0.008); setTimeout(() => { try { had.from.disconnect(had.gate); } catch { /* already gone */ } had.gate.disconnect(); }, 80); this.taps.delete(s); }
    if (on && from && !this.taps.has(s)) { const gate = this.e.ctx.createGain(); gate.gain.value = 0; gate.gain.setTargetAtTime(0.9, t, 0.006); from.connect(gate); gate.connect(r.throwIn); this.taps.set(s, { from, gate }); }
  }
  setRunaway(on: boolean): void { this.runaway = on; if (on && !this.rig) this.start(); this.apply(); }
  kill(): void { // cuts the repeats: a new, empty tape
    const r = this.rig; if (!r) return;
    this.release(r); this.rig = null; this.runaway = false; if (this.on) { this.rig = this.build(); this.apply(); }
  }
  private release(r: Rig): void {
    for (const s of [...this.taps.keys()]) this.throwIn(s, false);
    const t = this.e.ctx.currentTime;
    r.out.gain.setTargetAtTime(0, t, 0.02); r.back.gain.cancelScheduledValues(t); r.back.gain.setTargetAtTime(0, t, 0.02);
    for (const o of [...this.stops, ...r.wobble.map((w) => w.osc)]) o.stop(t + 0.25);
    this.stops.clear(); setTimeout(() => { r.out.disconnect(); r.back.disconnect(); r.throwIn.disconnect(); }, 300);
  }
  private off(): void { this.runaway = false; if (this.rig) { this.release(this.rig); this.rig = null; } this.held = {}; }

  private onStep(n: number, at: number, dur: number): void {
    const r = this.rig; if (!r) return;
    if (mod(n, 16) === 0) this.apply(); // the tempo may have moved
    const c = this.riff[mod(n, 16)];
    if (!this.chords || c === ".") return;
    const shape = CHORDS.find((x) => x.id === this.chord) ?? CHORDS[0], path = MOVES[this.move].path, base = rootMidi(this.steps.deck.effectiveKey?.pitchClass ?? 9, 45) + path[mod(Math.floor(n / 32), path.length)];
    const decay = this.k("decay"), cut = this.k("cutoff"), vel = c === "X" ? 1 : 0.7, amp = this.e.ctx.createGain(), end = at + decay * 3 + 0.05;
    r.filter.Q.setTargetAtTime(0.7 + this.k("reso") * 9, at, 0.005);
    r.filter.frequency.cancelScheduledValues(at); r.filter.frequency.setValueAtTime(Math.min(14000, cut * (1 + this.k("env") * 7 * vel)), at); r.filter.frequency.setTargetAtTime(cut, at + 0.003, decay * 0.6);
    amp.gain.setValueAtTime(0, at); amp.gain.linearRampToValueAtTime((0.5 * vel) / Math.sqrt(shape.notes.length * 2), at + 0.004); amp.gain.setTargetAtTime(0, at + Math.max(0.01, dur * 0.4), decay / 2);
    amp.connect(r.chord);
    shape.notes.forEach((s, i) => { for (const side of [-1, 1]) { const o = this.e.ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 440 * Math.pow(2, (base + s - 69) / 12); o.detune.value = side * this.k("detune") * (1 + i * 0.15); o.connect(amp); o.start(at); o.stop(end); this.stops.add(o); o.onended = () => { this.stops.delete(o); if (i === 0 && side === 1) amp.disconnect(); }; } });
  }
  snapshot(): Record<string, unknown> { return { knobs: this.knobs, chord: this.chord, riff: this.riff, move: this.move, time: this.time, chords: this.chords }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    for (const k of Object.keys(DUB_KNOBS) as DubKnob[]) { const v = (o.knobs as Record<string, unknown> | undefined)?.[k]; if (typeof v === "number" && v >= 0 && v <= 1) this.knobs[k] = v; }
    if (CHORDS.some((c) => c.id === o.chord)) this.chord = o.chord as string;
    if (Array.isArray(o.riff) && o.riff.length === 16) this.riff = o.riff.map((c) => (c === "x" || c === "X" ? c : "."));
    if (MOVES[o.move as number]) this.move = o.move as number;
    if (TIMES[o.time as number]) this.time = o.time as number;
    if (typeof o.chords === "boolean") this.chords = o.chords;
  }
}
export const dub = perEngine((e) => new Dub(e), "djsynth.dub.v1");
