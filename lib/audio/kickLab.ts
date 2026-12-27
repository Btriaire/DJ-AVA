// Kick Lab: a techno kick made to measure, tuned to the song, on its beat, with its rumble and the room it needs in the mix.
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { onModuleGate } from "./moduleGate";
import { deckOf, leadSide } from "./copilot";
import { StepClock } from "./stepClock";
import { cropWav } from "./wavEncode";
import { STEPS, stepAt, type Shape } from "../acidMath";
import { BEATS, KICKS, KICK_IDS, beatOf, shapeOf, tuneTo, type KickKnob, type KickKnobs } from "../kickMath";
import { renderKick } from "./kickRender";

export const LEVELS = { level: ["Volume", 0.8], rumble: ["Grondement", 0.35], dark: ["Clarté", 0.35], pump: ["Pompe", 0.3] } as const;
export type LevelId = keyof typeof LEVELS;
interface Bus { dry: GainNode; send: GainNode; room: ConvolverNode; low: BiquadFilterNode; low2: BiquadFilterNode; duck: GainNode; out: GainNode }

export class KickLab {
  knobs: KickKnobs = { ...KICKS[0].v };
  preset: string | null = KICKS[0].id;
  shape: Shape = KICKS[0].shape;
  note = KICKS[0].note;
  tuned = true; // the tail follows the key of the song
  hide = true; // the song's own kick steps aside (needs its stems)
  fill = false; // a roll at the end of every fourth bar
  level = 0.8; rumble = 0.35; dark = 0.35; pump = 0.3;
  steps: boolean[] = beatOf(BEATS[0][1]);
  step = -1;
  buffer: AudioBuffer | null = null;
  private made = "";
  private making = false;
  private bus: Bus | null = null;
  private live = new Set<AudioBufferSourceNode>();
  private clock: StepClock;
  private marks: { at: number; step: number }[] = [];
  private bars = 0;

  constructor(private e: DJEngine) {
    this.clock = new StepClock(e.ctx, () => deckOf(e, leadSide(e)).fxClock(), (n, t, d) => this.onStep(n, t, d));
    onModuleGate("kicklab", (open) => { if (!open) this.stop(); }, e.lifeSignal);
    e.lifeSignal.addEventListener("abort", () => this.stop(), { once: true });
  }
  get on(): boolean { return this.clock.running; }
  get realNote(): number { return this.tuned ? tuneTo(this.note, deckOf(this.e, leadSide(this.e)).effectiveKey?.pitchClass) : this.note; }
  get hides(): boolean { const d = deckOf(this.e, leadSide(this.e)); return d.stemsActive && d.stemReady && d.stemIndex("drums") >= 0; }

  put(o: Partial<Pick<KickLab, "shape" | "note" | "tuned" | "hide" | "fill" | "level" | "rumble" | "dark" | "pump" | "steps">>): void { Object.assign(this, o); if ("shape" in o || "note" in o) this.preset = null; this.apply(); void this.make(); }
  turn(id: KickKnob, v: number): void { this.knobs = { ...this.knobs, [id]: v }; this.preset = null; void this.make(); }
  load(id: string): void { const k = KICKS.find((x) => x.id === id); if (!k) return; this.knobs = { ...k.v }; this.shape = k.shape; this.note = k.note; this.preset = id; void this.make(); }
  // renders the kick again when something changed; while it computes, the previous one goes on
  async make(): Promise<void> {
    if (this.making) return;
    this.making = true;
    try {
      for (let guard = 0; guard < 50; guard++) {
        const want = JSON.stringify([this.knobs, this.shape, this.realNote]);
        if (want === this.made) break;
        this.buffer = await renderKick(this.knobs, this.realNote, this.shape, this.e.ctx.sampleRate); this.made = want;
      }
    } finally { this.making = false; }
  }

  private build(): Bus {
    const c = this.e.ctx, g = (x: number) => { const n = c.createGain(); n.gain.value = x; return n; }, f = () => { const n = c.createBiquadFilter(); n.type = "lowpass"; return n; };
    const b: Bus = { dry: g(1), send: g(0), room: c.createConvolver(), low: f(), low2: f(), duck: g(0), out: g(0) };
    // the rumble: the kick in a dark room, kept under the next kick
    const ir = c.createBuffer(1, Math.round(c.sampleRate * 0.9), c.sampleRate), d = ir.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-4 * i) / d.length);
    b.room.buffer = ir;
    b.dry.connect(b.out); b.send.connect(b.room).connect(b.low).connect(b.low2).connect(b.duck).connect(b.out); b.out.connect(this.e.mixInput);
    return b;
  }
  private apply(): void {
    const b = this.bus; if (!b) return;
    const t = this.e.ctx.currentTime, hz = 70 * Math.pow(5, this.dark);
    b.out.gain.setTargetAtTime(this.level, t, 0.02); b.send.gain.setTargetAtTime(this.rumble ** 1.5 * 2.6, t, 0.03);
    b.low.frequency.setTargetAtTime(hz, t, 0.03); b.low2.frequency.setTargetAtTime(hz, t, 0.03);
  }
  async start(): Promise<void> {
    await this.make();
    if (this.on || !this.buffer) return;
    this.bus ??= this.build(); this.apply(); this.marks = []; this.bars = 0;
    const d = deckOf(this.e, leadSide(this.e));
    this.clock.manualBpm = d.effectiveBPM || 130;
    this.clock.start(d.playing ? "grid" : "bar");
  }
  stop(): void {
    this.clock.stop(); this.step = -1; this.marks = [];
    const b = this.bus, t = this.e.ctx.currentTime; if (!b) return;
    this.bus = null;
    b.out.gain.cancelScheduledValues(t); b.out.gain.setTargetAtTime(0, t, 0.03);
    for (const s of this.live) try { s.stop(t + 0.2); } catch { /* not started */ }
    this.live.clear();
    setTimeout(() => b.out.disconnect(), 400);
  }
  now(): number { const t = this.e.ctx.currentTime; while (this.marks.length && this.marks[0].at <= t) this.step = this.marks.shift()!.step; return this.step; }
  // one hit to hear it, playing or not
  async tap(): Promise<void> {
    await this.make();
    const alone = !this.bus;
    this.bus ??= this.build(); this.apply();
    this.hit(this.e.ctx.currentTime + 0.01, 0.6);
    if (alone) setTimeout(() => { if (!this.on) this.stop(); }, 2400);
  }
  private hit(at: number, gap: number): void {
    const b = this.bus; if (!b || !this.buffer) return;
    const s = this.e.ctx.createBufferSource(), g = this.e.ctx.createGain();
    s.buffer = this.buffer; s.connect(g).connect(b.dry); g.connect(b.send); s.start(at); this.live.add(s);
    // one kick at a time: the next one cuts this tail
    g.gain.setValueAtTime(1, at + gap); g.gain.linearRampToValueAtTime(0, at + gap + 0.006); s.stop(at + gap + 0.01);
    s.onended = () => { this.live.delete(s); g.disconnect(); };
    b.duck.gain.cancelScheduledValues(at); b.duck.gain.setTargetAtTime(0, at, 0.004); b.duck.gain.setTargetAtTime(1, at + Math.min(0.09, gap * 0.45), 0.05);
  }
  private onStep(n: number, at: number, dur: number): void {
    const d = deckOf(this.e, leadSide(this.e)), c = d.fxClock(), i = c && c.playing !== false && c.nextBeat !== undefined ? stepAt(c.nextBeat, c.toNextBeat, at - this.e.ctx.currentTime, c.bpm) : n % STEPS;
    if (i === 0) { this.bars++; void this.make(); } // the song may have changed key
    this.marks.push({ at, step: i });
    if (this.marks.length > 32) this.marks.shift();
    const roll = this.fill && this.bars % 4 === 0 && i >= 12, on = (k: number) => this.steps[k % STEPS] || (this.fill && this.bars % 4 === 0 && k % STEPS >= 12);
    if (d.playing && this.hide && this.hides && i % 4 === 0) d.duckStemAt(d.stemIndex("drums"), at, 0.97, dur * 1.6);
    if (!this.steps[i] && !roll) return;
    let gap = 1; while (gap < STEPS && !on(i + gap)) gap++;
    this.hit(at, gap * dur);
    if (d.playing && this.pump > 0.01) d.duckAt(at, this.pump * 0.9, Math.min(0.4, gap * dur * 0.7));
  }
  wav(): Blob | null { return this.buffer && cropWav(this.buffer, 0, this.buffer.duration); }

  snapshot(): Record<string, unknown> { return { knobs: this.knobs, preset: this.preset, shape: this.shape, note: this.note, tuned: this.tuned, hide: this.hide, fill: this.fill, level: this.level, rumble: this.rumble, dark: this.dark, pump: this.pump, steps: this.steps }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    const unit = (x: unknown): x is number => typeof x === "number" && x >= 0 && x <= 1, k = (o.knobs ?? {}) as Record<string, unknown>;
    for (const id of KICK_IDS) { const v = k[id]; if (unit(v)) this.knobs[id] = v; }
    for (const id of Object.keys(LEVELS) as LevelId[]) { const v = o[id]; if (unit(v)) this[id] = v; }
    for (const id of ["tuned", "hide", "fill"] as const) { const v = o[id]; if (typeof v === "boolean") this[id] = v; }
    this.preset = KICKS.some((x) => x.id === o.preset) ? (o.preset as string) : null;
    this.shape = shapeOf(o.shape) ?? this.shape;
    if (Number.isInteger(o.note)) this.note = Math.max(26, Math.min(56, o.note as number));
    if (Array.isArray(o.steps) && o.steps.length === STEPS) this.steps = o.steps.map((x) => x === true);
  }
}
export const kickLab = perEngine((e) => new KickLab(e), "djsynth.kicklab.v1", (m) => void m.make());
