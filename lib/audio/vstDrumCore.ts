// Pro Hardware Drum Machine VST Core (TR-808 / TR-909 / LinnDrum / DMX / DrumBrute inspired)
// 8 full synthesized WebAudio drum channels, 6 switchable kits, per-channel Tune/Decay/Tone/Drive/Pan/Reverb/Mute/Solo,
// 16/32-step matrix with Ghost/Normal/Accent velocity, Roll/Ratchet (1x-4x), Probability, Swing, Deck BPM Sync,
// Live "Replace Deck Drums" stem ducking, Oscilloscope/FFT, and offline stereo WAV loop export.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { buildReverbImpulse } from "../studioStrip";
import { encodeMonoStereoWav, type QuickStemName, type SyncSource } from "./vstCore";
import { addSong } from "../studioClient";
import { spb } from "./stemJam";

export type DrumKitId = "808" | "909" | "linn" | "dmx" | "house" | "industrial";
export type DrumPatternId = "house" | "techno" | "hiphop" | "electro" | "trap" | "jungle" | "afro" | "acid";
export type DrumChannelIdx = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface DrumChannelMeta {
  idx: DrumChannelIdx;
  name: string;
  short: string;
  color: string;
  defaultTone: number;
  defaultDecay: number;
}

export const DRUM_CHANNELS: readonly DrumChannelMeta[] = [
  { idx: 0, name: "Kick", short: "BD", color: "oklch(0.66 0.21 25)", defaultTone: 56, defaultDecay: 0.48 },
  { idx: 1, name: "Snare", short: "SD", color: "oklch(0.76 0.18 52)", defaultTone: 210, defaultDecay: 0.22 },
  { idx: 2, name: "Clap", short: "CP", color: "oklch(0.84 0.16 82)", defaultTone: 1450, defaultDecay: 0.26 },
  { idx: 3, name: "Rim / Cowbell", short: "RM", color: "oklch(0.86 0.15 110)", defaultTone: 560, defaultDecay: 0.12 },
  { idx: 4, name: "Closed Hat", short: "CH", color: "oklch(0.78 0.14 175)", defaultTone: 7800, defaultDecay: 0.065 },
  { idx: 5, name: "Open Hat", short: "OH", color: "oklch(0.76 0.15 215)", defaultTone: 8200, defaultDecay: 0.34 },
  { idx: 6, name: "Tom / Perc", short: "TM", color: "oklch(0.74 0.16 285)", defaultTone: 135, defaultDecay: 0.28 },
  { idx: 7, name: "Crash / Ride", short: "CR", color: "oklch(0.78 0.16 335)", defaultTone: 6200, defaultDecay: 0.95 },
];

export const DRUM_KITS: readonly { id: DrumKitId; label: string; era: string }[] = [
  { id: "808", label: "TR-808 Classic", era: "1980" },
  { id: "909", label: "TR-909 Techno", era: "1983" },
  { id: "linn", label: "LinnDrum 80s", era: "1982" },
  { id: "dmx", label: "Oberheim DMX", era: "1981" },
  { id: "house", label: "French House", era: "1994" },
  { id: "industrial", label: "Warehouse Hard", era: "1997" },
];

export const DRUM_PATTERNS: readonly { id: DrumPatternId; label: string }[] = [
  { id: "house", label: "House 4/4" },
  { id: "techno", label: "Techno Berlin" },
  { id: "hiphop", label: "Boom-Bap" },
  { id: "electro", label: "Electro 80s" },
  { id: "trap", label: "Trap Rolls" },
  { id: "jungle", label: "Jungle Break" },
  { id: "afro", label: "Afro House" },
  { id: "acid", label: "Acid Rave" },
];

export interface DrumStep {
  level: 0 | 1 | 2 | 3; // 0=off, 1=ghost, 2=normal, 3=accent
  flam: 1 | 2 | 3 | 4; // ratchet hits per step
  prob: number; // 25..100
}

export interface DrumChannelParams {
  tune: number; // -12..+12 st
  decay: number; // 0.04..1.6 s
  tone: number; // Hz
  drive: number; // 0..1
  level: number; // 0..1.4
  pan: number; // -1..1
  reverb: number; // 0..1
  mute: boolean;
  solo: boolean;
}

function makeNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 1.5);
  const buf = ctx.createBuffer(1, len, sr);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  return buf;
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + amount * 26;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    c[i] = amount < 0.01 ? x : Math.tanh(x * k) / norm;
  }
  return c;
}

export function triggerDrumVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  ch: DrumChannelIdx,
  kit: DrumKitId,
  when: number,
  vel: number,
  tuneSemi: number,
  decay: number,
  toneHz: number,
): void {
  const t = Math.max(ctx.currentTime, when);
  const v = Math.max(0.05, Math.min(1.25, vel));
  const pitchMul = Math.pow(2, tuneSemi / 12);
  const d = Math.max(0.03, decay);
  const out = ctx.createGain();
  out.gain.setValueAtTime(v, t);
  out.connect(dest);

  if (ch === 0) {
    // KICK (808 sub boom, 909 punch, Linn tight, Industrial crunch)
    const osc = ctx.createOscillator();
    osc.type = kit === "industrial" ? "sawtooth" : "sine";
    const base = Math.max(32, toneHz * pitchMul);
    const startMult = kit === "909" ? 3.8 : kit === "808" ? 3.1 : kit === "industrial" ? 4.4 : 2.8;
    const sweep = kit === "808" ? 0.055 : kit === "909" ? 0.032 : 0.04;
    osc.frequency.setValueAtTime(base * startMult, t);
    osc.frequency.exponentialRampToValueAtTime(base, t + sweep);
    osc.frequency.exponentialRampToValueAtTime(Math.max(26, base * 0.65), t + d);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(kit === "808" ? 1.15 : 1.0, t + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0008, t + d);
    osc.connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + d + 0.04);

    // Beater click transient
    const click = ctx.createBufferSource();
    click.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = kit === "909" || kit === "house" ? 2800 : 1400;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(kit === "808" ? 0.14 : 0.36, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
    click.connect(bp).connect(cg).connect(out);
    click.start(t);
    click.stop(t + 0.025);
  } else if (ch === 1) {
    // SNARE (body + snappy noise)
    const body = ctx.createOscillator();
    body.type = kit === "linn" || kit === "dmx" ? "triangle" : "sine";
    const f = Math.max(100, toneHz * pitchMul);
    body.frequency.setValueAtTime(f * 1.45, t);
    body.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.06);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.75, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.22, d * 0.7));
    body.connect(bg).connect(out);
    body.start(t);
    body.stop(t + d + 0.04);

    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = kit === "industrial" ? "bandpass" : "highpass";
    flt.frequency.value = kit === "808" ? 1600 : kit === "909" ? 2200 : 1900;
    flt.Q.value = kit === "industrial" ? 3.5 : 1.1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.72, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + d);
    n.connect(flt).connect(ng).connect(out);
    n.start(t);
    n.stop(t + d + 0.04);
  } else if (ch === 2) {
    // CLAP (multi-burst 808/909 handclap)
    const bursts = [0, 0.011, 0.022, 0.034];
    bursts.forEach((off, idx) => {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = Math.max(600, toneHz * pitchMul);
      bp.Q.value = kit === "808" ? 2.8 : 1.9;
      const g = ctx.createGain();
      const tail = idx === bursts.length - 1 ? d : 0.016;
      g.gain.setValueAtTime(idx === bursts.length - 1 ? 0.68 : 0.52, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + tail);
      n.connect(bp).connect(g).connect(out);
      n.start(t + off);
      n.stop(t + off + tail + 0.03);
    });
  } else if (ch === 3) {
    // RIMSHOT / 808 COWBELL (dual detuned metallic square oscillators)
    const base = Math.max(200, toneHz * pitchMul);
    const ratios = kit === "808" ? [1, 1.482] : [1, 1.62];
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = base * 1.4;
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    bp.connect(g).connect(out);
    for (const r of ratios) {
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(base * r, t);
      o.connect(bp);
      o.start(t);
      o.stop(t + d + 0.03);
    }
  } else if (ch === 4 || ch === 5) {
    // CLOSED / OPEN HI-HAT (metallic 6-oscillator cluster + highpass noise)
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = Math.max(3200, toneHz * pitchMul * 0.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(ch === 4 ? 0.45 : 0.42, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    hp.connect(g).connect(out);

    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    n.connect(hp);
    n.start(t);
    n.stop(t + d + 0.04);

    if (kit === "808" || kit === "909" || kit === "industrial") {
      for (const f0 of [318, 422, 540, 800]) {
        const o = ctx.createOscillator();
        o.type = "square";
        o.frequency.setValueAtTime(f0 * pitchMul * (kit === "909" ? 1.25 : 1), t);
        const og = ctx.createGain();
        og.gain.value = 0.14;
        o.connect(og).connect(hp);
        o.start(t);
        o.stop(t + d + 0.03);
      }
    }
  } else if (ch === 6) {
    // TOM / PERC
    const o = ctx.createOscillator();
    o.type = kit === "industrial" ? "triangle" : "sine";
    const f = Math.max(55, toneHz * pitchMul);
    o.frequency.setValueAtTime(f * 1.9, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.075);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.82, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + d + 0.04);
  } else {
    // CRASH / RIDE CYMBAL
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = Math.max(3000, toneHz * pitchMul);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.46, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    bp.connect(g).connect(out);

    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    n.connect(bp);
    n.start(t);
    n.stop(t + d + 0.05);

    for (const f0 of [587, 845, 1174, 1690]) {
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(f0 * pitchMul, t);
      const og = ctx.createGain();
      og.gain.value = 0.08;
      o.connect(og).connect(bp);
      o.start(t);
      o.stop(t + d + 0.04);
    }
  }
}

function emptyGrid(): DrumStep[][] {
  return Array.from({ length: 8 }, () =>
    Array.from({ length: 32 }, (): DrumStep => ({ level: 0, flam: 1, prob: 100 })),
  );
}

// Transcribe analyzed deck drum hits around playhead into an 8x32 TR-8090 grid (Dr Falken DSP)
export function transcribeDeckDrumsToGrid(
  hits: readonly (readonly number[])[],
  playheadSec: number,
  bpm: number,
): DrumStep[][] {
  const grid = emptyGrid();
  if (!hits.length) return grid;
  const safeBpm = bpm > 40 && bpm < 240 ? bpm : 124;
  const barSec = 4 * (60 / safeBpm);
  const stepSec = barSec / 16;

  const currentBarStart = Math.floor(Math.max(0, playheadSec) / barSec) * barSec;
  const hasInCurrent = hits.some(([t]) => t >= currentBarStart && t < currentBarStart + barSec);
  let targetBarStart = currentBarStart;
  if (!hasInCurrent) {
    const counts = new Map<number, number>();
    let bestBar = 0;
    let maxCount = 0;
    for (const [t] of hits) {
      const b = Math.floor(t / barSec) * barSec;
      const c = (counts.get(b) ?? 0) + 1;
      counts.set(b, c);
      if (c > maxCount) {
        maxCount = c;
        bestBar = b;
      }
    }
    targetBarStart = bestBar;
  }

  const levelOf = (s: number): DrumStep["level"] => (s > 0.78 ? 3 : s > 0.45 ? 2 : 1);
  for (const [t, strength = 0.75, cls = 0] of hits) {
    if (t < targetBarStart || t >= targetBarStart + barSec) continue;
    const idx = Math.floor((t - targetBarStart) / stepSec);
    if (idx < 0 || idx >= 16) continue;
    const lvl = levelOf(strength);
    const put = (ch: number, l: DrumStep["level"]) => {
      if (l > grid[ch][idx].level) {
        grid[ch][idx] = { level: l, flam: 1, prob: 100 };
        grid[ch][idx + 16] = { level: l, flam: 1, prob: 100 };
      }
    };
    if (cls === 0) put(0, lvl); // Kick
    else if (cls === 1) {
      put(1, lvl); // Snare
      if (lvl === 3) put(2, 2); // Accent Clap layer
    } else {
      put(4, lvl); // Closed Hat
      if (lvl === 3 && idx % 4 === 2) put(5, 2); // Open Hat on offbeat
    }
  }
  return grid;
}

function parseRows(rows: Record<number, string>): DrumStep[][] {
  const grid = emptyGrid();
  for (const [k, str] of Object.entries(rows)) {
    const ch = Number(k);
    if (ch < 0 || ch > 7) continue;
    const chars = str.replace(/\s+/g, "");
    for (let i = 0; i < 32; i++) {
      const c = chars[i % chars.length];
      const lvl: DrumStep["level"] = c === "A" ? 3 : c === "x" ? 2 : c === "." ? 1 : 0;
      const flam: DrumStep["flam"] = c === "r" ? 3 : c === "f" ? 2 : 1;
      grid[ch][i] = { level: c === "r" || c === "f" ? 2 : lvl, flam, prob: 100 };
    }
  }
  return grid;
}

export function buildDrumPattern(id: DrumPatternId): DrumStep[][] {
  if (id === "techno") {
    return parseRows({
      0: "A---A---A---A---",
      1: "----x-------x---",
      2: "----A-------A--.",
      3: "--.---.---.---.-",
      4: "--A---A---A---A-",
      5: "--x---x---x---x-",
      6: "------.--.----x-",
      7: "x---------------",
    });
  }
  if (id === "hiphop") {
    return parseRows({
      0: "A------x--A-----",
      1: "----A-------A---",
      2: "----x-------x---",
      3: "--------------.-",
      4: "x-.-x-.-x-.-x-f-",
      5: "--------------x-",
      6: "----------x-----",
      7: "x---------------",
    });
  }
  if (id === "electro") {
    return parseRows({
      0: "A-----A---x-----",
      1: "----A-------A---",
      2: "----A-------A--.",
      3: "--x---x---x---x-",
      4: "x-x-x-x-x-x-x-x-",
      5: "------x-------x-",
      6: "------------f---",
      7: "x---------------",
    });
  }
  if (id === "trap") {
    return parseRows({
      0: "A-----x---A-----",
      1: "--------A-------",
      2: "--------A-----.-",
      3: "--.-------.-----",
      4: "x-x-r-x-x-x-r-f-",
      5: "------------x---",
      6: "--------------x-",
      7: "x---------------",
    });
  }
  if (id === "jungle") {
    return parseRows({
      0: "A-x-------A-----",
      1: "----A--.--.--A--",
      2: "----x--------x--",
      3: "-------.--------",
      4: "x-x-x-x-x-x-x-x-",
      5: "------x-------x-",
      6: "-----------x----",
      7: "A---------------",
    });
  }
  if (id === "afro") {
    return parseRows({
      0: "A---A---A---A---",
      1: "------x-------x-",
      2: "----x-------x---",
      3: "x--x--x---x--x--",
      4: "--x---x---x---x-",
      5: "--------------x-",
      6: "---x--.--x--x---",
      7: "x---------------",
    });
  }
  if (id === "acid") {
    return parseRows({
      0: "A---A---A---A-x-",
      1: "----A-------A---",
      2: "----A--.--.-A---",
      3: "--x---.--x----.-",
      4: "x-A-x-A-x-A-x-A-",
      5: "--x---x---x---x-",
      6: "------x-------x-",
      7: "x---------------",
    });
  }
  // house 4/4 default
  return parseRows({
    0: "A---A---A---A---",
    1: "----x-------x---",
    2: "----A-------A---",
    3: "--.-------.-----",
    4: "x-x-x-x-x-x-x-x-",
    5: "--A---A---A---A-",
    6: "-------.------x-",
    7: "x---------------",
  });
}

export class VstDrumInstance {
  kit: DrumKitId = "909";
  patternId: DrumPatternId = "house";
  sync: SyncSource = "auto";
  freeBpm = 124;
  playing = false;
  bars: 1 | 2 = 1; // 16 or 32 steps
  swing = 0.12;
  masterDrive = 0.2;
  masterVolume = 0.9;
  replaceDeckDrums = false;
  origDrumsMix = 1; // 0..1 blend of original deck drums stem
  currentStep = -1;
  selectedCh: DrumChannelIdx = 0;
  channels: DrumChannelParams[];
  grid: DrumStep[][];

  private ctx: AudioContext;
  private noiseBuf: AudioBuffer;
  private chGains: GainNode[] = [];
  private chPans: StereoPannerNode[] = [];
  private chDrives: WaveShaperNode[] = [];
  private chRevSends: GainNode[] = [];
  private revBus: GainNode;
  private masterDriveNode: WaveShaperNode;
  private masterComp: DynamicsCompressorNode;
  private masterGain: GainNode;
  private analyser: AnalyserNode;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepCursor = 0;
  private mutedDeck: { deck: Deck; idx: number; prev: number } | null = null;
  private scopeBuf = new Float32Array(256);
  private specBuf = new Uint8Array(256);

  constructor(private engine: DJEngine) {
    this.ctx = engine.ctx;
    this.noiseBuf = makeNoiseBuffer(this.ctx);
    this.channels = DRUM_CHANNELS.map((c) => ({
      tune: 0,
      decay: c.defaultDecay,
      tone: c.defaultTone,
      drive: c.idx === 0 ? 0.18 : 0.08,
      level: 0.92,
      pan: c.idx === 4 ? -0.18 : c.idx === 5 ? 0.2 : c.idx === 6 ? -0.25 : c.idx === 7 ? 0.28 : 0,
      reverb: c.idx === 1 || c.idx === 2 || c.idx === 7 ? 0.22 : 0.05,
      mute: false,
      solo: false,
    }));
    this.grid = buildDrumPattern(this.patternId);

    this.masterDriveNode = this.ctx.createWaveShaper();
    this.masterDriveNode.curve = makeDriveCurve(this.masterDrive);
    this.masterComp = this.ctx.createDynamicsCompressor();
    this.masterComp.threshold.value = -14;
    this.masterComp.ratio.value = 4.5;
    this.masterComp.attack.value = 0.004;
    this.masterComp.release.value = 0.12;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterVolume * 0.72;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.72;

    this.revBus = this.ctx.createGain();
    this.revBus.gain.value = 0.65;
    const conv = this.ctx.createConvolver();
    conv.buffer = buildReverbImpulse(this.ctx, 1.8, 2.5);
    this.revBus.connect(conv).connect(this.masterComp);

    this.masterDriveNode.connect(this.masterComp).connect(this.masterGain).connect(this.analyser).connect(engine.masterIn);

    for (let i = 0; i < 8; i++) {
      const cp = this.channels[i];
      const sh = this.ctx.createWaveShaper();
      sh.curve = makeDriveCurve(cp.drive);
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = cp.pan;
      const g = this.ctx.createGain();
      g.gain.value = cp.level;
      const rv = this.ctx.createGain();
      rv.gain.value = cp.reverb * 0.55;
      sh.connect(pan).connect(g);
      g.connect(this.masterDriveNode);
      g.connect(rv).connect(this.revBus);
      this.chDrives.push(sh);
      this.chPans.push(pan);
      this.chGains.push(g);
      this.chRevSends.push(rv);
    }

    this.startClock();
  }

  activeDeck(): Deck | null {
    if (this.sync === "free") return null;
    if (this.sync === "A") return this.engine.deckA;
    if (this.sync === "B") return this.engine.deckB;
    const { deckA, deckB } = this.engine;
    if (deckA.playing && !deckB.playing) return deckA;
    if (deckB.playing && !deckA.playing) return deckB;
    return this.engine.getCrossfade() < 0.5 ? deckA : deckB;
  }

  bpm(): number {
    const d = this.activeDeck();
    const b = d?.effectiveBPM || d?.bpm || 0;
    return b > 40 && b < 240 ? b : this.freeBpm;
  }

  setKit(k: DrumKitId): void { this.kit = k; }
  setSync(s: SyncSource): void { this.sync = s; }
  setFreeBpm(v: number): void { if (v >= 60 && v <= 190) this.freeBpm = v; }
  setBars(b: 1 | 2): void { this.bars = b; }
  setSwing(v: number): void { this.swing = Math.max(0, Math.min(0.65, v)); }
  setSelectedCh(ch: DrumChannelIdx): void { this.selectedCh = ch; }
  setMasterDrive(v: number): void {
    this.masterDrive = Math.max(0, Math.min(1, v));
    this.masterDriveNode.curve = makeDriveCurve(this.masterDrive);
  }
  setMasterVolume(v: number): void {
    this.masterVolume = Math.max(0, Math.min(1.3, v));
    this.masterGain.gain.setTargetAtTime(this.masterVolume * 0.72, this.ctx.currentTime, 0.02);
  }

  setReplaceDeckDrums(on: boolean): void {
    this.replaceDeckDrums = on;
    this.origDrumsMix = on ? 0 : 1;
    if (!on) this.restoreDeckDrums();
    else if (this.playing) this.applyDeckDrumMute();
  }

  setOrigDrumsMix(mix: number): void {
    const v = Math.max(0, Math.min(1, mix));
    this.origDrumsMix = v;
    this.replaceDeckDrums = v <= 0.02;
    if (v >= 0.99) this.restoreDeckDrums();
    else this.applyDeckDrumMute();
  }

  captureDeckDrums(): string {
    const d = this.activeDeck();
    if (!d || !d.name) return "Charge un morceau sur le deck actif.";
    const hits = d.stemNotes?.drums ?? [];
    if (!hits.length) return "Prépare les stems du morceau pour capturer sa batterie.";
    this.grid = transcribeDeckDrumsToGrid(hits, d.position(), this.bpm());
    if (!this.playing) this.togglePlay();
    return "Groove batterie du deck capturé dans la matrice TR-8090 !";
  }

  private applyDeckDrumMute(): void {
    const d = this.activeDeck();
    if (!d || !d.stemReady) return;
    if (!d.stemsActive) d.setStemsActive(true);
    const idx = d.stemIndex("drums");
    if (idx < 0) return;
    if (this.mutedDeck && (this.mutedDeck.deck !== d || this.mutedDeck.idx !== idx)) this.restoreDeckDrums();
    if (!this.mutedDeck) {
      const prev = d.stemSettledVol(idx);
      this.mutedDeck = { deck: d, idx, prev };
    }
    const base = this.mutedDeck.prev || 1;
    d.rampStemVol(idx, base * this.origDrumsMix, Math.min(0.18, spb(d) * 0.4));
  }

  private restoreDeckDrums(): void {
    const m = this.mutedDeck;
    this.mutedDeck = null;
    if (m) m.deck.rampStemVol(m.idx, m.prev || 1, spb(m.deck));
  }

  setChannelParam(ch: DrumChannelIdx, patch: Partial<DrumChannelParams>): void {
    const cur = { ...this.channels[ch], ...patch };
    this.channels[ch] = cur;
    const now = this.ctx.currentTime;
    if (patch.level !== undefined) this.chGains[ch].gain.setTargetAtTime(cur.level, now, 0.015);
    if (patch.pan !== undefined) this.chPans[ch].pan.setTargetAtTime(cur.pan, now, 0.015);
    if (patch.drive !== undefined) this.chDrives[ch].curve = makeDriveCurve(cur.drive);
    if (patch.reverb !== undefined) this.chRevSends[ch].gain.setTargetAtTime(cur.reverb * 0.55, now, 0.02);
  }

  cycleStep(ch: DrumChannelIdx, step: number): void {
    const cur = this.grid[ch][step];
    const nextLvl = ((cur.level + 1) % 4) as DrumStep["level"];
    this.grid[ch][step] = { ...cur, level: nextLvl };
  }

  setStep(ch: DrumChannelIdx, step: number, patch: Partial<DrumStep>): void {
    this.grid[ch][step] = { ...this.grid[ch][step], ...patch };
  }

  loadPattern(id: DrumPatternId): void {
    this.patternId = id;
    this.grid = buildDrumPattern(id);
  }

  clearAll(): void {
    this.grid = emptyGrid();
  }

  inventGroove(): void {
    const g = emptyGrid();
    for (let s = 0; s < 32; s++) {
      g[0][s] = { level: s % 4 === 0 ? 3 : Math.random() < 0.14 ? 2 : 0, flam: 1, prob: 100 };
      g[1][s] = { level: s % 8 === 4 ? 3 : Math.random() < 0.12 ? 1 : 0, flam: 1, prob: 100 };
      g[2][s] = { level: s % 8 === 4 ? 2 : Math.random() < 0.1 ? 1 : 0, flam: 1, prob: 90 };
      g[3][s] = { level: Math.random() < 0.18 ? 1 : 0, flam: 1, prob: 85 };
      g[4][s] = { level: s % 2 === 0 ? 2 : Math.random() < 0.45 ? 1 : 0, flam: Math.random() < 0.15 ? 3 : 1, prob: 95 };
      g[5][s] = { level: s % 4 === 2 ? 2 : 0, flam: 1, prob: 90 };
      g[6][s] = { level: Math.random() < 0.15 ? 2 : 0, flam: 1, prob: 85 };
      g[7][s] = { level: s === 0 ? 2 : 0, flam: 1, prob: 100 };
    }
    this.grid = g;
  }

  hit(ch: DrumChannelIdx, vel = 0.95, when = this.ctx.currentTime): void {
    void this.ctx.resume();
    const cp = this.channels[ch];
    triggerDrumVoice(this.ctx, this.chDrives[ch], this.noiseBuf, ch, this.kit, when, vel, cp.tune, cp.decay, cp.tone);
  }

  togglePlay(): void {
    this.playing = !this.playing;
    if (this.playing) {
      void this.ctx.resume();
      this.nextStepTime = this.ctx.currentTime + 0.025;
      this.stepCursor = 0;
      if (this.replaceDeckDrums) this.applyDeckDrumMute();
    } else {
      this.currentStep = -1;
      this.restoreDeckDrums();
    }
  }

  readScope(): Float32Array {
    this.analyser.getFloatTimeDomainData(this.scopeBuf);
    return this.scopeBuf;
  }

  readSpectrum(): Uint8Array {
    this.analyser.getByteFrequencyData(this.specBuf);
    return this.specBuf;
  }

  readVuLevel(): { rms: number; peak: number } {
    this.analyser.getFloatTimeDomainData(this.scopeBuf);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < this.scopeBuf.length; i++) {
      const a = Math.abs(this.scopeBuf[i]);
      sum += a * a;
      if (a > peak) peak = a;
    }
    return { rms: Math.min(1, Math.sqrt(sum / this.scopeBuf.length) * 2.4), peak: Math.min(1, peak * 1.35) };
  }

  async sendLoopToDeck(side: "A" | "B"): Promise<void> {
    const blob = await this.exportLoopWav();
    const bytes = await blob.arrayBuffer();
    const label = `DRUM ${this.kit.toUpperCase()} ${Math.round(this.bpm())}BPM`;
    await (side === "A" ? this.engine.deckA : this.engine.deckB).load(bytes, label);
  }

  async sendLoopToStudio(): Promise<string> {
    const blob = await this.exportLoopWav();
    const title = `DRUM ${this.kit.toUpperCase()} ${Math.round(this.bpm())}BPM`;
    await addSong(blob, { title, op: "stems", bpm: Math.round(this.bpm()) });
    return `Boucle « ${title} » ajoutée à AVA Music Studio !`;
  }

  getDeckStemStates(): { ready: boolean; muted: Record<QuickStemName, boolean> } {
    const d = this.activeDeck();
    const muted: Record<QuickStemName, boolean> = { drums: false, bass: false, other: false, vocals: false };
    if (!d || !d.stemReady) return { ready: false, muted };
    for (const nm of ["drums", "bass", "other", "vocals"] as QuickStemName[]) {
      const idx = d.stemIndex(nm);
      if (idx >= 0) muted[nm] = d.stemsActive && d.stemSettledVol(idx) <= 0.05;
    }
    return { ready: true, muted };
  }

  toggleDeckStemMute(nm: QuickStemName): boolean {
    const d = this.activeDeck();
    if (!d || !d.stemReady) return false;
    if (!d.stemsActive) d.setStemsActive(true);
    const idx = d.stemIndex(nm);
    if (idx < 0) return false;
    const isMuted = d.stemSettledVol(idx) <= 0.05;
    d.rampStemVol(idx, isMuted ? 1 : 0, Math.min(0.15, spb(d) * 0.35));
    return !isMuted;
  }

  async exportLoopWav(): Promise<Blob> {
    const bpm = this.bpm();
    const stepSec = 60 / bpm / 4;
    const totalSteps = this.bars === 2 ? 32 : 16;
    const loops = this.bars === 2 ? 1 : 2;
    const totalSec = totalSteps * loops * stepSec + 0.5;
    const sr = 44100;
    const off = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);
    const nBuf = makeNoiseBuffer(off);
    const comp = off.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    const mGain = off.createGain();
    mGain.gain.value = this.masterVolume * 0.78;
    comp.connect(mGain).connect(off.destination);

    const anySolo = this.channels.some((c) => c.solo);
    for (let loop = 0; loop < loops; loop++) {
      for (let s = 0; s < totalSteps; s++) {
        const swingOff = s % 2 === 1 ? stepSec * this.swing * 0.45 : 0;
        const baseTime = (loop * totalSteps + s) * stepSec + swingOff;
        for (let c = 0; c < 8; c++) {
          const ch = c as DrumChannelIdx;
          const cp = this.channels[ch];
          if (cp.mute || (anySolo && !cp.solo)) continue;
          const cell = this.grid[ch][s];
          if (cell.level === 0) continue;
          const vel = cell.level === 3 ? 1.05 : cell.level === 2 ? 0.8 : 0.45;
          const pan = off.createStereoPanner();
          pan.pan.value = cp.pan;
          const g = off.createGain();
          g.gain.value = cp.level;
          pan.connect(g).connect(comp);
          for (let f = 0; f < cell.flam; f++) {
            triggerDrumVoice(off, pan, nBuf, ch, this.kit, baseTime + (f * stepSec) / cell.flam, vel, cp.tune, cp.decay, cp.tone);
          }
        }
      }
    }
    const rendered = await off.startRendering();
    return encodeMonoStereoWav(rendered.getChannelData(0), rendered.getChannelData(1), sr);
  }

  private startClock(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (!this.playing) return;
      if (this.replaceDeckDrums) this.applyDeckDrumMute();
      const now = this.ctx.currentTime;
      const stepSec = 60 / this.bpm() / 4;
      const totalSteps = this.bars === 2 ? 32 : 16;
      const anySolo = this.channels.some((c) => c.solo);

      while (this.nextStepTime < now + 0.075) {
        const idx = this.stepCursor % totalSteps;
        this.currentStep = idx;
        const swingOff = idx % 2 === 1 ? stepSec * this.swing * 0.45 : 0;
        const trig = this.nextStepTime + swingOff;
        for (let c = 0; c < 8; c++) {
          const ch = c as DrumChannelIdx;
          const cp = this.channels[ch];
          if (cp.mute || (anySolo && !cp.solo)) continue;
          const cell = this.grid[ch][idx];
          if (cell.level === 0) continue;
          if (cell.prob < 100 && Math.random() * 100 > cell.prob) continue;
          const vel = cell.level === 3 ? 1.08 : cell.level === 2 ? 0.8 : 0.44;
          for (let f = 0; f < cell.flam; f++) {
            this.hit(ch, f === 0 ? vel : vel * 0.78, trig + (f * stepSec) / cell.flam);
          }
        }
        this.nextStepTime += stepSec;
        this.stepCursor = (this.stepCursor + 1) % totalSteps;
      }
    }, 20);
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.restoreDeckDrums();
  }
}

const drumInstances = new WeakMap<DJEngine, VstDrumInstance>();

export function drumVstOf(engine: DJEngine): VstDrumInstance {
  let inst = drumInstances.get(engine);
  if (!inst) {
    inst = new VstDrumInstance(engine);
    drumInstances.set(engine, inst);
  }
  return inst;
}
