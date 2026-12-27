// The micro-stems of the loaded song, found once from its stems and shared by every tool:
// - the song's own drum hits as a drum kit ("Kit du morceau") for the Beat Lab, and the song's groove rewritten in five moods;
// - steady textures of the other stems as seamless loops (ambience), each on its own line with the effects of the stem pads.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { onModuleGate, moduleOpen } from "./moduleGate";
import { jamChanged, jamModules } from "./jamModules";
import { nextGrid } from "./stemJam";
import { PadFx, type PadFxId } from "./padFx";
import { DrumPlayer } from "./drumPlayer";
import { perEngine, tickEvery } from "./perEngine";
import { ensurePrep } from "./remixPrepStore";
import { liteToHits } from "../stemPrepRemix";
import { HIT_KINDS, bestHits, cutHit, grooveOf, groovesOf, hitsOfChunked, loopOf, swingOf, texturesOf, type Groove, type GrooveSection, type Hit, type HitKind, type Texture } from "../microStems";
import { rankPresets, type Match } from "../beatMatch";
import { recreate, type Mood, type Rows } from "../microRhythm";
import { SEQ_ROWS } from "../beatPresets";
import type { DrumPart } from "../drumKits";

export interface BankHit { hit: Hit; buffer: AudioBuffer }
export interface BankLoop { tex: Texture; buffer: AudioBuffer }
export const AMBIENCE_STEMS = ["other", "vocals", "bass"] as const;
export const SONG_KIT = "song"; // the Beat Lab's kitSound for the kit made of the song's own hits

const mono = (b: AudioBuffer): Float32Array => {
  const n = b.numberOfChannels;
  if (n === 1) return b.getChannelData(0);
  const out = new Float32Array(b.length);
  for (let c = 0; c < n; c++) { const d = b.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / n; }
  return out;
};
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

export class MicroStems {
  side: "A" | "B" = "A";
  status: "idle" | "working" | "ready" | "empty" = "idle";
  hits: Record<HitKind, BankHit[]> = { kick: [], snare: [], hat: [], open: [], perc: [] };
  groove: Groove | null = null;
  sections: GrooveSection[] = []; // the different grooves the song plays, the most played first
  swing = 0; // 0..0.5 of a sixteenth, read from the hats
  loops: Record<string, BankLoop[]> = {};
  mood: Mood = "fidele";
  seed = 1;
  section: number | null = null; // the song groove played, null = the mood
  allHits: Hit[] = []; // every hit of the drum stem, in time order
  readonly drums: DrumPlayer;
  levels: Record<string, number> = { other: 0.7, vocals: 0.6, bass: 0.7 };
  private key = "";
  private bank: { bpm: number; offset: number } = { bpm: 0, offset: 0 };
  private playing = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; stem: string; owner: string; idx: number }>();
  private fx = new Map<string, PadFx>();
  private routed = new Map<string, AudioNode>();
  private beatBefore: { scene: Record<string, unknown>; seq: boolean } | null = null;

  constructor(private engine: DJEngine) {
    this.drums = new DrumPlayer({
      engine,
      deck: () => this.deck(),
      hits: () => this.allHits,
      drums: () => {
        const d = this.deck();
        const i = d.stemNames.indexOf("drums");
        return i >= 0 ? d.getStemBuffer(i) : null;
      },
      kit: () => this.kitParts(),
      rowsOf: (s) =>
        s === "groove"
          ? this.groovePreview(this.section ?? 0)
          : this.groove
            ? recreate(this.groove, this.mood, this.seed)
            : null,
      songSwing: () => this.swing,
      changed: () => jamChanged(),
    });
    onModuleGate("microstems", (open) => {
      if (!open) {
        this.stopAll("ui");
        this.drums.stop();
      }
    }, engine.lifeSignal);
    tickEvery(engine, 500, () => this.watch());
    tickEvery(engine, 25, () => this.drums.pump());
  }

  setSide(side: "A" | "B"): void { this.side = side; jamChanged(); }
  setMood(mood: Mood): void { this.mood = mood; this.section = null; jamChanged(); }
  nextSeed(): void { this.seed += 1; this.section = null; jamChanged(); }

  get rhythmOn(): boolean {
    return this.drums.on;
  }

  get replaceDrums(): boolean {
    return this.drums.replaceDrums;
  }

  rhythmRows(): Rows | null {
    return this.section !== null
      ? this.groovePreview(this.section)
      : this.groove
        ? recreate(this.groove, this.mood, this.seed)
        : null;
  }

  playRhythm(section: number | null = null): boolean {
    this.section = section;
    this.drums.set({ source: section === null ? "humeur" : "groove" });
    return this.drums.start();
  }

  stopRhythm(): void {
    this.drums.stop();
  }

  setReplaceDrums(on: boolean): void {
    this.drums.setReplace(on);
  }

  deck(): Deck { return this.side === "A" ? this.engine.deckA : this.engine.deckB; }

  // the bank follows the song: a new track (or a new tempo or grid) starts a new extraction, in pieces so the page stays alive
  private watch(): void {
    // closed modules do not analyse ; what was detected is kept.
    if (!moduleOpen("microstems") && !moduleOpen("remix") && !moduleOpen("jambeat") && !moduleOpen("drums")) { // the drum machine replays the song rhythm too
      return;
    }
    const d = this.deck();
    if (!d.stemReady || d.stemNames.length === 0 || !(d.bpm > 0)) return;
    const key = `${d.stemHash || d.name}|${d.stemNames.join()}|${d.bpm}|${d.beatGridOffset}`;
    if (key === this.key) return;
    this.key = key;
    void this.build(d, key);
  }

  private async build(d: Deck, key: string): Promise<void> {
    this.stopAll("ui");
    this.drums.clear();
    this.section = null;
    this.allHits = [];
    this.status = "working";
    this.hits = { kick: [], snare: [], hat: [], open: [], perc: [] };
    this.groove = null;
    this.sections = [];
    this.swing = 0;
    this.loops = {};
    jamChanged();
    const ctx = this.engine.ctx;
    const mk = (x: Float32Array, sr: number): AudioBuffer => { const b = ctx.createBuffer(1, Math.max(1, x.length), sr); b.getChannelData(0).set(x); return b; };
    try {
      const di = d.stemNames.indexOf("drums");
      const db = di >= 0 ? d.getStemBuffer(di) : null;
      if (db) {
        const prep = await ensurePrep(d); // the hits were found at preparation (or the first time the song played): no work now
        const x = mono(db);
        const all = prep && prep.hits.length > 0 ? liteToHits(prep.hits) : await hitsOfChunked(x, db.sampleRate, 20, pause);
        if (this.key !== key) return; // another song meanwhile
        const best = bestHits(all, 6, 0.5);
        for (const k of HIT_KINDS) this.hits[k] = best[k].map((h) => ({ hit: h, buffer: mk(cutHit(x, db.sampleRate, h), db.sampleRate) }));
        this.groove = grooveOf(all, d.bpm, d.beatGridOffset);
        this.sections = groovesOf(all, d.bpm, d.beatGridOffset);
        this.swing = swingOf(all, d.bpm, d.beatGridOffset);
        this.allHits = [...all].sort((a, b) => a.start - b.start);
      }
      for (const st of AMBIENCE_STEMS) {
        const i = d.stemNames.indexOf(st);
        const b = i >= 0 ? d.getStemBuffer(i) : null;
        if (!b) continue;
        await pause();
        const x = mono(b);
        this.loops[st] = texturesOf(x, b.sampleRate, d.bpm, d.beatGridOffset, [2, 4], 3).map((t) => ({ tex: t, buffer: mk(loopOf(x, b.sampleRate, t.start, t.end), b.sampleRate) }));
        if (this.key !== key) return;
      }
      this.bank = { bpm: d.bpm, offset: d.beatGridOffset };
      this.status = this.kitParts() || Object.values(this.loops).some((l) => l.length > 0) ? "ready" : "empty";
    } catch {
      this.status = "empty";
    }
    jamChanged();
  }

  // ---- the drum kit and the rhythm ----
  // the core parts of a kit from the best hit of each kind; what the song lacks is borrowed (clap from a second snare, open hat from the hat) — a kick, a snare and a hat are needed
  kitParts(): Partial<Record<DrumPart, AudioBuffer>> | null {
    const h = this.hits;
    if (h.kick.length === 0 || h.snare.length === 0 || h.hat.length === 0) return null;
    return {
      kick: h.kick[0].buffer, snare: h.snare[0].buffer, hat: h.hat[0].buffer,
      clap: (h.snare[1] ?? h.snare[0]).buffer, open: (h.open[0] ?? h.hat[0]).buffer,
      ...(h.perc[0] ? { tom: h.perc[0].buffer, perc: (h.perc[1] ?? h.perc[0]).buffer, rim: (h.perc[1] ?? h.perc[0]).buffer } : {}),
    };
  }
  // every good take of each part, played in turn (round robin)
  private kitTakes(): Partial<Record<DrumPart, AudioBuffer[]>> {
    const h = this.hits;
    const bufs = (k: HitKind) => h[k].map((e) => e.buffer);
    return { kick: bufs("kick"), snare: bufs("snare"), hat: bufs("hat"), open: bufs("open").length ? bufs("open") : bufs("hat"), clap: bufs("snare").slice(1).length ? bufs("snare").slice(1) : bufs("snare") };
  }
  // the kit of the song for a MÉLANGE part, made at once if it is not yet
  ensureKit(): boolean {
    const parts = this.kitParts();
    if (!parts) return false;
    const beat = jamModules(this.engine).beat;
    const takes = this.kitTakes();
    beat.kitFor(SONG_KIT).register(SONG_KIT, parts, takes);
    void beat.kitFor(SONG_KIT).load(SONG_KIT);
    return true;
  }
  kitReady(): boolean { return this.kitParts() !== null; }

  // the song's hits become the Beat Lab's kit; with a mood, the sequencer plays the groove rewritten on it
  useKit(mood?: Mood, seed = this.seed): boolean {
    const parts = this.kitParts();
    if (!parts) return false;
    const beat = jamModules(this.engine).beat;
    this.rememberBeat();
    const takes = this.kitTakes();
    beat.sampledKit.register(SONG_KIT, parts, takes);
    beat.kitFor(SONG_KIT).register(SONG_KIT, parts, takes); // and for the MÉLANGE, where one part alone can be the song's
    beat.setKitSound(SONG_KIT);
    if (mood) this.writePattern(recreate(this.groove ?? { kick: [], snare: [], hat: [], open: [], perc: [] } as unknown as Groove, mood, seed));
    jamChanged();
    return true;
  }

  // the song's own groove (section i, the most played by default), with its swing, written into the Beat Lab: the pattern that fits the drums of the stem
  fitSong(i = 0, withKit = false): boolean {
    const sec = this.sections[i];
    if (!sec) return false;
    const beat = jamModules(this.engine).beat;
    this.rememberBeat();
    this.writePattern(recreate(sec.groove, "fidele"));
    beat.set("swing", this.swing);
    if (withKit) this.useKit();
    jamChanged();
    return true;
  }
  // the ready-made patterns closest to a groove of the song
  matchesOf(i = 0, top = 6): Match[] {
    const sec = this.sections[i];
    return sec ? rankPresets(recreate(sec.groove, "fidele"), top) : [];
  }
  groovePreview(i: number): Rows | null {
    const sec = this.sections[i];
    return sec ? recreate(sec.groove, "fidele") : null;
  }

  recreateRhythm(mood: Mood = this.mood, seed = this.seed): boolean {
    this.mood = mood; this.seed = seed;
    return this.useKit(mood, seed);
  }

  private writePattern(rows: Rows): void {
    const beat = jamModules(this.engine).beat;
    for (const r of SEQ_ROWS) beat.pattern[r] = rows[r].slice();
    beat.seq = true;
  }

  // what the Beat Lab was doing before a tool (the Remix) borrowed it, to give it back
  private rememberBeat(): void {
    if (this.beatBefore) return;
    const beat = jamModules(this.engine).beat;
    this.beatBefore = { scene: beat.captureScene(), seq: beat.seq };
  }
  giveBackBeat(): void {
    const b = this.beatBefore;
    if (!b) return;
    this.beatBefore = null;
    const beat = jamModules(this.engine).beat;
    beat.applyScene(b.scene);
    beat.seq = b.seq;
    jamChanged();
  }

  // a hit of the bank, heard now (the audition of the pads)
  audition(kind: HitKind, i: number): void {
    const e = this.hits[kind][i];
    if (e) this.drums.audition(e.buffer, kind);
  }


  // ---- the ambience loops ----
  fxOf(stem: string): PadFx {
    let f = this.fx.get(stem);
    if (!f) { f = new PadFx(this.engine.ctx, () => { const d = this.deck(); return d.bpm > 0 ? d.bpm * d.playRate : 0; }); this.fx.set(stem, f); tickEvery(this.engine, 30, () => f?.tick()); }
    return f;
  }
  private rowIn(stem: string, out: AudioNode): AudioNode {
    const f = this.fxOf(stem);
    if (this.routed.get(stem) !== out) { try { f.output.disconnect(); } catch { /* not plugged yet */ } f.output.connect(out); this.routed.set(stem, out); }
    return f.input;
  }
  isLooping(stem: string, owner = "ui"): boolean { return this.playing.has(`${owner}:${stem}`); }

  // Returns the loop index currently played for this stem and owner, or null when nothing plays.
  loopIndex(stem: string, owner = "ui"): number | null {
    const entry = this.playing.get(`${owner}:${stem}`);
    return entry ? entry.idx : null;
  }
  loopsOf(stem: string): BankLoop[] { return this.loops[stem] ?? []; }

  // a texture loops from the next bar line, in phase with the song, through the line's effects
  startLoop(stem: string, idx = 0, owner = "ui", level = this.levels[stem] ?? 0.7): boolean {
    const d = this.deck();
    const l = this.loopsOf(stem)[idx];
    if (!l) return false;
    const key = `${owner}:${stem}`;
    this.stopLoop(stem, owner);
    const ctx = this.engine.ctx;
    const at = d.playing && d.bpm > 0 ? nextGrid(d, 4).at : ctx.currentTime + 0.01;
    const i = d.stemNames.indexOf(stem);
    const out = this.rowIn(stem, (d.stemsActive && i >= 0 ? d.stemInput(i) : null) ?? this.engine.masterIn);
    const src = ctx.createBufferSource();
    src.buffer = l.buffer; src.loop = true;
    src.playbackRate.value = d.playRate;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.25);
    src.connect(gain).connect(out);
    src.start(at);
    this.playing.set(key, { src, gain, stem, owner, idx });
    jamChanged();
    return true;
  }
  stopLoop(stem: string, owner = "ui"): void {
    const key = `${owner}:${stem}`;
    const v = this.playing.get(key);
    if (!v) return;
    this.playing.delete(key);
    const ctx = this.engine.ctx, t = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + 0.3);
    try { v.src.stop(t + 0.35); } catch { /* already stopped */ }
    jamChanged();
  }
  stopAll(owner?: string): void {
    for (const v of [...this.playing.values()]) if (owner === undefined || v.owner === owner) this.stopLoop(v.stem, v.owner);
  }
  fxValue(stem: string, id: PadFxId): number {
    const f = this.fx.get(stem);
    return f && f.on[id] ? f.amount[id] : 0;
  }

  setFxKnob(stem: string, id: PadFxId, v: number): void {
    if (v <= 0.01 && !this.fx.has(stem)) return;
    const f = this.fxOf(stem);
    f.setAmount(id, v);
    f.setFx(id, v > 0.01);
    jamChanged();
  }

  setLevel(stem: string, v: number): void {
    this.levels[stem] = v;
    const p = this.playing.get(`ui:${stem}`);
    if (p) p.gain.gain.setTargetAtTime(v, this.engine.ctx.currentTime, 0.05);
  }
}

export const microStems = perEngine((engine) => new MicroStems(engine));
