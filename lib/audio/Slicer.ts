import { StepClock, type ClockInfo } from "./stepClock";

export type SlicePresetId = "orig" | "rev" | "stutter" | "half" | "double" | "skip" | "shuffle" | "gate";

export const SLICE_PRESETS: { id: SlicePresetId; label: string; title: string }[] = [
  { id: "orig", label: "Original", title: "Rien ne change : le point de départ pour éditer les pas" },
  { id: "rev", label: "Inverse", title: "La mesure rejouée de la fin au début, tranche par tranche" },
  { id: "stutter", label: "Bégaie", title: "Chaque temps répète sa première tranche : bégaiement" },
  { id: "half", label: "Demi", title: "Chaque tranche deux fois : la mesure semble deux fois plus lente" },
  { id: "double", label: "Double", title: "Une tranche sur deux, deux fois : la mesure file deux fois plus vite" },
  { id: "skip", label: "Saut", title: "La fin de chaque temps remplacée par la tranche d'avant : petit accroc" },
  { id: "shuffle", label: "Aléa", title: "Tranches mélangées au hasard, nouveau tirage à chaque clic" },
  { id: "gate", label: "Hache", title: "Une tranche sur deux devient silence : effet hachoir" },
];

export interface SliceDeck {
  playing: boolean;
  audioBuffer: AudioBuffer | null;
  stemsActive: boolean;
  stemReady: boolean;
  stemNames: string[];
  bpm: number | null;
  playbackRate: number;
  beatGridOffset: number;
  sliceInput: AudioNode;
  sliceGate: GainNode;
  position(): number;
  fxClock(): ClockInfo | null;
  getStemBuffer(i: number): AudioBuffer | null;
  stemSliceGate(i: number): GainNode | null;
  stemSliceInput(i: number): AudioNode | null;
}

export interface SlicerState {
  slices: 8 | 16;
  pattern: number[];
  barShift: number;
  target?: number;
  len?: number;
  edge?: number;
  swing?: number;
  holes?: number;
  pitch?: number;
  bed?: number;
}

// TROU: whether a slice is left out, drawn once per bar and slot from a fixed hash (the same bar always draws the same holes,
// so a loop that is replayed is not different each time, and a new bar breathes differently from the last one)
export function holeAt(bar: number, slot: number, p: number): boolean {
  if (!(p > 0)) return false;
  let h = (Math.imul(Math.floor(bar) | 0, 374761393) + Math.imul(slot | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967296) < Math.min(1, p);
}

// SWING: the odd steps start late by this share of a step and end where the next one starts (no overlap)
export function swingTiming(slot: number, stepDur: number, swing: number): { delay: number; dur: number } {
  const sw = Math.max(0, Math.min(0.33, Number.isFinite(swing) ? swing : 0));
  if (slot % 2 === 0 || sw === 0) return { delay: 0, dur: stepDur };
  return { delay: stepDur * sw, dur: stepDur * (1 - sw) };
}

// The envelope of one slice: LONGUEUR is how much of its step it sounds (a gate), ARRONDI how long its edges are
// (2 ms of click-free edge at 0, 25 ms at 1, never more than a third of the sounding time on each side).
export function sliceEnv(stepDur: number, len: number, edge: number): { attack: number; hold: number; release: number } {
  const l = Math.max(0.1, Math.min(1, Number.isFinite(len) ? len : 1));
  const e = Math.max(0, Math.min(1, Number.isFinite(edge) ? edge : 0));
  const sounding = Math.max(0.004, stepDur * l);
  const ramp = Math.min(0.002 + 0.023 * e, sounding / 3);
  return { attack: ramp, hold: sounding - 2 * ramp, release: ramp };
}

export class Slicer {
  readonly ctx: BaseAudioContext;
  readonly deck: SliceDeck;
  readonly clock: StepClock;
  slicesN: 8 | 16 = 8;
  pattern: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  shift = 0;
  engagedFlag = false;
  momentary = false;
  holdIdx: number | null = null;
  gated = false;
  currentSlot = -1;
  onSlot: ((slot: number) => void) | null = null;
  scheduled: { src: AudioBufferSourceNode; start: number }[] = [];
  target = -1;
  len = 1; // 0.1..1 share of each step that sounds
  edge = 0.04; // 0..1 how rounded the edges of a slice are: about 3 ms by default, never a click
  swing = 0; // 0..0.33
  holes = 0; // 0..1 chance that a slice is left out
  pitch = 0; // -12..12 semitones, the module alone
  bed = 0; // 0..0.6 DOUCEUR: how much of the original stays under the slices (0 = it goes away completely)
  private gateRef: GainNode | null = null;
  private inputRef: AudioNode | null = null;

  constructor(ctx: BaseAudioContext, deck: SliceDeck) {
    this.ctx = ctx;
    this.deck = deck;
    this.clock = new StepClock(ctx, () => deck.fxClock(), (n, t, d) => this.onClockStep(t, d));
    this.clock.stepsPerBeat = 2;
  }

  private stemOn(): boolean {
    return this.target >= 0 && this.deck.stemsActive && this.deck.stemReady && !!this.deck.getStemBuffer(this.target);
  }

  private buf(): AudioBuffer | null {
    return this.stemOn() ? this.deck.getStemBuffer(this.target) : this.deck.audioBuffer;
  }

  private gateNode(): GainNode {
    return (this.stemOn() ? this.deck.stemSliceGate(this.target) : null) ?? this.deck.sliceGate;
  }

  private inputNode(): AudioNode {
    return (this.stemOn() ? this.deck.stemSliceInput(this.target) : null) ?? this.deck.sliceInput;
  }

  private onClockStep(time: number, stepDur: number): void {
    if (!this.engagedFlag) return;
    if (!this.deck.playing || !this.buf() || !this.deck.bpm) {
      this.release();
      return;
    }

    if (!this.gated) {
      this.gated = true;
      const g = this.gateRef!.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setValueAtTime(1, Math.max(this.ctx.currentTime, time - 0.002));
      g.linearRampToValueAtTime(this.bed, time);
    }

    const buf = this.buf()!;
    const rate = this.deck.playbackRate;
    const sliceTrack = (60 / this.deck.bpm) * 4 / this.slicesN;
    const posAt = this.deck.position() + (time - this.ctx.currentTime) * rate;
    const grid = Math.round((posAt - this.deck.beatGridOffset) / sliceTrack);
    const shiftSlices = Math.round(this.shift * this.slicesN / 4);
    const slot = (((grid - shiftSlices) % this.slicesN) + this.slicesN) % this.slicesN;

    this.currentSlot = slot;
    if (this.onSlot) {
      setTimeout(() => this.onSlot?.(slot), Math.max(0, (time - this.ctx.currentTime) * 1000));
    }

    const want = this.holdIdx !== null ? this.holdIdx : this.pattern[slot];
    if (want < 0) return;
    if (this.holdIdx === null && holeAt(Math.floor(grid / this.slicesN), slot, this.holes)) return;

    const base = this.deck.beatGridOffset + grid * sliceTrack;
    const startTrack = base + (want - slot) * sliceTrack;
    if (startTrack < 0 || startTrack + sliceTrack > buf.duration) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * Math.pow(2, this.pitch / 12);

    const sw = swingTiming(slot, stepDur, this.swing);
    time += sw.delay;
    stepDur = sw.dur;
    const g = this.ctx.createGain();
    const env = sliceEnv(stepDur, this.len, this.edge);
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(1, time + env.attack);
    g.gain.setValueAtTime(1, time + env.attack + env.hold);
    g.gain.linearRampToValueAtTime(0, time + env.attack + env.hold + env.release);

    src.connect(g);
    g.connect(this.inputRef!);
    src.start(time, startTrack, sliceTrack + 0.02);
    src.stop(time + stepDur + 0.01);

    const entry = { src, start: time };
    this.scheduled.push(entry);
    src.onended = () => {
      this.scheduled = this.scheduled.filter(e => e !== entry);
      src.disconnect();
      g.disconnect();
    };
  }

  // the audio the Slicer is cutting right now (the chosen stem, else the whole song): the panel draws its slices from it
  sourceBuffer(): AudioBuffer | null { return this.buf(); }

  engage(): boolean {
    if (this.engagedFlag) return true;
    const buf = this.buf();
    if (!this.deck.playing || !buf || !this.deck.bpm) return false;

    this.engagedFlag = true;
    this.momentary = false;
    this.gated = false;
    this.gateRef = this.gateNode();
    this.inputRef = this.inputNode();
    this.clock.stepsPerBeat = this.slicesN / 4;
    this.clock.start("grid");
    return true;
  }

  release(): void {
    if (!this.engagedFlag) return;

    this.engagedFlag = false;
    this.momentary = false;
    this.holdIdx = null;

    const rt = this.clock.nextGrid(this.clock.stepsPerBeat);
    this.clock.stop();

    for (const entry of this.scheduled) {
      if (entry.start >= rt) {
        try { entry.src.stop(); } catch {}
      }
    }

    const g = (this.gateRef ?? this.deck.sliceGate).gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    if (this.gated) {
      g.setValueAtTime(0, rt);
      g.linearRampToValueAtTime(1, rt + 0.003);
    } else {
      g.setValueAtTime(1, this.ctx.currentTime);
    }
    this.gated = false;
    this.currentSlot = -1;
  }

  toggle(): boolean {
    if (this.engagedFlag) {
      this.release();
      return false;
    }
    return this.engage();
  }

  holdSlice(i: number): void {
    const wasEngaged = this.engagedFlag;
    if (!wasEngaged && !this.engage()) return;
    this.momentary = !wasEngaged;
    this.holdIdx = Math.max(0, Math.min(i, this.slicesN - 1));
  }

  releaseHold(): void {
    this.holdIdx = null;
    if (this.momentary) {
      this.momentary = false;
      this.release();
    }
  }

  setLen(v: number): void { this.len = Math.max(0.1, Math.min(1, Number.isFinite(v) ? v : 1)); }
  setSwing(v: number): void { this.swing = Math.max(0, Math.min(0.33, Number.isFinite(v) ? v : 0)); }
  setHoles(v: number): void { this.holes = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)); }
  setPitch(v: number): void { this.pitch = Math.max(-12, Math.min(12, Number.isFinite(v) ? Math.round(v) : 0)); }
  // what step `slot` plays: a slice 0..slices-1, or -1 for silence
  setStep(slot: number, v: number): void {
    if (slot < 0 || slot >= this.slicesN) return;
    this.pattern[slot] = Math.max(-1, Math.min(this.slicesN - 1, Math.round(v)));
  }

  setBed(v: number): void {
    this.bed = Math.max(0, Math.min(0.6, Number.isFinite(v) ? v : 0));
    if (this.gated && this.gateRef) this.gateRef.gain.setTargetAtTime(this.bed, this.ctx.currentTime, 0.05);
  }

  get slices(): 8 | 16 { return this.slicesN; }
  setSlices(n: 8 | 16): void {
    this.slicesN = n;
    this.pattern = Array(16).fill(0).map((_, i) => i < n ? i : -1);
    this.clock.stepsPerBeat = n / 4;
  }

  get barShift(): number { return this.shift; }
  setBarShift(n: number): void {
    this.shift = Math.max(0, Math.min(3, n));
  }

  get engaged(): boolean { return this.engagedFlag; }
  listen(cb: ((slot: number) => void) | null): void { this.onSlot = cb; }
  get holding(): number | null { return this.holdIdx; }

  cycleStep(slot: number, dir: 1 | -1 = 1): void {
    const v = this.pattern[slot];
    if (dir === 1) {
      this.pattern[slot] = v + 1 > this.slicesN - 1 ? -1 : v + 1;
    } else {
      this.pattern[slot] = v - 1 < -1 ? this.slicesN - 1 : v - 1;
    }
  }

  applyPreset(id: SlicePresetId): void {
    const N = this.slicesN;
    const g = N / 4;
    const pattern = [...this.pattern];

    switch (id) {
      case "orig":
        for (let i = 0; i < N; i++) pattern[i] = i;
        break;
      case "rev":
        for (let i = 0; i < N; i++) pattern[i] = N - 1 - i;
        break;
      case "stutter":
        for (let i = 0; i < N; i++) pattern[i] = Math.floor(i / g) * g;
        break;
      case "half":
        for (let i = 0; i < N; i++) pattern[i] = Math.floor(i / 2);
        break;
      case "double":
        for (let i = 0; i < N; i++) pattern[i] = (i * 2) % N;
        break;
      case "skip":
        for (let i = 0; i < N; i++) pattern[i] = i % 4 === 3 ? i - 1 : i;
        break;
      case "shuffle":
        for (let i = N - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pattern[i], pattern[j]] = [pattern[j], pattern[i]];
        }
        break;
      case "gate":
        for (let i = 0; i < N; i++) pattern[i] = i % 2 === 0 ? i : -1;
        break;
    }

    this.pattern = pattern;
  }

  exportState(): SlicerState {
    return {
      slices: this.slicesN,
      pattern: [...this.pattern],
      barShift: this.shift,
      target: this.target,
      len: this.len,
      edge: this.edge,
      swing: this.swing,
      holes: this.holes,
      pitch: this.pitch,
      bed: this.bed,
    };
  }

  importState(partial: Partial<SlicerState>): void {
    if (partial.slices !== undefined) this.setSlices(partial.slices);
    if (partial.pattern !== undefined) this.pattern = [...partial.pattern];
    if (partial.barShift !== undefined) this.setBarShift(partial.barShift);
    if (partial.target !== undefined) this.setTarget(partial.target);
    if (typeof partial.len === "number") this.len = Math.max(0.1, Math.min(1, partial.len));
    if (typeof partial.edge === "number") this.edge = Math.max(0, Math.min(1, partial.edge));
    if (typeof partial.swing === "number") this.swing = Math.max(0, Math.min(0.33, partial.swing));
    if (typeof partial.holes === "number") this.holes = Math.max(0, Math.min(1, partial.holes));
    if (typeof partial.bed === "number") this.bed = Math.max(0, Math.min(0.6, partial.bed));
    if (typeof partial.pitch === "number") this.pitch = Math.max(-12, Math.min(12, Math.round(partial.pitch)));
  }

  panic(): void {
    this.release();
    for (const entry of this.scheduled) {
      try { entry.src.stop(); } catch {}
    }
    this.scheduled = [];
    const g = (this.gateRef ?? this.deck.sliceGate).gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setValueAtTime(1, this.ctx.currentTime);
  }

  setTarget(i: number): void {
    if (this.engagedFlag) {
      this.release();
    }
    this.target = i;
  }
}

// runnable check: a stem target slices that stem (its buffer, gate and input) and falls back to the whole deck when the stems are off
export function slicerTest(): void {
  const node = (n: string) => ({ n, gain: { value: 1 } }) as unknown as GainNode;
  const mix = { duration: 10 } as AudioBuffer, drums = { duration: 10 } as AudioBuffer;
  const deck = {
    playing: true, audioBuffer: mix, bpm: 120, playbackRate: 1, beatGridOffset: 0, position: () => 0, fxClock: () => null,
    sliceInput: node("in"), sliceGate: node("gate"), stemsActive: true, stemReady: true, stemNames: ["drums"],
    getStemBuffer: (i: number) => (i === 0 ? drums : null), stemSliceGate: () => node("sgate"), stemSliceInput: () => node("sin"),
  } as unknown as SliceDeck;
  const s = new Slicer({ currentTime: 0 } as BaseAudioContext, deck) as unknown as { setTarget(i: number): void; buf(): AudioBuffer; gateNode(): { n: string }; inputNode(): { n: string } };
  s.setTarget(0);
  if (s.buf() !== drums || s.gateNode().n !== "sgate" || s.inputNode().n !== "sin") throw new Error("slicer stem target");
  (deck as { stemsActive: boolean }).stemsActive = false;
  if (s.buf() !== mix || s.gateNode().n !== "gate" || s.inputNode().n !== "in") throw new Error("slicer fallback");
  // the slice envelope: full length keeps the old 2 ms edges, a gate shortens the sound, rounded edges lengthen the ramps
  const full = sliceEnv(0.25, 1, 0);
  if (Math.abs(full.attack - 0.002) > 1e-9 || Math.abs(full.attack + full.hold + full.release - 0.25) > 1e-9) throw new Error("slice envelope full");
  const gate = sliceEnv(0.25, 0.4, 0);
  if (Math.abs(gate.attack + gate.hold + gate.release - 0.1) > 1e-9) throw new Error("slice envelope gate");
  const soft = sliceEnv(0.25, 1, 1);
  if (Math.abs(soft.attack - 0.025) > 1e-9) throw new Error("slice envelope rounded");
  const tiny = sliceEnv(0.01, 0.5, 1);
  if (tiny.attack > tiny.attack + tiny.hold + tiny.release || tiny.attack * 3 > 0.005 + 1e-9 || !Number.isFinite(tiny.hold)) throw new Error("slice envelope short step");
  const bad = sliceEnv(0.25, Number.NaN, -4);
  if (bad.attack !== 0.002) throw new Error("slice envelope bad input");
  // holes: none at 0, all at 1, about p in between, the same draw for the same bar and slot, another draw for another bar
  let hit = 0, total = 0, same = true, differs = false;
  for (let bar = 0; bar < 200; bar++) for (let slot = 0; slot < 16; slot++) { total++; if (holeAt(bar, slot, 0.3)) hit++; if (holeAt(bar, slot, 0.3) !== holeAt(bar, slot, 0.3)) same = false; if (holeAt(bar, slot, 0.3) !== holeAt(bar + 1, slot, 0.3)) differs = true; }
  if (holeAt(3, 4, 0) || !holeAt(3, 4, 1) || !same || !differs || Math.abs(hit / total - 0.3) > 0.04) throw new Error(`slicer holes: ${(hit / total).toFixed(3)}`);
  // swing: even steps untouched, odd steps late and shortened so they end on the next step
  const e0 = swingTiming(0, 0.25, 0.2), o1 = swingTiming(1, 0.25, 0.2);
  if (e0.delay !== 0 || e0.dur !== 0.25 || Math.abs(o1.delay - 0.05) > 1e-9 || Math.abs(o1.delay + o1.dur - 0.25) > 1e-9) throw new Error("slicer swing");
  if (swingTiming(1, 0.25, 9).delay > 0.25 * 0.33 + 1e-9 || swingTiming(1, 0.25, Number.NaN).delay !== 0) throw new Error("slicer swing bounds");
}
