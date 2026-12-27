// The steps of a sequenced module, read from the position of the song: a jump or a loop of the deck moves the pattern with it.
// Alone (no song playing) the steps count from the start. A closed module stops.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { deckOf, leadSide } from "./copilot";
import { onModuleGate } from "./moduleGate";
import { StepClock } from "./stepClock";
import { absStep } from "../acidMath";

export class SongSteps {
  private clock: StepClock;
  private marks: { at: number; step: number }[] = [];
  private heard = -1;
  constructor(private e: DJEngine, key: string, onStep: (abs: number, at: number, dur: number) => void, private onStop: () => void) {
    this.clock = new StepClock(e.ctx, () => this.deck.fxClock(), (n, at, dur) => {
      const c = this.deck.fxClock(), abs = c && c.playing !== false && c.nextBeat !== undefined ? absStep(c.nextBeat, c.toNextBeat, at - e.ctx.currentTime, c.bpm, this.clock.stepsPerBeat) : n;
      this.marks.push({ at, step: abs });
      if (this.marks.length > 64) this.marks.shift();
      onStep(abs, at, dur);
    });
    onModuleGate(key, (open) => { if (!open) this.stop(); }, e.lifeSignal);
    e.lifeSignal.addEventListener("abort", () => this.stop(), { once: true });
  }
  get deck(): Deck { return deckOf(this.e, leadSide(this.e)); }
  // where one stem of the song can be listened to alone, or nothing without its stems
  stem(name: string): AudioNode | null { const d = this.deck; return d.stemsActive && d.stemReady ? d.stemTap(d.stemIndex(name)) : null; }
  get on(): boolean { return this.clock.running; }
  get beat(): number { return 60 / (this.clock.bpm || 130); }
  set perBeat(n: number) { if (this.clock.stepsPerBeat === n) return; const on = this.on; this.clock.stop(); this.clock.stepsPerBeat = n; if (on) this.run(); }
  set swing(v: number) { this.clock.swing = v; }
  private run(): void { this.clock.manualBpm = this.deck.effectiveBPM || 130; this.clock.start(this.deck.playing ? "grid" : "bar"); }
  start(): void { if (!this.on) { this.marks = []; this.run(); } }
  stop(): void { this.clock.stop(); this.marks = []; this.heard = -1; this.onStop(); }
  // the step under the ear (they are booked a little ahead), -1 when stopped
  now(): number { const t = this.e.ctx.currentTime; while (this.marks.length && this.marks[0].at <= t) this.heard = this.marks.shift()!.step; return this.heard; }
}
