// Acid 303: one oscillator, a resonant filter kicked by an envelope, accents and slides, on the clock and in the key of the song.
// The voice is the one of Ravebench (Guillaume Monet, MIT), the invented patterns come from Aicd (Michael Ganss, MIT).
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { onModuleGate } from "./moduleGate";
import { deckOf, leadSide } from "./copilot";
import { StepClock } from "./stepClock";
import { FIRST, KNOBS, KNOB_IDS, SHAPES, SLOTS, SOUNDS, STEPS, cleanPattern, distCurve, emptyPattern, invent, minorOf, rootMidi, soundKnobs, stepAt, vary, type KnobId, type Model, type Pattern, type Shape, type Step, type Wave } from "../acidMath";

export const RENEW = [[0, "Jamais"], [2, "2 mesures"], [4, "4 mesures"], [8, "8 mesures"]] as const;
interface Voice { osc: OscillatorNode; f1: BiquadFilterNode; f2: BiquadFilterNode; vca: GainNode; shaper: WaveShaperNode; hp: BiquadFilterNode; out: GainNode; delay: DelayNode; back: GainNode; wet: GainNode }

export class Acid {
  knobs: Record<KnobId, number> = soundKnobs(SOUNDS[0]);
  sound: string | null = SOUNDS[0].id;
  wave: Wave = "sawtooth";
  shape: Shape = "tube";
  oct = 0;
  wild = 1;
  inKey = true;
  renew = 0;
  slot = 0;
  patterns: Pattern[] = Array.from({ length: SLOTS }, (_, i) => structuredClone(FIRST[i] ?? emptyPattern()));
  step = -1; // the step heard now, for the screen
  message = "";
  private v: Voice | null = null;
  private clock: StepClock;
  private open = false;
  private last: Step | null = null;
  private envUntil = 0;
  private bars = 0;
  private marks: { at: number; step: number }[] = [];
  private model: Promise<Model> | null = null;

  constructor(private e: DJEngine) {
    this.clock = new StepClock(e.ctx, () => deckOf(e, leadSide(e)).fxClock(), (n, t, d) => this.onStep(n, t, d));
    onModuleGate("acid", (open) => { if (!open) this.stop(); }, e.lifeSignal);
    e.lifeSignal.addEventListener("abort", () => this.stop(), { once: true });
  }
  get on(): boolean { return this.clock.running; }
  get pattern(): Pattern { return this.patterns[this.slot]; }
  private get key() { return deckOf(this.e, leadSide(this.e)).effectiveKey; }
  get scale(): number[] { return minorOf(this.key?.mode); }
  get keyName(): string | null { return this.key?.name ?? null; }
  private k(id: KnobId): number { return KNOBS[id].val(this.knobs[id]); }

  put(o: Partial<Pick<Acid, "wave" | "shape" | "oct" | "wild" | "inKey" | "renew" | "slot">>): void { Object.assign(this, o); if ("wave" in o || "shape" in o || "oct" in o) this.sound = null; this.apply(); }
  turn(id: KnobId, p: number): void { this.knobs[id] = p; if (id !== "volume" && id !== "echo") this.sound = null; this.apply(); }
  load(id: string): void { const s = SOUNDS.find((x) => x.id === id); if (!s) return; this.knobs = soundKnobs(s); this.wave = s.wave; this.shape = s.shape; this.oct = s.oct; this.sound = id; this.apply(); }
  edit(i: number, o: Partial<Step>): void { this.patterns[this.slot] = this.pattern.map((s, j) => (j === i ? { ...s, ...o } : s)); }
  clear(): void { this.patterns[this.slot] = emptyPattern(); }
  vary(): void { this.patterns[this.slot] = vary(this.pattern, this.scale); }
  async invent(): Promise<void> {
    try {
      this.model ??= fetch("/acid/model.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Model>; });
      const p = invent(await this.model, this.wild, this.inKey ? this.scale : null);
      this.patterns[this.slot] = p; this.message = "";
    } catch { this.model = null; this.message = "Le modèle de motifs n'a pas pu être lu : réessaie."; }
  }

  private build(): Voice {
    const c = this.e.ctx, g = () => c.createGain(), f = () => c.createBiquadFilter();
    const v: Voice = { osc: c.createOscillator(), f1: f(), f2: f(), vca: g(), shaper: c.createWaveShaper(), hp: f(), out: g(), delay: c.createDelay(1.5), back: g(), wet: g() };
    v.f1.type = v.f2.type = "lowpass"; v.f2.Q.value = 0.5; v.hp.type = "highpass"; v.hp.frequency.value = 30;
    v.vca.gain.value = 0; v.shaper.oversample = "2x"; v.out.gain.value = 0; v.wet.gain.value = 0; v.back.gain.value = 0.45;
    v.osc.connect(v.f1).connect(v.f2).connect(v.vca).connect(v.shaper).connect(v.hp).connect(v.out).connect(this.e.mixInput);
    v.out.connect(v.delay).connect(v.back).connect(v.delay); v.delay.connect(v.wet).connect(this.e.mixInput);
    v.osc.start();
    return v;
  }
  private apply(): void {
    const v = this.v; if (!v) return;
    const t = this.e.ctx.currentTime, drive = this.k("drive"), cut = this.k("cutoff"), beat = 60 / (this.clock.bpm || 120);
    v.osc.type = this.wave;
    v.osc.detune.setTargetAtTime(this.oct * 1200, t, 0.01);
    if (t > this.envUntil) v.f1.frequency.setTargetAtTime(cut, t, 0.02);
    v.f2.frequency.setTargetAtTime(cut * 1.4, t, 0.02);
    v.f1.Q.setTargetAtTime(0.7 + this.k("reso") ** 1.5 * 22, t, 0.02);
    const curve = drive > 0.01 ? distCurve(drive, this.shape) : null;
    if (v.shaper.curve !== curve) v.shaper.curve = curve;
    v.out.gain.setTargetAtTime(this.k("volume") ** 2 * 0.7 * (1 - drive * 0.45), t, 0.02);
    v.wet.gain.setTargetAtTime(this.k("echo") * 0.8, t, 0.03);
    v.delay.delayTime.setTargetAtTime(Math.min(1.4, beat * 0.75), t, 0.05);
  }
  start(): void {
    if (this.on) return;
    this.v ??= this.build(); this.bars = 0; this.last = null; this.marks = [];
    this.apply();
    const d = deckOf(this.e, leadSide(this.e));
    this.clock.manualBpm = d.effectiveBPM || 130;
    this.clock.start(d.playing ? "grid" : "bar"); // on a playing song it joins at once: each step is read from the song
  }
  stop(): void {
    this.clock.stop(); this.step = -1; this.marks = []; this.open = false;
    const v = this.v; if (!v) return;
    this.v = null;
    const t = this.e.ctx.currentTime;
    v.vca.gain.cancelScheduledValues(t); v.vca.gain.setTargetAtTime(0, t, 0.01);
    v.wet.gain.cancelScheduledValues(t); v.wet.gain.setTargetAtTime(0, t + 0.1, 0.25);
    v.osc.stop(t + 1.5); v.osc.onended = () => { v.out.disconnect(); v.wet.disconnect(); v.delay.disconnect(); v.back.disconnect(); };
  }
  // the step under the ear (steps are booked a little ahead)
  now(): number { const t = this.e.ctx.currentTime; while (this.marks.length && this.marks[0].at <= t) this.step = this.marks.shift()!.step; return this.step; }

  private onStep(n: number, at: number, dur: number): void {
    const c = deckOf(this.e, leadSide(this.e)).fxClock(), i = c && c.playing !== false && c.nextBeat !== undefined ? stepAt(c.nextBeat, c.toNextBeat, at - this.e.ctx.currentTime, c.bpm) : n % STEPS;
    if (i === 0) { if (this.renew && this.bars && this.bars % this.renew === 0) void this.invent(); this.bars++; this.apply(); }
    this.marks.push({ at, step: i });
    if (this.marks.length > 32) this.marks.shift();
    const s = this.pattern[i], tied = !!this.last?.gate && this.last.slide && this.open;
    this.last = s;
    if (!s.gate) { if (this.open) this.close(at); } else this.note(s, at, dur, tied);
  }
  private note(s: Step, at: number, dur: number, tied: boolean): void {
    const v = this.v; if (!v) return;
    const hz = 440 * Math.pow(2, (rootMidi(this.key?.pitchClass ?? 9) + s.note + 12 * s.oct - 69) / 12), acc = s.acc ? this.k("accent") : 0;
    if (tied) v.osc.frequency.setTargetAtTime(hz, at, this.k("slide") / 3); // slides from the note before, without a new attack
    else {
      v.osc.frequency.cancelScheduledValues(at); v.osc.frequency.setValueAtTime(hz, at);
      const cut = this.k("cutoff"), peak = Math.min(16000, cut * (1 + this.k("env") * 9 * (1 + acc * 0.8))), decay = acc ? Math.min(this.k("decay"), 0.2) : this.k("decay");
      v.f1.frequency.cancelScheduledValues(at); v.f1.frequency.setValueAtTime(peak, at); v.f1.frequency.setTargetAtTime(cut, at + 0.004, decay / 3);
      this.envUntil = at + decay * 2;
      v.vca.gain.cancelScheduledValues(at); v.vca.gain.setTargetAtTime(0.55 + acc * 0.45, at, 0.0015);
    }
    this.open = true;
    if (!s.slide) this.close(at + dur * 0.55);
  }
  private close(at: number): void { this.v?.vca.gain.setTargetAtTime(0, at, 0.008); this.open = false; }

  snapshot(): Record<string, unknown> { return { knobs: this.knobs, sound: this.sound, wave: this.wave, shape: this.shape, oct: this.oct, wild: this.wild, inKey: this.inKey, renew: this.renew, slot: this.slot, patterns: this.patterns }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    const k = (o.knobs ?? {}) as Record<string, unknown>;
    for (const id of KNOB_IDS) { const v = k[id]; if (typeof v === "number" && v >= 0 && v <= 1) this.knobs[id] = v; }
    this.sound = SOUNDS.some((s) => s.id === o.sound) ? (o.sound as string) : null;
    if (o.wave === "square") this.wave = "square";
    if (SHAPES.some((s) => s[0] === o.shape)) this.shape = o.shape as Shape;
    if (o.oct === 1 || o.oct === -1) this.oct = o.oct;
    if (typeof o.wild === "number") this.wild = Math.max(0.3, Math.min(3, o.wild));
    if (typeof o.inKey === "boolean") this.inKey = o.inKey;
    if (RENEW.some((r) => r[0] === o.renew)) this.renew = o.renew as number;
    if (Number.isInteger(o.slot) && (o.slot as number) >= 0 && (o.slot as number) < SLOTS) this.slot = o.slot as number;
    if (Array.isArray(o.patterns)) this.patterns = this.patterns.map((p, i) => cleanPattern((o.patterns as unknown[])[i]) ?? p);
  }
}
export const acid = perEngine((e) => new Acid(e), "djsynth.acid.v1");
