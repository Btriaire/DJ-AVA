import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { nextGrid } from "./stemJam";
import { moduleOpen } from "./moduleGate";
import { DrumBus, sliceOf } from "./drumBus";
import type { DrumPart } from "../drumKits";
import type { Hit, HitKind } from "../microStems";
import type { Rows } from "../microRhythm";
import {
  applyFidelity,
  calqueOf,
  defaultBus,
  defaultChannels,
  dueEvents,
  eventsOfRows,
  fillEvents,
  humanize,
  rollPositions,
  rowKind,
  swingEvent,
  type BusSet,
  type ChannelSet,
  type DrumEvent,
} from "../drumDeck";

export type DrumSource = "calque" | "groove" | "humeur";

export interface DrumHost {
  engine: DJEngine;
  deck(): Deck;
  hits(): Hit[];
  drums(): AudioBuffer | null;
  kit(): Partial<Record<DrumPart, AudioBuffer>> | null;
  rowsOf(source: "groove" | "humeur"): Rows | null;
  songSwing(): number;
  changed(): void;
}

export class DrumPlayer {
  public source: DrumSource = "calque";
  public fidelity = 1;
  public real = true;
  public follow = true;
  public bar = 0;
  public bars: 1 | 2 | 4 = 1;
  public fillEvery: 0 | 4 | 8 = 0;
  public replaceDrums = true;
  public on = false;
  public channels = defaultChannels();
  public mix = defaultBus();

  private bus: DrumBus | null = null;
  private slices = new Map<number, AudioBuffer>();
  private anchor = 0;
  private donePos = 0;
  private stepSec = 0.125;
  private roll = 0;
  private wasPlaying = false;
  private ducked: { deck: Deck; k: number; back: number } | null = null;

  constructor(private host: DrumHost) {}

  ready(): boolean {
    const src = this.source;
    if (src === "calque") {
      return this.host.hits().length > 0 && this.host.drums() !== null;
    }
    return this.host.kit() !== null && this.host.rowsOf(src) !== null;
  }

  loopSteps(): number {
    return this.source === "calque" ? 16 * this.bars : 16;
  }

  barCount(): number {
    const d = this.host.deck();
    return d.bpm > 0
      ? Math.max(1, Math.floor((d.duration - d.beatGridOffset) / (240 / d.bpm)))
      : 1;
  }

  set(patch: Partial<Pick<DrumPlayer, "source" | "fidelity" | "real" | "follow" | "bar" | "bars" | "fillEvery">>): void {
    const restart = this.on && (
      (patch.source !== undefined && patch.source !== this.source) ||
      (patch.bars !== undefined && patch.bars !== this.bars)
    );
    Object.assign(this, patch);
    const max = Math.max(0, this.barCount() - 1);
    if (this.bar < 0) this.bar = 0;
    if (this.bar > max) this.bar = max;
    if (restart) this.align();
    this.host.changed();
  }

  setChannel(kind: HitKind, patch: Partial<ChannelSet>): void {
    const current = this.channels[kind] as ChannelSet | undefined;
    this.channels = {
      ...this.channels,
      [kind]: {
        ...(current ?? ({} as ChannelSet)),
        ...patch,
      },
    } as typeof this.channels;
    this.host.changed();
  }

  setMix(patch: Partial<BusSet>): void {
    this.mix = { ...this.mix, ...patch };
    this.bus?.apply(this.mix);
    this.host.changed();
  }

  reset(): void {
    this.channels = defaultChannels();
    this.mix = defaultBus();
    this.bus?.apply(this.mix);
    this.host.changed();
  }

  songBar(at: number): number {
    const d = this.host.deck();
    if (this.follow && d.playing && d.bpm > 0) {
      const pos = d.position() + (at - this.host.engine.ctx.currentTime) * d.playRate;
      const b = Math.max(0, Math.floor((pos - d.beatGridOffset) / (240 / d.bpm) + 0.25));
      return b - (b % this.bars);
    }
    return this.bar;
  }

  cycleEvents(cycle: number, startBar: number): DrumEvent[] {
    const d = this.host.deck();
    let base: DrumEvent[];
    if (this.source === "calque") {
      base = applyFidelity(calqueOf(this.host.hits(), d.bpm, d.beatGridOffset, startBar, this.bars), this.fidelity);
    } else {
      const rows = this.host.rowsOf(this.source);
      base = rows ? eventsOfRows(rows) : [];
    }
    const L = this.loopSteps();
    if (this.fillEvery > 0 && ((cycle + 1) * (L / 16)) % this.fillEvery === 0) base = fillEvents(base, L);
    const steps = this.mix.swing * 0.5 + (this.source === "calque" ? 0 : this.host.songSwing());
    return base.map((e, i) => humanize(swingEvent(e, steps), this.mix.human, cycle * 131 + i));
  }

  preview(): { events: DrumEvent[]; steps: number; bar: number } {
    const now = this.host.engine.ctx.currentTime;
    const steps = this.loopSteps();
    const cycle = this.on ? Math.max(0, Math.floor((now - this.anchor) / this.stepSec / steps)) : 0;
    const at = this.on ? this.anchor + cycle * steps * this.stepSec : now;
    const b = this.songBar(at);
    return { events: this.cycleEvents(cycle, b), steps, bar: b };
  }

  playhead(): number | null {
    const now = this.host.engine.ctx.currentTime;
    if (!this.on || now < this.anchor) return null;
    return ((now - this.anchor) / this.stepSec) % this.loopSteps();
  }

  start(): boolean {
    if (!this.ready()) return false;
    if (this.on) return true;
    this.on = true;
    this.wasPlaying = this.host.deck().playing;
    this.align();
    this.duck();
    this.host.changed();
    return true;
  }

  stop(): void {
    if (!this.on) return;
    this.on = false;
    this.roll = 0;
    this.unduck();
    this.host.changed();
  }

  clear(): void {
    this.stop();
    this.slices.clear();
    this.bar = 0;
  }

  setReplace(v: boolean): void {
    this.replaceDrums = v;
    if (this.on) {
      if (v) this.duck();
      else this.unduck();
    }
    this.host.changed();
  }

  setRoll(div: number): void {
    this.roll = div;
    if (div > 0 && !this.on) this.start();
  }

  audition(buf: AudioBuffer, kind: HitKind): void {
    const t = this.host.engine.ctx.currentTime + 0.005;
    this.getBus().fire(buf, t, 0.9, { ...this.channels[kind], mute: false }, this.mix.punch);
    if (kind === "kick" && this.mix.sub > 0) this.getBus().sub(t, this.channels.kick.level * this.mix.sub);
  }

  pump(): void {
    if (!this.on) return;
    if (!moduleOpen("microstems")) { this.stop(); return; }
    const ctx = this.host.engine.ctx;
    const now = ctx.currentTime;
    const d = this.host.deck();
    if (d.playing && !this.wasPlaying) this.align();
    this.wasPlaying = d.playing;
    const bpm = d.bpm > 0 ? d.bpm * (d.playRate || 1) : 120;
    const s = 15 / bpm;
    if (Math.abs(s - this.stepSec) > 1e-7) {
      this.anchor = this.anchor + this.donePos * this.stepSec - this.donePos * s;
      this.stepSec = s;
    }
    if (d.playing && d.bpm > 0) {
      const g = nextGrid(d, 4).at;
      const barDur = 16 * this.stepSec;
      const r = (g - this.anchor) / barDur;
      const err = (r - Math.round(r)) * barDur;
      if (Math.abs(err) > 0.003 && Math.abs(err) < this.stepSec * 2) this.anchor += err;
    }
    const nowPos = (now - this.anchor) / this.stepSec;
    if (this.donePos < nowPos - 2) this.donePos = nowPos;
    const toPos = (now + 0.12 - this.anchor) / this.stepSec;
    if (toPos <= this.donePos) return;
    const L = this.loopSteps();
    const cache = new Map<number, DrumEvent[]>();
    const of = (c: number) => {
      let e = cache.get(c);
      if (!e) {
        e = this.cycleEvents(c, this.songBar(this.anchor + c * L * this.stepSec));
        cache.set(c, e);
      }
      return e;
    };
    for (const due of dueEvents(of, L, this.donePos, toPos)) {
      const t = this.anchor + due.at * this.stepSec;
      if (t >= now - 0.02) this.fire(due.ev, Math.max(now, t));
    }
    if (this.roll > 0) {
      for (const p of rollPositions(this.donePos, toPos, this.roll)) {
        this.fire({ pos: p, row: "snare", vel: 0.85, hit: null }, Math.max(now, this.anchor + p * this.stepSec));
      }
    }
    this.donePos = toPos;
  }

  private align(): void {
    const d = this.host.deck();
    const bpm = d.bpm > 0 ? d.bpm * (d.playRate || 1) : 120;
    this.stepSec = 15 / bpm;
    this.anchor = d.playing && d.bpm > 0 ? nextGrid(d, 4).at : this.host.engine.ctx.currentTime + 0.05;
    this.donePos = 0;
  }

  private getBus(): DrumBus {
    if (!this.bus) {
      this.bus = new DrumBus(this.host.engine.ctx, this.host.engine.masterIn);
      this.bus.apply(this.mix);
    }
    return this.bus;
  }

  private fire(ev: DrumEvent, at: number): void {
    const kind = rowKind(ev.row);
    const ch = this.channels[kind];
    if (ch.mute) return;
    const kitBuf = this.host.kit()?.[ev.row];
    const start = ev.hit ?? (kitBuf ? null : this.host.hits().find((h) => h.kind === kind)?.start ?? null);
    const useSlice = start !== null && (this.real || !kitBuf);
    const buf = useSlice && start !== null ? this.slice(start) : kitBuf;
    if (!buf) return;
    const vel = useSlice && ev.hit !== null ? 1 : ev.vel;
    this.getBus().fire(buf, at, vel, ch, this.mix.punch);
    if (kind === "kick" && this.mix.sub > 0) this.getBus().sub(at, ch.level * ev.vel * this.mix.sub);
  }

  private slice(start: number): AudioBuffer | null {
    const c = this.slices.get(start);
    if (c) return c;
    const src = this.host.drums();
    if (!src) return null;
    const next = this.host.hits().find((h) => h.start > start + 0.01);
    const end = Math.min(next ? next.start - 0.002 : start + 0.6, start + 0.8);
    if (this.slices.size >= 600) this.slices.clear();
    const b = sliceOf(this.host.engine.ctx, src, start, end);
    this.slices.set(start, b);
    return b;
  }

  private duck(): void {
    if (!this.replaceDrums || this.ducked) return;
    const d = this.host.deck();
    const k = d.stemNames.indexOf("drums");
    if (k < 0 || !d.stemsActive) return;
    const back = d.stemSettledVol(k);
    this.ducked = { deck: d, k, back };
    d.rampStemVol(k, back * 0.08, 0.08, true);
  }

  private unduck(): void {
    if (!this.ducked) return;
    this.ducked.deck.rampStemVol(this.ducked.k, this.ducked.back, 0.15, true);
    this.ducked = null;
  }
}
