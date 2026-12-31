import { moduleOpen, onModuleGate } from "./moduleGate";
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { nextGrid } from "./stemJam";
import type { PadSample } from "@/lib/stemSamples";
import { spectrumOfBuffer, type PadSpectrumData } from "@/lib/padSpectrum";
import { pageCount, poolPage } from "@/lib/padPages";
import { PadFx, type PadFxId } from "./padFx";
import { normGain } from "./padLoudness";
import { fadeOut, type ReleaseSec } from "./padRelease";
import { getTrim, loopSteps, setTrim, trimKey, trimmed, type Repeats, type Trim } from "./padTrim";
import { perEngine, tickEvery } from "./perEngine";
import { PadNameBook } from "@/lib/padNames";
import { soundBank, type SoundBankRuntime } from "./soundBankRuntime";
import { cellPad, keepKey, nextUnkept } from "../soundBank";
import { playProgress } from "../wavePeaks";

// a sample played backwards (cached per stem buffer)
const reversed = new WeakMap<AudioBuffer, AudioBuffer>();
function reverseOf(ctx: BaseAudioContext, b: AudioBuffer): AudioBuffer {
  let r = reversed.get(b);
  if (!r) {
    r = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
    for (let c = 0; c < b.numberOfChannels; c++) r.getChannelData(c).set(b.getChannelData(c).slice().reverse());
    reversed.set(b, r);
  }
  return r;
}

export const PAD_COLS = 5;
export const LIVE_COLS = 3; // pads kept for LIVE samples after the found ones: the 5 found pads are nearly always full
export const LIVE_BARS = [1, 2, 4, 8] as const;

// samples taken LIVE from a stem onto an empty pad, kept per song (stems hash) and per stem: slot -> sample
type LiveSlots = Record<string, (PadSample | null)[]>;
const LIVE_KEY = "djsynth.livePads.v1";
function loadLive(): Record<string, LiveSlots> {
  try {
    const v = JSON.parse(localStorage.getItem(LIVE_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
const AUTOKEEP_KEY = "djsynth.autokeep.v1";
const KEPT_KEY = "djsynth.autokept.v1";

// Auto-keep preference, defaults to off when storage is unavailable.
function readAutoKeep(): boolean {
  try {
    return localStorage.getItem(AUTOKEEP_KEY) === "1";
  } catch {
    return false;
  }
}

// Identities of the detected samples already copied into the library.
function readKept(): Set<string> {
  try {
    const raw = localStorage.getItem(KEPT_KEY);
    if (!raw) return new Set<string>();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<string>();
    const kept = new Set<string>();
    for (const entry of parsed) {
      if (typeof entry === "string") kept.add(entry);
    }
    return kept;
  } catch {
    return new Set<string>();
  }
}

// Only the most recent keys are persisted so storage cannot grow forever.
function writeKept(kept: Set<string>): void {
  try {
    const keys = Array.from(kept).slice(-3000);
    localStorage.setItem(KEPT_KEY, JSON.stringify(keys));
  } catch {
    // storage full or unavailable: the in-memory set stays authoritative
  }
}

function saveLive(all: Record<string, LiveSlots>): void {
  try {
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete all[k]; // the last 60 songs are enough
    localStorage.setItem(LIVE_KEY, JSON.stringify(all));
  } catch {
    // private window or full storage: the live pads still play for this visit
  }
}

export class StemSamplePad {
  private names = new PadNameBook(typeof localStorage !== "undefined" ? localStorage : null);
  side: "A" | "B" = "A";
  quant = 4; // a 1-bar loop starts on a bar line, in phase with the song
  hold = false;
  level = 0.9;
  samples: Record<string, PadSample[]> | null = null;
  status: "idle" | "loading" | "ready" | "error" = "idle";
  deep = false; // the samples come from the in-depth analysis (Préparation > Stems Pad)
  private pages: Record<string, number> = {}; // the page of each stem's pool shown on its 5 pads
  private key = "";
  private voices = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; norm: number; base: number; at: number; len: number; reverse: boolean }>();
  normalize = true; // every pad at the same loudness, whatever its stem (lib/audio/padLoudness.ts)
  release: ReleaseSec = 0; // RELEASE: a stopped loop or an ended shot keeps sounding and fades out (lib/audio/padRelease.ts)
  liveBars: (typeof LIVE_BARS)[number] = 1; // how many bars a LIVE capture takes
  repeats: Record<string, Repeats> = {}; // per stem: how many times its loops play before stopping (0 = endless)
  private liveAll: Record<string, LiveSlots> = typeof window === "undefined" ? {} : loadLive();
  autoKeep = readAutoKeep(); // detected samples go to the library by themselves
  private kept = readKept();
  private skipped = new Set<string>();
  private keeping = false;
  // Sound bank runtime for sample-backed pads; assigned in the constructor.
  sounds: SoundBankRuntime;

  // per row (stem): its effects chain, where it plays, and its playback modifiers
  private fx = new Map<string, PadFx>();
  private routed = new Map<string, AudioNode>();
  mods: Record<string, { reverse: boolean; half: boolean }> = {};
  fxOf(stem: string): PadFx {
    let f = this.fx.get(stem);
    if (!f) {
      const d = () => this.deck();
      f = new PadFx(this.engine.ctx, () => (d().bpm > 0 ? d().bpm * d().playRate : 0));
      this.fx.set(stem, f);
    }
    return f;
  }
  rowLevels: Record<string, number> = {};
  private scopes = new Map<string, AnalyserNode>();

  rowLevelOf(stem: string): number {
    return this.rowLevels[stem] ?? 1;
  }

  setRowLevel(stem: string, v: number): void {
    this.rowLevels[stem] = Math.max(0, Math.min(1.5, v));
    this.applyGains();
  }

  knobValue(stem: string, id: PadFxId): number {
    const f = this.fx.get(stem);
    return f && f.on[id] ? f.amount[id] : 0;
  }

  setKnob(stem: string, id: PadFxId, v: number): void {
    if (v <= 0.01 && !this.fx.has(stem)) return;
    const f = this.fxOf(stem);
    f.setAmount(id, v);
    f.setFx(id, v > 0.01);
  }

  djOf(stem: string): number {
    const f = this.fx.get(stem);
    if (!f) return 0;
    return f.on.filter ? -f.amount.filter : f.on.highpass ? f.amount.highpass : 0;
  }

  setDj(stem: string, v: number): void {
    if (Math.abs(v) <= 0.02) {
      const f = this.fx.get(stem);
      if (f) {
        f.setFx("filter", false);
        f.setFx("highpass", false);
      }
      return;
    }
    const f = this.fxOf(stem);
    if (v < 0) {
      f.setAmount("filter", -v);
      f.setFx("filter", true);
      f.setFx("highpass", false);
    } else {
      f.setAmount("highpass", v);
      f.setFx("highpass", true);
      f.setFx("filter", false);
    }
  }

  scopeOf(stem: string): AnalyserNode | null {
    const f = this.fx.get(stem);
    if (!f) return null;
    const known = this.scopes.get(stem);
    if (known) return known;
    const analyser = this.engine.ctx.createAnalyser();
    analyser.fftSize = 1024;
    f.output.connect(analyser);
    this.scopes.set(stem, analyser);
    return analyser;
  }

  progressOf(stem: string, col: number): number | null {
    const v = this.voices.get(`${stem}:${col}`);
    if (!v) return null;
    // ponytail: un changement de tempo en cours de lecture decale un peu la tete
    const p = playProgress(this.engine.ctx.currentTime, v.at, v.src.playbackRate.value, v.len, v.src.loop);
    return p === null ? null : v.reverse ? 1 - p : p;
  }

  stemBufferOf(stem: string): AudioBuffer | null {
    const d = this.deck();
    return d.getStemBuffer(d.stemNames.indexOf(stem));
  }

  sampleOf(stem: string, pad: PadSample): { buffer: AudioBuffer; start: number; end: number } | null {
    const buffer = pad.sound ? this.sounds.buffer(pad.sound) : this.stemBufferOf(stem);
    if (!buffer) return null;
    return { buffer, start: pad.start, end: pad.end };
  }

  modsOf(stem: string): { reverse: boolean; half: boolean } { return (this.mods[stem] ??= { reverse: false, half: false }); }
  setMod(stem: string, m: "reverse" | "half", on: boolean) { this.modsOf(stem)[m] = on; }
  setFx(stem: string, id: PadFxId, on: boolean) { this.fxOf(stem).setFx(id, on); }
  setFxAmount(stem: string, id: PadFxId, a: number) { this.fxOf(stem).setAmount(id, a); }
  resetFx(stem: string) { this.fxOf(stem).reset(); this.mods[stem] = { reverse: false, half: false }; }
  // the row's chain input, its output (re)plugged where the row plays (the stem's chain, or the master without stems)
  private rowIn(stem: string, out: AudioNode): AudioNode {
    const f = this.fxOf(stem);
    if (this.routed.get(stem) !== out) {
      try { f.output.disconnect(); } catch { /* not connected yet */ }
      f.output.connect(out);
      const analyser = this.scopes.get(stem);
      if (analyser) f.output.connect(analyser);
      this.routed.set(stem, out);
    }
    return f.input;
  }

  constructor(private engine: DJEngine) {
    this.sounds = soundBank(engine);
    tickEvery(engine, 30, () => { for (const f of this.fx.values()) f.tick(); }); // gate pattern and tempo-synced delays
    tickEvery(engine, 500, () => this.watch());
    onModuleGate("samplepad", (open) => { if (!open) this.stopAll(); }, engine.lifeSignal);
  }

  deck(): Deck {
    return this.side === "A" ? this.engine.deckA : this.engine.deckB;
  }

  private preloadSounds(): void {
    const slots = this.liveOf();
    if (!slots) return;
    for (const stem of Object.keys(slots)) {
      const row = slots[stem];
      if (!row) continue;
      for (const pad of row) {
        if (pad && pad.sound) {
          void this.sounds.load(pad.sound);
        }
      }
    }
  }

  private async watch(): Promise<void> {
    const d = this.deck();
    for (const [k, v] of this.voices) { // loops follow a tempo change (half speed kept)
      const half = this.modsOf(k.slice(0, k.lastIndexOf(":"))).half;
      v.src.playbackRate.setTargetAtTime(d.playRate * v.base * (half ? 0.5 : 1), d.ctx.currentTime, 0.05);
    }
    this.preloadSounds();
    this.keepDetected();
    if (!d.stemHash || d.bpm <= 0) {
      this.samples = null;
      this.status = "idle";
      this.key = "";
      return;
    }

    const newKey = `${d.stemHash}|${d.stemModel}|${d.stemOptsQS()}|${d.bpm.toFixed(1)}|${d.beatGridOffset.toFixed(2)}`;
    if (newKey === this.key) return;

    this.stopAll();
    this.key = newKey;
    this.status = "loading";

    try {
      const response = await fetch(`/api/stems/samples?hash=${d.stemHash}&model=${d.stemModel}${d.stemOptsQS()}&bpm=${d.bpm.toFixed(1)}&offset=${d.beatGridOffset.toFixed(2)}`);
      const data = await response.json();
      if (this.key === newKey) {
        this.samples = data.samples?.stems || null;
        this.deep = !!data.deep;
        this.pages = {};
        this.status = this.samples ? "ready" : "error";
      }
    } catch {
      if (this.key === newKey) {
        this.status = "error";
      }
    }
  }

  // one row per stem: its found samples on the first pads, the LIVE ones on the pads left empty. A stem with no found
  // sample still gets its row once its stems are loaded, so it can be sampled live.
  // the names the DJ gave, kept per song: a stem's row and each sample (a sample keeps its name when REFRESH moves it to another pad)
  stemLabel(stem: string, fallback: string): string { return this.names.stemName(this.deck().stemHash, stem, fallback); }
  padLabel(stem: string, pad: PadSample): string {
    if (pad.sound) return this.sounds.meta(pad.sound)?.name ?? pad.label;
    return this.names.sampleName(this.deck().stemHash, stem, pad.start, pad.label);
  }
  renameStem(stem: string, name: string): void { this.names.renameStem(this.deck().stemHash, stem, name); }
  renamePad(stem: string, pad: PadSample, name: string): void {
    if (pad.sound) {
      void this.sounds.rename(pad.sound, name);
      return;
    }
    this.names.renameSample(this.deck().stemHash, stem, pad.start, name);
  }

  rows(): { stem: string; index: number; pads: (PadSample | undefined)[] }[] {
    const d = this.deck();
    const live = this.liveOf();
    return d.stemNames
      .map((stem, index) => {
        const found = poolPage(this.samples?.[stem] ?? [], this.pages[stem] ?? 0, PAD_COLS);
        const pads = Array.from({ length: PAD_COLS + LIVE_COLS }, (_, col) => cellPad(found[col], live?.[stem]?.[col]));
        return { stem, index, pads, loaded: !!d.getStemBuffer(index) };
      })
      .filter(({ pads, loaded }) => loaded || pads.some(Boolean))
      .map(({ stem, index, pads }) => ({ stem, index, pads }));
  }

  // ---- LIVE: the last bars of a stem, cut on the grid at the playhead, onto an empty pad ----
  private liveOf(): LiveSlots | null {
    const h = this.deck().stemHash;
    return h ? (this.liveAll[h] ??= {}) : null;
  }
  isLive(stem: string, col: number): boolean {
    const found = poolPage(this.samples?.[stem] ?? [], this.pages[stem] ?? 0, PAD_COLS);
    const own = this.liveOf()?.[stem]?.[col];
    return !!own && cellPad(found[col], own) === own;
  }
  // why a LIVE capture cannot be made right now (null when it can)
  liveBlocked(stem: string): string | null {
    const d = this.deck();
    const i = d.stemNames.indexOf(stem);
    if (i < 0 || !d.getStemBuffer(i)) return "Les stems de ce morceau ne sont pas chargés";
    if (!(d.bpm > 0)) return "Tempo inconnu : analyse le morceau pour caler les mesures";
    return null;
  }
  // the last `liveBars` whole bars before the playhead (or from the start of the song when it has barely started)
  captureLive(stem: string, col: number): string | null {
    const why = this.liveBlocked(stem);
    if (why) return why;
    const d = this.deck();
    const bar = (4 * 60) / d.bpm;
    const off = d.beatGridOffset;
    const pos = d.position();
    const len = this.liveBars * bar;
    let end = off + Math.floor((pos - off) / bar) * bar;
    if (end - len < Math.max(0, off - 1e-3)) end = Math.max(off, 0) + len; // too early in the song: its first bars
    const start = end - len;
    if (end > d.duration) return "Trop près de la fin du morceau";
    const slots = this.liveOf();
    if (!slots) return "Morceau sans stems";
    const row = (slots[stem] ??= []);
    while (row.length < PAD_COLS + LIVE_COLS) row.push(null);
    row[col] = { start, end, kind: "loop", bars: this.liveBars, score: 1, label: `Live ${this.liveBars} mes.` };
    saveLive(this.liveAll);
    return null;
  }
  clearLive(stem: string, col: number): void {
    const row = this.liveOf()?.[stem];
    if (!row) return;
    this.stop(`${stem}:${col}`, this.engine.ctx.currentTime + 0.01, true);
    row[col] = null;
    saveLive(this.liveAll);
  }

  // REFRESH: the next 5 samples of the pool on a stem's pads (every stem when none is given); what plays keeps playing
  refresh(stem?: string): void {
    for (const r of this.rows()) {
      if (stem && r.stem !== stem) continue;
      this.pages[r.stem] = (this.pages[r.stem] ?? 0) + 1;
    }
  }
  // how many different pages a stem's pool gives (1 = REFRESH brings nothing new)
  pagesOf(stem: string): number { return pageCount(this.samples?.[stem] ?? []); }
  pageOf(stem: string): number { const n = this.pagesOf(stem); return n ? ((this.pages[stem] ?? 0) % n) + 1 : 0; }

  // ---- TRIM (start later, end sooner) per pad, and REPEATS per stem ----
  private trimKeyOf(stem: string, s: PadSample): string | null {
    const h = this.deck().stemHash;
    if (s.sound) return null;
    return h ? trimKey(h, `pad:${stem}`, s.start) : null;
  }
  trimOf(stem: string, col: number): Trim {
    const s = this.rows().find((r) => r.stem === stem)?.pads[col];
    return s ? getTrim(this.trimKeyOf(stem, s)) : [0, 1];
  }
  // a loop is trimmed in whole 16ths (it stays in time), a shot in 1 % steps
  trimSteps(stem: string, col: number): number {
    const s = this.rows().find((r) => r.stem === stem)?.pads[col];
    return s?.kind === "loop" ? loopSteps(s.bars ?? 1) : 100;
  }
  setTrimOf(stem: string, col: number, t: Trim): void {
    const s = this.rows().find((r) => r.stem === stem)?.pads[col];
    if (s) setTrim(this.trimKeyOf(stem, s), t); // takes effect the next time the pad starts
  }
  repeatsOf(stem: string): Repeats { return this.repeats[stem] ?? 0; }
  setRepeats(stem: string, n: Repeats): void { this.repeats[stem] = n; }

  // the spectrum of a sample (found or live) on its stem, drawn behind its pad (computed once per song)
  spectrumOf(stem: string, s: PadSample): PadSpectrumData | null {
    if (s.sound) return null;
    const d = this.deck();
    const buf = d.getStemBuffer(d.stemNames.indexOf(stem));
    return buf ? spectrumOfBuffer(buf, s.start, Math.min(s.end - s.start, 4)) : null;
  }

  isOn(stem: string, col: number): boolean {
    return this.voices.has(`${stem}:${col}`);
  }

  press(stem: string, col: number, on: boolean): void {
    const d = this.deck();
    const row = this.rows().find(r => r.stem === stem);
    if (!row) return;

    const s = row.pads[col];
    const buf = s?.sound ? this.sounds.buffer(s.sound) : d.getStemBuffer(row.index);
    if (!s || !buf) return;

    const key = `${stem}:${col}`;
    const out = this.rowIn(stem, (d.stemsActive ? d.stemInput(row.index) : null) ?? this.engine.masterIn);
    // the next grid line of `beats` beats, or right now when the deck is stopped or the grid is off
    const when = (beats: number) => (beats > 0 && d.playing && d.bpm > 0 ? nextGrid(d, beats).at : this.engine.ctx.currentTime + 0.01);

    if (s.kind === "loop") {
      if (!this.hold) {
        if (on) {
          if (this.voices.has(key)) {
            this.stop(key, when(this.quant));
          } else {
            this.start(key, s, buf, when(this.quant), out);
          }
        }
      } else {
        if (on) {
          this.start(key, s, buf, when(this.quant), out);
        } else {
          this.stop(key, when(this.quant));
        }
      }
    } else {
      if (on) {
        this.stop(key, this.engine.ctx.currentTime + 0.01);
        this.start(key, s, buf, when(0.25), out);
      }
    }
  }

  private start(key: string, s: PadSample, buf: AudioBuffer, at: number, out: AudioNode): void {
    const src = this.engine.ctx.createBufferSource();
    const mod = this.modsOf(key.slice(0, key.lastIndexOf(":")));
    const dur = buf.duration;
    const stem = key.slice(0, key.lastIndexOf(":"));
    const [s0, s1] = trimmed(s.start, s.end, getTrim(this.trimKeyOf(stem, s))); // the part of the slice kept by the TRIM
    // backwards: the same slice read from the reversed buffer; half speed: twice as long, an octave down
    const a = mod.reverse ? dur - s1 : s0, b = mod.reverse ? dur - s0 : s1;
    src.buffer = mod.reverse ? reverseOf(this.engine.ctx, buf) : buf;
    src.loop = s.kind === "loop";
    src.loopStart = a;
    src.loopEnd = b;
    const base = s.sound ? this.sounds.rateFor(s.sound, this.deck().bpm) : 1;
    src.playbackRate.value = this.deck().playRate * base * (mod.half ? 0.5 : 1);

    const norm = normGain(buf, s.start, s.end - s.start); // measured on the slice as it is in the stem
    const gain = this.engine.ctx.createGain();
    const lvl = this.level * this.rowLevelOf(stem) * (this.normalize ? norm : 1);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(lvl, at + 0.005);

    src.connect(gain);
    gain.connect(out);

    // a duration in the sample's own time, whatever the speed; a shot plays on past its end for the release, fading
    src.start(at, a, s.kind === "loop" ? undefined : b - a + this.release);
    if (s.kind === "shot" && this.release > 0) {
      const end = at + (b - a) / Math.max(0.01, src.playbackRate.value);
      gain.gain.setValueAtTime(lvl, end);
      gain.gain.setTargetAtTime(0, end, this.release / 4.6);
    }
    // REPEATS: a loop played N times stops by itself at the end of its last pass (with its release)
    const n = this.repeatsOf(stem);
    if (s.kind === "loop" && n > 0) {
      const end = at + (n * (b - a)) / Math.max(0.01, src.playbackRate.value);
      gain.gain.setValueAtTime(lvl, end);
      if (this.release > 0) gain.gain.setTargetAtTime(0, end, this.release / 4.6);
      else gain.gain.linearRampToValueAtTime(0, end + 0.012);
      src.stop(end + this.release + 0.03);
    }

    if (this.voices.has(key)) {
      this.stop(key, at);
    }

    this.voices.set(key, { src, gain, norm, base, at, len: b - a, reverse: mod.reverse });

    if (s.kind === "shot" || n > 0) {
      src.onended = () => {
        if (this.voices.get(key)?.src === src) {
          this.voices.delete(key);
        }
      };
    }
  }

  private stop(key: string, at: number, cut = false): void {
    const voice = this.voices.get(key);
    if (!voice) return;

    // released: the loop keeps sounding and fades out over the RELEASE (cut at once when it is off)
    voice.src.stop(fadeOut(voice.gain, at, cut ? 0 : this.release, 0.01));
    this.voices.delete(key);
  }

  async placeSound(stem: string, col: number, id: string): Promise<string | null> {
    const d = this.deck();
    if (!d.stemNames.includes(stem)) return "stem absent";
    const meta = this.sounds.meta(id);
    if (!meta) return "son inconnu";
    const buf = await this.sounds.load(id);
    if (!buf) return "son introuvable";
    const slots = this.liveOf();
    if (!slots) return "morceau sans stems";
    const row = slots[stem] ??= [];
    while (row.length < PAD_COLS + LIVE_COLS) row.push(null);
    row[col] = {
      start: 0,
      end: buf.duration,
      kind: meta.kind,
      bars: meta.bars,
      score: 1,
      label: meta.name,
      sound: id,
    };
    saveLive(this.liveAll);
    this.sounds.arm(null);
    return null;
  }

  // Turns the automatic library copy on or off; turning it on retries skipped samples.
  setAutoKeep(on: boolean): void {
    this.autoKeep = on;
    try {
      localStorage.setItem(AUTOKEEP_KEY, on ? "1" : "0");
    } catch {
      // preference stays in memory only
    }
    if (on) this.skipped.clear();
  }

  // Copies at most one detected sample per pass so playback stays smooth.
  private keepDetected(): void {
    if (!this.autoKeep || this.keeping || this.status !== "ready" || !moduleOpen("samplepad")) return;
    const d = this.deck();
    const hash = d.stemHash;
    if (!hash) return;
    const list: { key: string; stem: string; col: number; label: string }[] = [];
    for (const row of this.rows()) {
      if (!d.getStemBuffer(row.index)) continue;
      for (let col = 0; col < PAD_COLS; col += 1) {
        const pad = row.pads[col];
        if (!pad || pad.sound) continue;
        const key = keepKey(hash, row.stem, pad.start, pad.end);
        if (this.skipped.has(key)) continue;
        list.push({ key, stem: row.stem, col, label: `${this.padLabel(row.stem, pad)} · ${d.name}` });
      }
    }
    const next = nextUnkept(list, this.kept);
    if (!next) return;
    this.keeping = true;
    void this.saveFromPad(next.stem, next.col, next.label, ["auto"])
      .then((why) => {
        if (why === null) {
          this.kept.add(next.key);
          writeKept(this.kept);
        } else {
          this.skipped.add(next.key);
        }
      })
      .catch(() => {
        this.skipped.add(next.key);
      })
      .finally(() => {
        this.keeping = false;
      });
  }

  async saveFromPad(stem: string, col: number, name: string, tags: string[] = []): Promise<string | null> {
    const rows = this.rows();
    const row = rows.find((r) => r.stem === stem);
    if (!row) return "stem absent";
    const pad = row.pads[col];
    if (!pad) return "pad vide";
    if (pad.sound) return "un pad-son ne peut pas etre sauvegarde";
    const d = this.deck();
    const buf = d.getStemBuffer(row.index);
    if (!buf) return "stem absent";
    const trim = getTrim(this.trimKeyOf(stem, pad));
    const [s0, s1] = trimmed(pad.start, pad.end, trim);
    const channels: Float32Array[] = [];
    for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
      const data = buf.getChannelData(ch);
      const startSample = Math.floor(s0 * buf.sampleRate);
      const endSample = Math.ceil(s1 * buf.sampleRate);
      channels.push(new Float32Array(data.subarray(startSample, endSample)));
    }
    const meta = await this.sounds.save({
      name,
      kind: pad.kind,
      stem,
      bars: pad.bars,
      bpm: d.bpm,
      sampleRate: buf.sampleRate,
      channels,
      song: d.name.replace(/\.\w{2,4}$/, ""),
    });
    // Tags are applied on success only; the created sound may be returned as an id or as a meta object.
    if (meta && tags.length > 0) {
      const id = typeof meta === "string" ? meta : meta.id;
      this.sounds.setTags(id, tags);
    }
    return meta ? null : "enregistrement impossible";
  }

  stopAll(): void {
    const now = this.engine.ctx.currentTime;
    this.voices.forEach((_, key) => this.stop(key, now, true)); // TOUT ARRÊTER, another song: at once, no release
  }

  setLevel(v: number): void {
    this.level = v;
    this.applyGains();
  }
  setRelease(v: ReleaseSec): void {
    this.release = v;
  }
  setNormalize(on: boolean): void {
    this.normalize = on;
    this.applyGains();
  }
  private applyGains(): void {
    const now = this.engine.ctx.currentTime;
    this.voices.forEach(({ gain, norm }, key) => {
      const stem = key.slice(0, key.lastIndexOf(":"));
      gain.gain.setTargetAtTime(this.level * this.rowLevelOf(stem) * (this.normalize ? norm : 1), now, 0.02);
    });
  }
}

export const stemSamplePad = perEngine((engine) => new StemSamplePad(engine));
