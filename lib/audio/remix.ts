import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { JamModule, jamChanged, jamModules, type PadDef } from "./jamModules";
import { lyricChoir } from "./lyricChoir";
import { DEFAULT_OPTS, RECIPES, blocksOf, isJump, recordLimitMessage, remixFileName, sweepAt, validatePlan, type RecipeId, type RemixOpts, type Scene } from "../remixPlan";
import { composeRemix, elapsedAt, locateScene, needsJump, planDuration } from "../remixCompose";
import { styleOf } from "../remixStyles";
import type { CellShape } from "../remixShapes";
import { shapeFactor, sceneProgress, DEFAULT_CYCLE } from "../remixShapes";
import { applyEdits, cellKey, entryKey, loadEdits, recordEdit, saveEdits, storeKey, type CellEdit, type CellEdits } from "../remixCells";
import { powerCurve, prepareTrims, scenePowerDb, tailDepth, type StemPower } from "../remixPrep";
import { analyzeSong, barFeatures, hopFeatures, type Insight, type SongAnalysis } from "../remixAnalysis";
import { VOICE_TAIL, filterStep, gapSeconds, jumpFade, stemTiming, transitionFor, worthMoving, type Transition } from "../remixTransitions";
import { JAMS } from "../jamPresets";
import { configureScene } from "./jamApply";
import { perEngine, tickEvery } from "./perEngine";
import { microStems } from "./microStems";
import { moodFor } from "../microRhythm";
import { prepOf, ensurePrep } from "./remixPrepStore";
import { restAt, restsOf, voiceEntry, voiceTail as voiceTailOf, type Rest } from "../stemProfile";
import { clampBeats, frameAt, overlapSec, span, suggest, type TransSpec } from "../remixFx";

const LEAD = 0.075; // seconds of song time: a drop's 60 ms fade ends on the downbeat, polling jitter included

export type StemMode = "auto" | "hold" | "mute" | "solo";
export class Remix extends JamModule {
  recipe: RecipeId = "club";
  opts: RemixOpts = { ...DEFAULT_OPTS };
  directing = false;
  private cacheKey = "";
  private editsKey = ""; // where this song, style and options keep their cell edits
  private edits: CellEdits = {};
  private trimDb: number[] = []; // the level trim of each scene, worked out before the launch from the real loudness of the stems
  private power: { key: string; sp: StemPower } | null = null;
  private makeupBefore = true;
  private analysis: { key: string; an: SongAnalysis | null } | null = null; // the deep analysis of the stems, made once when they are loaded
  private cached: Scene[] = [];
  private idx = -2;
  private pinned: Deck | null = null;
  private before: number[] = [];
  private pinnedName = "";
  private washed = new Set<number>();
  private swappedByMe = false;
  private kitBefore = "";
  private choirByMe = false;
  recording = false;
  private recStart = 0;
  private recNote = "";
  private lastPos = Number.NaN;
  private lastWall = 0;
  private fast = false;
  private gapIdx = -1;
  // LIVE HANDS: what the DJ imposes on a stem over the plan, and on the scene
  private stemMode: Record<string, StemMode> = {};
  private held: Record<string, number> = {};
  private until: Record<string, number> = {}; // the scene index up to which a mode holds (a mode set for one scene only)
  private rests: { key: string; list: Rest[] | null } | null = null; // where the voice rests, found once per song
  private run: { style: TransSpec["style"]; beats: number; bCtx: number; beatSec: number; engaged: Set<string> } | null = null; // the transition playing now
  private runFor = -1;
  private transOrig = new Map<number, number>();
  private forceIdx: number | null = null;
  loopOn = false; // the scene plays again and again
  private queued: number | null = null; // the scene the DJ sent the remix to (launched at the next bar, or after this one)
  private cutAt: number | null = null; // song time of the bar line where the DJ asked to go on to the next scene
  private microUsed = false; // the Micro-stems borrowed the Beat Lab or started a loop
  private filtered = new Map<number, number>(); // the filter each stem had before the Remix touched it
  private filtNow = new Map<number, number>(); // where each filter is now (it moves by steps: never a jump)
  private lastFx = 0;
  private lastShape = 0;
  private idxBefore = -1; // the scene we are leaving, to pick the transition
  private rampsFor = -1; // the scene whose stem ramps have already started (they start before the boundary, centred on it)
  private modsBefore: Record<string, Record<string, unknown>> | null = null; // the Beat Lab, bass, synth and voice as the user left them
  private soundKey = "";
  private seqBefore = false; // the Beat Lab's own on/off is not part of a scene

  constructor(engine: DJEngine) {
    super(engine, "other");
    this.gateModule("remix");
    tickEvery(engine, 25, () => this.watch());
  }

  pads(): PadDef[] {
    return [];
  }

  protected keep(): string[] {
    return ["recipe", "opts"];
  }

  restore(o: Record<string, unknown> | undefined): void {
    super.restore(o);
    const v = this.opts as Partial<RemixOpts>;
    const ok = (RECIPES as { id: string }[]).some((r) => r.id === this.recipe);
    if (!ok) this.recipe = "club";
    this.opts = {
      length: [1, 1.5, 2, 3].includes(v.length as number) ? (v.length as RemixOpts["length"]) : 1,
      intensity: [0, 1, 2].includes(v.intensity as number) ? (v.intensity as RemixOpts["intensity"]) : 1,
      added: v.added === "none" || v.added === "rich" ? v.added : "fill",
      transitions: v.transitions !== false,
      voice: v.voice === "wash" || v.voice === "cut" ? v.voice : "keep",
      smart: v.smart !== false,
      micro: v.micro === "rhythm" || v.micro === "both" ? v.micro : "off",
    };
  }

  protected resetFields(): void {
    this.stop();
    this.recipe = "club";
    this.opts = { ...DEFAULT_OPTS };
  }

  protected closed(): void {
    this.stop();
  }

  scenes(): Scene[] {
    const d = this.pinned ?? this.deck();
    const map = d.stemMap;
    if (!map || d.stemNames.length === 0 || map.duration <= 0) return [];
    const an = this.analysisOf(d);
    this.restsFor(d);
    const key = [d.name, d.bpm, d.beatGridOffset, d.stemNames.join(), this.recipe, map.duration, JSON.stringify(this.opts), an ? "an" : "no"].join("|");
    if (key !== this.cacheKey) {
      const blocks = blocksOf(
        { hop: map.hop, duration: map.duration, energy: map.energy, drums: map.drums, vocals: map.vocals },
        d.bpm,
        d.beatGridOffset,
        styleOf(this.recipe).barsPer
      );
      // the song's own holes are looked for in the audio itself (the energy map is too coarse to see a 0.2 s stop)
      const chans: Float32Array[] = [];
      d.stemNames.forEach((_, i) => { const b = d.getStemBuffer(i); if (b) chans.push(b.getChannelData(0)); });
      const sr = d.getStemBuffer(0)?.sampleRate ?? 0;
      if (chans.length > 0 && sr > 0) for (const b of blocks) { b.tail = tailDepth(chans, sr, b.start, b.end); b.head = tailDepth(chans, sr, b.start, b.end, true); }
      this.cached = composeRemix(blocks, this.recipe, d.stemNames, this.opts, d.bpm, an?.prefer);
      this.cacheKey = key;
      this.editsKey = storeKey(d.stemHash || d.name, this.recipe, JSON.stringify(this.opts));
      this.edits = loadEdits(typeof localStorage === "undefined" ? null : localStorage, this.editsKey);
      applyEdits(this.cached, this.edits);
      this.idx = -2;
      this.prepare(d);
    }
    return this.cached;
  }

  // THE DEEP ANALYSIS: every stem measured bar by bar (power, brightness, attacks) as soon as the stems are loaded, then read for what it says about the song
  private analysisOf(d: Deck): SongAnalysis | null {
    const key = `${d.stemHash || d.name}|${d.stemNames.join()}|${d.bpm}|${d.beatGridOffset}`;
    if (this.analysis?.key === key) return this.analysis.an;
    const bufs = d.stemNames.map((_, i) => d.getStemBuffer(i));
    if (bufs.length === 0 || bufs.some((b) => !b) || !(d.bpm > 0)) return null;
    const stems: Record<string, ReturnType<typeof barFeatures>> = {};
    d.stemNames.forEach((name, i) => {
      const b = bufs[i]!;
      const f = hopFeatures(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c)), Math.round(b.sampleRate * 0.05));
      stems[name] = barFeatures(f, 0.05, d.bpm, d.beatGridOffset, b.duration);
    });
    const an = analyzeSong(stems, d.bpm);
    this.analysis = { key, an };
    return an;
  }

  // what the analysis found, in song order, for the panel
  insights(): Insight[] {
    this.scenes();
    return this.analysis?.an?.insights ?? [];
  }

  // go and hear a proposal: the playhead moves to its start and the deck plays
  audition(i: Insight): void {
    const d = this.pinned ?? this.deck();
    d.seek(i.startSec);
    if (!d.playing) d.play();
  }

  // THE PREPARATION: as soon as the stems are loaded (long before the remix is launched) the real loudness of each stem is measured every half second,
  // every scene is estimated with its levels, and a trim is worked out so that the song keeps a steady level from scene to scene (a drop above a verse, a break below).
  private stemPowerOf(d: Deck): StemPower | null {
    const key = `${d.stemHash || d.name}|${d.stemNames.join()}`;
    if (this.power?.key === key) return this.power.sp;
    const bufs = d.stemNames.map((_, i) => d.getStemBuffer(i));
    if (bufs.length === 0 || bufs.some((b) => !b)) return null;
    const hop = 0.5;
    const power: Record<string, number[]> = {};
    d.stemNames.forEach((name, i) => {
      const b = bufs[i]!;
      power[name] = powerCurve(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c)), Math.round(b.sampleRate * hop));
    });
    const sp = { hop, power };
    this.power = { key, sp };
    return sp;
  }

  private prepare(d: Deck): void {
    const scenes = this.cached;
    const sp = this.stemPowerOf(d);
    if (!sp || scenes.length === 0) { this.trimDb = scenes.map(() => 0); return; }
    this.trimDb = prepareTrims(scenes.map((sc) => ({ role: sc.role, db: scenePowerDb(sp, { start: sc.start, end: sc.end, levels: sc.levels }) })));
  }

  // a scene's trim as a gain (1 when the stems were not measured, or the scene is off)
  private trimOf(i: number): number {
    const sc = this.cached[i];
    return sc && sc.on ? Math.pow(10, (this.trimDb[i] ?? 0) / 20) : 1;
  }

  // what the preparation says, for the panel
  preparedInfo(): string | null {
    if (this.cached.length === 0 || !this.power) return null;
    const t = this.trimDb;
    const big = t.filter((x) => Math.abs(x) >= 1).length;
    return `Plan préparé avant le lancement : ${this.cached.length} scènes mesurées sur les vrais niveaux des stems, ${big} corrigée${big > 1 ? "s" : ""} pour garder un niveau régulier.`;
  }

  setRecipe(r: RecipeId): void {
    this.recipe = r;
    this.idx = -2;
    jamChanged();
  }

  setOpt<K extends keyof RemixOpts>(key: K, value: RemixOpts[K]): void {
    this.opts = { ...this.opts, [key]: value };
    this.idx = -2;
    jamChanged();
  }

  // a cell of the grid: how loud a stem is in a scene (0, a third, two thirds, full); kept for this song, style and options
  setCell(i: number, stem: string, level: number): void {
    this.edit(i, stem, { level: Math.max(0, Math.min(1, level)) }, (sc) => { sc.levels[stem] = Math.max(0, Math.min(1, level)); });
  }

  setShape(i: number, stem: string, shape: CellShape): void {
    this.edit(i, stem, { shape }, (sc) => { sc.shapes[stem] = shape; });
  }

  // bars per cycle of a cell's shape (1, 2, 4, 8)
  setCycle(i: number, stem: string, bars: number): void {
    this.edit(i, stem, { cycle: bars }, (sc) => { sc.cycles[stem] = bars; });
  }

  private edit(i: number, stem: string, patch: CellEdit, apply: (sc: Scene) => void): void {
    const sc = this.scenes()[i];
    if (!sc || !(stem in sc.levels)) return;
    apply(sc);
    this.edits = recordEdit(this.edits, cellKey(i, sc, stem), patch);
    saveEdits(typeof localStorage === "undefined" ? null : localStorage, this.editsKey, this.edits);
    this.lastShape = 0; // the playing scene follows the edit at once
    jamChanged();
  }

  // the level a stem really has now (0..1): the pad of the playing column is lit by it
  liveLevel(stem: string): number {
    const d = this.pinned ?? this.deck();
    const k = d.stemNames.indexOf(stem);
    return k < 0 ? 0 : Math.max(0, Math.min(1, d.stemVol[k] ?? 0));
  }

  // how far the playhead is through scene i (0..1): the rings of the grid
  progressOf(i: number): number {
    const sc = this.scenes()[i];
    const d = this.pinned ?? this.deck();
    return sc && this.directing ? sceneProgress(d.position(), sc.start, sc.end) : 0;
  }

  toggleScene(i: number): void {
    const s = this.scenes()[i];
    if (!s) return;
    s.on = !s.on;
    this.idx = -2;
    jamChanged();
  }

  remarks(): string[] {
    return validatePlan(this.scenes(), Math.max(16, styleOf(this.recipe).barsPer * 1.5));
  }

  sceneIndex(): number {
    return this.directing && this.idx >= 0 ? this.idx : -1;
  }

  // the remix clock: where we are in the remix (not in the song, which jumps back and forth when it is extended) and how long it lasts
  clock(): { pos: number; duration: number } {
    const d = this.pinned ?? this.deck();
    const sc = this.scenes();
    if (sc.length === 0) return { pos: d.position(), duration: d.stemMap?.duration ?? d.duration };
    return { pos: this.directing && this.idx >= 0 ? elapsedAt(sc, this.idx, d.position()) : 0, duration: planDuration(sc) };
  }

  start(fromBeginning: boolean): void {
    const d = this.deck();
    if (!d.stemsActive || !d.stemReady || this.scenes().length === 0) return;
    if (this.directing) this.stop();
    this.pinned = d;
    this.makeupBefore = d.stemMakeup;
    d.setStemMakeup(false); // the prepared trims replace the automatic makeup: nothing swells a transition
    this.pinnedName = d.name;
    this.before = d.stemNames.map((_, i) => d.stemSettledVol(i));
    this.directing = true;
    this.idx = -2;
    if (fromBeginning) d.seek(0);
    if (!d.playing) d.play();
    jamChanged();
  }

  stop(restore = true): void {
    if (!this.directing) return;
    const d = this.pinned;
    this.finishRecording(this.pinnedName);
    this.directing = false;
    this.idx = -2;
    const beat = jamModules(this.engine).beat;
    if (this.swappedByMe && beat.swapped) beat.toggleSwap();
    if (this.swappedByMe) beat.setKitSound(this.kitBefore);
    this.swappedByMe = false;
    if (d && restore) {
      d.stemNames.forEach((_, i) => d.rampStemVol(i, this.before[i] ?? 1, 0.3));
    }
    if (d) {
      this.washed.forEach((i) => d.stemFxRack(i)?.setWet("wash", 0));
      this.releaseFilters(d);
    }
    this.microStop();
    this.endRun(d ?? this.deck());
    this.runFor = -1;
    this.queued = null;
    this.until = {};
    this.stemMode = {};
    this.held = {};
    this.loopOn = false;
    this.cutAt = null;
    this.restoreSounds();
    this.lastWall = 0;
    this.gapIdx = -1;
    this.rampsFor = -1;
    d?.setStemMakeup(this.makeupBefore);
    this.washed.clear();
    const ch = lyricChoir(this.engine);
    if (this.choirByMe && ch.on) ch.setOn(false);
    this.choirByMe = false;
    this.pinned = null;
    jamChanged();
  }

  record(): void {
    const d = this.deck();
    if (this.engine.isRecording) {
      this.recNote = "Un enregistrement est déjà en cours (REC)";
      jamChanged();
      return;
    }
    const msg = recordLimitMessage(planDuration(this.scenes()) || (d.stemMap?.duration ?? d.duration));
    if (msg) {
      this.recNote = msg;
      jamChanged();
      return;
    }
    this.recNote = "";
    this.start(true);
    if (!this.directing) {
      this.recNote = "Prépare les stems du morceau pour écrire un remix.";
      jamChanged();
      return;
    }
    this.engine.startRecording();
    this.recording = true;
    this.recStart = performance.now();
    jamChanged();
  }

  recordingSec(): number {
    return this.recording ? (performance.now() - this.recStart) / 1000 : 0;
  }

  private finishRecording(name: string): void {
    if (!this.recording) return;
    this.recording = false;
    const blob = this.engine.stopRecording();
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = remixFileName(name, this.recipe);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  private watch(): void {
    if (!this.active || !this.directing || !this.pinned) return;
    const d = this.pinned;
    if (d.name !== this.pinnedName) {
      this.stop(false);
      return;
    }
    if (!d.stemsActive) {
      this.stop();
      return;
    }
    if (!d.playing) {
      this.lastWall = 0;
      return;
    }
    const now = performance.now();
    const pos = d.position();
    if (this.recording && !this.engine.isRecording) {
      this.recording = false;
    }
    const jump = this.lastWall > 0 && isJump(this.lastPos, pos, (now - this.lastWall) / 1000, d.playbackRate);
    this.lastPos = pos;
    this.lastWall = now;
    const scenes = this.scenes();
    if (scenes.length === 0) return;
    if (this.idx < 0 || jump) {
      // the first scene, or the DJ moved the playhead: find the scene that holds this position (searching forward first)
      const i = this.forceIdx ?? locateScene(scenes, pos + LEAD, Math.max(0, this.idx));
      this.forceIdx = null;
      this.runFor = -1;
      this.endRun(d);
      if (i !== this.idx) {
        this.idx = i;
        this.fast = jump;
        this.rampsFor = -1;
        this.idxBefore = -1;
        this.enter(d, i, true);
        this.fast = false;
        this.gapIdx = -1;
      }
    } else {
      const cur = scenes[this.idx];
      const nextIdx = this.queued ?? this.idx + 1;
      const nextScene = scenes[nextIdx];
      const skipping = this.cutAt !== null && cur !== undefined && this.cutAt < cur.end - 0.05; // the DJ asked to go on at the next bar line
      if (!skipping) this.cutAt = null;
      const endT = skipping && this.cutAt !== null ? this.cutAt : cur?.end ?? 0;
      // the transition of the style chosen starts as early as its own span says (a riser, a closing filter, a brake), the stems start to move before the boundary so the change is centred on it
      if (cur && nextScene && this.opts.transitions && this.runFor !== nextIdx && (!this.loopOn || skipping)) {
        const t = this.resolveTrans(nextIdx, this.idx).spec;
        const beatSec = (d.bpm > 0 ? 60 / d.bpm : 0.5) / (d.playbackRate || 1);
        if (endT - pos <= span(t.style, t.beats).pre * beatSec + LEAD) {
          this.runFor = nextIdx;
          this.startRun(d, t, Math.max(0, endT - pos), beatSec);
        }
      }
      if (cur && nextScene && this.rampsFor !== nextIdx && (!this.loopOn || skipping)) {
        const tr = this.transition(d, cur, nextScene, nextIdx, this.idx);
        if (pos + LEAD + tr.lead >= endT) {
          this.rampsFor = nextIdx;
          const t = this.opts.transitions ? this.resolveTrans(nextIdx, this.idx).spec : null;
          this.rampStems(d, this.idx + 1, tr, t && t.style === "cut" ? 0.25 * t.beats * (60 / (d.bpm || 120)) : 0);
        }
      }
      if (cur && pos + LEAD >= endT) {
        const ahead = Math.max(0, endT - pos);
        if (this.loopOn && !skipping) {
          // the scene again: back to its first bar with a short crossfade, the voice finishing its word
          d.jumpTo(cur.start, ahead, 0.03, this.tailsFor(d, cur, cur.end, cur.start));
          this.lastPos = d.position();
          this.lastWall = performance.now();
          this.gapIdx = -1;
          this.vocalThrow(d);
        } else {
          const next = nextIdx;
          if (next >= scenes.length) {
            this.stop(); // the plan is over (this also ends a recording)
            return;
          }
          const to = skipping || this.queued !== null ? (Math.abs(scenes[next].start - cur.end) < 0.05 && !skipping ? null : scenes[next].start) : needsJump(scenes, this.idx);
          if (to !== null) {
            // the next slice is elsewhere in the song: land so that its first beat arrives when this one's last beat would have
            const tr = this.transition(d, cur, scenes[next], next, this.idx);
            const t = this.opts.transitions ? this.resolveTrans(next, this.idx).spec : null;
            const over = t ? overlapSec(t.style, t.beats, 60 / (d.bpm || 120)) : jumpFade(tr.kind, tr.fade);
            d.jumpTo(to, ahead, over, this.tailsFor(d, cur, cur.end, to));
            this.lastPos = d.position();
            this.lastWall = performance.now();
          }
          this.cutAt = null;
          this.queued = null;
          this.idxBefore = this.idx;
          this.idx = next;
          this.fast = false;
          this.enter(d, next, this.rampsFor !== next);
          this.rampsFor = -1;
          this.gapIdx = -1;
          const style = this.opts.transitions ? this.resolveTrans(next, this.idxBefore).spec.style : "auto";
          if (to !== null && style !== "reverb" && style !== "echo") this.vocalThrow(d); // after enter, which sets the scene's own reverb
        }
      }
    }
    this.effects(d, scenes, d.position());
  }

  // ---- the DJ's hands on the stems and the scene ----
  stemModeOf(stem: string): StemMode { return this.stemMode[stem] ?? "auto"; }
  // the level the DJ imposes on a stem (null = the plan decides): muted, or not soloed while another is, or the soloed one at least at its own level
  private modeFor(name: string, scene: number): StemMode {
    const u = this.until[name];
    return u !== undefined && scene > u ? "auto" : this.stemMode[name] ?? "auto"; // a mode set for one scene is over after it
  }
  private forced(name: string, k: number, planned: number, scene = this.idx): number | null {
    const m = this.modeFor(name, scene);
    if (m === "mute") return 0;
    if (m === "hold") return this.held[name] ?? null;
    if (Object.keys(this.stemMode).some((n) => this.modeFor(n, scene) === "solo")) return m === "solo" ? Math.max(planned, this.before[k] ?? 1) : 0;
    return null;
  }
  // hold: keep the stem as it is now, whatever the plan does next; mute: silent; solo: only this one (and the ones held); auto: the plan again
  setStemMode(stem: string, mode: StemMode, scenes = Infinity): void {
    const d = this.pinned ?? this.deck();
    const k = d.stemNames.indexOf(stem);
    if (k < 0 || !this.directing) return;
    if (mode === "hold") this.held[stem] = d.stemSettledVol(k);
    if (mode === "auto") { delete this.stemMode[stem]; delete this.until[stem]; } else { this.stemMode[stem] = mode; if (Number.isFinite(scenes)) this.until[stem] = this.idx + scenes - 1; else delete this.until[stem]; }
    const sc = this.idx >= 0 ? this.scenes()[this.idx] : undefined;
    d.stemNames.forEach((name, i) => {
      if (this.modeFor(name, this.idx) === "hold") return;
      const planned = (sc && sc.on ? sc.levels[name] ?? 1 : 1) * (this.before[i] ?? 1) * this.trimOf(this.idx) * (sc && sc.on ? shapeFactor(sc.shapes[name] ?? "flat", sceneProgress(d.position(), sc.start, sc.end), sc.bars, sc.cycles[name] ?? DEFAULT_CYCLE) : 1);
      d.rampStemVol(i, this.forced(name, i, planned) ?? planned, 0.3, true);
    });
    jamChanged();
  }
  // the cell's own hands: silent for this scene only, or kept through this one and the next
  setCellMode(stem: string, mode: StemMode, scenes = 1): void { this.setStemMode(stem, mode, scenes); }
  // the entry style of scene i, and the tail of a stem into the next scene (kept for this song, style and options)
  setTrans(i: number, spec: TransSpec): void {
    const sc = this.scenes()[i];
    if (!sc) return;
    sc.trans = { style: spec.style, beats: spec.beats };
    this.edits = recordEdit(this.edits, entryKey(i, sc), { trans: sc.trans });
    saveEdits(typeof localStorage === "undefined" ? null : localStorage, this.editsKey, this.edits);
    this.runFor = -1;
    jamChanged();
  }
  setTail(i: number, stem: string, beats: number): void { this.edit(i, stem, { tail: beats }, (sc) => { sc.tails[stem] = beats; }); }
  // listen to the boundary after scene i: the remix starts two bars before its end and plays on through the transition
  auditionBoundary(i: number): void {
    const scenes = this.scenes();
    const sc = scenes[i];
    const d = this.deck();
    if (!sc || i + 1 >= scenes.length || !d.stemsActive || !d.stemReady || !(d.bpm > 0)) return;
    if (this.directing) this.stop();
    this.forceIdx = i;
    d.seek(Math.max(sc.start, sc.end - 2 * (240 / d.bpm)));
    this.start(false);
  }
  toggleLoop(): void { this.loopOn = !this.loopOn; this.cutAt = null; jamChanged(); }
  // launch scene i: the remix goes to it at the next bar line, through its entry transition
  launchScene(i: number): void {
    const d = this.pinned ?? this.deck();
    const scenes = this.scenes();
    if (!this.directing || this.idx < 0 || i < 0 || i >= scenes.length || !(d.bpm > 0)) return;
    const barSec = 240 / d.bpm;
    this.queued = i;
    this.cutAt = d.beatGridOffset + (Math.floor((d.position() - d.beatGridOffset) / barSec) + 1) * barSec;
    this.loopOn = false;
    this.rampsFor = -1;
    this.runFor = -1;
    jamChanged();
  }
  // queue scene i: when the scene that plays ends, the remix goes to i instead of the one after
  queueScene(i: number): void {
    const scenes = this.scenes();
    if (!this.directing || this.idx < 0 || i < 0 || i >= scenes.length) return;
    this.queued = this.queued === i ? null : i;
    this.cutAt = null;
    this.rampsFor = -1;
    this.runFor = -1;
    jamChanged();
  }
  queuedScene(): number | null { return this.queued; }
  // go on to the next scene at the next bar line
  skipScene(): void {
    const d = this.pinned ?? this.deck();
    const scenes = this.scenes();
    if (!this.directing || this.idx < 0 || this.idx + 1 >= scenes.length || !(d.bpm > 0)) return;
    const barSec = 240 / d.bpm;
    this.cutAt = d.beatGridOffset + (Math.floor((d.position() - d.beatGridOffset) / barSec) + 1) * barSec;
    this.queued = null;
    this.loopOn = false;
    jamChanged();
  }
  // ---- the transition playing around a boundary ----
  private startRun(d: Deck, spec: TransSpec, ahead: number, beatSec: number): void {
    this.endRun(d);
    this.run = { style: spec.style, beats: spec.beats, bCtx: this.engine.ctx.currentTime + ahead / (d.playbackRate || 1), beatSec, engaged: new Set() };
    if (spec.style === "cut") { // the short silence: every stem but a voice that is singing dips just before the boundary and comes back after it
      const rests = this.rests?.list ?? null;
      d.stemNames.forEach((name, k) => {
        if (this.modeFor(name, this.idx) !== "auto") return;
        if (name === "vocals" && (!rests || !restAt(rests, d.position() + ahead).inRest)) return;
        d.rampStemVol(k, 0.12 * d.stemSettledVol(k), 0.04, true);
      });
    }
  }
  private endRun(d: Deck): void {
    const r = this.run;
    if (r) {
      r.engaged.forEach((key) => { const [k, fx] = key.split(":"); d.stemFxRack(Number(k))?.setWet(fx as "wash", 0); });
      this.run = null;
    }
    this.transOrig.forEach((x, k) => d.setStemFilter(k, x));
    this.transOrig.clear();
  }
  // the effects of the transition at this moment: each is switched on for the stems it names while its span lasts, and off after
  private applyRun(d: Deck): void {
    const r = this.run;
    if (!r) return;
    const t = (this.engine.ctx.currentTime - r.bCtx) / r.beatSec;
    if (t > span(r.style, r.beats).post + 0.05) { this.endRun(d); return; }
    const f = frameAt(r.style, r.beats, t);
    const wanted = new Set<string>();
    for (const c of f.fx) d.stemNames.forEach((name, k) => {
      const ok = c.stems === "all" || (c.stems === "nodrums" && name !== "drums") || (c.stems === "novoice" && name !== "vocals") || (c.stems === "other" && name === "other");
      if (ok) wanted.add(`${k}:${c.fx}`);
    });
    for (const key of wanted) if (!r.engaged.has(key)) {
      const [k, fx] = key.split(":");
      const rack = d.stemFxRack(Number(k));
      if (rack) { rack.warm(); rack.setWet(fx as "wash", 1); r.engaged.add(key); }
    }
    for (const key of [...r.engaged]) if (!wanted.has(key)) { const [k, fx] = key.split(":"); d.stemFxRack(Number(k))?.setWet(fx as "wash", 0); r.engaged.delete(key); }
    if (f.filter !== null) {
      d.stemNames.forEach((_, k) => { if (!this.transOrig.has(k)) this.transOrig.set(k, d.stemFilterX[k] ?? 0); d.setStemFilter(k, f.filter as number); });
    } else if (this.transOrig.size > 0) { this.transOrig.forEach((x, k) => d.setStemFilter(k, x)); this.transOrig.clear(); }
  }

  // what rings on across a jump: a voice that sings plays on and fades into the next rest of the voice (so no word is cut), and any stem the DJ asked to overlap (its TAIL) plays on for that many beats
  private tailsFor(d: Deck, cur: Scene, fromSong: number, toSong: number): { stem: number; out: number; inn: number }[] {
    const beatSec = d.bpm > 0 ? 60 / d.bpm : 0.5;
    const rests = this.rests?.list ?? null;
    const out: { stem: number; out: number; inn: number }[] = [];
    d.stemNames.forEach((name, k) => {
      if (this.modeFor(name, this.idx) === "mute") return;
      const carry = (cur.tails[name] ?? 0) * beatSec;
      if (name === "vocals") {
        const t = voiceTailOf(rests, fromSong, VOICE_TAIL);
        out.push({ stem: k, out: Math.max(t.out, carry), inn: voiceEntry(rests, toSong, VOICE_TAIL.inn) });
      } else if (carry > 0) out.push({ stem: k, out: carry, inn: 0.05 });
    });
    return out;
  }
  // and a short reverb on it, so that what is cut off dies in a room instead of stopping
  private vocalThrow(d: Deck): void {
    const vi = d.stemNames.indexOf("vocals");
    const r = vi >= 0 ? d.stemFxRack(vi) : null;
    if (!r || (this.stemMode.vocals ?? "auto") === "mute") return;
    r.warm();
    r.setWet("wash", 0.55);
    this.washed.add(vi);
    window.setTimeout(() => {
      if (!this.directing) return;
      const sc = this.idx >= 0 ? this.scenes()[this.idx] : undefined;
      r.setWet("wash", sc && sc.on && sc.washStem === "vocals" ? sc.wash : 0);
    }, 900);
  }

  private effects(d: Deck, scenes: Scene[], pos: number): void {
    this.applyRun(d);
    const sc = this.idx >= 0 ? scenes[this.idx] : null;
    const want = new Map<number, number>();
    if (sc && sc.on) {
      if (sc.sweep) {
        const k = d.stemNames.indexOf(sc.sweep.stem);
        if (k >= 0) want.set(k, sweepAt(sc, pos));
      }
      if (sc.hold) {
        const k = d.stemNames.indexOf(sc.hold.stem);
        if (k >= 0) want.set(k, sc.hold.x);
      }
    }
    const nowMs = performance.now();
    // the shapes inside the scene: a stem that rises, falls or breathes, once the entry transition is over
    if (sc && sc.on && this.idx >= 0 && nowMs - this.lastShape > 100) {
      this.lastShape = nowMs;
      const settled = pos - sc.start > 2 * (d.bpm > 0 ? 60 / d.bpm : 0.5);
      if (settled && this.rampsFor !== this.idx + 1) { // not while the next scene's transition is under way
        const p = sceneProgress(pos, sc.start, sc.end);
        const beat = jamModules(this.engine).beat;
        const kit = !!(sc.kit && beat.active && beat.deck() === d);
        d.stemNames.forEach((name, k) => {
          const shape = sc.shapes[name] ?? "flat";
          if (kit && name === "drums") return;
          if (this.modeFor(name, this.idx) !== "auto") return; // under the DJ's hand
          const planned = (sc.levels[name] ?? 1) * (this.before[k] ?? 1) * this.trimOf(this.idx) * shapeFactor(shape, p, sc.bars, sc.cycles[name] ?? DEFAULT_CYCLE);
          const target = this.forced(name, k, planned) ?? planned; // a stem the DJ solos or mutes elsewhere keeps its place
          if (shape === "flat" && Math.abs(d.stemSettledVol(k) - target) < 0.02) return; // a flat cell is left alone unless it was edited
          d.rampStemVol(k, target, 0.12, true);
        });
      }
    }
    // the filters move by steps (0.9 a second going to an effect, 4 coming back): a sweep that ends or a scene that changes never snaps the timbre
    const dt = this.lastFx > 0 ? Math.min(0.1, (nowMs - this.lastFx) / 1000) : 0;
    this.lastFx = nowMs;
    want.forEach((x, k) => {
      if (!this.filtered.has(k)) this.filtered.set(k, d.stemFilterX[k] ?? 0);
      const cur = this.filtNow.get(k) ?? this.filtered.get(k) ?? 0;
      const next = filterStep(cur, x, dt, true);
      this.filtNow.set(k, next);
      d.setStemFilter(k, next);
    });
    for (const [k, before] of [...this.filtered.entries()]) {
      if (want.has(k)) continue;
      const next = filterStep(this.filtNow.get(k) ?? before, before, dt, false);
      d.setStemFilter(k, next);
      if (Math.abs(next - before) < 1e-6) { this.filtered.delete(k); this.filtNow.delete(k); } else this.filtNow.set(k, next);
    }
    const nextScene = this.idx >= 0 ? scenes[this.idx + 1] : undefined;
    const left = sc ? sc.end - pos : Infinity;
    if (this.idx >= 0 && this.gapIdx !== this.idx && nextScene !== undefined && nextScene.on && nextScene.gapBefore && left > 0 && left <= gapSeconds(d.bpm) && (!this.opts.transitions || this.resolveTrans(this.idx + 1).spec.style === "cut")) {
      this.gapIdx = this.idx;
      // the gap ducks the drums and the bass only: the voice and the harmony stay, so it reads as a held breath and not as a cut
      d.stemNames.forEach((name, k) => { if ((name === "drums" || name === "bass") && this.modeFor(name, this.idx) === "auto") d.rampStemVol(k, 0.12 * d.stemSettledVol(k), 0.08, true); }); // ducked to -18 dB, not off: a dead hole is heard as the music stopping
    }
  }

  // the sounds added on top of the song: the style's jam, one scene letter per role, and only the parts the scene calls for
  private addSounds(sc: Scene | null): void {
    const st = styleOf(this.recipe);
    const jam = st.jam !== null ? JAMS.find((j) => j.id === st.jam) : undefined;
    if (!sc || !jam || this.opts.added === "none") {
      this.restoreSounds();
      return;
    }
    const m = jamModules(this.engine);
    if (!this.modsBefore) this.seqBefore = m.beat.seq;
    if (!this.modsBefore) this.modsBefore = { beat: m.beat.captureScene(), bass: m.bass.captureScene(), synth: m.synth.captureScene(), vox: m.vox.captureScene() };
    const key = [jam.id, sc.layer, sc.add.beat, sc.add.bass, sc.add.synth, sc.add.harmony, sc.kit !== null].join("|");
    if (key === this.soundKey) return;
    this.soundKey = key;
    configureScene(m, jam, sc.layer);
    m.beat.set("seq", sc.add.beat || sc.kit !== null);
    // the break and build letters of a jam have no bass and a pad: when the scene asks for them, take the groove letter's
    if (!sc.add.bass) m.bass.set("line", "off");
    else if (m.bass.line === "off") m.bass.set("line", jam.scenes.B.bass);
    if (!sc.add.synth) m.synth.set("mode", "off");
    else if (m.synth.mode === "off") m.synth.set("mode", jam.scenes.B.synth);
    m.vox.set("harmony", sc.add.harmony);
  }

  // Micro-stems: the song's own hits as the kit with the groove rewritten for the role (a build gets busy, a break goes bare) where the scene has a beat, and the song's texture looping under breaks, intros and outros
  private microScene(cur: Scene | null, i: number): void {
    const mic = microStems(this.engine);
    if (this.opts.micro === "off" || !cur || mic.status !== "ready") { this.microStop(); return; }
    const beat = jamModules(this.engine).beat;
    if (beat.active && (cur.add.beat || cur.kit) && mic.kitReady()) { mic.useKit(moodFor(cur.role), i + 1); this.microUsed = true; }
    const bed = this.opts.micro === "both" && (cur.role === "break" || cur.role === "intro" || cur.role === "outro");
    if (bed && !mic.isLooping("other", "remix")) { if (mic.startLoop("other", 0, "remix", 0.45)) this.microUsed = true; }
    else if (!bed) mic.stopLoop("other", "remix");
  }

  private microStop(): void {
    if (!this.microUsed) return;
    this.microUsed = false;
    const mic = microStems(this.engine);
    mic.stopAll("remix");
    mic.giveBackBeat();
  }

  private restoreSounds(): void {
    if (!this.modsBefore) return;
    const m = jamModules(this.engine);
    m.beat.applyScene(this.modsBefore.beat);
    m.bass.applyScene(this.modsBefore.bass);
    m.synth.applyScene(this.modsBefore.synth);
    m.vox.applyScene(this.modsBefore.vox);
    m.beat.set("seq", this.seqBefore);
    this.modsBefore = null;
    this.soundKey = "";
  }

  // the modules the current scene would use for its added sounds but that are closed in the picker (a closed module makes no sound)
  closedAdds(): string[] {
    const sc = this.idx >= 0 ? this.scenes()[this.idx] : undefined;
    if (!sc || !sc.on || this.opts.added === "none" || styleOf(this.recipe).jam === null) return [];
    const m = jamModules(this.engine);
    const out: string[] = [];
    if ((sc.add.beat || sc.kit !== null) && !m.beat.active) out.push("Beat Lab");
    if (sc.add.bass && !m.bass.active) out.push("Basse");
    if (sc.add.synth && !m.synth.active) out.push("Synthé");
    if (sc.add.harmony && !m.vox.active) out.push("Voix");
    return out;
  }

  private releaseFilters(d: Deck | null): void {
    this.filtered.forEach((before, k) => d?.setStemFilter(k, before));
    this.filtered.clear();
  }

  // where the voice rests (the places a cut between two words is clean), from the vocals stem
  private restsFor(d: Deck): Rest[] | null {
    const hash = d.stemHash || d.name;
    const key = `${hash}|${d.stemNames.join()}`;
    const prep = prepOf(hash);
    if (prep && this.rests?.key === key + "|prep") return this.rests.list;
    if (prep) { this.rests = { key: key + "|prep", list: prep.rests }; return prep.rests; } // read at preparation
    void ensurePrep(d); // asked for, and read next time
    if (this.rests?.key === key) return this.rests.list;
    const vi = d.stemNames.indexOf("vocals");
    const b = vi >= 0 ? d.getStemBuffer(vi) : null;
    const list = b ? restsOf(b.getChannelData(0), b.sampleRate) : null;
    this.rests = { key, list };
    return list;
  }
  voiceRests(): Rest[] | null { return this.rests?.list ?? null; }
  // the deep reading of the stems, once it has been made (Préparation, or the first time the song played)
  prep() { const d = this.pinned ?? this.deck(); return prepOf(d.stemHash || d.name); }

  // how scene i is entered: the style set on it, or the one the analysis picks from the two scenes and the voice at the boundary
  resolveTrans(i: number, from = i - 1): { spec: TransSpec; auto: boolean; why: string } {
    const scenes = this.scenes();
    const sc = scenes[i];
    if (!sc) return { spec: { style: "cut", beats: 0.5 }, auto: false, why: "" };
    if (sc.trans.style !== "auto") return { spec: { style: sc.trans.style, beats: clampBeats(sc.trans.style, sc.trans.beats) }, auto: false, why: "choisi" };
    const prev = from >= 0 ? scenes[from] : null;
    const rests = this.rests?.list ?? null;
    let voiceAtEnd = (prev?.levels.vocals ?? 0) > 0.2, restNearby = false;
    if (prev && rests) { const r = restAt(rests, prev.end); voiceAtEnd = !r.inRest && (prev.levels.vocals ?? 0) > 0.2; restNearby = r.inRest || r.until <= 0.125; }
    const spec = suggest(prev ? prev.role : null, sc.role, { voiceAtEnd, restNearby });
    return { spec: { style: spec.style, beats: clampBeats(spec.style, spec.beats) }, auto: true, why: voiceAtEnd ? (restNearby ? "voix qui se tait" : "voix qui chante") : "sans voix" };
  }

  private transition(d: Deck, from: Scene | null, to: Scene, toIdx = this.scenes().indexOf(to), fromIdx = toIdx - 1): Transition {
    const base = transitionFor(from ? from.role : null, to.role, d.bpm, to.gapBefore);
    if (!this.opts.transitions || toIdx < 0) return base;
    const t = this.resolveTrans(toIdx, fromIdx).spec;
    const beatSec = d.bpm > 0 ? 60 / d.bpm : 0.5;
    if (t.style === "fade") { const fade = Math.max(0.5, Math.min(3, t.beats * beatSec)); return { kind: "long", fade, lead: fade / 2 }; }
    if (t.style === "cut") return { kind: to.gapBefore ? "gapdrop" : "cut", fade: 0.06, lead: 0 };
    return base.kind === "gapdrop" ? { ...base, kind: "cut" } : base; // the held breath before a drop belongs to the cut: the other styles play their own effect
  }

  // the stems of scene i go to their new levels: equal-power, staggered (drums first when rising, voice first when falling), nothing under half a dB is written
  private rampStems(d: Deck, i: number, tr: Transition, extraDelay = 0): void {
    const raw = i >= 0 ? this.scenes()[i] : undefined;
    const cur = raw && raw.on ? raw : null;
    const beat = jamModules(this.engine).beat;
    const wantKit = !!(cur && cur.kit && beat.active && beat.deck() === d);
    d.stemNames.forEach((name, k) => {
      if (wantKit && name === "drums") return;
      if (this.modeFor(name, i) === "hold") return; // held: the plan does not touch it
      const planned = (cur ? (cur.levels[name] ?? 1) : 1) * (this.before[k] ?? 1) * this.trimOf(i);
      const to = this.forced(name, k, planned, i) ?? planned;
      const from = d.stemSettledVol(k);
      if (!worthMoving(from, to)) return;
      const tm = stemTiming(tr.kind, name, to > from, tr.fade);
      const go = () => { if (this.directing) d.rampStemVol(k, to, tm.ramp, true); };
      if (tm.delay + extraDelay > 0.002) setTimeout(go, (tm.delay + extraDelay) * 1000); else go();
    });
  }

  private enter(d: Deck, i: number, ramps = true): void {
    for (const n of Object.keys(this.until)) if (this.until[n] < i) { delete this.stemMode[n]; delete this.until[n]; delete this.held[n]; } // the scene-long modes are over
    const raw = i >= 0 ? this.scenes()[i] : undefined;
    const cur = raw && raw.on ? raw : null;
    const beat = jamModules(this.engine).beat;
    const ch = lyricChoir(this.engine);
    this.addSounds(cur); // before the kit: the jam sets its own kit, and a scene that asks for one must have the last word
    const kitId = cur && cur.kit && beat.active && beat.deck() === d ? cur.kit : null;
    const mic = microStems(this.engine);
    const own = this.opts.micro !== "off" && mic.status === "ready" && mic.kitReady(); // the song's own hits, when the option is on
    if (kitId) {
      if (!this.swappedByMe) this.kitBefore = beat.kitSound;
      if (own) mic.useKit();
      else if (beat.kitSound !== kitId) beat.setKitSound(kitId);
      if (!beat.swapped) beat.toggleSwap();
      this.swappedByMe = true;
    } else if (this.swappedByMe) {
      if (beat.swapped) beat.toggleSwap();
      beat.setKitSound(this.kitBefore);
      this.swappedByMe = false;
    }
    this.microScene(cur, i);
    if (ramps) {
      const prev = this.idxBefore >= 0 ? this.scenes()[this.idxBefore] ?? null : null;
      this.rampStems(d, i, this.fast || !cur ? { kind: "cut", fade: 0.04, lead: 0 } : this.transition(d, prev, cur, i, this.idxBefore));
    }
    const want = cur && cur.washStem !== null ? d.stemNames.indexOf(cur.washStem) : -1;
    this.washed.forEach((k) => {
      if (k !== want) {
        d.stemFxRack(k)?.setWet("wash", 0);
        this.washed.delete(k);
      }
    });
    if (want >= 0) {
      const r = d.stemFxRack(want);
      if (r) {
        r.warm();
        r.setWet("wash", cur ? cur.wash : 0);
        this.washed.add(want);
      }
    }
    if (cur && cur.choir && ch.active) {
      if (!ch.on) {
        ch.setOn(true);
        this.choirByMe = true;
      }
    } else if (this.choirByMe) {
      if (ch.on) ch.setOn(false);
      this.choirByMe = false;
    }
    jamChanged();
  }

  info(): string {
    const d = this.pinned ?? this.deck();
    if (!d.stemReady) return "Prépare les stems du morceau pour écrire un remix.";
    if (!d.stemMap) return "L'analyse du morceau n'est pas encore prête.";
    const sc = this.scenes();
    if (sc.length === 0) return "Pas assez de matière dans ce morceau pour écrire un plan.";
    if (this.recording) {
      const t = this.recordingSec();
      return `Enregistrement du remix : ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")} · il s'arrête à la fin du morceau`;
    }
    if (this.recNote) return this.recNote;
    if (this.directing) {
      const cur = this.idx >= 0 ? sc[this.idx] : undefined;
      let t = cur ? `Scène ${this.idx + 1}/${sc.length} · ${cur.label}${cur.on ? "" : " (désactivée)"}` : `Remix lancé · ${sc.length} scènes`;
      const beat = jamModules(this.engine).beat;
      if (cur && cur.on && cur.kit && !beat.active) t += " · Beat Lab fermé : la batterie d'origine reste";
      const closed = this.closedAdds().filter((n) => n !== "Beat Lab" || !(cur && cur.kit));
      if (closed.length > 0) t += ` · ouvre ${closed.join(", ")} pour entendre les sons ajoutés`;
      if (cur && cur.on && cur.choir && !lyricChoir(this.engine).active) t += " · Acoustique fermé : pas de chœur";
      return t;
    }
    return `${sc.length} scènes · ${RECIPES.find((r) => r.id === this.recipe)?.hint ?? ""}`;
  }
}

export const remix = perEngine((engine) => new Remix(engine), "djsynth.remix.v1");
