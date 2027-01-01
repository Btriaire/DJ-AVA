// The 33 synthesizers. One instance per instrument: its engine (public/vst-worklet.js), its sixteen steps hung on the beat grid of the deck,
// and what it does with a stem of the song: play its notes, put it through its own filter, chop it, or make it speak.
import { asReal, guitarSound } from "./guitarSound";
import { loadReal, realIdFor, realSound } from "./realSounds";
import { Hand, SHAPES, STYLES, type Sounding } from "../vstChords";
import { DM_KIT } from "../drumVoices";
import { DM_BEAT_YEAR } from "../vstDepeche";
import type { VstDrumInstance } from "./vstDrumCore";
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { stemInputs, turn, type Sound, type Zone } from "./vstCuts";
import { fitted, level } from "./vstMorph";
import { filled, graft, matched, notesOf, rmsOf, TUNED } from "./stemGraft";
import { semisTo } from "../gelMath";
import { addWorklet, closeRig, Feed, openRig, type Rig } from "./mutable";
import { onModuleGate } from "./moduleGate";
import { persist } from "./perEngine";
import { chordAt, chordDegreeAt, heardShift, onJamTick, songToCtx, spb, voiceLead } from "./stemJam";
import { addSong, wavOf } from "../studioClient";
import { drawbarWave, needsDrawbars, patchFor, waveTable, wavesOf, type Patch } from "../vstModels";
import { VST_GATE } from "../vstGate";
import { VST_TRIM } from "../vstTrim";
import { between, gridSteps, harmonize, loopPlays, RATE_BEATS, snapTo, stemPart, stepNotes, swingOf, toSteps, type Play, type StemRole } from "../vstSeq";
import { camelotToScale, defaultStepPattern, loadUserPresets, movesAlone, PATTERN_PRESETS, presetsFor, saveUserPreset, VST_PRESETS, type PatternPresetId, type StepPresetCell, type VstKind, type VstParams, type VstPreset } from "../vstPresets";
import { beatFor, patternFor, playOf, tempoOf } from "../vstIdeal";

export type SyncSource = "auto" | "A" | "B" | "free";
export type StemFollowMode = "off" | StemRole;
export type StemUse = "notes" | "filter" | "gate" | "talk";
export type StemHarmonyMode = "note" | "chord" | "arp";
export type QuickStemName = "drums" | "bass" | "other" | "vocals";
export type RiffPlace = "over" | QuickStemName; // a riff plays over the song, or in the place of one of its stems
type On = Omit<Play, "at"> & { at?: number; o?: number }; // o: seconds of the sample already gone
interface Chord { at: number; d: number; notes: number[] }

const FILE = "/vst-worklet.js";
const levelled = (s: VstPreset): VstParams => ({ ...s.params, trim: s.params.trim ?? VST_TRIM[s.id] ?? 0 }); // each sound carries what makes it as loud as the others
const setup = (p: Patch, has?: Set<string>) => { // the waves this sound needs and the engine does not have yet
  const tab: Record<string, Float32Array> = {}; for (const id of wavesOf(p)) if (!has?.has(id)) { tab[id] = waveTable(id); has?.add(id); }
  return { tab, ...(needsDrawbars(p) && { own: { "organ:draw": drawbarWave(p.drawbars) } }), set: p };
};
export const smp = (s: Sound | null) => ({ smp: s && ([s, ...(s.more ?? [])] as (Zone & Partial<Sound>)[]).map((z) => ({ l: z.l, r: z.r, rate: z.rate, root: z.root, lo: z.lo, hi: z.hi, v: z.v ?? 0.7, start: z.from ?? 0, end: z.l.length, ...(z.to ? { ls: z.from ?? 0, le: z.to, xf: z.xf ?? 0 } : z.hold ? z.hold : z.hold === null ? { ls: 0, le: 0, xf: 0 } : { ls: Math.round(z.l.length * 0.3), le: Math.round(z.l.length * 0.94), xf: Math.round(z.l.length * 0.22) }) })) });
// a sound taken from a record is heard as it is on the record: filter open, no effect. The knobs work from there
export const AS_RECORDED: Partial<VstParams> = { trim: 0, volume: 0.85, octave: 0, mono: false, glide: 0, flt: "sem", filterMode: "lowpass", cutoff: 18000, resonance: 0.5, envDepth: 0, track: 0, drive: 0, driveKind: "tube", attack: 0.002, decay: 0.3, sustain: 1, release: 0.3, lfoDepth: 0, toCut: 0, toPitch: 0, toAmp: 0, toPan: 0, toMorph: 0, unison: 1, subLevel: 0, noiseLevel: 0, chorus: 0, delay: 0, reverb: 0, eqLow: 0, eqMid: 0, eqHigh: 0, hpf: 0, tape: 0, drift: 0, leslie: "off" };
const sent = new WeakMap<BaseAudioContext, Set<string>>(); // the tables live once per audio context

// The same engine, faster than real time. loop: the end flows into the beginning, reverb and echoes included.
export async function renderVst(patch: Patch, plays: readonly (On & { at: number })[], o: { sec: number; bpm: number; rate?: number; loop?: boolean; tail?: number; sound?: Sound | null; feed?: { buffers: AudioBuffer[]; from: number } }): Promise<[Float32Array, Float32Array]> {
  const sr = o.rate ?? 44100, n = Math.round(o.sec * sr), xf = Math.round(sr * 0.02), lead = o.loop ? n : 0, total = lead + n + (o.loop ? xf : Math.round((o.tail ?? 0) * sr));
  const own = o.sound ?? (await loadReal(patch)) ?? guitarSound(patch); if (!o.sound) patch = asReal(patch, own);
  const c = new OfflineAudioContext(2, total, sr); await addWorklet(c, FILE);
  const notes = (o.loop ? [0, 1, 2] : [0]).flatMap((k) => plays.map((e) => ({ ...e, k: "on", at: e.at + k * o.sec }))).filter((e) => e.at < total / sr);
  const node = new AudioWorkletNode(c, "vst", { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit", processorOptions: { first: [{ bpm: o.bpm, ...setup(patch), ...smp(own) }, ...notes] } });
  node.connect(c.destination);
  for (const b of o.feed?.buffers ?? []) { const s = c.createBufferSource(); s.buffer = b; if (o.loop) { s.loop = true; s.loopStart = o.feed!.from; s.loopEnd = o.feed!.from + o.sec; } s.connect(node, 0, patch.talk ? 1 : 0); s.start(0, o.feed!.from); }
  const out = await c.startRendering(); return o.loop ? seamless(out, n, n, xf) : [out.getChannelData(0), out.getChannelData(1)];
}

// several instruments can hold the same stem down: it plays at the lowest level asked, and returns exactly to its own when the last one lets go
const held = new WeakMap<Deck, Map<number, { hash: string; was: number; by: Map<object, number> }>>();
function holdStem(d: Deck, i: number, who: object, left: number | null, sec: number): void {
  let m = held.get(d); if (!m) held.set(d, (m = new Map()));
  let h = m.get(i); if (h && h.hash !== d.stemHash) { m.delete(i); h = undefined; } // another song has its own levels
  if (left === null) { if (!h?.by.delete(who)) return; } else { if (!h) m.set(i, (h = { hash: d.stemHash, was: d.stemSettledVol(i), by: new Map() })); if (h.by.get(who) === left) return; h.by.set(who, left); }
  d.rampStemVol(i, h.was * Math.min(1, ...h.by.values()), sec); if (!h.by.size) m.delete(i);
}

// What the synthesizers and the drum machine share: the deck they follow, the stems they take over, their own clock when no deck plays, their meters.
export const MAX_LOUD = 3; // 300 %: +9.5 dB
export abstract class VstBase {
  sync: SyncSource = "auto";
  freeBpm = 124;
  loud = 1; // the volume knob, the same on every instrument: it stays where it is when the sound changes
  protected closed = false;
  protected tap: AnalyserNode | null = null;
  protected next = 0; // free running: time and number of the next step
  protected count = 0;
  private taken: { deck: Deck; idx: number[] } | null = null;
  private scope = new Float32Array(256);
  private spectrum = new Uint8Array(256);
  constructor(protected engine: DJEngine) {}

  setLoud(v: number): void { this.loud = Math.max(0, Math.min(MAX_LOUD, v)); this.relevel(); } // above 100 % the limiter of the mixer keeps it from breaking up
  protected abstract relevel(): void;
  activeDeck(): Deck | null {
    const { deckA, deckB } = this.engine;
    if (this.sync === "free") return null;
    if (this.sync !== "auto") return this.sync === "A" ? deckA : deckB;
    return deckA.playing !== deckB.playing ? (deckA.playing ? deckA : deckB) : this.engine.getCrossfade() < 0.5 ? deckA : deckB;
  }
  deckSide(): "A" | "B" { return this.activeDeck() === this.engine.deckB ? "B" : "A"; }
  bpm(): number { const b = this.activeDeck()?.effectiveBPM ?? 0; return b > 40 && b < 240 ? b : this.freeBpm; }
  setFreeBpm(v: number): void { if (v >= 60 && v <= 190) this.freeBpm = v; }

  // these stems play at `left` of their level (1: they are given back)
  protected take(d: Deck | null, idx: number[], left: number): void {
    const t = this.taken; if (t && (t.deck !== d || left === 1 || t.idx.join() !== idx.join())) { this.taken = null; for (const i of t.idx) holdStem(t.deck, i, this, null, Math.min(0.4, spb(t.deck))); }
    if (!d || !idx.length || left === 1) return;
    this.taken = { deck: d, idx }; for (const i of idx) holdStem(d, i, this, left, Math.min(0.18, spb(d) * 0.4));
  }
  getDeckStemStates(): { ready: boolean; muted: Record<QuickStemName, boolean> } {
    const d = this.activeDeck(), muted = { drums: false, bass: false, other: false, vocals: false }; if (!d?.stemReady) return { ready: false, muted };
    for (const n of Object.keys(muted) as QuickStemName[]) { const i = d.stemIndex(n); muted[n] = i >= 0 && d.stemsActive && d.stemSettledVol(i) <= 0.05; }
    return { ready: true, muted };
  }
  toggleDeckStemMute(n: QuickStemName): void {
    const d = this.activeDeck(), i = d?.stemReady ? d.stemIndex(n) : -1; if (!d || i < 0) return;
    if (!d.stemsActive) d.setStemsActive(true); d.rampStemVol(i, d.stemSettledVol(i) <= 0.05 ? 1 : 0, Math.min(0.15, spb(d) * 0.35));
  }

  alone(): boolean { const d = this.activeDeck(); return !d?.name || !(d.bpm > 0); } // no song to follow: its own tempo
  startAt(at: number): void { this.next = at; this.count = 0; } // two machines on their own start together
  protected due(u: number): { i: number; at: number }[] { // no deck plays: the steps to send now, on the machine's own tempo
    const now = this.engine.ctx.currentTime, out: { i: number; at: number }[] = []; if (!this.next || this.next < now - 0.4) { this.next = now + 0.05; this.count = 0; }
    for (; this.next < now + 0.15; this.next += u) out.push({ i: this.count++, at: this.next });
    return out;
  }
  protected stepNow(beats: number, length: number): number { // the step heard now
    const d = this.activeDeck(), at = d?.playing && d.bpm > 0 ? Math.floor(((d.position() - d.beatGridOffset) * d.bpm) / 60 / beats) : this.next ? this.count - Math.ceil(((this.next - this.engine.ctx.currentTime) * this.bpm()) / 60 / beats) : -1;
    return ((at % length) + length) % length;
  }

  readScope(): Float32Array { if (this.tap) this.tap.getFloatTimeDomainData(this.scope); else this.scope.fill(0); return this.scope; }
  readSpectrum(): Uint8Array { if (this.tap) this.tap.getByteFrequencyData(this.spectrum); else this.spectrum.fill(0); return this.spectrum; }
  readVuLevel(): { rms: number; peak: number } {
    const x = this.readScope(); let s = 0, p = 0; for (const v of x) { s += v * v; p = Math.max(p, Math.abs(v)); }
    return { rms: Math.min(1, Math.sqrt(s / x.length) * 2.6), peak: Math.min(1, p * 1.4) };
  }
  protected listen(from: AudioNode): void { const a = (this.tap = this.engine.ctx.createAnalyser()); a.fftSize = 512; a.smoothingTimeConstant = 0.6; from.connect(a); }
}
// a loop rendered twice, its second pass kept: the end flows into the beginning, reverb and echoes included
export function seamless(b: AudioBuffer, lead: number, n: number, xf: number): [Float32Array, Float32Array] {
  return [0, 1].map((ch) => { const x = b.getChannelData(ch), y = x.slice(lead, lead + n); for (let i = 0; i < xf; i++) { const w = i / xf; y[i] = y[i] * w + (x[lead + n + i] ?? 0) * (1 - w); } return y; }) as [Float32Array, Float32Array];
}

export class VstInstance extends VstBase {
  readonly hand = new Hand(); // one key, one chord
  private many = false; // chords were asked of it: a one-note synthesizer plays several
  private suite: readonly number[] | null = null; // the chords the sixteen steps go through, one a turn
  presetId: string;
  params: VstParams;
  steps: StepPresetCell[];
  freeCamelot = "8A";
  seqOn = false;
  hold = false;
  pitchBend = 0; // -1..1
  pitchBendRange: 2 | 7 | 12 = 2;
  modWheel = 0;
  abSlot: "A" | "B" = "A";
  followChords = true; // the pattern moves with the chords of the song
  // the stem it works on, what it does with it, and which of the two is heard (0 the original, 0.5 both, 1 the synthesizer)
  stemFollow: StemFollowMode = "off";
  stemUse: StemUse = "notes";
  stemMix = 0.5;
  stemOctave: -1 | 0 | 1 = 0;
  stemQuantize = false; // notes brought to the key
  stemSidechain = false; // ducks on the real kicks of the song
  stemHarmony: StemHarmonyMode = "note";
  private synth: VstParams | null = null; // the synthesizer's own setting while a real sound is on the keys
  sound: Sound | null = null; // a sound cut out of a stem, in place of the oscillators
  riffOn = false; // the riff on the keys plays by itself, on the bars of the song
  riffChop = false; // only where the sixteen steps are lit
  riffIn: RiffPlace = "over";
  private fit: Sound | null = null; // the riff at the tempo and in the key of the song
  private fitKey = "";
  readonly keys = new Set<number>(); // the keys held now
  private abStore: { A: VstParams; B: VstParams };
  private rig: Rig | null = null;
  private opening = false;
  private waiting: object[] = [];
  private to: AudioNode | null = null; // where it is plugged
  private home: AudioNode | null = null; // a track of the studio it plays into, in place of the mixer
  private chain: Deck | null = null; // the deck whose chain it plays into: its pitch shifter comes after
  private seen = ""; // deck, song and stems it was last set up for
  private memo: { key: unknown[]; part: Play[] } | null = null;
  private memoChords: { key: unknown[]; list: Chord[] } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private ran = false;
  private lastTo = -1;
  private late = true; // just switched on, or the song jumped: the chord under way is played too
  private nth = 0;
  private bpmSent = 0;
  private bent = 0;
  private awake = 0;

  constructor(engine: DJEngine, public vst: VstKind, gate = VST_GATE[vst]) {
    super(engine); const first = presetsFor(vst)[0];
    this.presetId = first.id; this.params = levelled(first); this.abStore = { A: { ...this.params }, B: { ...this.params } }; this.steps = defaultStepPattern(vst); this.followChords = !movesAlone(vst); if (vst === "gtrelec" || vst === "gtrfolk") this.hand.style = "strum";
    onJamTick(engine, (d, a, b) => { if (!this.closed) this.tick(d, a, b); });
    onModuleGate(gate, (open) => { this.closed = !open; if (!open) this.shut(); }, engine.lifeSignal);
    engine.lifeSignal.addEventListener("abort", () => { this.closed = true; this.shut(); }, { once: true });
  }

  // ---------- the engine: opened by the first note, closed with the module ----------
  private send(m: object): void {
    if (this.closed) return;
    if (this.rig) { this.rig.send(m); return; }
    this.waiting.push(m); if (this.waiting.length > 200) this.waiting.shift();
    if (!this.opening) { this.opening = true; void this.open().finally(() => { this.opening = false; }); }
  }
  ready(): void { if (!this.rig) this.send({}); } // the hand comes near: the engine opens now, so that the first note does not wait for it
  private async open(): Promise<void> {
    const e = this.engine; void e.ctx.resume();
    const r = await openRig(e, "vst", 2, FILE).catch(() => null); if (!r) { this.waiting = []; return; }
    if (this.closed) { closeRig(e, r); return; }
    r.feeds = [0, 0, 0, 1, 1, 1].map((n) => new Feed(e, r.node, n)); // up to three stems (synths, guitar, piano) in the filter, or in the vocoder
    r.out.disconnect(); this.to = null; this.rig = r; this.listen(r.out);
    this.bpmSent = 0; this.bent = 0; this.tempo(); this.strings = null; this.push(); if (this.sound) r.send(smp(this.fit ?? this.sound));
    this.settle(); for (const m of this.waiting.splice(0)) if (!("smp" in m)) r.send(m); // the sound was just given: an older « no sound » would wipe the strings of a guitar
  }
  private shut(): void {
    this.hear(null);
    this.tape?.halt();
    this.seqOn = this.riffOn = false; this.hold = false; this.keys.clear(); this.hand.clear(); this.stemFollow = "off"; this.waiting = []; this.take(null, [], 1); this.wake();
    if (this.rig) closeRig(this.engine, this.rig); this.rig = null; this.tap = null; this.to = null; this.chain = null;
  }
  private patch(): Patch {
    const p = patchFor(this.vst, this.params), on = this.stemFollow !== "off" && this.stemFollow !== "chords";
    const poly = on && this.stemUse === "notes" && this.stemFollow !== "bass" && this.stemFollow !== "vocals"; // a stem with several notes at once: none may be swallowed, by a one-note synthesizer or by a slow attack
    if (on && this.stemUse === "notes") p.attack = Math.min(p.attack, 0.05);
    return { ...p, mono: p.mono && !this.many && !poly, ext: on && this.stemUse === "filter" ? 1 : on && this.stemUse === "gate" ? 2 : 0, talk: on && this.stemUse === "talk" ? 1 : 0, sampleOn: this.sound ? 1 : p.sampleOn, loop: !!(this.fit ?? this.sound)?.loop };
  }
  private strings: Sound | null = null; // the guitar the engine holds now
  private noReal = ""; // the recording that is not on this disk
  private push(): void {
    if (!this.rig) return; let has = sent.get(this.engine.ctx); if (!has) sent.set(this.engine.ctx, (has = new Set()));
    let p = this.patch(); const real = this.sound ? "" : realIdFor(p);
    if (real && real !== this.noReal && !realSound(p)) void loadReal(p).then((s) => { if (!s) this.noReal = real; this.push(); }); // what was there plays until the recording arrives
    const g = this.sound ? null : real && real !== this.noReal && !realSound(p) && this.strings ? this.strings : guitarSound(p); if (!this.sound) p = asReal(p, g); if (g !== this.strings) { this.strings = g; if (!this.sound) this.rig.send(smp(g)); }
    this.rig.send(setup(p, has));
  }
  private tempo(): void { // the tempo of the echoes, and the exact pitch of the record: its tuning, its pitch fader
    if (!this.rig) return;
    const b = this.bpm(); if (Math.abs(b - this.bpmSent) > 0.05) this.rig.send({ bpm: (this.bpmSent = b) });
    const d = this.activeDeck(), s = d ? 12 * Math.log2(Math.max(0.25, d.playbackRate)) : 0, bend = this.pitchBend * this.pitchBendRange + (d?.stemNotes?.tuning ?? 0) + (this.chain ? s : d && !d.keyLock ? s - Math.round(s) : 0);
    if (Math.abs(bend - this.bent) > 0.004) this.rig.send({ bend: (this.bent = bend) });
  }

  // ---------- the song ----------
  camelot(): string { const k = this.activeDeck()?.effectiveKey?.camelot; return k && /^\d{1,2}[AB]$/i.test(k) ? k.toUpperCase() : this.freeCamelot; }
  scaleInfo() { return camelotToScale(this.camelot()); }
  setSync(s: SyncSource): void { this.sync = s; this.drums?.setSync(s); if (s === "free") this.stemFollow = "off"; this.settle(); this.tempo(); }
  override setFreeBpm(v: number): void { super.setFreeBpm(v); this.drums?.setFreeBpm(v); this.tempo(); }
  playInto(n: AudioNode | null): void { this.home = n; this.settle(); }
  setFreeCamelot(c: string): void { this.freeCamelot = c; }

  // ---------- a stem of the song ----------
  private names(role = this.stemFollow): string[] { return role === "melody" ? TUNED : role === "synths" ? ["other"] : role === "off" || role === "chords" ? [] : [role]; }
  private place(d: Deck | null): number[] { return this.stemFollow !== "off" ? this.stemsOf(d) : this.riffSwaps() && d?.stemReady ? (this.riffIn === "other" ? TUNED : [this.riffIn]).map((n) => d.stemIndex(n)).filter((i) => i >= 0) : []; }
  private stemsOf(d: Deck | null): number[] { return d?.stemReady ? this.names().map((n) => d.stemIndex(n)).filter((i) => i >= 0) : []; }
  setStem(role: StemFollowMode, use: StemUse = this.stemUse, mix = use === "notes" && role !== "off" ? this.stemMix : 1): void {
    if (role !== "off" && this.sync === "free") this.sync = "auto";
    if ((role === "chords" || role === "off") && use !== "notes") use = "notes";
    this.stemFollow = role; this.stemUse = use; this.stemMix = mix; this.late = true; this.send({ panic: 1 });
    if (use === "gate" && role !== "off" && !this.seqOn) this.toggleSeq();
    this.gain = 1; this.settle(); this.weigh();
  }
  setStemMix(x: number): void { this.stemMix = Math.max(0, Math.min(1, x)); this.settle(); }
  setStemHarmony(m: StemHarmonyMode): void { this.stemHarmony = m; this.weigh(); }
  setStemOctave(o: -1 | 0 | 1): void { this.stemOctave = o; this.weigh(); }
  setOption(k: "stemQuantize" | "stemSidechain" | "followChords", on: boolean): void { this[k] = on; if (k === "stemSidechain" && on && this.params.sidechain < 0.05) this.setParams({ sidechain: 0.7 }); }
  // puts everything in place for the stem chosen: its level, what enters the engine, and where the engine plays
  private settle(): void {
    const on = this.stemFollow !== "off" && !this.closed, d = this.activeDeck(), swap = !on && this.riffSwaps() && !this.closed, idx = this.closed ? [] : this.place(d);
    this.seen = d ? `${d === this.engine.deckA}${d.stemHash}${d.stemReady}` : "";
    if ((swap || (on && this.names().length)) && d && !d.stemReady && d.stemCached && d.stemStatus !== "working") void d.ensureStems();
    if (idx.length && !d!.stemsActive) d!.setStemsActive(true);
    this.take(d, idx, swap ? 0 : Math.min(1, 2 - 2 * this.stemMix));
    const r = this.rig; this.wake(); if (!r) { if (on) this.send({}); return; }
    const to = on && d ? (idx.length ? d.stemInput(idx[0]) : d.sliceInput) ?? this.engine.mixInput : this.home ?? this.engine.mixInput;
    if (to !== this.to) { if (this.to) r.out.disconnect(this.to); r.out.connect(to); this.to = to; this.chain = to === this.engine.mixInput || to === this.home ? null : d; r.send({ panic: 1 }); this.keys.clear(); this.tempo(); }
    this.relevel();
    r.feeds.forEach((f, k) => { const talk = k > 2, i = on ? idx[k % 3] : undefined; f.use(i !== undefined && (talk ? this.stemUse === "talk" : this.stemUse === "filter" || this.stemUse === "gate") ? d!.stemPreTap(i) : null); });
    this.push();
  }
  protected relevel(): void { this.rig?.out.gain.setTargetAtTime((this.stemFollow !== "off" && !this.closed ? this.level() : 1) * this.loud, this.engine.ctx.currentTime, 0.03); }
  private level(): number { return Math.min(1, 2 * this.stemMix) * (this.sameLevel && this.stemUse === "notes" ? this.gain : 1); }
  // ---------- as loud as the stem it replaces: four bars played in silence and compared with the original ----------
  sameLevel = true;
  gain = 1;
  private weighing = 0;
  weigh(): void {
    const d = this.activeDeck(), n = ++this.weighing, idx = this.stemsOf(d); if (!d || !this.sameLevel || this.stemUse !== "notes" || !idx.length || !(d.bpm > 0) || this.closed) return;
    setTimeout(() => { if (n === this.weighing) void this.print().then(({ s, from, sec }) => {
      if (n !== this.weighing || this.closed) return; const e = idx.map((i) => { const b = d.getStemBuffer(i); return b ? rmsOf([b.getChannelData(0)], Math.round(from * b.sampleRate), Math.round((from + sec) * b.sampleRate)) : 0; });
      this.gain = matched(Math.hypot(...e), rmsOf(s)); this.settle();
    }, () => {}); }, 350); // the last one asked wins
  }
  setSameLevel(on: boolean): void { this.sameLevel = on; if (on) this.weigh(); this.settle(); }
  // what is heard, written in the stem itself for the whole song: every module then plays the new one. Nothing is written on the disk.
  async engrave(): Promise<string> {
    const d = this.activeDeck(), on = this.stemFollow !== "off"; if (!d?.stemReady) return "Il faut un morceau dont les stems sont prêts : prépare-le dans Préparation."; if (!on && !this.seqOn && !this.riffOn) return "Choisis d'abord un stem, un riff ou une séquence.";
    let idx = this.place(d), keep = on ? Math.min(1, 2 - 2 * this.stemMix) : 0; if (!idx.length) { idx = [d.stemIndex("other")]; keep = 1; } // chords, steps, a riff over the song: laid on its melody
    await graft(d, idx, (await this.print(true)).s, keep, on ? this.level() : 1); this.setStem("off"); if (this.seqOn) this.toggleSeq(); if (this.riffOn) this.setRiff({ on: false });
    return "C'est gravé : ce stem joue maintenant ta version dans tous les modules, jusqu'à ce que tu rendes l'original.";
  }
  private part(d: Deck, role = this.stemFollow): Play[] {
    if (role === "off" || role === "chords") return [];
    const own = role === "synths" || role === "guitar" || role === "piano" ? notesOf(d, role === "synths" ? "other" : role) : null, st = role === "synths" || role === "melody" ? "other" : role, had = role === "bass" ? d.stemNotes?.bass : role === "melody" ? d.stemNotes?.other : own, all = filled(d, st, had), key = [role, d.stemNotes, d.stemMap?.voice, all];
    if (!this.memo || key.some((x, i) => x !== this.memo!.key[i])) this.memo = { key, part: stemPart(role, d.stemNotes && { ...d.stemNotes, ...(role === "bass" && all && { bass: all }), ...(role === "melody" && all && { other: all }) }, d.stemMap?.voice ? { contour: d.stemMap.voice, step: d.stemMap.voiceStep ?? 0.064 } : null, all) };
    return this.memo.part;
  }
  // the chords of the song, held as long as they last (four bars at most) and led by the shortest way
  private chords(d: Deck): Chord[] {
    const key = [d.stemNotes, d.bpm, d.beatGridOffset, d.effectiveKey?.camelot, Math.round(d.duration)];
    if (!this.memoChords || key.some((x, i) => x !== this.memoChords!.key[i])) {
      const beat = d.bpm > 0 ? 60 / d.bpm : 0.5, list: (Chord & { g: number })[] = []; let prev: number[] | null = null;
      for (let t = d.beatGridOffset % beat, n = 0; t < d.duration; t += beat, n++) {
        const g = chordDegreeAt(d, t + beat / 2), last = list[list.length - 1];
        if (last && last.g === g && last.d < 16 * beat - 0.01) last.d += beat; else list.push({ at: t, d: beat, g, notes: (prev = voiceLead(prev, chordAt(d, t + beat / 2))) });
      }
      this.memoChords = { key, list };
    }
    return this.memoChords.list;
  }
  // what the stem gives to play between two moments of the song, in the pitch that is heard
  private followed(d: Deck, from: number, to: number, late: boolean): Play[] {
    const role = this.stemFollow, up = 12 * (this.stemOctave - this.params.octave), out: Play[] = []; // a bass sound is an octave down on the keys; the song already plays low
    if (role === "chords" || this.stemUse === "talk") {
      if (this.keys.size) return out; // the hands lead
      const list = this.chords(d), now = late ? list.findLast((c) => c.at < from && c.at + c.d > from + 0.15) : undefined;
      for (const c of [...(now ? [{ ...now, at: from, d: now.at + now.d - from }] : []), ...between(list, from, to)]) for (const m of c.notes) out.push({ at: c.at, d: c.d * 0.99, m: m + up, v: 0.72 });
      return out;
    }
    if (this.stemUse !== "notes") return out;
    const sc = this.scaleInfo(), shift = heardShift(d);
    for (const n of between(this.part(d), from, to)) {
      if (role === "drums") { // the rhythm of the drums on the chords of the song: the root on the kick, the chord on the snare, its top on the hats
        const c = chordAt(d, n.at), notes = n.m === 0 ? [c[0] - 12] : n.m === 1 ? c : [c[2] + 12];
        for (const m of notes) out.push({ ...n, m: m + up, v: n.m === 2 ? n.v * 0.6 : n.v, d: n.m === 1 ? 0.22 : 0.14, a: n.m === 0 ? 1 : 0 });
        continue;
      }
      const m = this.stemQuantize ? snapTo(Math.round(n.m + shift), sc) : n.m + shift, notes = harmonize(m, this.stemHarmony, sc, this.nth++);
      for (const x of notes) out.push({ ...n, m: x + up, v: n.v * (notes.length > 1 ? 0.72 : 1) });
    }
    return out;
  }
  // the sixteen steps between two moments of the song: step 0 falls on the beat grid
  private sequenced(d: Deck, from: number, to: number): Play[] {
    const u = (60 / d.bpm) * RATE_BEATS[this.params.arpRate], g = d.beatGridOffset, sc = this.scaleInfo(), out: Play[] = [];
    for (const i of gridSteps(g, u, from, to)) {
      const at = g + (i + swingOf(i, this.params.swing)) * u;
      for (const n of stepNotes(this.steps, i, this.params, sc, this.suite ? this.suiteAt(i) : this.followChords && d.stemNotes ? chordDegreeAt(d, at + u / 2) : 0)) out.push({ ...n, at, d: n.d * u });
    }
    return out;
  }
  private tick(d: Deck, from: number, to: number): void {
    if (this.closed || d !== this.activeDeck()) return;
    const on = this.stemFollow !== "off", now = this.engine.ctx.currentTime; if (!on && !this.seqOn && !this.riffOn && now > this.awake) return;
    if ((on || this.riffSwaps()) && this.seen !== `${d === this.engine.deckA}${d.stemHash}${d.stemReady}`) { this.late = true; this.settle(); }
    if (Math.abs(from - this.lastTo) > 0.02) { if (on || this.seqOn || this.riffOn) this.send({ panic: 1 }); this.late = true; } // the song jumped: what was held stops
    this.lastTo = to;
    const rate = Math.max(0.25, d.playbackRate), plays: (On & { at: number })[] = [...(this.seqOn && d.bpm > 0 ? this.sequenced(d, from, to) : []), ...(on ? this.followed(d, from, to, this.late) : []), ...(this.riffOn && d.bpm > 0 ? this.riffed(60 / d.bpm, d.beatGridOffset, from, to, this.late) : [])];
    this.late = false;
    for (const n of plays) this.sound1({ ...n, at: songToCtx(d, n.at), d: n.d / rate, ...(n.s && { s: n.s / rate }), ...(n.o && { o: n.o / rate }) });
    const p = this.params, beat = d.bpm > 0 ? 60 / d.bpm : 0; if (p.sidechain <= 0.02 || !this.rig) return;
    const hits = this.stemSidechain && d.stemNotes?.drums?.length ? between(d.stemNotes.drums.filter((h) => h[2] === 0 && h[1] > 0.3).map((h) => ({ at: h[0] })), from, to).map((h) => h.at) : [];
    if (!this.stemSidechain && beat) hits.push(...gridSteps(d.beatGridOffset, beat, from, to).map((i) => d.beatGridOffset + i * beat));
    for (const t of hits) this.rig.send({ k: "duck", at: songToCtx(d, t), depth: Math.min(0.94, p.sidechain), sec: Math.min(0.45, spb(d) * 0.68) });
  }
  // free running: no deck plays, the steps follow the machine's own tempo. Also stops what is held when the record stops.
  private wake(): void {
    const need = !this.closed && (this.seqOn || this.riffOn || this.stemFollow !== "off" || this.keys.size > 0);
    if (need && !this.timer) this.timer = setInterval(() => this.beat(), 40); else if (!need && this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  private beat(): void {
    const d = this.activeDeck(), runs = !!d?.playing && d.bpm > 0; this.tempo(); if (this.riffOn) this.refit();
    if (this.ran && !d?.playing && (this.seqOn || this.riffOn || this.stemFollow !== "off")) { this.send({ panic: 1 }); this.lastTo = -1; } if (runs && !this.ran && this.seqOn) this.respeed(); this.ran = !!d?.playing;
    if (runs || (!this.seqOn && !this.riffOn)) { this.next = 0; return; }
    const u = (60 / this.bpm()) * RATE_BEATS[this.params.arpRate], sc = this.scaleInfo();
    for (const { i, at } of this.due(u)) {
      if (this.seqOn) for (const n of stepNotes(this.steps, i, this.params, sc, this.suiteAt(i))) this.sound1({ ...n, at: at + swingOf(i, this.params.swing) * u, d: n.d * u });
      if (this.riffOn) for (const n of this.riffed(60 / this.bpm(), at - i * u, at - 1e-4, at + u - 1e-4, false)) this.sound1(n);
    }
  }
  // ---------- a riff of a record: whole, or only its pieces under the steps that are lit ----------
  private riffSwaps(): boolean { return this.riffOn && this.riffIn !== "over"; }
  private riffed(beat: number, first: number, from: number, to: number, late: boolean, s: Sound | null = this.fit): (On & { at: number })[] {
    if (!s?.beats) return []; const long = s.beats * beat, m = Math.round(s.root), out: (On & { at: number })[] = [];
    if (this.riffChop) {
      const u = beat / 4, n = Math.round(s.beats * 4);
      for (const i of gridSteps(first, u, from, to)) { const c = this.steps[((i % 16) + 16) % 16]; if (c.active) out.push({ at: first + i * u, m: m + 12 * c.oct, v: c.accent ? 1 : 0.8, d: u * (c.slide ? 2 : 0.96), o: (((i % n) + n) % n) * u }); }
      return out;
    }
    if (late) { const k = Math.floor((from - first) / long + 1e-6), gone = from - first - k * long; if (gone > 0.02 && long - gone > 0.05) out.push({ at: from, m, v: 0.9, d: long - gone, o: gone }); }
    for (const i of gridSteps(first, long, from, to)) out.push({ at: first + i * long, m, v: 0.9, d: long });
    return out;
  }
  private refit(): void { // done again when the tempo or the key of the song moves
    const s = this.sound, d = this.activeDeck(); if (!s?.beats) return;
    const bpm = this.bpm(), semis = s.key && d?.name ? semisTo(s.key, this.camelot()) : 0, key = `${s.name}|${bpm.toFixed(1)}|${semis}`; if (key === this.fitKey) return; this.fitKey = key;
    void fitted(s, bpm, semis).then((f) => { if (this.fitKey !== key || this.sound !== s) return; this.fit = f; this.late = true; this.send(smp(f)); this.push(); }, () => {});
  }
  setRiff(o: { on?: boolean; chop?: boolean; place?: RiffPlace }): void {
    if (o.on !== undefined) this.riffOn = o.on && !!this.sound?.beats; if (o.chop !== undefined) this.riffChop = o.chop; if (o.place) { this.riffIn = o.place; if (o.place !== "over") { this.stemFollow = "off"; if (this.sync === "free") this.sync = "auto"; } }
    if (this.riffOn) this.refit(); this.next = 0; this.late = true; this.send({ panic: 1 }); this.settle();
  }
  get currentStep(): number { return this.seqOn ? this.stepNow(RATE_BEATS[this.params.arpRate], 16) : -1; }
  // one bar and a half of the stem written in the steps, on the beat grid
  captureStem(role: StemFollowMode = this.stemFollow): string {
    const d = this.activeDeck(), sc = this.scaleInfo(); if (!d?.name) return "Charge d'abord un morceau sur la platine.";
    if (!d.stemNotes) return "Les notes de ce morceau ne sont pas encore lues : prépare ses stems dans Préparation."; if (!d.bpm) return "Le tempo de ce morceau n'est pas connu.";
    if (role === "off") role = "bass";
    const shift = heardShift(d), part: Play[] = role === "chords" ? this.chords(d).map((c) => ({ at: c.at, d: c.d, m: Math.min(...c.notes), v: 0.8 }))
      : role === "drums" ? this.part(d, "drums").filter((n) => n.m < 2).map((n) => ({ ...n, m: sc.rootMidi + (n.m ? 7 : 0) })) : this.part(d, role).map((n) => ({ ...n, m: n.m + shift }));
    this.memo = null;
    const u = (60 / d.bpm) * RATE_BEATS[this.params.arpRate], got = toSteps(part, d.beatGridOffset + Math.floor((d.position() - d.beatGridOffset) / (16 * u)) * 16 * u, u, sc);
    if (!got) return role === "vocals" ? "Aucune note de voix lue dans ce morceau." : "Aucune note lue sur ce stem.";
    this.steps = got.steps; this.suite = null; this.followChords = false; if (this.params.arpMode !== "off") this.setParams({ arpMode: "off" }); if (!this.seqOn) this.toggleSeq();
    const what = { drums: "Le rythme de la batterie", bass: "La basse", melody: "La mélodie", synths: "Les synthés", guitar: "La guitare", piano: "Le piano", vocals: "La voix", chords: "Les accords" }[role];
    return `${what} : écrit dans les 16 pas${got.moved ? " (rien à cet endroit, j'ai pris le passage le plus joué)" : ""}.`;
  }
  stemStatus(): string {
    const d = this.activeDeck(), role = this.stemFollow; if (role === "off") return this.riffSwaps() && !d?.stemReady ? "Pour prendre la place d'un stem, il faut un morceau dont les stems sont prêts." : "";
    if (!d?.name) return "Charge un morceau sur la platine."; if (d.stemStatus === "working") return "Les stems se chargent…";
    if (this.names().length && !d.stemReady && (this.stemUse !== "notes" || !d.stemNotes)) return "Ce morceau n'a pas encore de stems : prépare-le dans Préparation.";
    if (this.stemUse === "notes" && role !== "chords" && !this.part(d).length) return role === "vocals" ? "La voix de ce morceau n'a pas encore été lue." : "Les notes de ce stem n'ont pas encore été lues.";
    return d.playing ? "" : "Lance la platine : il joue avec le morceau.";
  }
  // a sound of a song in place of the oscillators (null: the oscillators come back)
  setSound(s: Sound | null): void {
    if (s && !this.sound) this.synth = this.params;
    this.sound = s; this.fit = null; this.fitKey = ""; const was = this.riffOn; this.riffOn = false; this.strings = null; this.send(smp(s)); if (!s && this.synth) { this.params = this.synth; this.synth = null; } this.setParams(s ? AS_RECORDED : {}); // whole: nothing of the record's setting stays on the synthesizer
    if (s?.beats) { this.stemFollow = "off"; this.setRiff({ on: true }); } else { if (was) { this.send({ panic: 1 }); this.settle(); } this.weigh(); }
  }

  // ---------- its sample, seen and cut (components/jam/SampleDesk.tsx) ----------
  retouch(s: Sound): void { // the same sound, cut or transformed: the knobs stay where they are
    if (!this.sound) { this.setSound(s); return; }
    this.sound = s; this.fit = null; this.fitKey = ""; this.send(smp(s)); this.push(); if (this.riffOn) this.setRiff({ on: !!s.beats });
  }
  async bounce(notes: readonly number[], sec = 2.4): Promise<Sound> { // the oscillators written in a sample, a note after the other
    const p = patchFor(this.vst, this.synth ?? this.params), all: Zone[] = [], rate = 44100;
    for (const m of notes) { const [l, r] = level(await renderVst(p, [{ at: 0, m, v: 0.85, d: sec }], { sec, bpm: this.bpm(), tail: 0.8 }), 0.2); all.push({ l, r, rate, root: m, hold: turn(l.subarray(0, Math.round(sec * rate)), r.subarray(0, Math.round(sec * rate)), rate, 0.5) }); }
    return { ...all[0], name: `${VST_PRESETS.find((s) => s.id === this.presetId)?.name ?? "Mon réglage"} · échantillon`, loop: all.some((z) => z.hold), more: all.length > 1 ? all.slice(1) : undefined };
  }
  get ctx(): AudioContext { return this.engine.ctx; }
  private heard: AudioBufferSourceNode | null = null;
  hear(b: AudioBuffer | null, from = 0, sec = 0, done?: () => void): void { // the sample itself, through the volume of the instrument
    const was = this.heard; this.heard = null; if (was) { try { was.stop(); } catch { /* over already */ } was.disconnect(); }
    if (!b || this.closed) return; const s = (this.heard = this.engine.ctx.createBufferSource()); s.buffer = b; s.connect(this.rig?.out ?? this.engine.mixInput); void this.engine.ctx.resume();
    s.onended = () => { s.disconnect(); if (this.heard === s) this.heard = null; done?.(); }; s.start(0, from, sec || undefined);
  }

  // ---------- playing ----------
  private sound1(n: On): void { const at = n.at ?? this.engine.ctx.currentTime; this.awake = at + 8; this.send({ ...n, k: "on", at, m: n.m - (this.chain ? heardShift(this.chain) : 0) }); }
  noteOn(midi: number, velocity = 0.85, sec?: number): void {
    if (this.hold && !sec && this.keys.has(midi)) { this.release(midi); return; } // held: the same key again lets it go
    if (!sec) { this.keys.add(midi); this.wake(); }
    this.sound1({ m: midi, v: velocity, d: sec ?? 0 });
  }
  // what the hands do on the keys and the chord pads: a key may play a whole chord. They give back the notes really struck, or let go
  setHand(p: Partial<Pick<Hand, "shape" | "style" | "inKey" | "split">>): void { for (const m of this.hand.clear()) this.noteOff(m); Object.assign(this.hand, p); this.several(this.hand.shape !== "one"); }
  private several(on: boolean): void { if (on !== this.many) { this.many = on; this.push(); } }
  private strike(l: Sounding[]): Sounding[] {
    if (this.hold && l.length > 1) { const same = l.every((n) => this.keys.has(n.m)); for (const m of [...this.keys]) this.release(m); if (same) return []; }
    const now = this.engine.ctx.currentTime;
    for (const n of l) { if (this.hold && this.keys.has(n.m)) { this.release(n.m); continue; } this.keys.add(n.m); this.sound1({ m: n.m, v: n.v, d: 0, ...(n.after && { at: now + n.after }) }); }
    this.wake(); return l;
  }
  press(key: number, v = 0.85): Sounding[] { return this.strike(this.hand.down(key, v, this.scaleInfo(), 60 / this.bpm())); }
  lift(key: number): number[] { const l = this.hand.up(key); for (const m of l) this.noteOff(m); return l; }
  padDown(id: string, notes: readonly number[]): void { this.several(true); this.strike(this.hand.play(id, notes, 0.8, 60 / this.bpm())); }
  padUp(id: string): void { for (const m of this.hand.up(id)) this.noteOff(m); }
  // four chords of the key, one a bar: the sixteen steps play them in the sound in place
  playProgression(l: readonly number[]): void {
    this.laid = null; this.setParams({ arpMode: "chord", arpRate: "1/16" }); this.steps = this.steps.map((s, i) => ({ ...s, degree: 0, oct: 0, slide: false, active: i === 0 || i === 6 || i === 10, accent: i === 0 })); this.suite = l;
    this.several(true); if (!this.seqOn) this.toggleSeq();
  }
  private suiteAt(i: number): number { const l = this.suite; return l ? l[(((Math.floor(i / 16)) % l.length) + l.length) % l.length] : 0; }
  private release(midi: number): void { if (this.keys.delete(midi)) this.send({ k: "off", at: 0, m: midi - (this.chain ? heardShift(this.chain) : 0) }); this.wake(); }
  noteOff(midi: number): void { if (!this.hold) this.release(midi); }
  playChord(notes: number[]): void { if (this.hold) this.allNotesOff(); for (const m of notes) this.noteOn(m, 0.8); }
  releaseChord(notes: number[]): void { for (const m of notes) this.noteOff(m); }
  allNotesOff(): void { this.keys.clear(); this.hand.clear(); if (this.rig) this.send({ panic: 1 }); this.wake(); }
  stopAll(): void { this.hear(null); // the Stop of the panel: keys, sequence, riff, stem, echo and room; the song is given back
    this.tape?.halt(); this.withBeat(null); this.suite = null;
    this.keys.clear(); this.hand.clear(); this.hold = this.seqOn = false; if (this.stemFollow !== "off") this.setStem("off"); if (this.riffOn) this.setRiff({ on: false }); this.waiting = []; this.rig?.send({ hush: 1 }); this.next = 0; this.wake();
  }
  setHold(on: boolean): void { this.hold = on; if (!on) for (const m of [...this.keys]) this.release(m); }
  setPitchBend(v: number): void { this.pitchBend = Math.max(-1, Math.min(1, v)); this.tempo(); }
  setPitchBendRange(st: 2 | 7 | 12): void { this.pitchBendRange = st; this.tempo(); }
  setModWheel(v: number): void { this.modWheel = Math.max(0, Math.min(1, v)); this.rig?.send({ mod: this.modWheel }); }

  // ---------- the sixteen steps ----------
  toggleSeq(): void { this.seqOn = !this.seqOn; this.next = 0; this.send(this.seqOn ? {} : { panic: 1 }); this.wake(); }
  clearSteps(): void { this.steps = this.steps.map((s) => ({ ...s, active: false })); }
  setStep(i: number, patch: Partial<StepPresetCell>): void { if (this.steps[i]) this.steps = this.steps.map((s, k) => (k === i ? { ...s, ...patch } : s)); }
  withRiff = false; // each sound of the Depeche Mode collection comes with a pattern of its album
  setWithRiff(on: boolean): void { this.withRiff = on; if (on) this.playRiff(); }
  playRiff(): void { const s = VST_PRESETS.find((x) => x.id === this.presetId), id = s && patternFor(s); if (s && id) this.playSequence({ pattern: id }); }
  setIdeal(on: boolean): void { this.ideal = on; }
  ideal = true; // a ready sequence brings its ideal sound; off: the sound in place plays it
  // a ready sequence, with its ideal sound; without a preset it is played by the sound in place
  playSequence(q: { preset?: string; pattern: string; bpm?: number }): void {
    if (q.preset) this.loadPreset(q.preset); this.loadPatternPreset(q.pattern); const own = q.bpm ?? tempoOf(q.pattern); if (this.alone()) this.setFreeBpm(own);
    const s = VST_PRESETS.find((x) => x.id === this.presetId); if (s) { this.laid = { ...q, own }; this.setParams(playOf(q.pattern, s, this.bpm(), own)); } if (!this.seqOn) this.toggleSeq();
  }
  // sixteen steps read in a real song: its notes as they are, its key and its tempo when no deck plays
  playWritten(q: { steps: readonly StepPresetCell[]; bpm: number; camelot: string; bass: boolean; preset?: string }): void {
    if (q.preset) this.loadPreset(q.preset); this.laid = this.suite = null; this.steps = q.steps.map((s) => ({ ...s })); this.followChords = false; this.setParams({ arpMode: "off", arpRate: "1/16", octave: q.bass ? -1 : 0 });
    if (this.alone()) { this.setFreeBpm(q.bpm); this.freeCamelot = q.camelot; } if (!this.seqOn) this.toggleSeq();
  }
  // a note of a score, at its time on the audio clock
  now(): number { return this.engine.ctx.currentTime; }
  tape: { halt(): void } | null = null; // the part of a MIDI file it plays (lib/audio/midiTape.ts)
  playAt(n: { at: number; m: number; v: number; d: number }): void { this.sound1(n); }
  private laid: { pattern: string; own: number } | null = null;
  private respeed(): void { // a deck starts after the sequence: the steps take the speed that suits its tempo, unless the user changed the notes or the speed
    const s = VST_PRESETS.find((x) => x.id === this.presetId), l = this.laid; if (!s || !l) return;
    const was = playOf(l.pattern, s, this.freeBpm, l.own).arpRate, to = playOf(l.pattern, s, this.bpm(), l.own).arpRate; if (to !== was && this.params.arpRate === was) this.setParams({ arpRate: to });
  }
  drums: VstDrumInstance | null = null; // the drum machine that plays the rhythm of the album along: it follows this instrument, and its Stop
  withBeat(m: VstDrumInstance | null, pattern = ""): void {
    if (!m) { this.drums?.stopAll(); this.drums = null; return; }
    this.drums = m; if (m.follow) m.setFollow(false); m.setSync(this.sync); const id = beatFor(pattern), year = DM_BEAT_YEAR[id]; m.setKit(DM_KIT[year]); m.loadPattern(id); m.setFreeBpm(this.freeBpm);
    if (!m.playing) m.togglePlay(); if (!this.seqOn) this.toggleSeq(); const at = this.engine.ctx.currentTime + 0.12; m.startAt(at); this.startAt(at);
  }
  loadPatternPreset(id: PatternPresetId): void { this.laid = this.suite = null; const p = PATTERN_PRESETS[id]; if (p) { this.steps = p.steps.map((s) => ({ ...s })); this.followChords = !p.own; } }
  inventPattern(): void { // the roots on the beats, notes of the chord around them, a few passing notes
    const mono = patchFor(this.vst, this.params).mono, full = this.params.attack > 0.12 ? 0.12 : 0.55;
    this.steps = this.steps.map((_, i) => { const beat = i % 4 === 0, active = Math.random() < (beat ? 0.85 : i % 2 ? full * 0.7 : full); return { active, degree: beat ? (Math.random() < 0.7 ? 0 : 4) : [0, 2, 4, 6, 3, 1][Math.floor(Math.random() ** 1.6 * 6)], accent: beat ? Math.random() < 0.6 : Math.random() < 0.2, slide: mono && i % 4 !== 0 && Math.random() < 0.25, oct: Math.random() < 0.18 ? 1 : 0 }; });
  }

  // ---------- the sound ----------
  setParams(patch: Partial<VstParams>): void { this.params = { ...this.params, ...patch }; this.abStore[this.abSlot] = { ...this.params }; this.push(); }
  loadPreset(id: string): void {
    const s = VST_PRESETS.find((x) => x.id === id) ?? loadUserPresets().find((x) => x.id === id); if (!s) return;
    this.presetId = s.id; this.params = levelled(s); if (s.vst !== this.vst) this.params.as ??= s.vst; this.abStore[this.abSlot] = { ...this.params }; const riff = this.riffOn; this.sound = this.synth = this.fit = null; this.riffOn = false; this.strings = null; this.send({ smp: null }); this.push(); if (riff) this.settle(); this.weigh();
  }
  wear(s: VstPreset): void { this.vst = s.vst; this.loadPreset(s.id); } // a player that changes instrument (lib/audio/vstRemix.ts)
  savePreset(name: string): void { this.presetId = saveUserPreset(this.vst, name, this.params).id; }
  randomizeSound(): void { // two of its own sounds melted together: always playable
    const all = presetsFor(this.vst), pick = () => all[Math.floor(Math.random() * all.length)], a = levelled(pick()), b = levelled(pick()) as unknown as Record<string, unknown>, out = { ...a } as unknown as Record<string, unknown>;
    for (const [k, x] of Object.entries(out)) { const y = b[k], w = Math.random() * 0.7; if (typeof x === "number" && typeof y === "number" && !["octave", "unison", "volume"].includes(k)) out[k] = x > 20 && y > 20 ? x * (y / x) ** w : x + (y - x) * w; }
    this.presetId = "custom"; this.setParams({ as: undefined, ...(out as unknown as VstParams) });
  }
  toggleAB(): void { this.abStore[this.abSlot] = { ...this.params }; this.abSlot = this.abSlot === "A" ? "B" : "A"; this.params = { ...this.abStore[this.abSlot] }; this.push(); }
  copyAB(): void { this.abStore[this.abSlot === "A" ? "B" : "A"] = { ...this.params }; }

  // ---------- to a file, a deck, the studio: the same engine, note for note ----------
  // the stem it works on (four bars around the playhead, or the whole song), else its sixteen steps
  private async print(whole = false): Promise<{ s: [Float32Array, Float32Array]; bpm: number; from: number; sec: number }> {
    const d = this.activeDeck(), on = (whole || this.stemFollow !== "off" || this.riffSwaps()) && !!d?.name && d.bpm > 0, p = this.patch(), raw = this.sound, sound = on && this.riffOn && raw ? await fitted(raw, d.bpm, raw.key && d.key ? semisTo(raw.key, d.key.camelot) : 0) : this.fit ?? raw; // in a stem: the tempo and the key of the record, whatever the deck does with them
    if (!on) { const bpm = this.bpm(), times = this.params.arpRate === "1/16" ? 2 : 1, loop = loopPlays(this.steps, this.params, this.scaleInfo(), bpm, times), sec = this.riffOn && sound?.beats ? (Math.max(16, sound.beats) * 60) / bpm : loop.sec, plays: (On & { at: number })[] = [...(this.riffOn && !this.seqOn ? [] : loop.plays.filter((n) => n.at < sec - 1e-6)), ...(this.riffOn ? this.riffed(60 / bpm, 0, 0, sec, false, sound) : [])].sort((a, b) => a.at - b.at); return { s: await renderVst(p, plays, { sec, bpm, loop: true, sound }), bpm, from: 0, sec }; }
    const bar = 240 / d!.bpm, from = whole ? 0 : Math.max(0, d!.beatGridOffset + Math.floor((d!.position() - d!.beatGridOffset) / bar) * bar), sec = whole ? d!.duration : 4 * bar, shift = heardShift(d!);
    const keep = this.nth, plays = ([...(this.seqOn ? this.sequenced(d!, from, from + sec) : []), ...this.followed(d!, from, from + sec, true)] as (On & { at: number })[]).map((n) => ({ ...n, m: n.m - shift + (d!.stemNotes?.tuning ?? 0) })).concat(this.riffOn ? this.riffed(60 / d!.bpm, d!.beatGridOffset, from, from + sec, true, sound) : []).map((n) => ({ ...n, at: n.at - from })).sort((a, b) => a.at - b.at); this.nth = keep;
    const buffers = p.ext || p.talk ? stemInputs(d!, this.names()) : [];
    return { s: await renderVst(p, plays, { sec, bpm: d!.bpm, loop: !whole, sound, ...(buffers.length && { feed: { buffers, from } }) }), bpm: d!.bpm, from, sec };
  }
  async exportWav(whole = false): Promise<Blob> { return wavOf((await this.print(whole)).s, 44100); }
  async sendToDeck(side: "A" | "B"): Promise<void> { const { s, bpm } = await this.print(); await this.engine[side === "A" ? "deckA" : "deckB"].load(await wavOf(s, 44100).arrayBuffer(), this.title(bpm)); }
  async sendToStudio(whole = false): Promise<string> {
    const { s, bpm } = await this.print(whole), title = this.title(bpm); await addSong(wavOf(s, 44100), { title, op: "stems", bpm: Math.round(bpm), key: this.camelot() });
    return `« ${title} » est dans AVA Music Studio.`;
  }
  private title(bpm: number): string { const name = VST_PRESETS.find((x) => x.id === this.presetId)?.name ?? this.vst; return `${name} ${Math.round(bpm)} BPM ${this.camelot()}`; }

  // ---------- kept from one launch to the next ----------
  snapshot(): Record<string, unknown> { const { presetId, params, steps, freeBpm, freeCamelot, followChords, loud } = this, { shape, style, inKey, split } = this.hand; return { presetId, params, steps, freeBpm, freeCamelot, followChords, loud, hand: { shape, style, inKey, split } }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return; const p = o.params as Record<string, unknown> | undefined, base = this.params as unknown as Record<string, unknown>;
    if (p && Object.keys(base).every((k) => k === "trim" || typeof p[k] === typeof base[k] || !(k in patchFor(this.vst, this.params)))) { this.params = p as unknown as VstParams; this.abStore.A = { ...this.params }; if (typeof o.presetId === "string") this.presetId = o.presetId; }
    if (Array.isArray(o.steps) && o.steps.length === 16 && o.steps.every((s: StepPresetCell) => typeof s?.active === "boolean" && Number.isFinite(s.degree))) this.steps = o.steps;
    if (typeof o.loud === "number") this.setLoud(o.loud); if (typeof o.freeBpm === "number") this.setFreeBpm(o.freeBpm); if (typeof o.freeCamelot === "string") this.freeCamelot = o.freeCamelot; if (typeof o.followChords === "boolean") this.followChords = o.followChords;
    const h = o.hand as Partial<Hand> | undefined; if (h && SHAPES.some(([x]) => x === h.shape) && STYLES.some(([x]) => x === h.style)) this.setHand({ shape: h.shape, style: h.style, inKey: !!h.inKey, split: !!h.split });
  }
}

const instances = new WeakMap<DJEngine, Partial<Record<VstKind, VstInstance>>>();
export function vstOf(engine: DJEngine, vst: VstKind): VstInstance {
  let map = instances.get(engine); if (!map) instances.set(engine, (map = {}));
  const had = map[vst]; if (had) return had;
  const v = (map[vst] = new VstInstance(engine, vst)); persist(v, `djsynth.vst.${vst}.v2`, engine.lifeSignal);
  return v;
}
