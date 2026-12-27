// Breaks: jungle, drum and bass and hardcore drums over the song, on its beat, with its own hits or a drum machine.
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { DRUM_KITS, DrumMachine, type DrumKit, type DrumVoice } from "./DrumMachine";
import { microStems } from "./microStems";
import type { HitKind } from "../microStems";
import { SongSteps } from "./songSteps";
import { distCurve, mod } from "../acidMath";
import { BREAKS, LANES, LEN, breakOf, chop, chopped, ofStyle, type Lane } from "../breakPatterns";

export const BREAK_KNOBS = { volume: ["Volume", 0.75], pitch: ["Hauteur", 0.5], drive: ["Saturation", 0.2], tone: ["Clarté", 1], ghosts: ["Fantômes", 0.5], swing: ["Swing", 0] } as const;
export type BreakKnob = keyof typeof BREAK_KNOBS;
export const FILLS = [[0, "Jamais"], [4, "4 mesures"], [8, "8 mesures"]] as const;
interface Bus { dm: DrumMachine; input: GainNode; shaper: WaveShaperNode; low: BiquadFilterNode; out: GainNode }
const TAKE: Record<"kick" | "snare" | "hat" | "extra", HitKind> = { kick: "kick", snare: "snare", hat: "hat", extra: "open" };
const VOICE = { ride: "hato", tom: "tom", rim: "rim" } as const;

export class Breaks {
  id = "amen_bars_1_2";
  kit: DrumKit | "song" = "sp1200";
  knobs: Record<BreakKnob, number> = Object.fromEntries(Object.entries(BREAK_KNOBS).map(([k, v]) => [k, v[1]])) as Record<BreakKnob, number>;
  mutes: Partial<Record<Lane, boolean>> = {};
  replace = true; // the drums of the song step aside (needs its stems)
  chain = false; // goes through the breaks of the style
  fillEvery = 8;
  double = false;
  cut: number[] | null = null;
  roll = false; // held: a snare roll
  fillNow = false; // held: a fill
  steps: SongSteps;
  private bus: Bus | null = null;
  private live = new Set<AudioBufferSourceNode>();
  private takes = 0;
  private fill = "";

  constructor(private e: DJEngine) { this.steps = new SongSteps(e, "breaks", (n, at, dur) => this.onStep(n, at, dur), () => this.off()); }
  get on(): boolean { return this.steps.on; }
  get songKit(): boolean { return microStems(this.e).kitReady(); }
  get hides(): boolean { return !!this.steps.stem("drums"); }
  now(): number { const n = this.steps.now(); return n < 0 ? -1 : mod(n, LEN); }

  put(o: Partial<Pick<Breaks, "id" | "kit" | "mutes" | "replace" | "chain" | "fillEvery" | "double" | "cut" | "roll" | "fillNow">>): void {
    Object.assign(this, o);
    if (o.fillNow) this.pickFill();
    this.steps.perBeat = this.double ? 8 : 4; this.apply();
  }
  turn(k: BreakKnob, v: number): void { this.knobs[k] = v; this.apply(); }
  hack(amount = 0.6): void { this.cut = chop(amount, Math.random); }
  start(): void { this.bus ??= this.build(); this.apply(); this.steps.start(); }
  stop(): void { this.steps.stop(); }

  private build(): Bus {
    const c = this.e.ctx, b: Bus = { dm: new DrumMachine(c, () => null), input: c.createGain(), shaper: c.createWaveShaper(), low: c.createBiquadFilter(), out: c.createGain() };
    b.low.type = "lowpass"; b.shaper.oversample = "2x"; b.out.gain.value = 0;
    b.dm.out.connect(b.input); b.input.connect(b.shaper).connect(b.low).connect(b.out).connect(this.e.mixInput);
    return b;
  }
  private apply(): void {
    this.steps.swing = this.knobs.swing * 0.5;
    const b = this.bus; if (!b) return;
    const t = this.e.ctx.currentTime, k = this.knobs, curve = k.drive > 0.01 ? distCurve(k.drive, "tube") : null;
    if (b.shaper.curve !== curve) b.shaper.curve = curve;
    b.low.frequency.setTargetAtTime(300 * Math.pow(60, k.tone), t, 0.02);
    b.out.gain.setTargetAtTime(k.volume * 1.1 * (1 - k.drive * 0.4), t, 0.02);
    if (this.kit !== "song") b.dm.kit = this.kit;
    for (const v of ["kick", "snare", "hatc", "hato", "tom", "rim"] as DrumVoice[]) b.dm.setVoiceTune(v, k.pitch * 2 - 1);
  }
  private off(): void {
    this.roll = this.fillNow = false;
    const b = this.bus, t = this.e.ctx.currentTime; if (!b) return;
    this.bus = null;
    b.out.gain.cancelScheduledValues(t); b.out.gain.setTargetAtTime(0, t, 0.015);
    for (const s of this.live) try { s.stop(t + 0.1); } catch { /* not started */ }
    this.live.clear();
    setTimeout(() => { b.out.disconnect(); b.dm.dispose?.(); }, 300);
  }
  private pickFill(): void { const f = ofStyle("fill"); this.fill = f[Math.floor(Math.random() * f.length)].id; }

  private play(lane: "kick" | "snare" | "hat" | "extra", voice: DrumVoice, vel: number, at: number): void {
    const b = this.bus; if (!b) return;
    const bank = this.kit === "song" ? microStems(this.e).hits : null, takes = bank?.[TAKE[lane]].length ? bank[TAKE[lane]] : bank && lane === "extra" ? bank.hat : null;
    if (!takes?.length) { b.dm.hit(voice, vel, at); return; }
    const s = this.e.ctx.createBufferSource(), g = this.e.ctx.createGain();
    s.buffer = takes[this.takes++ % Math.min(4, takes.length)].buffer; s.playbackRate.value = Math.pow(2, this.knobs.pitch * 2 - 1);
    g.gain.value = vel; s.connect(g).connect(b.input); s.start(at); this.live.add(s);
    s.onended = () => { this.live.delete(s); g.disconnect(); };
  }
  private onStep(n: number, at: number, dur: number): void {
    const step = mod(n, LEN), bar = Math.floor(n / 16), every = this.fillEvery;
    if (step === 0) {
      if (this.chain) { const l = ofStyle(breakOf(this.id).style); this.id = l[mod(Math.floor(n / LEN), l.length)].id; }
      this.pickFill();
    }
    const d = this.steps.deck;
    if (d.playing && this.replace && this.hides) d.duckStemAt(d.stemIndex("drums"), at, 0.98, dur * 6); // renewed at each step, comes back alone when the break stops
    if (this.roll) { for (const [k, v] of [[0, 0.75], [0.5, 0.55]]) this.play("snare", "snare", v + (mod(n, 8) / 8) * 0.2, at + dur * k); if (!this.mutes.kick && n % 4 === 0) this.play("kick", "kick", 0.9, at); return; }
    const filling = this.fillNow || (every > 0 && mod(bar, every) === every - 1), b = filling && this.fill ? breakOf(this.fill) : breakOf(this.id), i = filling ? 16 + (step % 16) : chopped(this.cut, step);
    for (const [lane] of LANES) {
      const c = b.rows[lane][i];
      if (c === "." || this.mutes[lane]) continue;
      if (c === "g") { if (this.knobs.ghosts > 0.02) this.play("snare", "snare", this.knobs.ghosts * 0.6, at); }
      else if (lane === "hat") this.play("hat", "hatc", step % 4 === 0 ? 0.7 : 0.5, at);
      else if (lane === "extra") this.play("extra", VOICE[b.extraVoice], b.extraVoice === "ride" ? 0.3 : 0.6, at);
      else this.play(lane, lane, lane === "kick" ? 1 : 0.95, at);
    }
  }

  snapshot(): Record<string, unknown> { return { id: this.id, kit: this.kit, knobs: this.knobs, mutes: this.mutes, replace: this.replace, chain: this.chain, fillEvery: this.fillEvery, double: this.double, cut: this.cut }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    if (BREAKS.some((b) => b.id === o.id)) this.id = o.id as string;
    if (o.kit === "song" || DRUM_KITS.some((k) => k.id === o.kit)) this.kit = o.kit as DrumKit | "song";
    for (const k of Object.keys(BREAK_KNOBS) as BreakKnob[]) { const v = (o.knobs as Record<string, unknown> | undefined)?.[k]; if (typeof v === "number" && v >= 0 && v <= 1) this.knobs[k] = v; }
    for (const [l] of LANES) if ((o.mutes as Record<string, unknown> | undefined)?.[l] === true) this.mutes[l] = true;
    for (const k of ["replace", "chain", "double"] as const) { const v = o[k]; if (typeof v === "boolean") this[k] = v; }
    if (FILLS.some((f) => f[0] === o.fillEvery)) this.fillEvery = o.fillEvery as number;
    if (Array.isArray(o.cut) && o.cut.length === LEN / 2 && o.cut.every((v) => Number.isInteger(v) && v >= 0 && v < LEN / 2)) this.cut = o.cut as number[];
    this.put({});
  }
}
export const breaks = perEngine((e) => new Breaks(e), "djsynth.breaks.v1");
