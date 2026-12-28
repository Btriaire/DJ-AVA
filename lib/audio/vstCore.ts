// Multi-engine studio VST synthesizer core for DJ-AVA (8 VSTs):
// Serum X (Wavetable), Juno-106 Pro (Analog Poly + BBD Chorus), Sub-37 Moog (Mono Ladder), Alchemy Pad (Spectral XY + Shimmer),
// TB-303 Acid Pro (Diode Acid + Accent/Slide), Sytrus FM-8 (2-Op FM), Hammond B3 Pro (9-Drawbar + Leslie), Pluck & Harp Pro (Karplus-Strong).
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { buildReverbImpulse } from "../studioStrip";
import { addSong } from "../studioClient";
import { heardShift, onJamTick, songToCtx, spb } from "./stemJam";
import { cleanNotes, monoBass } from "./jamReplay";
import {
  BASE_PARAMS,
  PATTERN_PRESETS,
  camelotToScale,
  defaultStepPattern,
  presetsFor,
  type ArpRate,
  type PatternPresetId,
  type StepPresetCell,
  type VstKind,
  type VstParams,
  type WaveTableId,
} from "../vstPresets";

export type StepCell = StepPresetCell;
export type SyncSource = "auto" | "A" | "B" | "free";
export type StemFollowMode = "off" | "drums" | "bass" | "melody" | "vocals";
export type StemHarmonyMode = "note" | "chord" | "arp";
export type QuickStemName = "drums" | "bass" | "other" | "vocals";

// Harmonize an extracted stem MIDI note into a scale-locked triad or rhythmic arpeggio (Dr Falken DSP)
export function harmonizeStemMidi(
  midi: number,
  mode: StemHarmonyMode,
  rootMidi: number,
  intervals: readonly number[],
  stepIdx: number,
): number[] {
  if (mode === "note" || !intervals.length) return [midi];
  const scaleSize = intervals.length;
  const rel = ((midi - rootMidi) % 12 + 12) % 12;
  const octBase = midi - rel;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < scaleSize; i++) {
    const dist = Math.abs(rel - intervals[i]);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  const deg3 = (bestIdx + 2) % scaleSize;
  const deg5 = (bestIdx + 4) % scaleSize;
  const root = octBase + intervals[bestIdx];
  const third = octBase + intervals[deg3] + (intervals[deg3] < intervals[bestIdx] ? 12 : 0);
  const fifth = octBase + intervals[deg5] + (intervals[deg5] < intervals[bestIdx] ? 12 : 0);
  if (mode === "chord") return [root, third, fifth];
  const pick = [root, third, fifth][stepIdx % 3];
  return [pick + (stepIdx % 4 === 3 ? 12 : 0)];
}

// Transcribe analyzed deck stem notes around the playhead into a 16-step VST sequencer pattern (Dr Falken DSP)
export function transcribeStemNotesToSteps(
  notes: readonly [number, number, number, number][],
  playheadSec: number,
  bpm: number,
  rootMidi: number,
  intervals: readonly number[],
): StepPresetCell[] {
  const safeBpm = bpm > 40 && bpm < 240 ? bpm : 124;
  const barSec = 4 * (60 / safeBpm);
  const stepSec = barSec / 16;
  const blank = (): StepPresetCell[] =>
    Array.from({ length: 16 }, () => ({ active: false, degree: 0, accent: false, slide: false, oct: 0 }));

  if (!notes.length || !intervals.length) return blank();

  const currentBarStart = Math.floor(Math.max(0, playheadSec) / barSec) * barSec;
  const hasInCurrent = notes.some(([s]) => s >= currentBarStart && s < currentBarStart + barSec);
  let targetBarStart = currentBarStart;
  if (!hasInCurrent) {
    let bestBar = 0;
    let bestCount = 0;
    const counts = new Map<number, number>();
    for (const [s] of notes) {
      const b = Math.floor(s / barSec) * barSec;
      const c = (counts.get(b) ?? 0) + 1;
      counts.set(b, c);
      if (c > bestCount) {
        bestCount = c;
        bestBar = b;
      }
    }
    targetBarStart = bestBar;
  }

  const steps = blank();
  const findClosest = (midi: number): { degree: number; oct: number } => {
    let bestDegree = 0;
    let bestOct = 0;
    let bestDist = Infinity;
    for (let oct = 0; oct <= 1; oct++) {
      const base = rootMidi + oct * 12;
      for (let i = 0; i < intervals.length; i++) {
        const dist = Math.abs(midi - (base + intervals[i]));
        if (dist < bestDist) {
          bestDist = dist;
          bestDegree = i;
          bestOct = oct;
        }
      }
    }
    return { degree: bestDegree, oct: bestOct };
  };

  for (const [startSec, endSec, midi, vel] of notes) {
    if (startSec < targetBarStart || startSec >= targetBarStart + barSec) continue;
    const idx = Math.floor((startSec - targetBarStart) / stepSec);
    if (idx < 0 || idx >= 16) continue;
    const { degree, oct } = findClosest(midi);
    steps[idx] = {
      active: true,
      degree,
      accent: vel > 0.72,
      slide: endSec - startSec > stepSec * 1.15,
      oct,
    };
  }
  return steps;
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

const RATE_BEATS: Record<ArpRate, number> = {
  "1/4": 1,
  "1/8": 0.5,
  "1/16": 0.25,
  "3/16": 0.75,
};

function buildDriveCurve(amount: number, mode: "tanh" | "wavefold" | "bit12" | "bit8" = "tanh"): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  if (mode === "wavefold") {
    // Buchla West-Coast Wavefolder harmonic folding (Dr Falken DSP)
    const k = 1 + amount * 8.5;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = amount < 0.02 ? x : Math.sin(x * k);
    }
    return curve;
  }
  if (mode === "bit12" || mode === "bit8") {
    // Emulator II 12-bit / PPG Wave 2.2 8-bit stepped DAC crunch
    const baseLevels = mode === "bit8" ? 36 : 64;
    const minLevels = mode === "bit8" ? 5 : 8;
    const levels = Math.max(minLevels, Math.round(baseLevels - amount * (baseLevels - minLevels)));
    const k = 1 + amount * (mode === "bit8" ? 10 : 8);
    const norm = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      const sat = Math.tanh(x * k) / norm;
      curve[i] = amount < 0.04 ? x : Math.round(sat * levels) / levels;
    }
    return curve;
  }
  const k = 1 + amount * 28;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * k) / norm;
  }
  return curve;
}

const driveModeOf = (vst: VstKind): "tanh" | "wavefold" | "bit12" | "bit8" =>
  vst === "buchla" ? "wavefold" : vst === "emulator" ? "bit12" : vst === "ppgwave" ? "bit8" : "tanh";

function createPeriodicTable(ctx: BaseAudioContext, id: WaveTableId): PeriodicWave {
  const N = 32;
  const real = new Float32Array(N);
  const imag = new Float32Array(N);
  for (let h = 1; h < N; h++) {
    if (id === "saw" || id === "supersaw") {
      imag[h] = (h % 2 === 0 ? -1 : 1) / h;
    } else if (id === "square") {
      imag[h] = h % 2 === 1 ? 1 / h : 0;
    } else if (id === "triangle") {
      imag[h] = h % 2 === 1 ? ((h % 4 === 1 ? 1 : -1) / (h * h)) : 0;
    } else if (id === "bell") {
      imag[h] = [1, 3, 5, 7, 11, 14].includes(h) ? 1 / Math.pow(h, 0.7) : 0.02 / h;
    } else if (id === "formant") {
      const f1 = Math.exp(-Math.pow((h - 4) / 1.8, 2));
      const f2 = 0.75 * Math.exp(-Math.pow((h - 10) / 2.2, 2));
      imag[h] = (0.35 / h) + f1 + f2;
    } else if (id === "organ") {
      const drawbars: Record<number, number> = { 1: 1, 2: 0.85, 3: 0.7, 4: 0.6, 6: 0.4, 8: 0.35 };
      imag[h] = drawbars[h] ?? 0;
    } else {
      imag[h] = (h % 3 === 1 || h % 5 === 2 ? 0.9 : 0.15) / Math.pow(h, 0.6);
      real[h] = h % 4 === 0 ? 0.35 / h : 0;
    }
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

// 9-Drawbar Hammond B3 additive wave (16', 5-1/3', 8', 4', 2-2/3', 2', 1-3/5', 1-1/3', 1')
export function buildOrganWave(ctx: BaseAudioContext, drawbars: readonly number[]): PeriodicWave {
  const harmonics = [1, 3, 2, 4, 6, 8, 10, 12, 16];
  const real = new Float32Array(17);
  const imag = new Float32Array(17);
  let sum = 0;
  for (let i = 0; i < drawbars.length && i < harmonics.length; i++) {
    const v = Math.max(0, Math.min(8, drawbars[i] ?? 0)) / 8;
    imag[harmonics[i]] = v;
    sum += v;
  }
  if (sum < 0.01) imag[2] = 1;
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

// Karplus-Strong physical modeling plucked string / mallet buffer
export function buildKarplusBuffer(
  ctx: BaseAudioContext,
  freq: number,
  damping: number,
  brightness: number,
  durationSec: number,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const numSamples = Math.max(128, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, numSamples, sampleRate);
  const data = buffer.getChannelData(0);

  const period = Math.max(2, Math.round(sampleRate / Math.max(30, freq)));
  const delayLine = new Float32Array(period);
  // Burst of shaped noise excitation
  let sumSq = 0;
  let lastNoise = 0;
  const bright = Math.max(0.08, Math.min(1, brightness));
  for (let i = 0; i < period; i++) {
    const raw = Math.random() * 2 - 1;
    const shaped = raw * bright + lastNoise * (1 - bright);
    lastNoise = shaped;
    delayLine[i] = shaped;
    sumSq += shaped * shaped;
  }
  const rms = Math.sqrt(sumSq / period) || 1;
  for (let i = 0; i < period; i++) delayLine[i] /= rms;

  // Higher damping -> faster energy decay; brightness controls lowpass stiffness
  const decayFactor = 0.9985 - Math.max(0.02, Math.min(0.95, damping)) * 0.028;
  const lpMix = 0.5 + (1 - bright) * 0.35;

  let prev = 0;
  for (let i = 0; i < numSamples; i++) {
    const idx = i % period;
    const cur = delayLine[idx];
    const nxt = delayLine[(idx + 1) % period];
    const avg = (cur + nxt) * 0.5;
    const filtered = avg * (1 - lpMix * 0.45) + prev * (lpMix * 0.45);
    prev = filtered;
    const out = filtered * decayFactor;
    data[i] = out;
    delayLine[idx] = out;
  }

  let maxVal = 0;
  for (let i = 0; i < numSamples; i++) {
    const a = Math.abs(data[i]);
    if (a > maxVal) maxVal = a;
  }
  if (maxVal > 0) {
    const scale = 0.92 / maxVal;
    for (let i = 0; i < numSamples; i++) data[i] *= scale;
  }
  return buffer;
}

// 16-bit Stereo PCM WAV encoder for live loop export
export function encodeMonoStereoWav(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numSamples = Math.min(left.length, right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    offset += 2;
    view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

interface ActiveVoice {
  midi: number;
  oscs: { node: OscillatorNode; baseDetune: number }[];
  stop: (at?: number) => void;
}

export class VstInstance {
  readonly vst: VstKind;
  params: VstParams;
  presetId: string;
  sync: SyncSource = "auto";
  freeBpm = 124;
  freeCamelot = "8A";
  seqOn = false;
  hold = false;
  pitchBend = 0; // -1..+1 (spring-loaded wheel)
  pitchBendRange: 2 | 7 | 12 = 2; // semitones
  modWheel = 0; // 0..1 (live vibrato / filter modulation boost)
  stemFollow: StemFollowMode = "off";
  replaceStem = false;
  stemOrigMix = 1; // 0 = original deck stem muted (100% replaced), 1 = full original stem layer
  stemOctave: -1 | 0 | 1 = 0;
  stemQuantize = true; // lock followed stem notes to active Camelot scale
  stemSidechain = false; // duck VST directly on real deck drum kick hits
  stemHarmony: StemHarmonyMode = "note";
  private stemArpTick = 0;
  steps: StepCell[];
  currentStep = -1;
  abSlot: "A" | "B" = "A";
  private abStore: { A: VstParams; B: VstParams };
  private mutedStem: { deck: Deck; indices: Map<number, number>; hash: string } | null = null;
  private lastDrumSub = -1;

  private ctx: AudioContext;
  private busIn: GainNode;
  private eqLowNode: BiquadFilterNode;
  private eqMidNode: BiquadFilterNode;
  private eqHighNode: BiquadFilterNode;
  private driveNode: WaveShaperNode;
  private sideGain: GainNode;
  private panNode: StereoPannerNode;
  private leslieLfo: OscillatorNode;
  private lesliePanGain: GainNode;
  private masterGain: GainNode;
  private analyser: AnalyserNode;
  private chorusWet: GainNode;
  private delayNode: DelayNode;
  private delayWet: GainNode;
  private delayFb: GainNode;
  private revWet: GainNode;
  private lfoOsc: OscillatorNode;
  private lfoPanGain: GainNode;
  private tables = new Map<WaveTableId, PeriodicWave>();
  private karplusCache = new Map<string, AudioBuffer>();
  private voices = new Map<number, ActiveVoice>();
  private heldNotes = new Set<number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepCursor = 0;
  private lastBeatTick = -1;
  private lastMonoMidi: number | null = null;
  private scopeBuf = new Float32Array(256);
  private specBuf = new Uint8Array(256);

  constructor(private engine: DJEngine, vst: VstKind) {
    this.vst = vst;
    const list = presetsFor(vst);
    const first = list[0];
    this.presetId = first?.id ?? "default";
    this.params = { ...BASE_PARAMS, ...(first?.params ?? {}) };
    this.abStore = { A: { ...this.params }, B: { ...this.params } };
    this.steps = defaultStepPattern(vst);
    this.ctx = engine.ctx;

    this.busIn = this.ctx.createGain();
    this.busIn.gain.value = 0.72;

    this.driveNode = this.ctx.createWaveShaper();
    this.driveNode.oversample = "2x";
    this.driveNode.curve = buildDriveCurve(this.params.drive, driveModeOf(vst));

    // 3-Band Sculpt EQ
    this.eqLowNode = this.ctx.createBiquadFilter();
    this.eqLowNode.type = "lowshelf";
    this.eqLowNode.frequency.value = 140;
    this.eqLowNode.gain.value = this.params.eqLow;

    this.eqMidNode = this.ctx.createBiquadFilter();
    this.eqMidNode.type = "peaking";
    this.eqMidNode.frequency.value = 1150;
    this.eqMidNode.Q.value = 1.1;
    this.eqMidNode.gain.value = this.params.eqMid;

    this.eqHighNode = this.ctx.createBiquadFilter();
    this.eqHighNode.type = "highshelf";
    this.eqHighNode.frequency.value = 5200;
    this.eqHighNode.gain.value = this.params.eqHigh;

    this.sideGain = this.ctx.createGain();
    this.sideGain.gain.value = 1;

    this.panNode = this.ctx.createStereoPanner();
    this.panNode.pan.value = 0;

    // Leslie Rotary Speaker LFO (Hammond B3)
    this.leslieLfo = this.ctx.createOscillator();
    this.leslieLfo.type = "sine";
    this.leslieLfo.frequency.value = this.params.leslie === "fast" ? 6.2 : 0.85;
    this.lesliePanGain = this.ctx.createGain();
    this.lesliePanGain.gain.value = vst === "organ" && this.params.leslie !== "off" ? 0.58 : 0;
    this.leslieLfo.connect(this.lesliePanGain).connect(this.panNode.pan);
    this.leslieLfo.start();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.params.volume * 0.65;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.74;

    // BBD Stereo Chorus
    const chDelayL = this.ctx.createDelay(0.05);
    const chDelayR = this.ctx.createDelay(0.05);
    chDelayL.delayTime.value = 0.014;
    chDelayR.delayTime.value = 0.019;
    const chLfo = this.ctx.createOscillator();
    chLfo.type = "sine";
    chLfo.frequency.value = vst === "juno" ? 0.55 : 0.85;
    const chDepthL = this.ctx.createGain();
    const chDepthR = this.ctx.createGain();
    chDepthL.gain.value = 0.0038;
    chDepthR.gain.value = -0.0042;
    chLfo.connect(chDepthL).connect(chDelayL.delayTime);
    chLfo.connect(chDepthR).connect(chDelayR.delayTime);
    chLfo.start();
    const chPanL = this.ctx.createStereoPanner();
    const chPanR = this.ctx.createStereoPanner();
    chPanL.pan.value = -0.8;
    chPanR.pan.value = 0.8;
    this.chorusWet = this.ctx.createGain();
    this.chorusWet.gain.value = this.params.chorus * 0.55;

    // Tempo Stereo Delay
    this.delayNode = this.ctx.createDelay(2.0);
    this.delayNode.delayTime.value = 0.375;
    const delTone = this.ctx.createBiquadFilter();
    delTone.type = "lowpass";
    delTone.frequency.value = 3400;
    this.delayFb = this.ctx.createGain();
    this.delayFb.gain.value = 0.42;
    this.delayWet = this.ctx.createGain();
    this.delayWet.gain.value = this.params.delay * 0.55;

    // Hall / Shimmer Convolution Reverb
    const conv = this.ctx.createConvolver();
    conv.buffer = buildReverbImpulse(this.ctx, vst === "alchemy" ? 3.4 : 2.1, vst === "alchemy" ? 2.1 : 2.6);
    this.revWet = this.ctx.createGain();
    this.revWet.gain.value = this.params.reverb * 0.65;

    // Shared LFO for Auto-Pan & live modulation
    this.lfoOsc = this.ctx.createOscillator();
    this.lfoOsc.type = "sine";
    this.lfoOsc.frequency.value = this.params.lfoRate;
    this.lfoPanGain = this.ctx.createGain();
    this.lfoPanGain.gain.value = this.params.lfoTarget === "pan" ? this.params.lfoDepth * 0.85 : 0;
    this.lfoOsc.connect(this.lfoPanGain).connect(this.panNode.pan);
    this.lfoOsc.start();

    // Signal routing: busIn -> drive -> 3-band EQ -> sidechain -> pan -> dry + FX sends -> master -> analyser -> DJ masterIn
    this.busIn
      .connect(this.driveNode)
      .connect(this.eqLowNode)
      .connect(this.eqMidNode)
      .connect(this.eqHighNode)
      .connect(this.sideGain)
      .connect(this.panNode);

    this.panNode.connect(this.masterGain);

    this.panNode.connect(chDelayL);
    this.panNode.connect(chDelayR);
    chDelayL.connect(chPanL).connect(this.chorusWet);
    chDelayR.connect(chPanR).connect(this.chorusWet);
    this.chorusWet.connect(this.masterGain);

    this.panNode.connect(this.delayNode);
    this.delayNode.connect(delTone);
    delTone.connect(this.delayFb).connect(this.delayNode);
    delTone.connect(this.delayWet).connect(this.masterGain);

    this.panNode.connect(conv);
    conv.connect(this.revWet).connect(this.masterGain);

    this.masterGain.connect(this.analyser);
    this.analyser.connect(engine.masterIn);

    onJamTick(engine, (deck, from, to) => this.onStemTick(deck, from, to));
    this.startClock();
  }

  private waveOf(id: WaveTableId, targetCtx: BaseAudioContext = this.ctx): PeriodicWave {
    if (targetCtx !== this.ctx) return createPeriodicTable(targetCtx, id);
    let w = this.tables.get(id);
    if (!w) {
      w = createPeriodicTable(this.ctx, id);
      this.tables.set(id, w);
    }
    return w;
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

  camelot(): string {
    const d = this.activeDeck();
    const k = d?.effectiveKey?.camelot;
    return k && /^\d{1,2}[AB]$/i.test(k) ? k.toUpperCase() : this.freeCamelot;
  }

  scaleInfo() {
    return camelotToScale(this.camelot());
  }

  setSync(s: SyncSource): void {
    this.sync = s;
  }

  setPitchBend(v: number): void {
    this.pitchBend = Math.max(-1, Math.min(1, v));
    const now = this.ctx.currentTime;
    const cents = this.pitchBend * this.pitchBendRange * 100;
    this.voices.forEach((voice) => {
      for (const o of voice.oscs) {
        try {
          o.node.detune.setTargetAtTime(o.baseDetune + cents, now, 0.012);
        } catch {
          /* ignore */
        }
      }
    });
  }

  setPitchBendRange(st: 2 | 7 | 12): void {
    this.pitchBendRange = st;
    this.setPitchBend(this.pitchBend);
  }

  setModWheel(v: number): void {
    this.modWheel = Math.max(0, Math.min(1, v));
    const now = this.ctx.currentTime;
    if (this.params.lfoTarget === "pan") {
      this.lfoPanGain.gain.setTargetAtTime(Math.min(1, this.params.lfoDepth + this.modWheel * 0.65) * 0.85, now, 0.02);
    }
  }

  setStemFollow(mode: StemFollowMode): void {
    this.stemFollow = mode;
    if (mode === "off") this.restoreDeckStem();
    else {
      const d = this.activeDeck();
      if (d && !d.stemReady && d.stemCached && d.stemStatus !== "working") void d.ensureStems();
      if (this.replaceStem || this.stemOrigMix < 0.99) this.applyDeckStemReplace();
    }
  }

  setReplaceStem(on: boolean): void {
    this.replaceStem = on;
    this.stemOrigMix = on ? 0 : 1;
    if (!on) this.restoreDeckStem();
    else if (this.stemFollow !== "off") this.applyDeckStemReplace();
  }

  setStemOrigMix(mix: number): void {
    const v = Math.max(0, Math.min(1, mix));
    this.stemOrigMix = v;
    this.replaceStem = v <= 0.02;
    if (v >= 0.99) {
      this.restoreDeckStem();
    } else if (this.stemFollow !== "off") {
      this.applyDeckStemReplace();
    }
  }

  setStemOctave(oct: -1 | 0 | 1): void {
    this.stemOctave = oct;
  }

  setStemQuantize(on: boolean): void {
    this.stemQuantize = on;
  }

  setStemSidechain(on: boolean): void {
    this.stemSidechain = on;
  }

  setStemHarmony(mode: StemHarmonyMode): void {
    this.stemHarmony = mode;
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

  async sendLoopToStudio(): Promise<string> {
    const blob = await this.exportLoopWav();
    const title = `${this.vst.toUpperCase()} ${Math.round(this.bpm())}BPM ${this.camelot()}`;
    await addSong(blob, { title, op: "stems", bpm: Math.round(this.bpm()), key: this.camelot() });
    return `Boucle « ${title} » ajoutée à AVA Music Studio !`;
  }

  // Capture 1 bar from the active deck's analyzed stem notes directly into the 16-step sequencer
  captureStemToSequencer(): string {
    const d = this.activeDeck();
    if (!d || !d.name) return "Charge un morceau sur le deck actif.";
    const sn = d.stemNotes;
    if (!sn) return "Prépare les stems de ce morceau pour capturer son motif.";
    const sc = this.scaleInfo();
    const bpm = this.bpm();
    const pos = d.position();

    if (this.stemFollow === "drums") {
      const hits = sn.drums ?? [];
      if (!hits.length) return "Aucun coup batterie analysé sur ce deck.";
      const pseudoNotes: [number, number, number, number][] = hits.map(([t, strength, cls]) => {
        const deg = cls === 0 ? 0 : cls === 1 ? 4 : 2;
        const midi = sc.rootMidi + sc.intervals[deg % sc.intervals.length] + (cls === 2 ? 12 : 0);
        return [t, t + 0.12, midi, strength ?? 0.8];
      });
      this.steps = transcribeStemNotesToSteps(pseudoNotes, pos, bpm, sc.rootMidi, sc.intervals);
      if (!this.seqOn) this.toggleSeq();
      return "Rythme batterie du deck capturé dans le séquenceur 16 pas.";
    }

    const raw =
      this.stemFollow === "bass"
        ? monoBass(sn.bass ?? [])
        : cleanNotes(sn.other?.length ? sn.other : (sn.bass ?? []));
    if (!raw.length) return "Aucune note détectée sur ce stem.";
    this.steps = transcribeStemNotesToSteps(raw, pos, bpm, sc.rootMidi, sc.intervals);
    if (!this.seqOn) this.toggleSeq();
    return `Motif ${this.stemFollow === "bass" ? "Basse" : "Mélodie"} du deck transcrit sur 16 pas !`;
  }

  stemFollowStatus(): string {
    if (this.stemFollow === "off") return "";
    const d = this.activeDeck();
    if (!d || !d.name) return "Charge un morceau sur le deck.";
    if (!d.playing) return "Lance la platine pour suivre le stem.";
    if (this.stemFollow === "drums") return "Suit le rythme de la batterie du deck.";
    if (!d.stemReady && !d.stemNotes) return "Prépare les stems du morceau pour suivre ses notes exactes.";
    return `Suit le stem ${this.stemFollow === "bass" ? "Basse" : this.stemFollow === "melody" ? "Mélodie" : "Voix"} (Orig: ${Math.round(this.stemOrigMix * 100)}%).`;
  }

  private applyDeckStemReplace(): void {
    const d = this.activeDeck();
    if (!d || !d.stemReady || this.stemFollow === "off") return;
    if (!d.stemsActive) d.setStemsActive(true);
    const names =
      this.stemFollow === "bass"
        ? ["bass"]
        : this.stemFollow === "melody"
          ? ["other", "guitar", "piano"]
          : this.stemFollow === "vocals"
            ? ["vocals"]
            : ["drums"];
    if (this.mutedStem && (this.mutedStem.deck !== d || this.mutedStem.hash !== d.stemHash)) this.restoreDeckStem();
    const indices = this.mutedStem ? this.mutedStem.indices : new Map<number, number>();
    for (const nm of names) {
      const i = d.stemIndex(nm);
      if (i >= 0) {
        if (!indices.has(i)) indices.set(i, d.stemSettledVol(i));
        const base = indices.get(i) ?? 1;
        d.rampStemVol(i, base * this.stemOrigMix, Math.min(0.18, spb(d) * 0.4));
      }
    }
    if (indices.size && !this.mutedStem) this.mutedStem = { deck: d, indices, hash: d.stemHash };
  }

  private restoreDeckStem(): void {
    const m = this.mutedStem;
    this.mutedStem = null;
    if (m && m.deck.stemHash === m.hash) {
      for (const [idx, prev] of m.indices) m.deck.rampStemVol(idx, prev || 1, spb(m.deck));
    }
  }

  private snapMidiToScale(midi: number): number {
    if (!this.stemQuantize) return midi;
    const sc = this.scaleInfo();
    const pcs = sc.intervals.map((iv) => (sc.rootMidi + iv) % 12);
    const pc = ((midi % 12) + 12) % 12;
    if (pcs.includes(pc)) return midi;
    let best = midi;
    let bestD = 99;
    for (let delta = -2; delta <= 2; delta++) {
      const cand = ((midi + delta) % 12 + 12) % 12;
      if (pcs.includes(cand) && Math.abs(delta) < bestD) {
        bestD = Math.abs(delta);
        best = midi + delta;
      }
    }
    return best;
  }

  private onStemTick(deck: Deck, from: number, to: number): void {
    const target = this.activeDeck();
    if (!target || deck !== target || !deck.playing) return;

    // Live Kick-Stem Sidechain Ducking (reacts directly to real detected kick hits on the deck!)
    if (this.stemSidechain && deck.stemNotes?.drums?.length) {
      const duckAmt = Math.max(0.45, this.params.sidechain || 0.72);
      const duckFloor = Math.max(0.06, 1 - duckAmt);
      const beatSec = 60 / this.bpm();
      for (const hit of deck.stemNotes.drums) {
        if (hit[0] >= from && hit[0] < to && (hit[2] ?? 0) === 0 && (hit[1] ?? 0.8) > 0.35) {
          const when = songToCtx(deck, hit[0]);
          this.sideGain.gain.cancelScheduledValues(when);
          this.sideGain.gain.setValueAtTime(duckFloor, when);
          this.sideGain.gain.exponentialRampToValueAtTime(1, when + Math.min(0.4, beatSec * 0.58));
        }
      }
    }

    if (this.stemFollow === "off") return;
    if (this.replaceStem || this.stemOrigMix < 0.99) this.applyDeckStemReplace();

    const rate = Math.max(0.25, deck.playbackRate);
    const shift = heardShift(deck);

    // Rhythmic drum-groove follower (uses real analyzed sn.drums hits when available, falls back to deck beat grid!)
    if (this.stemFollow === "drums") {
      const snDrums = deck.stemNotes?.drums;
      if (snDrums && snDrums.length > 0) {
        const sc = this.scaleInfo();
        for (const hit of snDrums) {
          const tHit = hit[0];
          if (tHit >= from && tHit < to) {
            const strength = hit[1] ?? 0.8;
            const cls = hit[2] ?? 0; // 0=kick, 1=snare, 2=hat
            const deg = cls === 0 ? 0 : cls === 1 ? 4 : 2;
            const root = sc.rootMidi + sc.intervals[deg % sc.intervals.length] + (cls === 2 ? 12 : 0) + this.stemOctave * 12;
            this.noteOn(root, Math.min(0.95, 0.45 + strength * 0.5), 0.14, songToCtx(deck, tHit), { accent: cls === 0 });
          }
        }
        return;
      }
      const beatSec = 60 / this.bpm();
      const subSec = beatSec / 2;
      const subIdx = Math.floor(from / subSec);
      if (subIdx !== this.lastDrumSub) {
        this.lastDrumSub = subIdx;
        const step = subIdx % 8;
        if (step === 0 || step === 3 || step === 6) {
          const sc = this.scaleInfo();
          const deg = step === 0 ? 0 : step === 3 ? 4 : 5;
          const root = sc.rootMidi + sc.intervals[deg % sc.intervals.length] + this.stemOctave * 12;
          const when = songToCtx(deck, from);
          const dur = Math.max(0.08, subSec * 0.72);
          this.noteOn(root, step === 0 ? 0.92 : 0.72, dur, when, { accent: step === 0 });
          if (this.vst !== "moog" && this.vst !== "tb303") {
            const third = sc.rootMidi + sc.intervals[(deg + 2) % sc.intervals.length] + this.stemOctave * 12;
            const fifth = sc.rootMidi + sc.intervals[(deg + 4) % sc.intervals.length] + this.stemOctave * 12;
            this.noteOn(third, 0.65, dur, when);
            this.noteOn(fifth, 0.65, dur, when);
          }
        }
      }
      return;
    }

    const sn = deck.stemNotes;
    if (!sn) return;
    const raw =
      this.stemFollow === "bass"
        ? monoBass(sn.bass ?? [])
        : cleanNotes(sn.other ?? []);
    if (!raw.length) return;
    let k = 0;
    for (let hi = raw.length; k < hi; ) {
      const mid = (k + hi) >> 1;
      if (raw[mid][0] < from) k = mid + 1;
      else hi = mid;
    }
    for (; k < raw.length && raw[k][0] < to; k++) {
      const [s, end, midi, vel] = raw[k];
      const dur = Math.max(0.08, (end - s) / rate);
      const baseMidi = this.stemFollow === "vocals" ? midi + shift + 12 : midi + shift;
      const snapped = this.snapMidiToScale(baseMidi + this.stemOctave * 12);
      const sc = this.scaleInfo();
      const notesOut = harmonizeStemMidi(snapped, this.stemHarmony, sc.rootMidi, sc.intervals, this.stemArpTick++);
      const gainScale = notesOut.length > 1 ? 0.72 : 1;
      for (const outMidi of notesOut) {
        this.noteOn(outMidi, (0.4 + 0.6 * Math.min(1, vel)) * gainScale, dur, songToCtx(deck, s));
      }
    }
  }

  setFreeBpm(v: number): void {
    if (v >= 60 && v <= 190) this.freeBpm = v;
  }

  setFreeCamelot(c: string): void {
    this.freeCamelot = c;
  }

  setHold(on: boolean): void {
    this.hold = on;
    if (!on) this.allNotesOff();
  }

  clearSteps(): void {
    this.steps = this.steps.map((s) => ({ ...s, active: false }));
  }

  setStep(index: number, patch: Partial<StepCell>): void {
    const cur = this.steps[index];
    if (!cur) return;
    this.steps[index] = { ...cur, ...patch };
  }

  loadPatternPreset(id: PatternPresetId): void {
    const preset = PATTERN_PRESETS[id];
    if (!preset) return;
    this.steps = preset.steps.map((s) => ({ ...s }));
  }

  toggleAB(): void {
    this.abStore[this.abSlot] = { ...this.params };
    this.abSlot = this.abSlot === "A" ? "B" : "A";
    this.setParams(this.abStore[this.abSlot]);
  }

  copyAB(): void {
    const other = this.abSlot === "A" ? "B" : "A";
    this.abStore[other] = { ...this.params };
  }

  setParams(patch: Partial<VstParams>): void {
    this.params = { ...this.params, ...patch };
    this.abStore[this.abSlot] = { ...this.params };
    const now = this.ctx.currentTime;
    if (patch.drive !== undefined) this.driveNode.curve = buildDriveCurve(this.params.drive, driveModeOf(this.vst));
    if (patch.eqLow !== undefined) this.eqLowNode.gain.setTargetAtTime(this.params.eqLow, now, 0.02);
    if (patch.eqMid !== undefined) this.eqMidNode.gain.setTargetAtTime(this.params.eqMid, now, 0.02);
    if (patch.eqHigh !== undefined) this.eqHighNode.gain.setTargetAtTime(this.params.eqHigh, now, 0.02);
    if (patch.volume !== undefined) this.masterGain.gain.setTargetAtTime(this.params.volume * 0.65, now, 0.02);
    if (patch.chorus !== undefined) this.chorusWet.gain.setTargetAtTime(this.params.chorus * 0.55, now, 0.02);
    if (patch.delay !== undefined) this.delayWet.gain.setTargetAtTime(this.params.delay * 0.55, now, 0.02);
    if (patch.reverb !== undefined) this.revWet.gain.setTargetAtTime(this.params.reverb * 0.65, now, 0.02);
    if (patch.lfoRate !== undefined) this.lfoOsc.frequency.setTargetAtTime(this.params.lfoRate, now, 0.02);
    if (patch.lfoTarget !== undefined || patch.lfoDepth !== undefined) {
      this.lfoPanGain.gain.setTargetAtTime(
        this.params.lfoTarget === "pan" ? this.params.lfoDepth * 0.85 : 0,
        now,
        0.03,
      );
    }
    if (patch.leslie !== undefined && this.vst === "organ") {
      this.leslieLfo.frequency.setTargetAtTime(this.params.leslie === "fast" ? 6.2 : 0.85, now, 0.18);
      this.lesliePanGain.gain.setTargetAtTime(this.params.leslie === "off" ? 0 : 0.58, now, 0.08);
    }
  }

  loadPreset(id: string): void {
    const p = presetsFor(this.vst).find((x) => x.id === id);
    if (!p) return;
    this.presetId = p.id;
    this.setParams(p.params);
  }

  randomizeSound(): void {
    const waves: WaveTableId[] = ["saw", "supersaw", "square", "triangle", "bell", "formant", "organ", "metallic"];
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    this.presetId = "custom";
    const base: Partial<VstParams> = {
      wave: pick(waves),
      waveB: pick(waves),
      morph: Number(Math.random().toFixed(2)),
      morphY: Number(Math.random().toFixed(2)),
      unison: this.vst === "moog" || this.vst === "tb303" ? 1 : 1 + Math.floor(Math.random() * 4),
      detune: Math.round(4 + Math.random() * 28),
      cutoff: Math.round(280 + Math.random() * 6800),
      resonance: Number((1 + Math.random() * 11).toFixed(1)),
      envDepth: Math.round(400 + Math.random() * 5200),
      drive: Number((Math.random() * 0.65).toFixed(2)),
      chorus: Number((Math.random() * 0.7).toFixed(2)),
      delay: Number((Math.random() * 0.45).toFixed(2)),
      reverb: Number((Math.random() * 0.6).toFixed(2)),
    };
    if (this.vst === "fm8" || this.vst === "synclavier" || this.vst === "hansa") {
      base.fmRatio = pick([1.41, 1.5, 2, 2.76, 3.14, 3.5, 4.2]);
      base.fmIndex = Math.round(160 + Math.random() * 780);
      base.fmDecay = Number((0.08 + Math.random() * 0.7).toFixed(2));
      if (this.vst === "synclavier") {
        base.drawbars = Array.from({ length: 9 }, () => Math.floor(Math.random() * 9)) as VstParams["drawbars"];
      }
    } else if (this.vst === "organ") {
      base.drawbars = Array.from({ length: 9 }, () => Math.floor(Math.random() * 9)) as VstParams["drawbars"];
      base.leslie = pick(["off", "slow", "fast"]);
      base.percussion = Number(Math.random().toFixed(2));
    } else if (this.vst === "pluck") {
      base.damping = Number((0.12 + Math.random() * 0.55).toFixed(2));
      base.brightness = Number((0.25 + Math.random() * 0.72).toFixed(2));
    }
    this.setParams(base);
  }

  noteOn(
    midi: number,
    velocity = 0.85,
    durationSec?: number,
    when = this.ctx.currentTime,
    opts?: { accent?: boolean; slide?: boolean },
  ): void {
    void this.ctx.resume();
    const isMono = this.vst === "moog" || this.vst === "tb303" || this.vst === "ms20";
    if (isMono) {
      this.voices.forEach((v) => v.stop(when));
      this.voices.clear();
    } else {
      const existing = this.voices.get(midi);
      if (existing) {
        existing.stop(when);
        this.voices.delete(midi);
      }
      if (this.voices.size >= 10) {
        const oldest = this.voices.keys().next().value;
        if (oldest !== undefined) {
          this.voices.get(oldest)?.stop(when);
          this.voices.delete(oldest);
        }
      }
    }

    const p = this.params;
    const noteMidi = midi + p.octave * 12;
    const freq = midiHz(noteMidi);
    const prevFreq = isMono && this.lastMonoMidi !== null ? midiHz(this.lastMonoMidi + p.octave * 12) : freq;
    this.lastMonoMidi = midi;
    const glideTime = opts?.slide ? Math.max(0.08, p.glide || 0.1) : p.glide;
    const accentBoost = opts?.accent ? 1.45 : 1;

    const filter = this.ctx.createBiquadFilter();
    filter.type = this.vst === "tb303" ? "lowpass" : p.filterMode;
    const baseCut = Math.max(60, Math.min(18000, p.cutoff * (this.vst === "alchemy" ? 0.55 + p.morphY * 1.1 : 1)));
    const peakCut = Math.min(19000, baseCut + p.envDepth * accentBoost * velocity);
    filter.Q.setValueAtTime(Math.min(20, p.resonance * (opts?.accent ? 1.18 : 1)), when);
    filter.frequency.setValueAtTime(baseCut, when);
    filter.frequency.linearRampToValueAtTime(peakCut, when + Math.max(0.002, p.attack));
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(60, baseCut + p.envDepth * p.sustain * 0.45),
      when + Math.max(0.002, p.attack) + Math.max(0.04, p.decay),
    );

    const voiceGain = this.ctx.createGain();
    const peak = Math.min(0.68, 0.34 * velocity * (opts?.accent ? 1.2 : 1));
    voiceGain.gain.setValueAtTime(0.0001, when);
    voiceGain.gain.linearRampToValueAtTime(peak, when + Math.max(0.003, p.attack));
    voiceGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0005, peak * Math.max(0.04, p.sustain)),
      when + Math.max(0.003, p.attack) + Math.max(0.03, p.decay),
    );

    const stoppables: AudioScheduledSourceNode[] = [];
    const bendableOscs: { node: OscillatorNode; baseDetune: number }[] = [];
    const extras: AudioNode[] = [];
    const bendCents = this.pitchBend * this.pitchBendRange * 100;

    if (this.vst === "pluck") {
      // Karplus-Strong physical string / mallet
      const key = `${Math.round(freq)}_${Math.round(p.damping * 20)}_${Math.round(p.brightness * 20)}`;
      let buf = this.karplusCache.get(key);
      if (!buf) {
        buf = buildKarplusBuffer(this.ctx, freq, p.damping, p.brightness, 2.4);
        if (this.karplusCache.size > 96) this.karplusCache.clear();
        this.karplusCache.set(key, buf);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(filter);
      src.start(when);
      stoppables.push(src);
    } else if (this.vst === "fm8") {
      // True 2-operator FM engine (Modulator -> fmGain -> Carrier.frequency)
      const carrier = this.ctx.createOscillator();
      carrier.type = "sine";
      const mod = this.ctx.createOscillator();
      mod.type = "sine";
      if (glideTime > 0.005 && prevFreq !== freq) {
        carrier.frequency.setValueAtTime(prevFreq, when);
        carrier.frequency.exponentialRampToValueAtTime(freq, when + glideTime);
        mod.frequency.setValueAtTime(prevFreq * p.fmRatio, when);
        mod.frequency.exponentialRampToValueAtTime(freq * p.fmRatio, when + glideTime);
      } else {
        carrier.frequency.setValueAtTime(freq, when);
        mod.frequency.setValueAtTime(freq * p.fmRatio, when);
      }
      const fmGain = this.ctx.createGain();
      const idx = Math.max(1, p.fmIndex * velocity * accentBoost);
      fmGain.gain.setValueAtTime(idx, when);
      fmGain.gain.exponentialRampToValueAtTime(Math.max(1, idx * 0.12), when + Math.max(0.04, p.fmDecay));
      mod.connect(fmGain).connect(carrier.frequency);
      carrier.connect(filter);
      carrier.start(when);
      mod.start(when);
      carrier.detune.setValueAtTime(bendCents, when);
      mod.detune.setValueAtTime(bendCents, when);
      bendableOscs.push({ node: carrier, baseDetune: 0 }, { node: mod, baseDetune: 0 });
      stoppables.push(carrier, mod);
      extras.push(fmGain);
    } else if (this.vst === "synclavier") {
      // NED Synclavier II Hybrid Additive Partials + Crystal FM
      const carrier = this.ctx.createOscillator();
      carrier.setPeriodicWave(buildOrganWave(this.ctx, p.drawbars));
      carrier.frequency.setValueAtTime(freq, when);
      carrier.detune.setValueAtTime(bendCents, when);
      const mod = this.ctx.createOscillator();
      mod.type = "sine";
      mod.frequency.setValueAtTime(freq * p.fmRatio, when);
      mod.detune.setValueAtTime(bendCents, when);
      const fmGain = this.ctx.createGain();
      const idx = Math.max(1, p.fmIndex * velocity * accentBoost);
      fmGain.gain.setValueAtTime(idx, when);
      fmGain.gain.exponentialRampToValueAtTime(Math.max(1, idx * 0.1), when + Math.max(0.05, p.fmDecay));
      mod.connect(fmGain).connect(carrier.frequency);
      carrier.connect(filter);
      carrier.start(when);
      mod.start(when);
      bendableOscs.push({ node: carrier, baseDetune: 0 }, { node: mod, baseDetune: 0 });
      stoppables.push(carrier, mod);
      extras.push(fmGain);
    } else if (this.vst === "wavestation") {
      // Korg Wavestation / Prophet VS 4-Corner Vector Synthesis (A: Saw, B: Bell, C: Formant, D: Metallic)
      const vx = Math.max(0, Math.min(1, p.morph));
      const vy = Math.max(0, Math.min(1, p.morphY));
      const corners: [WaveTableId, number, number][] = [
        ["saw", (1 - vx) * vy, -8],
        ["bell", vx * vy, 8],
        ["formant", (1 - vx) * (1 - vy), -14],
        ["metallic", vx * (1 - vy), 14],
      ];
      for (const [wId, wAmt, det] of corners) {
        if (wAmt < 0.02) continue;
        const o = this.ctx.createOscillator();
        o.setPeriodicWave(this.waveOf(wId));
        o.frequency.setValueAtTime(freq, when);
        o.detune.setValueAtTime(det + bendCents, when);
        const g = this.ctx.createGain();
        g.gain.value = wAmt * 0.85;
        o.connect(g).connect(filter);
        o.start(when);
        bendableOscs.push({ node: o, baseDetune: det });
        stoppables.push(o);
        extras.push(g);
      }
    } else if (this.vst === "hansa") {
      // Hansa Tonstudio Berlin 1983 Inharmonic Metallic Clang (dual inharmonic FM + metallic carrier)
      const carrier = this.ctx.createOscillator();
      carrier.setPeriodicWave(this.waveOf(p.wave));
      carrier.frequency.setValueAtTime(freq, when);
      carrier.detune.setValueAtTime(bendCents, when);
      const mod1 = this.ctx.createOscillator();
      mod1.type = "sine";
      mod1.frequency.setValueAtTime(freq * (p.fmRatio || 2.76), when);
      const mod2 = this.ctx.createOscillator();
      mod2.type = "triangle";
      mod2.frequency.setValueAtTime(freq * 1.4142, when);
      const g1 = this.ctx.createGain();
      const idx1 = Math.max(40, (p.fmIndex || 640) * velocity * accentBoost);
      g1.gain.setValueAtTime(idx1, when);
      g1.gain.exponentialRampToValueAtTime(8, when + Math.max(0.06, p.fmDecay || 0.25));
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(idx1 * 0.45, when);
      g2.gain.exponentialRampToValueAtTime(4, when + Math.max(0.05, (p.fmDecay || 0.25) * 0.7));
      mod1.connect(g1).connect(carrier.frequency);
      mod2.connect(g2).connect(carrier.frequency);
      carrier.connect(filter);
      carrier.start(when);
      mod1.start(when);
      mod2.start(when);
      bendableOscs.push({ node: carrier, baseDetune: 0 }, { node: mod1, baseDetune: 0 });
      stoppables.push(carrier, mod1, mod2);
      extras.push(g1, g2);
    } else if (this.vst === "organ") {
      // 9-Drawbar Hammond B3 additive organ + percussion click
      const osc = this.ctx.createOscillator();
      osc.setPeriodicWave(buildOrganWave(this.ctx, p.drawbars));
      osc.frequency.setValueAtTime(freq, when);
      osc.connect(filter);
      osc.start(when);
      stoppables.push(osc);

      if (p.percussion > 0.05) {
        const percOsc = this.ctx.createOscillator();
        percOsc.type = "sine";
        percOsc.frequency.setValueAtTime(freq * 3, when); // 3rd harmonic Hammond percussion
        const percGain = this.ctx.createGain();
        percGain.gain.setValueAtTime(p.percussion * 0.35 * velocity, when);
        percGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);
        percOsc.connect(percGain).connect(filter);
        percOsc.start(when);
        percOsc.stop(when + 0.11);
        stoppables.push(percOsc);
        extras.push(percGain);
      }
    } else {
      // Wavetable / Analog / Mono Ladder / Spectral XY engine
      const unisonCount = isMono ? Math.min(2, p.unison) : Math.max(1, Math.min(5, Math.round(p.unison)));
      const waveA = this.waveOf(p.wave);
      const waveB = this.waveOf(p.waveB);

      for (let u = 0; u < unisonCount; u++) {
        const spread = unisonCount === 1 ? 0 : (u / (unisonCount - 1)) * 2 - 1;
        const detuneCents = spread * p.detune;
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = spread * 0.72;
        extras.push(pan);

        const oscA = this.ctx.createOscillator();
        oscA.setPeriodicWave(waveA);
        if (glideTime > 0.005 && prevFreq !== freq) {
          oscA.frequency.setValueAtTime(prevFreq, when);
          oscA.frequency.exponentialRampToValueAtTime(freq, when + glideTime);
        } else {
          oscA.frequency.setValueAtTime(freq, when);
        }
        oscA.detune.setValueAtTime(detuneCents + bendCents, when);
        bendableOscs.push({ node: oscA, baseDetune: detuneCents });
        const gainA = this.ctx.createGain();
        gainA.gain.value = (1 - p.morph * 0.65) / Math.sqrt(unisonCount);
        oscA.connect(gainA).connect(pan).connect(filter);
        oscA.start(when);
        stoppables.push(oscA);
        extras.push(gainA);

        if (p.morph > 0.04) {
          const oscB = this.ctx.createOscillator();
          oscB.setPeriodicWave(waveB);
          const fB = this.vst === "alchemy" ? freq * (p.morphY > 0.65 ? 2 : 1) : freq;
          oscB.frequency.setValueAtTime(fB, when);
          const detB = -detuneCents * 0.8 + (this.vst === "alchemy" ? 5 : 0);
          oscB.detune.setValueAtTime(detB + bendCents, when);
          bendableOscs.push({ node: oscB, baseDetune: detB });
          const gainB = this.ctx.createGain();
          gainB.gain.value = (p.morph * 0.85) / Math.sqrt(unisonCount);
          oscB.connect(gainB).connect(pan).connect(filter);
          oscB.start(when);
          stoppables.push(oscB);
          extras.push(gainB);
        }
      }
    }

    // Per-voice LFO modulation boosted by live Mod Wheel (cutoff, pitch vibrato, or amp tremolo)
    const effLfoDepth = Math.min(1, p.lfoDepth + this.modWheel * 0.72);
    if (effLfoDepth > 0.02 && p.lfoTarget !== "pan") {
      const lfo = this.ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(Math.max(1.2, p.lfoRate + this.modWheel * 2.5), when);
      const lg = this.ctx.createGain();
      if (p.lfoTarget === "cutoff") {
        lg.gain.value = effLfoDepth * Math.min(4500, baseCut * 1.4);
        lfo.connect(lg).connect(filter.frequency);
      } else if (p.lfoTarget === "amp") {
        lg.gain.value = effLfoDepth * peak * 0.45;
        lfo.connect(lg).connect(voiceGain.gain);
      } else if (p.lfoTarget === "pitch") {
        lg.gain.value = effLfoDepth * 48;
        for (const s of stoppables) {
          if (s instanceof OscillatorNode) lfo.connect(lg).connect(s.detune);
        }
      }
      lfo.start(when);
      stoppables.push(lfo);
      extras.push(lg);
    }

    // Mellotron M400 Authentic Analog Magnetic Tape Wow & Flutter
    if (this.vst === "mellotron") {
      const flutter = this.ctx.createOscillator();
      flutter.type = "sine";
      flutter.frequency.setValueAtTime(2.4 + (midi % 5) * 0.25, when);
      const fg = this.ctx.createGain();
      fg.gain.value = 11 + p.drive * 14;
      for (const s of stoppables) {
        if (s instanceof OscillatorNode) flutter.connect(fg).connect(s.detune);
      }
      flutter.start(when);
      stoppables.push(flutter);
      extras.push(fg);
    }

    // Violator Dark Choir Air Shimmer Layer (+1 octave breathy formant harmonic)
    if (this.vst === "violator" && p.reverb > 0.35) {
      const air = this.ctx.createOscillator();
      air.setPeriodicWave(this.waveOf("formant"));
      air.frequency.setValueAtTime(freq * 2, when);
      air.detune.setValueAtTime(7 + bendCents, when);
      const ag = this.ctx.createGain();
      ag.gain.value = 0.16 * p.reverb;
      air.connect(ag).connect(filter);
      air.start(when);
      bendableOscs.push({ node: air, baseDetune: 7 });
      stoppables.push(air);
      extras.push(ag);
    }

    if (p.subLevel > 0.02 && this.vst !== "pluck") {
      const sub = this.ctx.createOscillator();
      sub.type = this.vst === "juno" ? "square" : "sine";
      sub.frequency.setValueAtTime(freq * 0.5, when);
      const sg = this.ctx.createGain();
      sg.gain.value = p.subLevel * 0.55;
      sub.connect(sg).connect(filter);
      sub.start(when);
      stoppables.push(sub);
      extras.push(sg);
    }

    filter.connect(voiceGain);
    voiceGain.connect(this.busIn);

    let stopped = false;
    const stop = (at = this.ctx.currentTime) => {
      if (stopped) return;
      stopped = true;
      const rel = Math.max(0.03, p.release);
      try {
        voiceGain.gain.cancelScheduledValues(at);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value || peak * 0.3), at);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, at + rel);
        for (const o of stoppables) o.stop(at + rel + 0.03);
      } catch {
        /* ignore */
      }
      setTimeout(() => {
        try {
          filter.disconnect();
          voiceGain.disconnect();
          for (const n of extras) n.disconnect();
        } catch {
          /* ignore */
        }
      }, (rel + 0.12) * 1000);
    };

    if (durationSec !== undefined) {
      stop(when + Math.max(0.03, durationSec));
    } else {
      this.voices.set(midi, { midi, oscs: bendableOscs, stop });
    }
  }

  noteOff(midi: number): void {
    if (this.hold) return;
    const v = this.voices.get(midi);
    if (v) {
      v.stop();
      this.voices.delete(midi);
    }
  }

  playChord(notes: number[], holdChord = false): void {
    if (holdChord) {
      this.allNotesOff();
      this.heldNotes = new Set(notes);
    }
    for (const m of notes) this.noteOn(m, 0.8);
  }

  releaseChord(notes: number[]): void {
    if (this.hold) return;
    for (const m of notes) this.noteOff(m);
  }

  allNotesOff(): void {
    this.heldNotes.clear();
    this.voices.forEach((v) => v.stop());
    this.voices.clear();
  }

  toggleSeq(): void {
    this.seqOn = !this.seqOn;
    if (this.seqOn) {
      void this.ctx.resume();
      this.nextStepTime = this.ctx.currentTime + 0.03;
      this.stepCursor = 0;
    } else {
      this.currentStep = -1;
      this.allNotesOff();
    }
  }

  inventPattern(): void {
    const scaleLen = 7;
    this.steps = Array.from({ length: 16 }, (_, i) => {
      const onBeat = i % 4 === 0;
      const offBeat = i % 2 === 1;
      const density = this.vst === "moog" || this.vst === "tb303" ? 0.62 : this.vst === "alchemy" ? 0.25 : 0.65;
      const active = onBeat ? Math.random() < 0.85 : Math.random() < (offBeat ? density * 0.72 : density);
      const deg = onBeat ? (Math.random() < 0.65 ? 0 : 4) : Math.floor(Math.random() * scaleLen);
      return {
        active,
        degree: deg,
        accent: onBeat || Math.random() < 0.25,
        slide: (this.vst === "tb303" || this.vst === "moog") && Math.random() < 0.24,
        oct: Math.random() < 0.2 ? 1 : 0,
      };
    });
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
    return { rms: Math.min(1, Math.sqrt(sum / this.scopeBuf.length) * 2.6), peak: Math.min(1, peak * 1.4) };
  }

  async sendLoopToDeck(side: "A" | "B"): Promise<void> {
    const blob = await this.exportLoopWav();
    const bytes = await blob.arrayBuffer();
    const label = `${this.vst.toUpperCase()} ${Math.round(this.bpm())}BPM ${this.camelot()}`;
    await (side === "A" ? this.engine.deckA : this.engine.deckB).load(bytes, label);
  }

  // Offline 2-bar stereo WAV loop bounce of the current 16-step sequence at active BPM & Camelot key
  async exportLoopWav(): Promise<Blob> {
    const bpm = this.bpm();
    const beatSec = 60 / bpm;
    const stepSec = beatSec * RATE_BEATS[this.params.arpRate];
    const loops = 2;
    const totalSteps = 16 * loops;
    const totalSec = totalSteps * stepSec + 0.35;
    const sr = 44100;
    const off = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

    const bus = off.createGain();
    bus.gain.value = 0.75 * this.params.volume;
    const eqL = off.createBiquadFilter();
    eqL.type = "lowshelf";
    eqL.frequency.value = 140;
    eqL.gain.value = this.params.eqLow;
    const eqH = off.createBiquadFilter();
    eqH.type = "highshelf";
    eqH.frequency.value = 5200;
    eqH.gain.value = this.params.eqHigh;
    bus.connect(eqL).connect(eqH).connect(off.destination);

    const sc = this.scaleInfo();
    const p = this.params;
    const wave = this.vst === "organ" ? buildOrganWave(off, p.drawbars) : this.waveOf(p.wave, off);

    for (let s = 0; s < totalSteps; s++) {
      const cell = this.steps[s % 16];
      if (!cell.active) continue;
      const swingOff = s % 2 === 1 ? stepSec * p.swing * 0.5 : 0;
      const when = s * stepSec + swingOff;
      const baseDeg = cell.degree % sc.intervals.length;
      const midi = sc.rootMidi + sc.intervals[baseDeg] + (cell.oct + p.octave) * 12;
      const freq = midiHz(midi);
      const dur = Math.max(0.06, stepSec * (cell.slide ? 1.15 : 0.78));
      const vel = cell.accent ? 0.95 : 0.68;

      const flt = off.createBiquadFilter();
      flt.type = this.vst === "tb303" ? "lowpass" : p.filterMode;
      flt.Q.value = Math.min(18, p.resonance);
      flt.frequency.setValueAtTime(Math.max(80, p.cutoff), when);
      flt.frequency.linearRampToValueAtTime(Math.min(18000, p.cutoff + p.envDepth * vel), when + Math.max(0.003, p.attack));
      flt.frequency.exponentialRampToValueAtTime(Math.max(80, p.cutoff), when + dur);

      const g = off.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.42 * vel, when + Math.max(0.003, p.attack));
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur + Math.min(0.25, p.release));

      if (this.vst === "pluck") {
        const src = off.createBufferSource();
        src.buffer = buildKarplusBuffer(off, freq, p.damping, p.brightness, dur + 0.3);
        src.connect(flt).connect(g).connect(bus);
        src.start(when);
      } else if (this.vst === "fm8") {
        const car = off.createOscillator();
        const mod = off.createOscillator();
        car.frequency.setValueAtTime(freq, when);
        mod.frequency.setValueAtTime(freq * p.fmRatio, when);
        const fg = off.createGain();
        fg.gain.setValueAtTime(Math.max(1, p.fmIndex * vel), when);
        fg.gain.exponentialRampToValueAtTime(1, when + Math.max(0.05, p.fmDecay));
        mod.connect(fg).connect(car.frequency);
        car.connect(flt).connect(g).connect(bus);
        car.start(when);
        mod.start(when);
        car.stop(when + dur + 0.25);
        mod.stop(when + dur + 0.25);
      } else {
        const osc = off.createOscillator();
        osc.setPeriodicWave(wave);
        osc.frequency.setValueAtTime(freq, when);
        osc.connect(flt).connect(g).connect(bus);
        osc.start(when);
        osc.stop(when + dur + 0.25);
      }
    }

    const rendered = await off.startRendering();
    return encodeMonoStereoWav(rendered.getChannelData(0), rendered.getChannelData(1), sr);
  }

  private startClock(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      const now = this.ctx.currentTime;
      const bpm = this.bpm();
      const beatSec = 60 / bpm;

      const targetDel = Math.min(1.8, Math.max(0.08, beatSec * 0.75));
      if (Math.abs(this.delayNode.delayTime.value - targetDel) > 0.008) {
        this.delayNode.delayTime.setTargetAtTime(targetDel, now, 0.05);
      }

      if (this.params.sidechain > 0.02) {
        const d = this.activeDeck();
        const tRef = d && d.playing ? d.position() : now;
        const beatIdx = Math.floor(tRef / beatSec);
        if (beatIdx !== this.lastBeatTick) {
          this.lastBeatTick = beatIdx;
          const duck = Math.max(0.06, 1 - this.params.sidechain);
          this.sideGain.gain.cancelScheduledValues(now);
          this.sideGain.gain.setValueAtTime(duck, now);
          this.sideGain.gain.exponentialRampToValueAtTime(1, now + Math.min(0.45, beatSec * 0.68));
        }
      } else if (this.sideGain.gain.value < 0.99) {
        this.sideGain.gain.setTargetAtTime(1, now, 0.03);
      }

      if (!this.seqOn) return;
      const stepSec = beatSec * RATE_BEATS[this.params.arpRate];
      while (this.nextStepTime < now + 0.08) {
        const idx = this.stepCursor % 16;
        const cell = this.steps[idx];
        this.currentStep = idx;
        if (cell.active) {
          const swingOffset = idx % 2 === 1 ? stepSec * this.params.swing * 0.48 : 0;
          const trigTime = this.nextStepTime + swingOffset;
          const sc = this.scaleInfo();
          const baseDegree = cell.degree % sc.intervals.length;
          const root = sc.rootMidi + sc.intervals[baseDegree] + cell.oct * 12;
          const vel = cell.accent ? 0.96 : 0.68;
          const dur = Math.max(0.06, stepSec * (cell.slide ? 1.18 : this.vst === "alchemy" ? 1.8 : 0.78));
          const noteOpts = { accent: cell.accent, slide: cell.slide };
          if (this.params.arpMode === "chord") {
            const third = sc.rootMidi + sc.intervals[(baseDegree + 2) % sc.intervals.length] + (baseDegree + 2 >= sc.intervals.length ? 12 : 0);
            const fifth = sc.rootMidi + sc.intervals[(baseDegree + 4) % sc.intervals.length] + (baseDegree + 4 >= sc.intervals.length ? 12 : 0);
            this.noteOn(root, vel * 0.85, dur, trigTime, noteOpts);
            this.noteOn(third, vel * 0.75, dur, trigTime, noteOpts);
            this.noteOn(fifth, vel * 0.75, dur, trigTime, noteOpts);
          } else {
            let note = root;
            if (this.params.arpMode === "up") note = root + (idx % 3 === 1 ? 7 : idx % 3 === 2 ? 12 : 0);
            else if (this.params.arpMode === "down") note = root + (idx % 3 === 0 ? 12 : idx % 3 === 1 ? 7 : 0);
            else if (this.params.arpMode === "updown") note = root + [0, 7, 12, 7][idx % 4];
            else if (this.params.arpMode === "random") note = sc.rootMidi + sc.intervals[Math.floor(Math.random() * sc.intervals.length)] + (Math.random() < 0.3 ? 12 : 0);
            this.noteOn(note, vel, dur, trigTime, noteOpts);
          }
        }
        this.nextStepTime += stepSec;
        this.stepCursor = (this.stepCursor + 1) % 16;
      }
    }, 25);
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.restoreDeckStem();
    this.allNotesOff();
    try {
      this.lfoOsc.stop();
      this.leslieLfo.stop();
      this.masterGain.disconnect();
      this.analyser.disconnect();
    } catch {
      /* ignore */
    }
  }
}

const instances = new WeakMap<DJEngine, Partial<Record<VstKind, VstInstance>>>();

export function vstOf(engine: DJEngine, vst: VstKind): VstInstance {
  let map = instances.get(engine);
  if (!map) {
    map = {};
    instances.set(engine, map);
  }
  if (!map[vst]) {
    map[vst] = new VstInstance(engine, vst);
  }
  return map[vst]!;
}
