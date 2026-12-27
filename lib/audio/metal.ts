// Percussions of a factory: four struck objects, each on a loop of its own length, tuned to the song.
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { SongSteps } from "./songSteps";
import { distCurve, mod, rootMidi } from "../acidMath";
import { DEGREES, SCENES, cleanParts, randomParts, spread, strike, type Part } from "../metalMath";

export const METAL_KNOBS = { volume: ["Volume", 0.7], room: ["Hangar", 0.35], drive: ["Rouille", 0.15], tone: ["Clarté", 0.8], human: ["Vie", 0.3], pump: ["Pompe", 0] } as const;
export type MetalKnob = keyof typeof METAL_KNOBS;
interface Bus { input: GainNode; shaper: WaveShaperNode; low: BiquadFilterNode; send: GainNode; room: ConvolverNode; out: GainNode }

export class Metal {
  parts: Part[] = structuredClone(SCENES[0].parts);
  scene: string | null = SCENES[0].id;
  knobs: Record<MetalKnob, number> = Object.fromEntries(Object.entries(METAL_KNOBS).map(([k, v]) => [k, v[1]])) as Record<MetalKnob, number>;
  steps: SongSteps;
  private bus: Bus | null = null;
  private cache = new Map<string, AudioBuffer>();
  private live = new Set<AudioBufferSourceNode>();
  constructor(private e: DJEngine) { this.steps = new SongSteps(e, "metal", (n, at, dur) => this.onStep(n, at, dur), () => this.off()); }
  get on(): boolean { return this.steps.on; }

  edit(i: number, o: Partial<Part>): void { this.parts = cleanParts(this.parts.map((p, j) => (j === i ? { ...p, ...o } : p)))!; this.scene = null; }
  load(id: string): void { const s = SCENES.find((x) => x.id === id); if (s) { this.parts = structuredClone(s.parts); this.scene = id; } }
  random(): void { this.parts = randomParts(); this.scene = null; }
  turn(k: MetalKnob, v: number): void { this.knobs[k] = v; this.apply(); }
  start(): void { this.bus ??= this.build(); this.apply(); this.steps.start(); }
  stop(): void { this.steps.stop(); }
  tap(i: number): void { const alone = !this.on; this.bus ??= this.build(); this.apply(); this.hit(i, this.e.ctx.currentTime + 0.01, 1); if (alone) setTimeout(() => { if (!this.on) this.off(); }, 3500); }

  private build(): Bus {
    const c = this.e.ctx, g = () => c.createGain(), b: Bus = { input: g(), shaper: c.createWaveShaper(), low: c.createBiquadFilter(), send: g(), room: c.createConvolver(), out: g() };
    const ir = c.createBuffer(2, Math.round(c.sampleRate * 1.8), c.sampleRate); // a hall of bare walls: a few early slaps, then a tail
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-5.5 * i) / d.length) * 0.5; for (const ms of [23, 41, 67, 89]) d[Math.round(((ms + ch * 5) / 1000) * c.sampleRate)] += 1; }
    b.room.buffer = ir; b.low.type = "lowpass"; b.shaper.oversample = "2x"; b.out.gain.value = 0;
    b.input.connect(b.shaper).connect(b.low).connect(b.out).connect(this.e.mixInput); b.low.connect(b.send).connect(b.room).connect(b.out);
    return b;
  }
  private apply(): void {
    const b = this.bus; if (!b) return;
    const t = this.e.ctx.currentTime, k = this.knobs, curve = k.drive > 0.01 ? distCurve(k.drive, "fold") : null;
    if (b.shaper.curve !== curve) b.shaper.curve = curve;
    b.low.frequency.setTargetAtTime(400 * Math.pow(40, k.tone), t, 0.02); b.send.gain.setTargetAtTime(k.room ** 1.5 * 0.5, t, 0.02); b.out.gain.setTargetAtTime(k.volume * 0.8 * (1 - k.drive * 0.4), t, 0.02);
  }
  private off(): void {
    const b = this.bus, t = this.e.ctx.currentTime; if (!b) return;
    this.bus = null; b.out.gain.cancelScheduledValues(t); b.out.gain.setTargetAtTime(0, t, 0.02);
    for (const s of this.live) try { s.stop(t + 0.15); } catch { /* not started */ }
    this.live.clear(); setTimeout(() => b.out.disconnect(), 300);
  }
  private sound(p: Part): AudioBuffer {
    const midi = rootMidi(this.steps.deck.effectiveKey?.pitchClass ?? 9) + (p.mat === "drum" ? 12 : 24) + DEGREES[p.note], key = `${p.mat} ${midi} ${p.decay.toFixed(3)} ${p.damp.toFixed(2)}`, had = this.cache.get(key);
    if (had) return had;
    const sr = this.e.ctx.sampleRate, d = strike(p.mat, 440 * Math.pow(2, (midi - 69) / 12), p.decay, p.damp, sr, midi), b = this.e.ctx.createBuffer(1, d.length, sr);
    b.copyToChannel(d, 0);
    if (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, b); return b;
  }
  private hit(i: number, at: number, vel: number): void {
    const b = this.bus, p = this.parts[i]; if (!b) return;
    const c = this.e.ctx, s = c.createBufferSource(), g = c.createGain(), pan = c.createStereoPanner();
    s.buffer = this.sound(p); g.gain.value = p.vol * vel; pan.pan.value = [0, -0.45, 0.45, 0.15][i];
    s.connect(g).connect(pan).connect(b.input); s.start(at); this.live.add(s); s.onended = () => { this.live.delete(s); pan.disconnect(); };
  }
  private onStep(n: number, at: number, dur: number): void {
    const h = this.knobs.human;
    this.parts.forEach((p, i) => {
      const on = spread(mod(n, p.len), p.hits, p.len, p.rot);
      if (p.mute || !(on || Math.random() < h * 0.06)) return;
      if (on && Math.random() < h * 0.15) return;
      this.hit(i, at + Math.random() * h * 0.012, (on ? 1 : 0.35) * (1 - Math.random() * h * 0.5));
    });
    if (mod(n, 4) === 0 && this.knobs.pump > 0.01 && this.steps.deck.playing) this.steps.deck.duckAt(at, this.knobs.pump * 0.8, dur * 3);
  }
  snapshot(): Record<string, unknown> { return { parts: this.parts, scene: this.scene, knobs: this.knobs }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    this.parts = cleanParts(o.parts) ?? this.parts; this.scene = SCENES.some((s) => s.id === o.scene) ? (o.scene as string) : null;
    for (const k of Object.keys(METAL_KNOBS) as MetalKnob[]) { const v = (o.knobs as Record<string, unknown> | undefined)?.[k]; if (typeof v === "number" && v >= 0 && v <= 1) this.knobs[k] = v; }
  }
}
export const metal = perEngine((e) => new Metal(e), "djsynth.metal.v1");
