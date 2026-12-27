// The Studio module on the finished mix (after the master effects, before the speakers and every recorder):
// step effects -> 8-band EQ -> width, gain, limiter and meters. Out of the path while the module is closed.
import type { DJEngine } from "./engine";
import { perEngine, tickEvery } from "./perEngine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { createKFilterCoefficients } from "./loudness";
import { BANDS, LANES, PRESETS, bandLevels, designMaster, lastBars, type Model, type StyleId } from "../studioMath";

const MEMORY = 70; // seconds kept by the capture (32 bars at 110 bpm)
const COMPRESSOR_DELAY = 0.006; // the safety limiter before us looks 6 ms ahead
const LISTEN = 10; // seconds of music the assistant hears

export interface Meter { m: number; s: number; i: number; corr: number; inM: number; inS: number; inI: number; peak: number; peakMax: number; gr: number; from: number; at: number }
export interface Capture { id: number; name: string; channels: Float32Array[]; sampleRate: number; bars: number; bpm: number; seconds: number; saved: boolean }
interface Nodes { step: AudioWorkletNode; eq: BiquadFilterNode[]; final: AudioWorkletNode; spectrum: AnalyserNode; scope: [AnalyserNode, AnalyserNode] }

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();
const lin = (db: number) => 10 ** (db / 20);

export class Studio {
  // mastering
  on = false;
  compare = false; // the original, at the same loudness
  style: StyleId = "stream";
  eq = BANDS.map(() => 0);
  gain = 0;
  width = 1;
  mono = 0;
  ceiling = -1;
  model: Model | null = null;
  listening = 0; // 0 = no, else the share heard (0..1)
  message = "";
  // step effects
  stepOn = false;
  steps: number[][] = PRESETS[1].steps.map((r) => [...r]);
  amounts = LANES.map(() => 0.7);
  rate: 1 | 2 = 1; // 1 = the pattern lasts a bar, 2 = two bars
  // captures
  captures: Capture[] = [];

  meter: Meter | null = null;
  ready = false;
  private nodes: Nodes | null = null;
  private clock: { t0: number; len: number; run: boolean } = { t0: 0, len: 0, run: false };
  private grabs = new Map<number, { cap: Capture; done: (c: Capture | null) => void }>();
  private nextId = 1;
  private matched = 0; // the gain of the original while comparing
  private ear: { power: Float64Array; heard: number; then: (levels: number[], lufs: number, corr: number) => void; since: number; e: number; corr: number } | null = null;

  constructor(private engine: DJEngine) {
    onModuleGate("studio", (open) => { if (open) void this.engage(); else this.disengage(); }, engine.lifeSignal);
    void this.engage();
    tickEvery(engine, 100, () => { if (this.nodes) { this.followClock(); this.listenTick(); } });
  }

  // ---- the path ----
  private async engage(): Promise<void> {
    if (this.nodes) return;
    const ctx = this.engine.ctx;
    let p = loaded.get(ctx);
    if (!p) { p = ctx.audioWorklet.addModule("/studio-worklet.js"); loaded.set(ctx, p); }
    try { await p; } catch { loaded.delete(ctx); this.message = "Le Studio n'a pas pu démarrer : ferme puis rouvre le module."; return; }
    if (this.nodes || !moduleOpen("studio")) return;
    const io = { numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" as const };
    const step = new AudioWorkletNode(ctx, "studio-step", { ...io, numberOfInputs: 1 });
    const final = new AudioWorkletNode(ctx, "studio-final", { ...io, numberOfInputs: 2, processorOptions: { k: createKFilterCoefficients(ctx.sampleRate), memory: MEMORY } });
    const eq = BANDS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? "lowshelf" : i === BANDS.length - 1 ? "highshelf" : "peaking";
      b.frequency.value = f; b.Q.value = 0.9; b.gain.value = 0;
      return b;
    });
    const spectrum = ctx.createAnalyser(); spectrum.fftSize = 8192; spectrum.smoothingTimeConstant = 0;
    const split = ctx.createChannelSplitter(2);
    const scope: [AnalyserNode, AnalyserNode] = [ctx.createAnalyser(), ctx.createAnalyser()];
    scope.forEach((a, i) => { a.fftSize = 1024; split.connect(a, i); });
    step.connect(eq[0]); step.connect(final, 0, 1); step.connect(spectrum);
    eq.reduce((a, b) => { a.connect(b); return b; });
    eq[eq.length - 1].connect(final, 0, 0);
    final.connect(split);
    final.port.onmessage = (e: MessageEvent) => { if (e.data.meter) this.meter = e.data.meter; else if (e.data.piece) this.piece(e.data.piece); };
    this.nodes = { step, eq, final, spectrum, scope };
    this.clock = { t0: 0, len: 0, run: false };
    const ins = this.engine.studioInsert;
    try { ins.input.disconnect(ins.output); } catch { /* already apart */ }
    ins.input.connect(step); final.connect(ins.output);
    this.ready = true;
    this.apply(); this.applySteps();
  }

  private disengage(): void {
    const n = this.nodes;
    if (!n) return;
    this.nodes = null; this.ready = false; this.meter = null; this.stepOn = false; this.ear = null; this.listening = 0;
    const ins = this.engine.studioInsert;
    ins.input.disconnect(); ins.input.connect(ins.output);
    n.step.disconnect(); n.eq.forEach((b) => b.disconnect()); n.final.disconnect();
    n.step.port.postMessage({ stop: true }); n.final.port.postMessage({ stop: true });
    for (const g of this.grabs.values()) g.done(null);
    this.grabs.clear();
  }

  // the panel changes settings here; the audio follows
  put(p: Partial<Pick<Studio, "eq" | "gain" | "width" | "mono" | "ceiling" | "steps" | "amounts" | "rate" | "stepOn">>): void {
    Object.assign(this, p);
    this.apply(); this.applySteps();
  }

  // ---- mastering ----
  private apply(): void {
    const n = this.nodes;
    if (!n) return;
    const t = this.engine.ctx.currentTime, live = this.on && !this.compare;
    n.eq.forEach((b, i) => b.gain.setTargetAtTime(live ? this.eq[i] : 0, t, 0.08));
    n.final.port.postMessage({ limit: this.on, ceil: lin(this.ceiling), width: live ? this.width : 1, mono: live ? this.mono : 0, gain: live ? lin(this.gain) : this.on ? lin(this.matched) : 1 });
  }

  setOn(on: boolean): void { this.on = on; this.compare = false; this.apply(); }

  // A/B: the untouched mix is raised to the loudness of the mastered one, so the ear compares the sound and not the volume
  setCompare(on: boolean): void {
    if (on && this.meter && this.meter.s > -60) this.matched = Math.min(12, Math.max(-12, this.meter.s - this.meter.inS));
    this.compare = on;
    this.apply();
  }

  resetMeter(): void { this.nodes?.final.port.postMessage({ reset: true }); }

  private listen(then: (levels: number[], lufs: number, corr: number) => void): void {
    if (!this.nodes) return;
    this.ear = { power: new Float64Array(this.nodes.spectrum.frequencyBinCount), heard: 0, then, since: this.engine.ctx.currentTime, e: 0, corr: 0 };
    this.listening = 0.001; this.message = "";
  }
  cancelListen(): void { this.ear = null; this.listening = 0; }

  private bins: Float32Array<ArrayBuffer> | null = null;
  private listenTick(): void {
    const ear = this.ear, n = this.nodes, m = this.meter;
    if (!ear || !n) return;
    if (m && m.inM > -55) {
      const bins = this.bins ??= new Float32Array(n.spectrum.frequencyBinCount);
      n.spectrum.getFloatFrequencyData(bins);
      for (let i = 0; i < bins.length; i++) if (bins[i] > -160) ear.power[i] += 10 ** (bins[i] / 10);
      ear.heard++; ear.e += 10 ** (m.inM / 10); ear.corr += m.corr;
    } else if (!ear.heard && this.engine.ctx.currentTime - ear.since > 6) {
      this.cancelListen(); this.message = "Rien à écouter : lance un morceau, puis recommence.";
      return;
    }
    this.listening = Math.max(0.001, ear.heard / (LISTEN * 10));
    if (ear.heard >= LISTEN * 10) {
      this.cancelListen();
      ear.then(bandLevels(ear.power, this.engine.ctx.sampleRate), 10 * Math.log10(ear.e / ear.heard), ear.corr / ear.heard);
    } else if (this.engine.ctx.currentTime - ear.since > 60) { this.cancelListen(); this.message = "Écoute interrompue : la musique s'est arrêtée."; }
  }

  private heard: { levels: number[]; lufs: number; corr: number } | null = null;
  get hasHeard(): boolean { return this.heard !== null; }
  assist(): void { this.listen((levels, lufs, corr) => { this.heard = { levels, lufs, corr }; this.design(); this.resetMeter(); }); }
  keepModel(): void { this.listen((levels, lufs) => { this.model = { levels, lufs }; this.message = "Modèle retenu : choisis « Modèle », puis lance l'assistant sur un autre morceau."; }); }
  setStyle(id: StyleId): void { this.style = id; if (this.heard && this.on) this.design(); }
  private design(): void {
    if (!this.heard) return;
    const d = designMaster(this.heard.levels, this.heard.lufs, this.heard.corr, this.style, this.model);
    this.eq = d.eq; this.gain = d.gain; this.width = d.width; this.mono = d.mono;
    this.setOn(true);
  }
  scope(): [AnalyserNode, AnalyserNode] | null { return this.nodes?.scope ?? null; }

  // ---- step effects ----
  private applySteps(): void {
    this.nodes?.step.port.postMessage({ on: this.stepOn, steps: this.steps.flat(), amt: this.amounts });
  }
  // the pattern starts on the first beat of a bar of the leading deck
  private followClock(): void {
    const ctx = this.engine.ctx, c = this.engine.masterDeck()?.fxClock() ?? null, n = this.nodes;
    if (!n) return;
    if (!c || c.playing === false || !(c.bpm > 0)) {
      if (this.clock.run) { this.clock = { ...this.clock, run: false }; n.step.port.postMessage({ clock: this.clock }); }
      return;
    }
    const beat = 60 / c.bpm, len = (beat / 4) * this.rate, span = len * 16;
    const beats = 4 * this.rate, k = (((c.nextBeat ?? 0) % beats) + beats) % beats;
    let t0 = ctx.currentTime + c.toNextBeat - k * beat + COMPRESSOR_DELAY;
    while (t0 > ctx.currentTime) t0 -= span;
    const drift = Math.abs(((t0 - this.clock.t0) / span) - Math.round((t0 - this.clock.t0) / span)) * span;
    if (this.clock.run && Math.abs(len - this.clock.len) < 1e-5 && drift < 0.004) return;
    this.clock = { t0, len, run: true };
    n.step.port.postMessage({ clock: { run: true, t0: Math.round(t0 * ctx.sampleRate), len: len * ctx.sampleRate } });
  }
  stepNow(): number {
    if (!this.clock.run) return -1;
    return ((Math.floor((this.engine.ctx.currentTime - this.clock.t0) / this.clock.len) % 16) + 16) % 16;
  }

  // ---- capture of what has just been played ----
  // bars > 0: the last whole bars; 0: everything kept in memory
  capture(bars: number): Promise<Capture | null> {
    const n = this.nodes, m = this.meter, ctx = this.engine.ctx, sr = ctx.sampleRate;
    if (!n || !m) return Promise.resolve(null);
    const c = this.engine.masterDeck()?.fxClock() ?? null;
    let start = m.from, end = m.at;
    if (bars > 0) {
      if (!c || c.playing === false) { this.message = "Pour capturer des mesures, un morceau doit être en train de jouer."; return Promise.resolve(null); }
      const r = lastBars(ctx.currentTime, c, bars, COMPRESSOR_DELAY + 0.003);
      start = Math.round(r.start * sr); end = Math.round(r.end * sr);
      if (start < m.from) { this.message = `Pas encore ${bars} mesures en mémoire : laisse jouer un peu.`; return Promise.resolve(null); }
    } else start = Math.max(start, end - Math.round((MEMORY - 4) * sr)); // the oldest seconds are being written over
    const len = end - start;
    if (len < sr / 4 || m.m < -90 && m.i < -90) { this.message = "Rien n'a encore été joué."; return Promise.resolve(null); }
    const id = this.nextId++, bpm = c ? Math.round(c.bpm * 10) / 10 : 120, seconds = len / sr;
    const cap: Capture = { id, name: bars > 0 ? `Capture ${bars} mes. ${Math.round(bpm)} BPM` : `Capture ${Math.round(seconds)} s`, channels: [new Float32Array(len), new Float32Array(len)], sampleRate: sr, bars, bpm, seconds, saved: false };
    this.message = "";
    return new Promise((done) => {
      this.grabs.set(id, { cap, done });
      n.final.port.postMessage({ grab: { id, start, end } });
    });
  }
  kept(id: number, ok: boolean): void {
    if (ok) this.captures = this.captures.map((c) => (c.id === id ? { ...c, saved: true } : c));
    else this.message = "Le son n'a pas pu être gardé.";
  }
  private piece(p: { id: number; offset: number; l: Float32Array; r: Float32Array; last: boolean }): void {
    const g = this.grabs.get(p.id);
    if (!g) return;
    g.cap.channels[0].set(p.l, p.offset); g.cap.channels[1].set(p.r, p.offset);
    if (!p.last) return;
    this.grabs.delete(p.id);
    if (g.cap.bars === 0) { // the whole minute: without the silence around the music
      const [l, r] = g.cap.channels, loud = (i: number) => Math.abs(l[i]) + Math.abs(r[i]) > 1e-3;
      let a = 0, b = l.length;
      while (a < b && !loud(a)) a++;
      while (b > a && !loud(b - 1)) b--;
      if (b - a < g.cap.sampleRate / 4) { this.message = "Rien n'a été joué dans la dernière minute."; g.done(null); return; }
      const seconds = (b - a) / g.cap.sampleRate;
      g.cap = { ...g.cap, channels: [l.slice(a, b), r.slice(a, b)], seconds, name: `Capture ${Math.round(seconds)} s` };
    }
    const len = g.cap.channels[0].length, fade = Math.round(g.cap.sampleRate * 0.002);
    for (const ch of g.cap.channels) for (let i = 0; i < fade; i++) { ch[i] *= i / fade; ch[len - 1 - i] *= i / fade; }
    this.captures = [g.cap, ...this.captures].slice(0, 6);
    g.done(g.cap);
  }

  // nothing starts by itself at the next launch: the settings come back, switched off
  snapshot(): Record<string, unknown> {
    return { style: this.style, eq: this.eq, gain: this.gain, width: this.width, mono: this.mono, ceiling: this.ceiling, model: this.model, steps: this.steps, amounts: this.amounts, rate: this.rate };
  }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    const nums = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => typeof x === "number" && Number.isFinite(x));
    const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
    if (nums(o.eq, BANDS.length)) this.eq = o.eq;
    if (nums(o.amounts, LANES.length)) this.amounts = o.amounts;
    if (Array.isArray(o.steps) && o.steps.length === LANES.length && o.steps.every((r) => nums(r, 16))) this.steps = o.steps as number[][];
    const m = o.model as Model | null;
    if (m && nums(m.levels, BANDS.length) && typeof m.lufs === "number") this.model = m;
    if (["stream", "club", "warm", "bright"].includes(String(o.style)) || (o.style === "model" && this.model)) this.style = o.style as StyleId;
    this.gain = num(o.gain, -12, 12, 0); this.width = num(o.width, 0, 2, 1); this.mono = num(o.mono, 0, 1, 0); this.ceiling = num(o.ceiling, -6, -0.1, -1);
    this.rate = o.rate === 2 ? 2 : 1;
  }
}

export const studio = perEngine((engine) => new Studio(engine), "djsynth.studio.v1");
