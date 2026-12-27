// Sérénité: listening to very calm music (ambient, piano, meditation, sleep). A chain in series on the whole mix: infra-bass cut, softened highs, a prepared leveler that goes down
// BEFORE a sudden peak (the level of the piece is read in advance), a slow guard, a breathing guide with an imperceptible volume coupling, a very long dark reverb, a veil of noise
// under the silence, and a descent into sleep that lowers the level, closes the filter and stops the decks. Numbers: lib/calmLevel.ts.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { onModuleGate } from "./moduleGate";
import { jamChanged } from "./jamModules";
import { perEngine, tickEvery } from "./perEngine";
import { pinkNoiseData, crossfadeLoop } from "./ambienceNoise";
import { BREATHS, DEFAULT_SERENITY, SERENITY_KEY, SERENITY_PRESETS, breathAt, breathGain, calmScore, descentAt, levelCurve, rmsEnvelope, scanPeaks, type SerenitySettings } from "../calmLevel";

const lin = (d: number) => Math.pow(10, d / 20);
const HOP = 0.25; // the level of the piece is read in quarters of a second: a peak is placed to within 0.25 s
export interface Curve { key: string; hop: number; rms: number[]; gains: number[]; peaks: { t: number; jumpDb: number }[]; score: number }

function haloImpulse(ctx: BaseAudioContext, rt60 = 10, preDelay = 0.08): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.round(sr * (rt60 + preDelay));
  const ir = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = Math.round(preDelay * sr); i < n; i++) {
      const t = i / sr - preDelay;
      const a = Math.pow(10, (-3 * t) / rt60); // -60 dB at rt60
      const k = 0.08 + 0.9 * Math.exp(-t / 1.5); // the highs die first: a dark tail (damping toward 5 kHz and lower)
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * a * 0.25;
    }
  }
  return ir;
}

export class Serenity {
  s: SerenitySettings = { ...DEFAULT_SERENITY };
  preset = "";
  curve: Curve | null = null;
  status: "idle" | "reading" | "ready" | "none" = "idle";
  private open = true;
  private engaged = false;
  private nodes: { hp: BiquadFilterNode; warm: BiquadFilterNode; soft: BiquadFilterNode; lp: BiquadFilterNode; guard: DynamicsCompressorNode; guardFix: GainNode; level: GainNode; breath: GainNode; descent: GainNode; halo: ConvolverNode; haloHp: BiquadFilterNode; haloGain: GainNode; veil: GainNode; veilSrc: AudioBufferSourceNode | null } | null = null;
  private breathT0 = 0;
  private descentT0: number | null = null;
  private descentMin = 0;
  private curveFor = "";

  constructor(private engine: DJEngine) {
    this.load();
    onModuleGate("serenite", (open) => { this.open = open; this.engage(open); if (!open) this.stopDescent(false); }, engine.lifeSignal);
    tickEvery(engine, 400, () => this.tick());
    this.engage(this.open);
  }

  // ---- settings ----
  private load(): void {
    try {
      const v = JSON.parse(localStorage.getItem(SERENITY_KEY) ?? "null") as { s?: Partial<SerenitySettings>; preset?: string } | null;
      if (v?.s) this.s = { ...DEFAULT_SERENITY, ...v.s };
      this.preset = v?.preset ?? "";
    } catch { /* first visit */ }
  }
  private save(): void { try { localStorage.setItem(SERENITY_KEY, JSON.stringify({ s: this.s, preset: this.preset })); } catch { /* storage blocked */ } }
  set(patch: Partial<SerenitySettings>): void { this.s = { ...this.s, ...patch }; this.preset = ""; this.apply(); this.save(); jamChanged(); }
  usePreset(id: string): void {
    const p = SERENITY_PRESETS.find((x) => x.id === id);
    if (!p) return;
    this.s = { ...p.s };
    this.preset = id;
    this.apply(); this.save(); jamChanged();
  }
  reset(): void { this.s = { ...DEFAULT_SERENITY }; this.preset = ""; this.stopDescent(false); this.apply(); this.save(); jamChanged(); }

  // ---- the chain ----
  private build(): NonNullable<Serenity["nodes"]> {
    const ctx = this.engine.ctx;
    const bq = (type: BiquadFilterType, f: number, q = 0.707) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const hp = bq("highpass", 28), warm = bq("lowshelf", 140), soft = bq("highshelf", 5500), lp = bq("lowpass", 22000);
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -12; guard.knee.value = 6; guard.ratio.value = 3; guard.attack.value = 0.08; guard.release.value = 3; // a slow guard: it only works on loud passages
    const guardFix = ctx.createGain();
    const level = ctx.createGain(), breath = ctx.createGain(), descent = ctx.createGain();
    const halo = ctx.createConvolver(); halo.buffer = haloImpulse(ctx);
    const haloHp = bq("highpass", 120), haloGain = ctx.createGain(); haloGain.gain.value = 0;
    const veil = ctx.createGain(); veil.gain.value = 0;
    hp.connect(warm); warm.connect(soft); soft.connect(lp); lp.connect(guard); guard.connect(guardFix); guardFix.connect(level); level.connect(breath); breath.connect(descent);
    soft.connect(halo); halo.connect(haloHp); haloHp.connect(haloGain); haloGain.connect(descent);
    // the veil of noise: pink, 120 Hz to 7 kHz, under the silence (after the leveler: it must not be pumped)
    const n = Math.round(ctx.sampleRate * 6);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    buf.getChannelData(0).set(crossfadeLoop(pinkNoiseData(n + Math.round(ctx.sampleRate * 0.5)), n, Math.round(ctx.sampleRate * 0.5)).subarray(0, n));
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const vhp = bq("highpass", 120), vlp = bq("lowpass", 7000);
    src.connect(vhp); vhp.connect(vlp); vlp.connect(veil);
    return { hp, warm, soft, lp, guard, guardFix, level, breath, descent, halo, haloHp, haloGain, veil, veilSrc: src };
  }

  // the native compressor adds a make-up gain of its own that no setting turns off: it is measured once and given back, so a quiet piece does not change level
  private async calibrate(): Promise<void> {
    const n = this.nodes;
    if (!n) return;
    try {
      const oc = new OfflineAudioContext(1, 22050, 44100);
      const src = oc.createBufferSource();
      const b = oc.createBuffer(1, 22050, 44100);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = 0.01 * Math.sin(i * 0.0627);
      src.buffer = b;
      const c = oc.createDynamicsCompressor();
      c.threshold.value = -12; c.knee.value = 6; c.ratio.value = 3; c.attack.value = 0.08; c.release.value = 3;
      src.connect(c); c.connect(oc.destination); src.start();
      const out = (await oc.startRendering()).getChannelData(0);
      let a = 0, o = 0;
      for (let i = 4000; i < out.length; i++) { a += d[i] * d[i]; o += out[i] * out[i]; }
      const fix = Math.sqrt(a / Math.max(o, 1e-12));
      if (Number.isFinite(fix) && fix > 0.2 && fix < 1.5) n.guardFix.gain.value = fix;
    } catch { /* no offline context: the guard keeps its make-up */ }
  }

  private engage(on: boolean): void {
    const ins = this.engine.masterInsert;
    if (on && !this.engaged) {
      if (!this.nodes) { this.nodes = this.build(); void this.calibrate(); this.nodes.veilSrc?.start(); }
      const n = this.nodes;
      try { ins.input.disconnect(ins.output); } catch { /* already apart */ }
      ins.input.connect(n.hp);
      n.descent.connect(ins.output);
      n.veil.connect(ins.output);
      this.engaged = true;
      this.apply();
    } else if (!on && this.engaged && this.nodes) {
      const n = this.nodes;
      try { ins.input.disconnect(n.hp); n.descent.disconnect(ins.output); n.veil.disconnect(ins.output); } catch { /* already apart */ }
      ins.input.connect(ins.output);
      this.engaged = false;
    }
  }

  apply(): void {
    const n = this.nodes;
    if (!n || !this.engaged) return;
    const t = this.engine.ctx.currentTime, s = this.s;
    n.warm.gain.setTargetAtTime(s.depth * 4, t, 0.3);
    n.soft.gain.setTargetAtTime(-s.comfort * 8, t, 0.3);
    n.haloGain.gain.setTargetAtTime(s.halo * 0.15, t, 0.5); // up to 15 % wet
    n.veil.gain.setTargetAtTime(lin(-72 + s.veil * 12) * (s.veil > 0 ? 1 : 0), t, 1);
    if (!s.breath) n.breath.gain.setTargetAtTime(1, t, 0.3);
    if (!s.leveler) n.level.gain.setTargetAtTime(1, t, 0.5);
  }

  // ---- the prepared leveler and the breathing, every 400 ms ----
  private tick(): void {
    const n = this.nodes;
    if (!n || !this.engaged || !this.open) return;
    const ctx = this.engine.ctx, now = ctx.currentTime;
    const deck: Deck | null = this.engine.masterDeck() ?? this.engine.deckA;
    // the level of the piece is read in advance (once per piece), in pieces so the page stays alive
    if (deck && deck.audioBuffer && deck.playing) this.read(deck);
    // the leveler: the gain of the next three seconds, from the curve at the song time they will be heard at
    if (this.s.leveler && deck && deck.playing && this.curve && this.curve.key === this.curveFor) {
      const pos = deck.position(), rate = deck.playRate || 1, c = this.curve, g = n.level.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      const depth = this.s.amount; // how far down it may go: the share of the curve's cut (1 = all of the 18 dB it may ask for)
      for (let k = 1; k <= 14; k++) {
        // the lowest gain of the stretch the ramp covers, so a short peak between two points is not stepped over
        const i0 = Math.min(c.gains.length - 1, Math.max(0, Math.floor((pos + (k - 1) * 0.2 * rate) / c.hop)));
        const i1 = Math.min(c.gains.length - 1, Math.max(0, Math.floor((pos + k * 0.2 * rate) / c.hop)));
        let gmin = 1;
        for (let i = i0; i <= i1; i++) gmin = Math.min(gmin, c.gains[i] ?? 1);
        const db = 20 * Math.log10(gmin);
        g.linearRampToValueAtTime(lin(db * (db < 0 ? depth : 1)), now + k * 0.2);
      }
    } else if (this.s.leveler && !(deck && deck.playing)) n.level.gain.setTargetAtTime(1, now, 0.8);
    // the breath: a volume swell of at most a few tenths of a dB, in step with the guide
    if (this.s.breath) {
      const b = BREATHS.find((x) => x.id === this.s.breath)?.b;
      if (b) {
        if (this.breathT0 === 0) this.breathT0 = now;
        const g = n.breath.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(breathGain(now - this.breathT0, b, this.s.breathDepth), now);
        for (let k = 1; k <= 8; k++) g.linearRampToValueAtTime(breathGain(now + k * 0.4 - this.breathT0, b, this.s.breathDepth), now + k * 0.4);
      }
    } else this.breathT0 = 0;
    this.tickDescent(now);
  }

  private async read(deck: Deck): Promise<void> {
    const b = deck.audioBuffer;
    if (!b) return;
    const key = `${deck.origin?.id ?? deck.name}|${b.length}`;
    if (key === this.curveFor || this.status === "reading") return;
    this.curveFor = key;
    this.status = "reading";
    jamChanged();
    try {
      const x = b.getChannelData(0);
      const rms: number[] = [];
      const chunk = Math.round(b.sampleRate * 30);
      for (let a = 0; a < x.length; a += chunk) {
        rms.push(...rmsEnvelope(x.subarray(a, Math.min(x.length, a + chunk)), b.sampleRate, HOP));
        await new Promise((r) => setTimeout(r, 0));
      }
      if (this.curveFor !== key) return;
      this.curve = { key, hop: HOP, rms, gains: levelCurve(rms, HOP), peaks: scanPeaks(rms, HOP), score: calmScore(rms, HOP) };
      this.status = "ready";
    } catch { this.status = "none"; }
    jamChanged();
  }

  // ---- the breath, for the guide ----
  breathNow(): { value: number; phase: "in" | "out"; k: number } | null {
    const b = BREATHS.find((x) => x.id === this.s.breath)?.b;
    return b && this.breathT0 > 0 ? breathAt(this.engine.ctx.currentTime - this.breathT0, b) : null;
  }

  // ---- the descent into sleep ----
  startDescent(): void {
    this.descentT0 = this.engine.ctx.currentTime;
    this.descentMin = this.s.minutes;
    jamChanged();
  }
  stopDescent(restore = true): void {
    if (this.descentT0 === null) return;
    this.descentT0 = null;
    const n = this.nodes;
    if (n && restore) { const t = this.engine.ctx.currentTime; n.descent.gain.cancelScheduledValues(t); n.descent.gain.setTargetAtTime(1, t, 0.4); n.lp.frequency.setTargetAtTime(22000, t, 0.4); }
    jamChanged();
  }
  descentLeft(): number | null { return this.descentT0 === null ? null : Math.max(0, this.descentMin * 60 - (this.engine.ctx.currentTime - this.descentT0)); }
  private tickDescent(now: number): void {
    const n = this.nodes;
    if (!n || this.descentT0 === null) return;
    const d = descentAt(this.descentMin, now - this.descentT0);
    n.descent.gain.setTargetAtTime(lin(d.levelDb), now, 0.4);
    n.lp.frequency.setTargetAtTime(d.cutoffHz, now, 0.4);
    if (d.done) {
      this.engine.deckA.pause();
      this.engine.deckB.pause();
      window.setTimeout(() => this.stopDescent(true), 1500); // the decks are silent: everything comes back for the next piece
      this.descentT0 = null;
      jamChanged();
    }
  }
}

export const serenity = perEngine((engine) => new Serenity(engine), undefined);
