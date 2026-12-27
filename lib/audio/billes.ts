// Billes: melodies drawn by lot in the key of the song (Marbles), struck on strings, bars and bells (Rings) that the song itself can make ring.
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { SongSteps } from "./songSteps";
import { NO_START, closeRig, isFeed, openRig, readKnobs, type FeedId, type Rig } from "./mutable";
import { BILLES_KNOBS, BODY_KNOBS, MAJOR, MATTERS, MINOR, Marbles, TUNINGS, hertz, type Ball, type BillesKnob, type BodyKnob } from "../billesMath";
import { mod, rootMidi } from "../acidMath";

export const DIVISIONS = [["Croches", 2], ["Triolets", 3], ["Doubles", 4]] as const;
export const TRACE = 32;

export class Billes {
  knobs = Object.fromEntries(Object.entries(BILLES_KNOBS).map(([k, v]) => [k, v.def])) as Record<BillesKnob, number>;
  body = Object.fromEntries(Object.entries(BODY_KNOBS).map(([k, v]) => [k, v[1]])) as Record<BodyKnob, number>;
  matter: string | null = "corde";
  length = 8;
  division = 4;
  melody = true;
  tuning = "accord";
  source: FeedId | null = null; // what makes the strings ring besides the marbles
  strings = 0.6;
  message = "";
  trace: { step: number; balls: (Ball | null)[] }[] = [];
  steps: SongSteps;
  private marbles = new Marbles();
  private rig: Rig | null = null;
  private turnNo = 0;
  constructor(private e: DJEngine) { this.load("corde"); this.steps = new SongSteps(e, "billes", (n, at) => this.onStep(n, at), () => this.off()); }
  get on(): boolean { return this.steps.on; }
  private get minor(): boolean { return (this.steps.deck.effectiveKey?.mode ?? "minor") === "minor"; }
  private root(low: number): number { return rootMidi(this.steps.deck.effectiveKey?.pitchClass ?? 9, low); }

  async start(): Promise<void> {
    if (this.on) return;
    const no = ++this.turnNo; this.message = ""; this.trace = []; this.steps.perBeat = this.division; this.steps.start();
    try { const r = await openRig(this.e, "mutable-rings", 1); if (no !== this.turnNo) { closeRig(this.e, r); return; } this.rig = r; r.out.gain.value = 1; this.apply(); }
    catch { if (no === this.turnNo) { this.steps.stop(); this.message = NO_START; } }
  }
  stop(): void { this.steps.stop(); }
  turn(k: BillesKnob, v: number): void { this.knobs[k] = v; }
  turnBody(k: BodyKnob, v: number): void { this.body[k] = v; if (k !== "reverb" && k !== "volume") this.matter = null; this.apply(); }
  load(id: string): void { const m = MATTERS.find((x) => x.id === id); if (m) { Object.assign(this.body, m.body); this.matter = id; this.apply(); } }
  put(o: Partial<Pick<Billes, "length" | "division" | "melody" | "tuning" | "source" | "strings">>): void { Object.assign(this, o); if (o.division) this.steps.perBeat = o.division; if (o.source) void this.start(); this.apply(); }
  // another idea, which then stays; or the one that plays now, kept as it is
  renew(): void { this.marbles.renew(); this.knobs.dejavu = 0.5; void this.start(); }
  keep(): void { this.knobs.dejavu = this.kept ? BILLES_KNOBS.dejavu.def : 0.5; }
  get kept(): boolean { return Math.abs(this.knobs.dejavu - 0.5) < 0.005; }

  private apply(): void {
    const r = this.rig; if (!r) return;
    const low = this.root(45), notes = (TUNINGS.find((t) => t.id === this.tuning) ?? TUNINGS[0]).notes(this.minor);
    r.feeds[0].use(this.source);
    r.send({ set: { ...this.body, song: this.source ? this.strings : 0, chord: notes.map((n) => hertz(low + n)) } });
  }
  private off(): void { this.turnNo++; this.trace = []; if (this.rig) { this.rig.send({ hush: true }); closeRig(this.e, this.rig); this.rig = null; } }
  private onStep(n: number, at: number): void {
    const r = this.rig; if (!r) return;
    if (mod(n, 8) === 0) this.apply(); // the song may have changed key, deck or stems
    if (!this.melody) return;
    const balls = this.marbles.next(mod(n, 4 * this.division), this.length, this.knobs, this.minor ? MINOR : MAJOR), low = this.root(48);
    this.trace.push({ step: n, balls }); if (this.trace.length > TRACE + 8) this.trace.shift();
    for (const b of balls) if (b) r.send({ strike: { at, hz: hertz(low + b.note), vel: b.vel } });
  }
  snapshot(): Record<string, unknown> { return { knobs: this.knobs, body: this.body, matter: this.matter, length: this.length, division: this.division, melody: this.melody, tuning: this.tuning, strings: this.strings }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    readKnobs(this.knobs, o.knobs); readKnobs(this.body, o.body);
    this.matter = MATTERS.some((m) => m.id === o.matter) ? (o.matter as string) : null;
    if (Number.isInteger(o.length) && (o.length as number) >= 1 && (o.length as number) <= 16) this.length = o.length as number;
    if (DIVISIONS.some(([, d]) => d === o.division)) this.division = o.division as number;
    if (typeof o.melody === "boolean") this.melody = o.melody;
    if (TUNINGS.some((t) => t.id === o.tuning)) this.tuning = o.tuning as string;
    if (typeof o.strings === "number" && o.strings >= 0 && o.strings <= 1) this.strings = o.strings;
    if (isFeed(o.source)) this.source = o.source;
  }
}
export const billes = perEngine((e) => new Billes(e), "djsynth.billes.v1");
