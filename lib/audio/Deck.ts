import { FxChain } from "../fxPlugs";
import { changeLoop, cueInTime, jumpTo, wrap } from "../loopMath";
import { findCues, loadCues, onCues, saveCues } from "../deckCues";
import { onModuleGate } from "./moduleGate";
import { bufferBytes, toMB, type DeckMem } from "@/lib/memoryPlan";
import type { StemNotes } from "@/lib/stemNotes";
import { NOTES_REV } from "@/lib/stemNotesPure";
import { alignLegacyNotes } from "./jamPrecision";
import type { FxMap } from "../fxAnalysis";
import type { StemMap } from "@/lib/stemAnalysis";
import { getMemLevel } from "@/lib/memoryGovernor";
import { detectBPM, buildWaveformPeaks } from "./bpm";
import { detectKey, transposeKey, KeyResult } from "./key";
import { FXRack, FX_LIST, FxName, DECK_FX, STEM_FX } from "./FXRack";
import { Retouch } from "./Retouch";
import { Rack, RackPreset } from "./Rack";
import { sha1Hex16 } from "./stemHash";
import { PitchShifter } from "./PitchShifter";
import { CROWD_DEFAULTS, VirtualCrowd, type CrowdOpts } from "./virtualCrowd";
import type { ClockInfo } from "./stepClock";
import { guess as guessBeat } from "web-audio-beat-detector";
import { emitDj } from "./djEvents";
import { equalPower } from "../remixTransitions";
import { Spatial8D, type Spatial8DOpts } from "./spatial8d";

// synthesized white-noise impulse response for the shared per-stem reverb
// send bus — same technique as the Rack's own "reverb" module.
export function makeReverbImpulse(ctx: BaseAudioContext, decay: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * decay));
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
  }
  return buf;
}

// WaveShaper curve for the per-stem Drive knob: tanh soft-clip, normalized so
// the loudest sample stays at unity gain even as drive increases. amt<=0 is
// exactly transparent (identity curve) so a stem at 0% drive is untouched.
export function driveCurve(amt: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(n);
  const k = 1 + amt * 30;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = amt <= 0.001 ? x : Math.tanh(k * x) / norm;
  }
  return curve;
}

// bipolar stem filter: -1..0 lowpass, 0 neutral, 0..1 highpass
export function applyStemFilter(filt: BiquadFilterNode, x: number): void {
  if (Math.abs(x) < 0.02) {
    filt.type = "allpass";
    filt.frequency.value = 20000;
    return;
  }
  if (x < 0) {
    filt.type = "lowpass";
    filt.frequency.value = 20000 * Math.pow(40 / 20000, -x);
  } else {
    filt.type = "highpass";
    filt.frequency.value = 20 * Math.pow(12000 / 20, x);
  }
  filt.Q.value = 1 + Math.abs(x) * 6;
}

// full snapshot of a deck's mixer/FX controls — saved per track in the library
export interface DeckSettings {
  trim: number;
  volume: number;
  low: number;
  mid: number;
  high: number;
  filter: number; // bipolar -1..1
  pitch: number; // percent
  fx: Partial<Record<FxName, number>>;
  fxp?: Partial<Record<FxName, { beat: number; p1: number; p2: number }>>; // DJ FX beat division + params; old saves lack it
  retouch?: Record<string, number>; // sound retouch settings; old saves lack it
  hot?: (number | null)[]; // hot cue positions in seconds (4 slots); old saves lack it
  rack?: RackPreset; // serial DSP rack state (optional: old saves won't have it)
}

// One DJ deck: load -> trim -> 3-band EQ -> filter -> (dry + delay FX) -> volume -> output.
export class Deck {
  readonly ctx: AudioContext;
  readonly output: GainNode; // connect this to the mixer channel

  private buffer: AudioBuffer | null = null;
  private rawBlob: Blob | null = null; // the source file, kept as a Blob so Chromium can page it to disk instead of RAM
  private activeSources: AudioBufferSourceNode[] = []; // 1 in normal mode, N in stem mode

  // bumped on every load()/_streamSetup()/unload() — every async stem call
  // (probeStems/prefetchStems/ensureStems) captures it before its first await
  // and checks it again at each resolution point, so a slow response for a
  // track the user has since swapped out on this deck can't write stale
  // names/buffers/hash over whatever's actually loaded now.
  private loadGen = 0;

  // ---------- streaming fast-path (phase 1 of two-phase loading) ----------
  // While a long file is being decoded in the background, a MediaElementSource
  // lets the browser stream/play it immediately through the same effects chain.
  // Once decodeAudioData + peak/BPM analysis finishes the source hot-swaps to
  // the full AudioBuffer so scratch/loop/every feature works normally (phase 2).
  private mediaEl: HTMLAudioElement | null = null;
  private mediaElSrc: MediaElementAudioSourceNode | null = null;
  static maxDecodeSec = 20 * 60; // above this, play straight from the streaming <audio> element: no full decode (a 3 h set would need >4 GB of RAM)
  // true while we're in phase 1 (streaming preview, full decode still in flight)
  private _bufferLoading = false;
  private _streamOnly = false;
  get bufferLoading(): boolean { return this._bufferLoading; }
  get streamOnly(): boolean { return this._streamOnly; }
  // decoded stem i of the loaded track (null when not separated), for the sampler
  getStemBuffer(i: number): AudioBuffer | null { return this.stemBuffers[i] ?? null; }
  // stems a machine has replaced for good (lib/audio/stemGraft.ts), until the original is asked back or another song is loaded: every module reads the new ones
  readonly engraved = new Set<number>();
  engrave(list: readonly (readonly [number, AudioBuffer])[]): void {
    const next = [...this.stemBuffers]; for (const [i, b] of list) { next[i] = b; this.engraved.add(i); } this.stemBuffers = next;
    if (this.stemsActive) { if (this._playing) this.goOn(this.position()); } else this.setStemsActive(true);
  }
  async bringBackStems(): Promise<void> { // read again from the server's disk
    const list = [...this.engraved]; if (!list.length || !this.stemHash) return; const gen = this.loadGen, hash = this.stemHash;
    const bufs = await this.decodeStems(list.map((i) => this.stemNames[i]), (n) => `/api/stems/${hash}/${n}?model=${this.stemModel}${this.stemOptsQS()}`, gen); if (gen !== this.loadGen || hash !== this.stemHash || !this.stemReady) return;
    this.engrave(list.map((i, k) => [i, bufs[k]] as const)); this.engraved.clear();
  }

  private cleanupMediaEl() {
    if (this.mediaElSrc) { try { this.mediaElSrc.disconnect(); } catch {} this.mediaElSrc = null; }
    if (this.mediaEl) {
      this.mediaEl.pause();
      if (this.mediaEl.src.startsWith("blob:")) URL.revokeObjectURL(this.mediaEl.src);
      this.mediaEl.src = "";
      this.mediaEl = null;
    }
    this._bufferLoading = false;
  }
  // -------------------------------------------------------------------------

  // stem separation (Demucs). The model decides the channel count:
  //   htdemucs / htdemucs_ft / fission -> 4 (drums/bass/other/vocals)
  //   htdemucs_6s            -> 6 (+ guitar/piano)
  static readonly STEM_MAX = 6;
  // false while a deck plays: separation would make the audio stutter, so it waits for pause
  private life = new AbortController();
  private playbackGate: () => boolean = () => true;
  setPlaybackGate(fn: () => boolean): void {
    this.playbackGate = fn;
  }
  private stemBuffers: (AudioBuffer | null)[] = []; // length === stemNames.length when loaded
  private stemGains: GainNode[] = []; // STEM_MAX gains, all summed into stemBus
  private stemSynthIn: GainNode[] = []; // per-stem input for the DJ synth, feeds the stem's filter
  private synthRoute: { src: AudioNode; dst: AudioNode } | null = null; // synth output and its master bus
  private synthStem: number | null = null; // stem currently replaced by the synth
  private static synthHolder: Deck | null = null; // only one deck can hold the synth at a time
  private synthStemVol = 1; // volume the replaced stem had before the synth took its place
  private synthKeep = false; // DOUBLER: the stem keeps playing under the synth
  private stemAnalysers: AnalyserNode[] = []; // per-stem level taps for the LED meters
  private stemMeterBuf = new Float32Array(256); // reusable scratch for RMS reads
  private stemEnv: number[] = []; // smoothed per-stem meter level (VU-style ballistics)
  private stemBus!: GainNode; // sum of the stem gains, carries the makeup gain
  private fxInGate!: GainNode; // what enters the FX unit; muted for an echo-out drop
  private pumpLast = -1; // ctx time of the last beat already pumped
  private pumpTimer: ReturnType<typeof setInterval> | null = null;
  stemMakeup = true; // auto-compensate level when stem faders are pulled down
  stemNames: string[] = []; // active stem labels (drives the fader count)
  stemModel: "htdemucs" | "htdemucs_ft" | "htdemucs_6s" | "fission" = "htdemucs";
  stemUltra = false; // extra-precision Demucs pass (shifts≥2, overlap 0.25) — several× slower
  stemLossless = false; // cache/serve stems as WAV instead of MP3
  stemDenoiseVocals = false; // ffmpeg noise-reduction pass on the vocals stem
  // Stems prepared in advance (Préparation) sit in the server cache under THEIR variant (e.g. htdemucs_ultra_wav).
  // adoptPreparedStems() points the deck at that variant for the loaded track; the user's own settings are kept
  // aside and come back as soon as another track is loaded or the user changes a setting by hand.
  private preparedHash = "";
  private stemOptsSaved: { model: Deck["stemModel"]; ultra: boolean; lossless: boolean; denoise: boolean } | null = null;
  private _stemsActive = false; // play the stems (with per-stem gain) instead of the full mix
  get stemsActive(): boolean { return this._stemsActive; }
  set stemsActive(on: boolean) {
    this._stemsActive = on;
    this.rack.setStemsLive(on ? this.stemNames.length : 0); // effects aimed at a stem move onto it
  }
  // sticks across track loads (unlike stemsActive, which clearStems() resets) so
  // that once a DJ turns stems on for a deck, every track queued into it next —
  // e.g. the "cued" side during an A→B→A relay — gets separated ahead of time
  // instead of waiting for a STEMS click after it's already live
  stemsWanted = false;
  stemVol: number[] = []; // one entry per active stem
  stemStatus: "none" | "prefetching" | "working" | "ready" | "error" | "blocked" = "none";
  // 0..100 while a separation is actively running/queued server-side for the
  // currently-loading track (working or prefetching); null the rest of the
  // time — see pollStemProgress()/stopStemProgressPoll() below.
  stemProgress: number | null = null;
  private stemProgressTimer: ReturnType<typeof setInterval> | null = null;
  stemCached = false; // server already has the stems on disk -> loading is instant
  analysisPending = false; // the server is still making this song's notes or voice analysis: they are read again every 4 s
  stemNotes: StemNotes | null = null; // MIDI notes of the song (never played: they only time the effects)
  stemMap: StemMap | null = null; // peaks, slow parts and blanks of the song (made when its stems were prepared)
  fxMap: FxMap | null = null; // spectra, loudness and sung phrase ends of the song, for the effects (made once from its stems)
  stemHash = ""; // server content hash of the loaded track (for the library badge)
  // shared per-stem effect SENDS (Reverb / Delay) — independent of the Rack
  // DSP splice above: every stem gets its own send amount into one shared
  // reverb bus and one shared delay bus, like sends on a real mixer, so e.g.
  // vocals can sit wetter than drums while everything keeps playing together
  // (a send blends a stem WITH an effect; the Rack splice routes a stem
  // THROUGH one instead).
  stemReverbSend: number[] = []; // 0..1 per stem, public read for the UI
  stemDelaySend: number[] = [];
  stemFxVol: number[] = []; // 0..1 per stem: level of this stem's reverb and delay returns (starts at 40%)
  private stemReverbSendGain: GainNode[] = [];
  private stemDelaySendGain: GainNode[] = [];
  private stemReverbConv!: ConvolverNode;
  private stemReverbReturn!: GainNode;
  private stemDelayNode!: DelayNode;
  private stemDelayFb!: GainNode;
  private stemDelayReturn!: GainNode;

  // dedicated per-stem FX — unlike the shared Rack splice above (one pedalboard,
  // spliced onto whichever stems are "targeted"), these live directly in each
  // stem's own signal path: turning the knob IS the effect, no separate
  // targeting step, and each stem can run a totally different setting at once.
  stemFilterX: number[] = []; // -1..1 bipolar: <0 lowpass sweep, 0 bypass, >0 highpass sweep
  stemDriveAmt: number[] = []; // 0..1 soft-clip saturation amount
  private stemFilter: BiquadFilterNode[] = [];
  private stemDrive: WaveShaperNode[] = [];
  // per-stem output point (after the optional per-stem DJ FX rack); this is what gets routed to stemBus or the shared Rack
  private stemOut: GainNode[] = [];
  private stemSpatial: Spatial8D[] = []; // 8D orbit of each stem, between its FX and the Rack
  private stemPre: GainNode[] = []; // per-stem pre-fader tap: the sources play here, then into stemGains
  // per-stem DJ FX pedalboard, created on first use (see stemFxRack)
  private stemDjFx: (FXRack | null)[] = [];

  private trim: GainNode;
  private low: BiquadFilterNode;
  private mid: BiquadFilterNode;
  private high: BiquadFilterNode;
  private filter: BiquadFilterNode;
  private fx: FXRack;
  private retouch: Retouch;
  readonly rack: Rack; // serial studio DSP rack (compressor, drive, delay, …)
  private volume: GainNode;
  private analyser: AnalyserNode;

  // crowd / ambience reducer (mid-side). Diffuse crowd noise, applause and room
  // tone are decorrelated between L/R (they live in the "side" signal); the lead
  // vocal, kick and bass sit centre ("mid"). Attenuating the side strips crowd
  // from a live single while keeping the performance. 0 = stereo untouched,
  // 1 = full mono (sides removed).
  crowd = 0;
  // PUBLIC: a virtual concert crowd added under the deck (see virtualCrowd.ts), 0 = off
  audience = 0;
  audienceOpts: CrowdOpts = { ...CROWD_DEFAULTS }; // venue and what the crowd does
  private audienceFx: VirtualCrowd | null = null;
  private crowdIn!: GainNode;
  private crowdOut!: GainNode;
  private crowdStraight: GainNode[] = []; // L->L, R->R  (gain a = 1 - k/2)
  private crowdCross: GainNode[] = []; // R->L, L->R    (gain b = k/2)

  // Auto-Tune (pitch correction). A monophonic AudioWorklet snaps the lead pitch
  // to the chosen scale; best on a solo vocal. Loaded lazily on first enable so
  // it costs nothing when off. Bypassed by crossfading bypass/wet gains.
  autotuneOn = false;
  autotuneAmount = 1; // 0 = none, 1 = full snap
  autotuneRetune = 0.2; // 0 = instant/robotic, 1 = smooth glide
  autotuneKey = 0; // 0..11 (C..B)
  autotuneScale: "chromatic" | "major" | "minor" = "chromatic";
  private autotuneNode: AudioWorkletNode | null = null;
  private autotuneIn!: GainNode;
  private autotuneOut!: GainNode;
  private autotuneBypass!: GainNode;
  private autotuneWet!: GainNode;
  private autotuneLoading = false;
  private static moduleAdded = new WeakMap<BaseAudioContext, Promise<void>>();

  // playback bookkeeping
  private startCtxTime = 0;
  private startOffset = 0;
  private pausedAt = 0;
  private rate = 1;
  private scratchMult = 1; // momentary scratch/pitch-bend, springs back to 1
  private _playing = false;

  // Master Tempo (Key Lock) & Quantize (Beatgrid)
  keyLock = false; // preserves track pitch when pitch fader / tempo changes
  keyShift = 0; // semitones added on top of the key-lock compensation, -6..+6
  readonly slipGate: GainNode; // the song, silenced while the Scratch module plays its record
  readonly sliceGate: GainNode; // normal deck sound level, ducked by the slicer
  private keyShifter: PitchShifter | null = null;
  private keyShifterIn!: GainNode;
  private keyShifterOut!: GainNode;
  private keyShifterBypass!: GainNode;
  private keyShifterWet!: GainNode;

  quantize = true; // snaps play, cue and loop points to the nearest beat boundary
  beatGridOffset = 0; // phase offset in seconds to first beat

  // metadata
  name = "";
  duration = 0;
  bpm = 0;
  key: KeyResult | null = null; // musical key + Camelot notation, for harmonic mixing
  peaks: Float32Array = new Float32Array(0);
  cuePoint = 0;
  hotCues: (number | null)[] = [null, null, null, null]; // four performance cue points, seconds
  // original YouTube link of the loaded track (empty for uploads / Audius) —
  // lets the deck hand the track off to the MP3 converter.
  sourceLink = "";
  // cover art (data/URL) of the loaded single, shown on the deck while it plays.
  coverArt = "";
  // identity of the library track this audio came from (set by the library after
  // load) so the deck can offer "save to a playlist" for whatever is loaded.
  // null when the audio was loaded directly via the deck's own file picker.
  origin: {
    id: string;
    source: "local" | "youtube" | "audius" | "soundcloud" | "deezer" | "spotify";
    url?: string;
    art?: string;
  } | null = null;
  // loading lifecycle: true while a track is being fetched/decoded for this deck
  // (between the click and "ready to play"). The panel shows a progress bar.
  loading = false;
  loadStartedAt = 0;

  // loop
  private loopActive = false;
  private loopStart = 0;
  private loopEnd = 0;
  // per-stem beat loop — independent of the whole-deck loop above. Each stem
  // plays on its own AudioBufferSourceNode (see activeSources), so its loop
  // points can be set live without touching the other stems at all.
  // public: the panel derives its "is this stem looping" display straight from
  // this array (+ stemLoopBeatsVal below) instead of a separate mirrored
  // useState, so the UI can never show a loop as engaged when the deck-side
  // call actually no-op'd.
  stemLoopActive: boolean[] = [];
  private stemLoopStart: number[] = [];
  private stemLoopEnd: number[] = [];
  private stemLoopWrapTimer: (ReturnType<typeof setTimeout> | null)[] = [];
  private stemLoopWrapCount: number[] = []; // wraps seen since engagement — drives Roll mode
  // public so the UI can read/adjust these live, per stem
  stemLoopSmoothMs: number[] = []; // 0..80ms fade applied right at each loop seam ("smooth" boundary)
  stemLoopRollAt: (number | null)[] = []; // auto-release after N wraps; null = stays locked until cleared
  // nominal loop length in beats (the exact value the UI asked for — e.g. 1/4,
  // 2, 8) — kept alongside the derived stemLoopStart/End times so the panel can
  // show which preset is engaged without recomputing it from times/bpm, which
  // would drift out of sync with the ½/×2 preset ladder after float rounding.
  stemLoopBeatsVal: (number | null)[] = [];
  // whole-track repeat: restart the song automatically when it reaches the end
  repeat = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const C = () => ctx.createGain();

    this.trim = C();
    this.volume = C();
    this.output = C();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.78;

    this.low = ctx.createBiquadFilter();
    this.low.type = "lowshelf";
    this.low.frequency.value = 200;
    this.mid = ctx.createBiquadFilter();
    this.mid.type = "peaking";
    this.mid.frequency.value = 1000;
    this.mid.Q.value = 0.8;
    this.high = ctx.createBiquadFilter();
    this.high.type = "highshelf";
    this.high.frequency.value = 4000;

    this.filter = ctx.createBiquadFilter();
    this.filter.type = "allpass"; // bypass at center
    this.filter.frequency.value = 20000;

    this.fx = new FXRack(ctx, DECK_FX);
    this.retouch = new Retouch(ctx);
    this.fx.setClock(() => this.fxClock());
    this.rack = new Rack(ctx);
    this.rack.setClock(() => this.fxClock()?.bpm ?? 0, () => (this._playing && this.bpm > 0 ? (this.position() - this.beatGridOffset) / (60 / this.bpm) : null));

    // per-stem gains (up to STEM_MAX) sum into a shared stem bus, which feeds
    // trim. The bus carries an automatic makeup gain: as you pull stem faders
    // down, it boosts to keep the overall level roughly constant (a muted stem
    // shouldn't make the whole deck quieter). The rest of the chain — EQ, filter,
    // FX, volume — is identical whether we play the full mix or N stems.
    this.stemBus = C();
    this.stemBus.connect(this.trim);

    // shared reverb/delay send buses — built once per deck, always present;
    // each stem's SEND gain (below) starts at 0 so this is silent until raised.
    this.stemReverbConv = ctx.createConvolver();
    this.stemReverbConv.buffer = makeReverbImpulse(ctx, 2.4);
    this.stemReverbReturn = C();
    this.stemReverbReturn.gain.value = 1.3;
    this.stemReverbConv.connect(this.stemReverbReturn);
    this.stemReverbReturn.connect(this.stemBus);

    this.stemDelayNode = ctx.createDelay(1.5);
    this.stemDelayNode.delayTime.value = 0.375;
    this.stemDelayFb = C();
    this.stemDelayFb.gain.value = 0.35;
    this.stemDelayNode.connect(this.stemDelayFb);
    this.stemDelayFb.connect(this.stemDelayNode);
    this.stemDelayReturn = C();
    this.stemDelayReturn.gain.value = 1;
    this.stemDelayNode.connect(this.stemDelayReturn);
    this.stemDelayReturn.connect(this.stemBus);

    for (let i = 0; i < Deck.STEM_MAX; i++) {
      const g = C();
      this.stemGains.push(g);
      const pre = C();
      pre.connect(g);
      this.stemPre.push(pre);

      // dedicated per-stem FX, always live: g -> filter -> drive -> stemBus
      // (or -> rack.input, if this stem is later targeted for the shared
      // pedalboard — the Rack effects aimed at this stem sit AFTER this pair).
      const filt = ctx.createBiquadFilter();
      filt.type = "allpass";
      filt.frequency.value = 20000;
      const drive = ctx.createWaveShaper();
      drive.curve = driveCurve(0);
      drive.oversample = "2x";
      g.connect(filt);
      filt.connect(drive);
      const out = C();
      drive.connect(out);
      const ins = this.rack.stemInsert(i); // the Rack effects aimed at this stem
      // 8D: the stem can orbit around the listener's head (binaural); transparent while off
      const spatial = new Spatial8D(ctx, () => this.fxClock()?.bpm ?? this.bpm, i + 1,
        // beat position (frozen while paused, so the orbit stops with the record); null without tempo -> free run
        () => (this.bpm > 0 ? (this.position() - this.beatGridOffset) / (60 / this.bpm) : null));
      out.connect(spatial.input);
      spatial.output.connect(ins.input);
      this.stemSpatial.push(spatial);
      ins.output.connect(this.stemBus); this.fxAt.push(ins.output);
      this.stemOut.push(out);
      this.stemDjFx.push(null);
      const synthIn = C();
      synthIn.connect(filt);
      this.stemSynthIn.push(synthIn);
      this.stemFilter.push(filt);
      this.stemFilterX.push(0);
      this.stemDrive.push(drive);
      this.stemDriveAmt.push(0);

      // post-fader (post-FX) tap for the per-stem LED meter
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      an.smoothingTimeConstant = 0.6;
      drive.connect(an);
      this.stemAnalysers.push(an);
      this.stemEnv.push(0);

      const rSend = C();
      rSend.gain.value = 0;
      drive.connect(rSend);
      rSend.connect(this.stemReverbConv);
      this.stemReverbSendGain.push(rSend);
      this.stemReverbSend.push(0);

      const dSend = C();
      dSend.gain.value = 0;
      drive.connect(dSend);
      dSend.connect(this.stemDelayNode);
      this.stemDelaySendGain.push(dSend);
      this.stemDelaySend.push(0);
      this.stemFxVol.push(0.4);

      this.stemLoopWrapTimer.push(null);
      this.stemLoopWrapCount.push(0);
      this.stemLoopSmoothMs.push(10); // a light 10ms fade by default — on, but subtle
      this.stemLoopRollAt.push(null); // Lock by default (no auto-release)
      this.stemLoopBeatsVal.push(null);
    }

    // crowd / ambience reducer: a per-channel mix matrix that scales the side
    // signal. outL = a·L + b·R, outR = a·R + b·L, with a = 1-k/2, b = k/2.
    // Force the input to stereo so mono tracks up-mix cleanly (speakers, not
    // discrete) before the split — otherwise the right channel would go silent.
    this.crowdIn = C();
    this.crowdIn.channelCount = 2;
    this.crowdIn.channelCountMode = "explicit";
    this.crowdIn.channelInterpretation = "speakers";
    this.crowdOut = C();
    const split = ctx.createChannelSplitter(2);
    const merge = ctx.createChannelMerger(2);
    const ll = C(), rr = C(), rl = C(), lr = C();
    ll.gain.value = 1; rr.gain.value = 1; // a = 1 at k=0
    rl.gain.value = 0; lr.gain.value = 0; // b = 0 at k=0
    this.crowdStraight = [ll, rr];
    this.crowdCross = [rl, lr];
    this.crowdIn.connect(split);
    split.connect(ll, 0); ll.connect(merge, 0, 0); // L -> outL
    split.connect(rl, 1); rl.connect(merge, 0, 0); // R -> outL
    split.connect(rr, 1); rr.connect(merge, 0, 1); // R -> outR
    split.connect(lr, 0); lr.connect(merge, 0, 1); // L -> outR
    merge.connect(this.crowdOut);

    // Auto-Tune insert sits right after trim, before the EQ, so it corrects a
    // clean signal. Until the worklet loads (or when off) audio passes through
    // the bypass gain; the wet path is wired in once the node exists.
    this.autotuneIn = C();
    this.autotuneOut = C();
    this.autotuneBypass = C();
    this.autotuneWet = C();
    this.autotuneBypass.gain.value = 1;
    this.autotuneWet.gain.value = 0;
    this.autotuneIn.connect(this.autotuneBypass);
    this.autotuneBypass.connect(this.autotuneOut);

    // Key Lock (Master Tempo) insert — compensates pitch shift when rate changes
    this.keyShifterIn = C();
    this.keyShifterOut = C();
    this.keyShifterBypass = C();
    this.keyShifterWet = C();
    this.keyShifterBypass.gain.value = 1;
    this.keyShifterWet.gain.value = 0;
    this.keyShifterIn.connect(this.keyShifterBypass);
    this.keyShifterBypass.connect(this.keyShifterOut);

    // signal chain: trim -> autotune -> keyLock -> EQ -> filter -> FX -> volume -> crowd -> analyser -> out
    this.sliceGate = C();
    this.slipGate = C();
    this.trim.connect(this.slipGate);
    this.slipGate.connect(this.sliceGate);
    this.sliceGate.connect(this.autotuneIn);
    this.autotuneOut.connect(this.keyShifterIn);
    this.keyShifterOut.connect(this.low);
    this.low.connect(this.mid);
    this.mid.connect(this.high);
    this.high.connect(this.filter);
    this.filter.connect(this.retouch.input);
    this.fxInGate = C();
    this.retouch.output.connect(this.fxInGate);
    this.fxInGate.connect(this.fx.input);
    this.fx.output.connect(this.rack.input);
    onCues((name, cues) => { if (name === this.name) this.hotCues = cues; }, this.life.signal); // moved in the Préparation while the song plays here
    onModuleGate("fxpad", (open) => { if (!open) this.fx.resetAll(); }, this.life.signal);
    this.rack.output.connect(this.volume);
    this.volume.connect(this.crowdIn);
    this.crowdOut.connect(this.analyser);
    this.analyser.connect(this.output);
  }

  // 0 = off (stereo untouched), 1 = max crowd/ambience removal (full mono).
  setCrowd(k: number) {
    this.crowd = Math.min(1, Math.max(0, k));
    const a = 1 - this.crowd / 2;
    const b = this.crowd / 2;
    for (const g of this.crowdStraight) g.gain.value = a;
    for (const g of this.crowdCross) g.gain.value = b;
  }

  // ---- Auto-Tune ----
  // the absolute pitch classes the corrector is allowed to snap to
  private static SCALE_DEGREES: Record<Deck["autotuneScale"], number[]> = {
    chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
  };

  // build + wire the worklet node the first time Auto-Tune is switched on
  private async ensureAutotuneNode(): Promise<void> {
    if (this.autotuneNode || this.autotuneLoading) return;
    if (!this.ctx.audioWorklet) return; // unsupported browser
    this.autotuneLoading = true;
    try {
      let p = Deck.moduleAdded.get(this.ctx);
      if (!p) {
        p = this.ctx.audioWorklet.addModule("/autotune-worklet.js");
        Deck.moduleAdded.set(this.ctx, p);
      }
      await p;
      if (this.autotuneNode) return;
      const node = new AudioWorkletNode(this.ctx, "autotune", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 2,
        channelCountMode: "explicit",
        channelInterpretation: "speakers",
        outputChannelCount: [2],
      });
      this.autotuneNode = node;
      this.autotuneIn.connect(node);
      node.connect(this.autotuneWet);
      this.autotuneWet.connect(this.autotuneOut);
      this.pushAutotuneParams();
    } catch (e) {
      console.error("[autotune]", e);
    } finally {
      this.autotuneLoading = false;
      this.applyAutotuneMix();
    }
  }

  private pushAutotuneParams() {
    const node = this.autotuneNode;
    if (!node) return;
    const amp = node.parameters.get("amount");
    const ret = node.parameters.get("retune");
    if (amp) amp.value = this.autotuneAmount;
    if (ret) ret.value = this.autotuneRetune;
    const key = ((this.autotuneKey % 12) + 12) % 12;
    const classes = Deck.SCALE_DEGREES[this.autotuneScale].map((d) => (d + key) % 12);
    node.port.postMessage({ type: "scale", classes });
  }

  // crossfade dry/wet based on the on flag + whether the node has loaded
  private applyAutotuneMix() {
    if (!this.autotuneBypass) return;
    const wet = this.autotuneOn && this.autotuneNode ? 1 : 0;
    const t = this.ctx.currentTime;
    this.autotuneWet.gain.setTargetAtTime(wet, t, 0.01);
    this.autotuneBypass.gain.setTargetAtTime(1 - wet, t, 0.01);
  }

  setAutotune(on: boolean) {
    this.autotuneOn = on;
    if (on) void this.ensureAutotuneNode();
    this.applyAutotuneMix();
  }

  setAutotuneAmount(v: number) {
    this.autotuneAmount = Math.min(1, Math.max(0, v));
    const amp = this.autotuneNode?.parameters.get("amount");
    if (amp) amp.value = this.autotuneAmount;
  }

  setAutotuneRetune(v: number) {
    this.autotuneRetune = Math.min(1, Math.max(0, v));
    const ret = this.autotuneNode?.parameters.get("retune");
    if (ret) ret.value = this.autotuneRetune;
  }

  setAutotuneScale(key: number, scale: Deck["autotuneScale"]) {
    this.autotuneKey = ((Math.round(key) % 12) + 12) % 12;
    this.autotuneScale = scale;
    this.pushAutotuneParams();
  }

  // Smoothed 0..1 output level of stem i, for the per-stem LED meter. Reads the
  // post-fader tap so a pulled-down stem reads 0. Fast attack, slow release.
  stemLevel(i: number): number {
    const an = this.stemAnalysers[i];
    if (!an || !this.stemsActive || !this._playing || i >= this.stemNames.length) {
      this.stemEnv[i] = (this.stemEnv[i] || 0) * 0.8;
      return this.stemEnv[i];
    }
    an.getFloatTimeDomainData(this.stemMeterBuf);
    let sum = 0;
    for (let k = 0; k < this.stemMeterBuf.length; k++) sum += this.stemMeterBuf[k] * this.stemMeterBuf[k];
    const rms = Math.sqrt(sum / this.stemMeterBuf.length);
    const level = Math.min(1, rms * 3.2); // map typical RMS into a usable 0..1
    const prev = this.stemEnv[i] || 0;
    this.stemEnv[i] = level > prev ? level : prev * 0.82 + level * 0.18;
    return this.stemEnv[i];
  }

  get playing() {
    return this._playing;
  }

  // Key detection is the heaviest sync analysis (~0.3-0.6 s): run it after the first paint.
  // The load generation guards against writing the key of a track that was replaced meanwhile.
  private deferKey(buf: AudioBuffer): void {
    this.key = null;
    const gen = this.loadGen;
    setTimeout(() => {
      if (this.loadGen === gen) this.key = detectKey(buf);
    }, 0);
  }

  async load(file: File | ArrayBuffer, name: string) {
    const data = file instanceof File ? await file.arrayBuffer() : file;
    this.rawBlob = file instanceof File ? file : new Blob([data]); // keep a pristine copy for stem separation
    const buf = await this.ctx.decodeAudioData(data);
    this._streamOnly = false;
    this.cleanupMediaEl(); // cancel any in-progress streaming phase
    this.stopSources(); // kill any lingering playback (incl. orphaned stems) first
    this._playing = false;
    this.buffer = buf;
    this.clearStems();
    this.loadGen++;
    this.name = name;
    this.hotCues = loadCues(name); // the markers of this song, from the last time
    this.duration = buf.duration;
    this.peaks = buildWaveformPeaks(buf);
    this.bpm = detectBPM(buf);
    this.deferKey(buf);
    this.pausedAt = 0;
    this.keyShift = 0;
    this.updateKeyLockShifter();
    this.cuePoint = 0;
    this.loopActive = false;
    this._playing = false;
    this.sourceLink = ""; // default: no external source; caller may set it after
    this.coverArt = ""; // default: no art; caller (library) may set it after
    this.origin = null; // default: unknown origin; library sets it after load
    if (this.stemsWanted) void this.prefetchStems(); // prep in the background — this deck was using stems
    void this.readGrid(this.loadGen);
  }

  // Two-phase loading: start audio immediately through a MediaElementSource while
  // decodeAudioData + waveform/BPM analysis run in the background (phase 1), then
  // hot-swap to the full AudioBuffer once it's ready (phase 2). All effects work
  // in both phases since both paths connect to this.trim and the rest of the chain.
  //
  // loadStreaming()    — for blobs already in memory (local files from IndexedDB)
  // loadStreamingUrl() — for online streams (streams from /api/<src>/stream)
  private _streamSetup(el: HTMLAudioElement, name: string) {
    this.cleanupMediaEl();
    this.stopSources();
    this._playing = false;
    this.buffer = null;
    this.name = name;
    this.hotCues = loadCues(name); // the markers of this song, from the last time
    this.peaks = new Float32Array(0);
    this.bpm = 0;
    this.key = null;
    this.duration = 0;
    this.pausedAt = 0;
    this.cuePoint = 0;
    this._streamOnly = false;
    this.rawBlob = null; // the bytes of the song before: asked about them, the server gave its stems to this one
    this.clearStems();
    this.loadGen++;

    el.preload = "auto";
    el.addEventListener("loadedmetadata", () => { this.duration = el.duration; }, { once: true });
    el.addEventListener("ended", () => { // every time: a long song on repeat ends more than once
      if (this.mediaEl !== el) return;
      this._playing = false;
      this.pausedAt = 0;
      el.currentTime = 0; // back at the start, as a decoded song is: the queue waits for that to go on
      if (this.repeat) this.play();
    });

    const elSrc = this.ctx.createMediaElementSource(el);
    elSrc.connect(this.trim);
    this.mediaEl = el;
    this.rateMedia();
    this.mediaElSrc = elSrc;
    this._bufferLoading = true;
  }

  private _streamSwap(buf: AudioBuffer, pos: number, wasPlaying: boolean) {
    this.cleanupMediaEl();
    this.buffer = buf;
    this.duration = buf.duration;
    this.peaks = buildWaveformPeaks(buf);
    this.bpm = detectBPM(buf);
    this.deferKey(buf);
    this.pausedAt = Math.min(Math.max(0, pos), buf.duration - 0.05);
    this._playing = false;

    // Asynchronous fine-tuned beat detection (BPM + phase offset beatgrid)
    const currentGen = this.loadGen;
    guessBeat(buf)
      .then((res) => {
        if (this.loadGen !== currentGen) return;
        if (res && res.bpm > 0) {
          this.bpm = Math.round(res.bpm * 10) / 10;
          this.beatGridOffset = Math.max(0, res.offset || 0);
        }
      })
      .catch(() => {
        /* fallback to detectBPM already set */
      })
      .finally(() => void this.readGrid(currentGen));

    if (wasPlaying) this.play();
  }

  // The tempo to the hundredth and the first beat of a bar, read by the server (scripts/phaseit_grid.py); without it, the guess above stays.
  private gridByHand = -1; // loadGen of the song whose grid was moved by hand or by the drum machine
  private async readGrid(gen: number): Promise<void> {
    const blob = this.rawBlob;
    if (gen !== this.loadGen || !blob || blob.size > 120e6) return;
    try {
      const r = await fetch("/api/analyze?grid=1", { method: "POST", body: blob });
      const g = r.ok ? ((await r.json()) as { bpm?: number; bar?: number }) : null;
      if (!g?.bpm || gen !== this.loadGen || this.gridByHand === gen) return;
      this.bpm = Math.round(g.bpm * 100) / 100;
      this.beatGridOffset = Math.max(0, g.bar ?? 0);
    } catch {
      // no analyser here
    }
  }

  private waitDuration(el: HTMLAudioElement, ms: number): Promise<number> {
    return new Promise((resolve) => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        resolve(el.duration);
        return;
      }

      let timer: number | null = null;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        el.removeEventListener('loadedmetadata', onLoaded);
      };

      const onLoaded = () => {
        cleanup();
        resolve(Number.isFinite(el.duration) ? el.duration : NaN);
      };

      timer = window.setTimeout(() => {
        cleanup();
        resolve(NaN);
      }, ms);

      el.addEventListener('loadedmetadata', onLoaded, { once: true });
    });
  }

  async loadStreaming(blob: Blob, name: string): Promise<boolean> {
    const el = new Audio();
    el.src = URL.createObjectURL(blob);
    this._streamSetup(el, name);
    this.rawBlob = blob;

    const capturedEl = el;
    const dur = await this.waitDuration(el, 5000);
    if (capturedEl !== this.mediaEl) return false;
    if (dur > Deck.maxDecodeSec) {
      this.rawBlob = blob;
      this._streamOnly = true;
      this._bufferLoading = false;
      this.loading = false;
      this.duration = dur;
      return true;
    }

    try {
      const raw = await blob.arrayBuffer();
      if (capturedEl !== this.mediaEl) return false;
      this.rawBlob = blob;
      if (this.stemsWanted) void this.prefetchStems();
      const buf = await this.ctx.decodeAudioData(raw);
      if (!buf || capturedEl !== this.mediaEl) return false;
      const pos = this.mediaEl?.currentTime ?? 0;
      const wasPlaying = this._playing;
      this._streamSwap(buf, pos, wasPlaying);
      this._bufferLoading = false;
      this.loading = false;
      return true;
    } catch (e) {
      console.error("[deck] background decode failed", (e as Error).message);
      if (capturedEl === this.mediaEl) this.streamFallback(capturedEl, dur);
      return false;
    }
  }

  // The song could not be decoded: it goes on through the media element, as the very long ones do. Unreadable there too: the deck stops.
  private streamFallback(el: HTMLAudioElement, dur: number) {
    this._bufferLoading = false;
    this.loading = false;
    this._streamOnly = !el.error;
    if (el.error) this._playing = false; else if (dur > 0) this.duration = dur;
  }

  // the song could not be fetched at all (removed, refused, offline)
  get failed(): boolean { return !!this.mediaEl?.error && !this.buffer; }

  async loadStreamingUrl(url: string, name: string, knownDurationSec = 0): Promise<boolean> {
    this.cleanupMediaEl();
    this.stopSources();
    this._playing = false;
    this.buffer = null;
    this.name = name;
    this.hotCues = loadCues(name); // the markers of this song, from the last time
    this.peaks = new Float32Array(0);
    this.bpm = 0;
    this.key = null;
    this.duration = 0;
    this.pausedAt = 0;
    this.cuePoint = 0;
    this._streamOnly = false;
    this.clearStems();
    this.loadGen++;
    this._bufferLoading = true;
    this.loading = false;

    const el = new Audio();
    el.crossOrigin = "anonymous";
    el.src = url;
    this._streamSetup(el, name);

    const currentGen = this.loadGen;
    const capturedEl = el;
    const dur = knownDurationSec > 0 ? knownDurationSec : await this.waitDuration(el, 8000);
    if (currentGen !== this.loadGen || capturedEl !== this.mediaEl) return false;
    if (dur > Deck.maxDecodeSec) {
      this._streamOnly = true;
      this._bufferLoading = false;
      this.loading = false;
      this.duration = dur;
      return true;
    }

    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();
      if (currentGen !== this.loadGen || capturedEl !== this.mediaEl) return false;
      this.rawBlob = blob;
      if (this.stemsWanted) void this.prefetchStems();
      const buf = await this.ctx.decodeAudioData(await blob.arrayBuffer());
      if (!buf || currentGen !== this.loadGen || capturedEl !== this.mediaEl) return false;
      const pos = this.mediaEl?.currentTime ?? 0;
      const wasPlaying = this._playing;
      this._streamSwap(buf, pos, wasPlaying);
      this._bufferLoading = false;
      return true;
    } catch (e) {
      console.error("[deck] background stream decode notice:", (e as Error).message);
      if (capturedEl === this.mediaEl) this.streamFallback(capturedEl, dur);
      return !el.error;
    }
  }

  // pristine bytes of the loaded track (for re-storing the audio when saving a
  // directly-loaded file into the library). Null once unloaded.
  getRawBlob(): Blob | null {
    return this.rawBlob;
  }

  // build one source feeding `dest`. The `primary` source carries the onended
  // handler that drives end-of-track / repeat (only one is needed). `stemIdx`
  // (stem mode only) lets this source use ITS OWN loop points instead of the
  // whole-deck loop, so one stem can loop while the others play straight through.
  private buildSource(buf: AudioBuffer, dest: AudioNode, primary: boolean, stemIdx?: number): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = this.effRate;
    if (stemIdx != null && this.stemLoopActive[stemIdx]) {
      src.loop = true;
      src.loopStart = this.stemLoopStart[stemIdx];
      src.loopEnd = this.stemLoopEnd[stemIdx];
    } else if (this.loopActive) {
      src.loop = true;
      src.loopStart = this.loopStart;
      src.loopEnd = this.loopEnd;
    }
    src.connect(dest);
    if (primary) {
      src.onended = () => {
        if (this.activeSources.includes(src) && !this.loopActive) {
          // stop every sibling stem too — in stem mode the 4 sources end at
          // slightly different instants, so the others would keep playing
          // (untracked, hence un-stoppable) once the primary set _playing=false
          this.stopSources();
          this._playing = false;
          this.pausedAt = 0;
          // whole-track repeat: relaunch from the top automatically
          if (this.repeat && this.buffer) this.play();
        }
      };
    }
    return src;
  }

  // one source in normal mode, N (per stem) when stems are active
  private makeSources(): AudioBufferSourceNode[] {
    if (this.stemsActive && this.stemReady) {
      return this.stemBuffers.map((b, i) => this.buildSource(b!, this.stemPre[i], i === 0, i));
    }
    if (!this.buffer) return [];
    return [this.buildSource(this.buffer, this.trim, true)];
  }

  // Quantize helper: snaps timestamp `t` to the closest beatgrid boundary
  snapToBeat(t: number): number {
    if (!this.quantize || !this.bpm) return t;
    const secPerBeat = 60 / this.bpm;
    const offset = this.beatGridOffset % secPerBeat;
    const beatIndex = Math.round((t - offset) / secPerBeat);
    const snapped = Math.max(0, beatIndex * secPerBeat + offset);
    return Math.min(snapped, this.duration);
  }

  toggleQuantize(): boolean {
    this.quantize = !this.quantize;
    return this.quantize;
  }

  // exact: from the very place asked, not from the nearest beat (a song that was already playing must not slide against the other deck)
  play(exact = false) {
    this.fx.warm(); // the deck effects that replay the last beats (reverse, roll, brake) listen while the deck plays
    // phase 1: streaming via MediaElement (buffer not yet decoded)
    if ((this._bufferLoading || this._streamOnly) && this.mediaEl) {
      if (this._playing) return;
      this.mediaEl.play().catch(() => {});
      this._playing = true;
      return;
    }
    if (!this.buffer || this._playing) return;
    this.stopSources(); // clear any orphans left by a previous natural end
    const srcs = this.makeSources();
    if (!srcs.length) return;

    // When quantize is active and deck was paused, snap launch point to nearest beat
    const rawOffset = Math.min(this.pausedAt, this.duration - 0.01);
    const offset = this.quantize && !exact ? this.snapToBeat(rawOffset) : rawOffset;

    const when = this.ctx.currentTime; // start every stem at the exact same instant
    for (const s of srcs) s.start(when, offset);
    this.activeSources = srcs;
    this.startCtxTime = when;
    this.startOffset = offset;
    this._playing = true;
    // re-arm any stem loops still active — their wrap-timing depends on
    // startCtxTime/startOffset, which just changed
    for (let i = 0; i < this.stemLoopActive.length; i++) {
      if (this.stemLoopActive[i]) this.scheduleStemLoopWrap(i);
    }
  }

  pause() {
    if (!this._playing) return;
    // phase 1: pause the MediaElement
    if ((this._bufferLoading || this._streamOnly) && this.mediaEl) {
      this.pausedAt = this.mediaEl.currentTime;
      this.mediaEl.pause();
      this._playing = false;
      return;
    }
    for (let i = 0; i < this.stemLoopWrapTimer.length; i++) this.clearStemLoopTimer(i);
    this.pausedAt = this.position();
    this.stopSources();
    this._playing = false;
  }

  toggle() {
    if (this._playing) {
      this.pause();
    } else {
      this.play();
    }
  }

  private stopSources() {
    for (const s of [...this.activeSources, ...this.fadingOut]) {
      try {
        s.onended = null;
        s.stop();
      } catch {}
      s.disconnect();
      this.srcFade.get(s)?.disconnect();
      this.srcFade.delete(s);
    }
    this.activeSources = [];
    this.fadingOut = [];
    // streaming mode: just pause the element (don't clean it up — seeked replay
    // needs it alive; cleanupMediaEl() is called explicitly by load/unload/swap)
    if (this.mediaEl) this.mediaEl.pause();
  }

  // A jump with no cut. In `ahead` song seconds the playhead will be on `target`: the new sources start so that position's beat lands exactly then (on the audio clock, not a
  // timer); the old ones fade out under them, equal power over `fade` seconds centred on it (a few ms for a hit, a beat for a blend). Without stems playing, or with a loop, it is a plain seek.
  private srcFade = new Map<AudioBufferSourceNode, GainNode>(); // the gain after a source, made only for sources that take part in a jump
  private fadingOut: AudioBufferSourceNode[] = [];
  // `tails`: a stem that does not leave with the rest (a voice cut in the middle of a word): it plays on at full level from the jump and fades out over `out` seconds, and the new one fades in over `inn`
  jumpTo(target: number, ahead: number, fade: number, tails: { stem: number; out: number; inn: number }[] = []): void {
    const now = this.ctx.currentTime;
    const when = now + Math.max(0, ahead) / (this.effRate || 1);
    const streaming = (this._bufferLoading || this._streamOnly) && !!this.mediaEl;
    const ready = this._playing && this.stemsActive && this.stemReady && !this.loopActive && !streaming && this.activeSources.length === this.stemBuffers.length;
    if (!ready) { this.seek(Math.max(0, target - Math.max(0, ahead))); return; }
    const x = Math.max(0.004, fade);
    let pre = Math.min(x / 2, Math.max(0, when - now - 0.004), target / this.effRate); // how long the new sources play before the downbeat
    if (!(pre >= 0)) pre = 0;
    const t0 = Math.max(now + 0.004, when - pre);
    pre = Math.max(0, when - t0);
    const off = Math.max(0, Math.min(target - pre * this.effRate, this.duration - 0.05));
    const N = 32;
    const up = new Float32Array(N), down = new Float32Array(N);
    for (let k = 0; k < N; k++) { up[k] = Math.sin((Math.PI / 2) * (k / (N - 1))); down[k] = Math.cos((Math.PI / 2) * (k / (N - 1))); }
    const old = this.activeSources;
    old.forEach((src, i) => {
      let g = this.srcFade.get(src);
      if (!g) { g = this.ctx.createGain(); src.disconnect(); src.connect(g); g.connect(this.stemPre[i]); this.srcFade.set(src, g); }
      src.onended = null;
      const tail = tails.find((q) => q.stem === i);
      const xo = Math.max(0.004, tail ? tail.out : x), so = Math.max(tail ? when : t0, now + 0.001);
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(1, now);
      g.gain.setValueCurveAtTime(down, so, xo);
      try { src.stop(so + xo + 0.02); } catch {}
    });
    const fresh = this.stemBuffers.map((b, i) => {
      const g = this.ctx.createGain();
      const tail = tails.find((q) => q.stem === i);
      g.gain.setValueAtTime(0, now);
      g.gain.setValueCurveAtTime(up, tail ? Math.max(t0, when) : t0, Math.max(0.004, tail ? tail.inn : x));
      g.connect(this.stemPre[i]);
      const src = this.buildSource(b!, g, i === 0, i);
      this.srcFade.set(src, g);
      return src;
    });
    for (const src of fresh) src.start(t0, off);
    this.fadingOut.push(...old);
    this.activeSources = fresh;
    this.startCtxTime = t0;
    this.startOffset = off;
    window.setTimeout(() => {
      for (const src of old) {
        const at = this.fadingOut.indexOf(src);
        if (at < 0) continue; // already stopped by a pause or a new jump
        this.fadingOut.splice(at, 1);
        src.disconnect();
        this.srcFade.get(src)?.disconnect();
        this.srcFade.delete(src);
      }
    }, (t0 - now + Math.max(x, ...tails.map((q) => q.out + (when - t0))) + 0.15) * 1000);
  }

  position(): number {
    // phase 1: read position from the MediaElement
    if ((this._bufferLoading || this._streamOnly) && this.mediaEl) return this.mediaEl.currentTime;
    if (!this.buffer) return 0;
    if (!this._playing) return this.pausedAt;
    let pos = this.startOffset + (this.ctx.currentTime - this.startCtxTime) * this.effRate;
    if (this.loopActive && pos >= this.loopEnd) {
      const len = this.loopEnd - this.loopStart;
      pos = this.loopStart + ((pos - this.loopStart) % len);
    }
    return Math.min(pos, this.duration);
  }

  seek(t: number) {
    const target = Math.max(0, Math.min(t, this.duration));
    // phase 1: seek the MediaElement directly
    if ((this._bufferLoading || this._streamOnly) && this.mediaEl) {
      this.mediaEl.currentTime = target;
      this.pausedAt = target;
      return;
    }
    if (this._playing) {
      this.stopSources();
      this.pausedAt = target;
      this._playing = false;
      this.play();
    } else {
      this.pausedAt = target;
    }
  }

  // hot cues: a tap sets the slot to the current (quantized) position, then jumps there
  setHotCue(i: number): void {
    if (i < 0 || i >= this.hotCues.length || !this.buffer) return;
    const pos = this.position();
    const t = this.quantize ? this.snapToBeat(pos) : pos;
    this.hotCues[i] = Math.max(0, Math.min(this.duration, t));
    saveCues(this.name, this.hotCues);
  }

  gotoHotCue(i: number): void {
    const t = this.hotCues[i];
    if (t === null || t === undefined) return;
    if (this.loopActive && (t < this.loopStart || t >= this.loopEnd)) this.loopActive = false;
    if (!this._playing || !this.quantize || !this.bpm || !this.buffer || this._bufferLoading || this._streamOnly) { this.seek(t); return; }
    const pos = this.position();
    this.goOn(Math.min(cueInTime(t, pos, this.snapToBeat(pos), 60 / this.bpm), this.duration - 0.05));
  }

  clearHotCue(i: number): void {
    if (i >= 0 && i < this.hotCues.length) this.hotCues[i] = null;
    saveCues(this.name, this.hotCues);
  }

  // places the free markers by listening to the song (what the DJ set by hand is kept); returns how many were placed
  autoHotCues(): number {
    if (!this.buffer) return 0;
    const found = findCues(this.buffer.getChannelData(0), this.buffer.sampleRate, this.bpm);
    let placed = 0;
    found.forEach((t, i) => {
      if (t === null || this.hotCues[i] !== null) return;
      this.hotCues[i] = Math.max(0, this.snapToBeat(t));
      placed++;
    });
    if (placed) saveCues(this.name, this.hotCues);
    return placed;
  }

  setCue() {
    const pos = this.position();
    this.cuePoint = this.quantize ? this.snapToBeat(pos) : pos;
  }

  gotoCue() {
    this.seek(this.cuePoint);
    if (this._playing) this.pause();
  }

  // --- controls ---
  get trimValue(): number { return this.trim.gain.value; }
  setTrim(v: number, glide = 0) {
    if (glide) { this.trim.gain.setTargetAtTime(v, this.ctx.currentTime, glide); return; }
    this.trim.gain.cancelScheduledValues(0);
    this.trim.gain.value = v;
  }
  get trimLevel(): number { return this.trim.gain.value; }
  // the gain that brings this song to `target` LUFS (from its prepared loudness), within the knob's range; null when not analysed
  autoTrim(target: number): number | null {
    if (!this.fxMap || !(this.fxMap.lufs > -70)) return null;
    return Math.min(1.5, Math.max(0.2, Math.pow(10, (target - this.fxMap.lufs) / 20)));
  }
  setVolume(v: number) {
    this.duckBase = v;
    if (this.ctx.currentTime < this.duckUntil) { this.volume.gain.cancelScheduledValues(0); this.duckUntil = 0; } // a booked dip would come back to the old volume
    this.volume.gain.value = v;
  }

  // a short dip of the fader at a given audio time (pumping): back to where it was after `sec`
  private duckBase = 1;
  private duckUntil = 0;
  duckAt(when: number, depth: number, sec: number) {
    const g = this.volume.gain;
    if (this.ctx.currentTime > this.duckUntil) this.duckBase = g.value; // read only once the last dip is over: dips are booked ahead, a value read half way up would lower the deck for good
    this.duckUntil = when + sec;
    g.cancelScheduledValues(when);
    g.setValueAtTime(this.duckBase * (1 - depth), when);
    g.linearRampToValueAtTime(this.duckBase, when + sec);
  }

  // index of a stem by its name ("drums", "bass", "other", "vocals"), -1 when the deck has no such stem
  stemIndex(name: string): number {
    return this.stemNames.indexOf(name);
  }

  // one stem dips and comes back (a real sidechain on that stem only): 3 ms attack, smooth exponential return.
  // stemOut[i] is never touched by the faders, so it can be automated freely (MaRuche/Falken)
  duckStemAt(i: number, when: number, depth: number, sec: number): void {
    if (i < 0 || i >= this.stemOut.length) return;
    const g = this.stemOut[i].gain;
    g.cancelScheduledValues(when);
    g.setValueAtTime(g.value, when);
    g.linearRampToValueAtTime(1 - Math.min(0.99, depth), when + 0.003);
    g.setTargetAtTime(1, when + 0.003, Math.max(0.01, sec / 3));
  }

  get volumeValue(): number {
    return this.volume.gain.value;
  }
  setEQ(band: "low" | "mid" | "high", db: number) {
    this[band].gain.value = db;
  }

  // last bipolar filter position (the biquad itself doesn't store x)
  filterX = 0;

  // bipolar filter: -1..0 = lowpass sweep, 0 = bypass, 0..1 = highpass sweep
  setFilter(x: number) {
    this.filter.frequency.cancelScheduledValues(0);
    this.filter.Q.cancelScheduledValues(0);
    this.filterX = x;
    if (Math.abs(x) < 0.02) {
      this.filter.type = "allpass";
      this.filter.frequency.value = 20000;
      return;
    }
    if (x < 0) {
      this.filter.type = "lowpass";
      const f = 20000 * Math.pow(40 / 20000, -x); // 20k -> 40 Hz
      this.filter.frequency.value = f;
    } else {
      this.filter.type = "highpass";
      const f = 20 * Math.pow(12000 / 20, x); // 20 -> 12k Hz
      this.filter.frequency.value = f;
    }
    this.filter.Q.value = 1 + Math.abs(x) * 6;
  }

  // live filter position, following a rampFilter sweep (for the FILTER knob)
  get filterLive(): number {
    const f = this.filter.frequency.value;
    if (this.filter.type === "highpass") return Math.min(1, Math.max(0, Math.log(f / 20) / Math.log(600)));
    if (this.filter.type === "lowpass") return -Math.min(1, Math.max(0, Math.log(20000 / f) / Math.log(500)));
    return 0;
  }

  // Momentary mutes for MONTÉE & DROP right before a drop: "out" silences the whole deck
  // (pre-drop gap), "fxin" silences what enters the FX unit so only its echoes ring out.
  setHold(which: "out" | "fxin", on: boolean) {
    const g = (which === "out" ? this.output : this.fxInGate).gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(on ? 0 : 1, now + (on ? 0.006 : 0.003));
  }

  get filterPos(): number {
    return this.filterX;
  }

  // Sweep the high-pass from its current position up to x over dur seconds on the audio
  // clock (smooth, no zipper noise) for build-ups; setFilter() cancels it.
  rampFilter(x: number, dur: number) {
    const now = this.ctx.currentTime;
    const from = Math.max(0, this.filterX);
    const hz = (v: number) => 20 * Math.pow(12000 / 20, v);
    const fq = this.filter.frequency;
    const q = this.filter.Q;
    fq.cancelScheduledValues(now);
    q.cancelScheduledValues(now);
    this.filter.type = "highpass";
    fq.setValueAtTime(hz(from), now);
    q.setValueAtTime(1 + from * 6, now);
    fq.exponentialRampToValueAtTime(hz(x), now + Math.max(0.05, dur));
    q.linearRampToValueAtTime(1 + x * 6, now + Math.max(0.05, dur));
    this.filterX = x;
  }

  // effective playback rate = tempo (pitch) × momentary scratch bend
  private get effRate() {
    return this.rate * this.scratchMult;
  }

  // pitch / tempo as playback rate. ratePct in -8..+8 (%)
  setPitch(pct: number) {
    const newRate = 1 + pct / 100;
    if (this._playing && this.activeSources.length) {
      // rebase position so the change is seamless
      const pos = this.position();
      this.startOffset = pos;
      this.startCtxTime = this.ctx.currentTime;
      this.rate = newRate;
      for (const s of this.activeSources) s.playbackRate.value = this.effRate;
    } else {
      this.rate = newRate;
    }
    this.rateMedia();
    this.updateKeyLockShifter();
  }
  // a song still arriving (or too long to be decoded) plays through its media element: it follows the tempo too
  private rateMedia() {
    if (!this.mediaEl) return;
    this.mediaEl.preservesPitch = false; // like the decoded song: the key lock is the shifter's work
    this.mediaEl.defaultPlaybackRate = this.mediaEl.playbackRate = Math.max(0.25, Math.min(4, this.rate)); // the default too: loading a song goes back to it
  }

  toggleKeyLock(): boolean {
    this.keyLock = !this.keyLock;
    this.updateKeyLockShifter();
    return this.keyLock;
  }

  setKeyShift(semis: number) {
    this.keyShift = Math.max(-6, Math.min(6, Math.round(semis)));
    this.updateKeyLockShifter();
  }

  get effectiveKey(): KeyResult | null {
    if (!this.key) return null;
    const total = this.keyShift + (this.keyLock ? 0 : Math.round(12 * Math.log2(this.rate)));
    return transposeKey(this.key, total);
  }

  get sliceInput(): AudioNode { return this.autotuneIn; }
  get audioBuffer(): AudioBuffer | null { return this.buffer; }
  get playbackRate(): number { return this.effRate; }

  private updateKeyLockShifter() {
    const comp = this.keyLock && Math.abs(this.rate - 1) >= 0.0005 ? -12 * (Math.log(this.rate) / Math.LN2) : 0;
    const total = comp + this.keyShift;

    if (Math.abs(total) < 0.005) {
      this.keyShifterBypass.gain.setTargetAtTime(1, this.ctx.currentTime, 0.01);
      this.keyShifterWet.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
      return;
    }

    if (!this.keyShifter) {
      this.keyShifter = new PitchShifter(this.ctx);
      this.keyShifter.start(this.ctx.currentTime + 0.01);
      this.keyShifterIn.connect(this.keyShifter.input);
      this.keyShifter.output.connect(this.keyShifterWet);
      this.keyShifterWet.connect(this.keyShifterOut);
    }

    this.keyShifter.setSemitones(total);
    this.keyShifterBypass.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
    this.keyShifterWet.gain.setTargetAtTime(1, this.ctx.currentTime, 0.01);
  }

  // momentary scratch / pitch-bend. amount in -1..+1, 0 = neutral.
  // Right speeds the platter up, left brakes it down; release back to 0 to
  // resume normal speed. Implemented as a temporary playback-rate multiplier.
  scratch(amount: number) {
    const a = Math.max(-1, Math.min(1, amount));
    const mult = Math.pow(2, a * 1.5); // 0→1, +1→~2.83×, −1→~0.35×
    if (this._playing && this.activeSources.length) {
      const pos = this.position(); // capture under the old rate first
      this.startOffset = pos;
      this.startCtxTime = this.ctx.currentTime;
      this.scratchMult = mult;
      for (const s of this.activeSources) s.playbackRate.value = this.effRate;
    } else {
      this.scratchMult = mult;
    }
  }

  // ---- stems (Demucs) ----
  // ready once every active stem has a decoded buffer (count depends on model)
  get stemReady(): boolean {
    return this.stemNames.length > 0 && this.stemBuffers.length === this.stemNames.length &&
      this.stemBuffers.every((b) => b !== null);
  }

  // wipe any loaded stems (called when a new track is loaded / deck is cleared /
  // the model changes). Does NOT reset stemModel (user's chosen quality sticks).
  clearStems() {
    this.restoreStemOpts();
    this.preparedHash = "";
    this.releaseStemSynth(); // a new track: give the synth back to the master before the stem indices go stale
    this.stopStemProgressPoll();
    this.stemsActive = false;
    this.stemBuffers = [];
    this.engraved.clear();
    this.stemNames = [];
    this.stemRamps.forEach((id) => window.clearInterval(id));
    this.stemRamps.clear();
    this.stemRampTo.clear();
    this.stemVol = [];
    this.stemMap = null;
    this.stemNotes = null;
    for (let i = 0; i < this.stemLoopWrapTimer.length; i++) this.clearStemLoopTimer(i);
    this.stemLoopWrapCount = this.stemLoopWrapCount.map(() => 0);
    this.stemLoopActive = [];
    this.stemLoopStart = [];
    this.stemLoopEnd = [];
    this.stemLoopBeatsVal = this.stemLoopBeatsVal.map(() => null);
    this.stemStatus = "none";
    this.stemCached = false;
    this.stemHash = "";
    for (const g of this.stemGains) g.gain.value = 1;
    if (this.stemBus) this.stemBus.gain.value = 1;
    for (let i = 0; i < this.stemReverbSendGain.length; i++) {
      this.stemReverbSend[i] = 0;
      this.stemReverbSendGain[i].gain.value = 0;
      this.stemDelaySend[i] = 0;
      this.stemDelaySendGain[i].gain.value = 0;
    }
    for (let i = 0; i < this.stemFilter.length; i++) this.setStemFilter(i, 0);
    for (let i = 0; i < this.stemDrive.length; i++) this.setStemDrive(i, 0);
    for (const r of this.stemDjFx) r?.resetAll();
  }

  // switch analysis model (standard / fine-tuned / 6-stem). Drops any loaded
  // stems so the next STEMS click re-separates with the new model.
  setStemModel(model: Deck["stemModel"]) {
    if (model === this.stemModel) return;
    this.stemModel = model;
    this.stemOptsSaved = null; // an explicit choice replaces whatever a prepared track had set
    this.clearStems();
    this.loadGen++; // invalidate any in-flight probe/prefetch/separate for the old model
    void this.probeStems();
  }

  // quality knobs, orthogonal to the model — each drops any loaded stems so
  // the next STEMS click re-separates (or re-probes an already-cached variant)
  setStemUltra(on: boolean) {
    if (on === this.stemUltra) return;
    this.stemUltra = on;
    this.stemOptsSaved = null; // an explicit choice replaces whatever a prepared track had set
    this.clearStems();
    this.loadGen++;
    void this.probeStems();
  }
  setStemLossless(on: boolean) {
    if (on === this.stemLossless) return;
    this.stemLossless = on;
    this.stemOptsSaved = null; // an explicit choice replaces whatever a prepared track had set
    this.clearStems();
    this.loadGen++;
    void this.probeStems();
  }
  setStemDenoiseVocals(on: boolean) {
    if (on === this.stemDenoiseVocals) return;
    this.stemDenoiseVocals = on;
    this.stemOptsSaved = null; // an explicit choice replaces whatever a prepared track had set
    this.clearStems();
    this.loadGen++;
    void this.probeStems();
  }

  private restoreStemOpts() {
    const saved = this.stemOptsSaved;
    if (!saved) return;
    this.stemOptsSaved = null;
    this.stemModel = saved.model;
    this.stemUltra = saved.ultra;
    this.stemLossless = saved.lossless;
    this.stemDenoiseVocals = saved.denoise;
  }

  // The loaded track has stems prepared in advance: use exactly that variant (model + ULTRA + WAV) and hash, so
  // the STEMS button loads them from the server cache instead of separating the track again. Checks the cache
  // first: false (and nothing changed) when the files are gone or another track got loaded meanwhile.
  async adoptPreparedStems(p: { hash: string; model: Deck["stemModel"]; ultra: boolean; lossless: boolean }): Promise<boolean> {
    if (this._streamOnly || this.stemReady) return false;
    const gen = this.loadGen;
    try {
      const qs = `&model=${p.model}${p.ultra ? "&ultra=1" : ""}${p.lossless ? "&wav=1" : ""}`;
      const res = await fetch(`/api/stems/status?hash=${p.hash}${qs}`);
      if (!res.ok) return false;
      const { cached } = (await res.json()) as { cached: boolean };
      if (!cached || this.loadGen !== gen || this.stemReady) return false;
    } catch {
      return false;
    }
    if (!this.stemOptsSaved) {
      this.stemOptsSaved = { model: this.stemModel, ultra: this.stemUltra, lossless: this.stemLossless, denoise: this.stemDenoiseVocals };
    }
    this.stemModel = p.model;
    this.stemUltra = p.ultra;
    this.stemLossless = p.lossless;
    this.stemDenoiseVocals = false;
    this.stemHash = p.hash;
    this.preparedHash = p.hash;
    this.stemCached = true;
    return true;
  }

  // load the prepared stems straight from the cache: no audio is sent back, nothing is separated, and the
  // files are fetched and decoded in parallel. false = they are gone: the shortcut is dropped and the normal path runs.
  private async loadPreparedStems(): Promise<boolean> {
    const hash = this.preparedHash;
    const model = this.stemModel;
    const gen = this.loadGen;
    const qs = this.stemOptsQS();
    this.stemStatus = "working";
    try {
      const st = await fetch(`/api/stems/status?hash=${hash}&model=${model}${qs}`).then((r) => r.json() as Promise<{ cached: boolean; stems?: string[] }>);
      const names = st.stems ?? [];
      if (!st.cached || names.length === 0) throw new Error("stems absents du cache");
      const bufs = await this.decodeStems(names, (n) => `/api/stems/${hash}/${n}?model=${model}${qs}`, gen);
      if (this.loadGen !== gen || this.stemModel !== model) return true; // another track / setting meanwhile: nothing to install
      this.installStems(names, bufs, hash);
      return true;
    } catch (e) {
      console.warn("[stems] stems préparés introuvables, séparation normale :", (e as Error).message);
      if (this.loadGen === gen) {
        this.preparedHash = "";
        this.stemHash = "";
        this.stemCached = false;
        this.stemStatus = "none";
        this.restoreStemOpts(); // the normal path must not start a slow ULTRA run the user never asked for
      }
      return false;
    }
  }

  // two at a time: the six files of a song and their decoded sound held together doubled the memory of the page.
  // Stops as soon as another song is loaded (what was read is then dropped by the caller).
  private async decodeStems(names: string[], url: (n: string) => string, gen: number): Promise<AudioBuffer[]> {
    const out: AudioBuffer[] = [];
    let i = 0;
    const work = async () => {
      while (i < names.length && this.loadGen === gen) {
        const k = i++, r = await fetch(url(names[k]));
        if (!r.ok) throw new Error(`stem ${names[k]}: ${r.status}`);
        out[k] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      }
    };
    await Promise.all(this.playing ? [work()] : [work(), work()]); // one at a time under a song that plays
    return out;
  }

  private installStems(names: string[], bufs: AudioBuffer[], hash: string) {
    this.stemNames = names;
    this.stemVol = names.map(() => 1);
    this.stemBuffers = bufs;
    void this.loadStemMap(hash);
    this.stemHash = hash;
    this.stemCached = true;
    for (let i = 0; i < names.length; i++) this.stemGains[i].gain.value = this.stemVol[i];
    this.recomputeStemMakeup();
    this.stemStatus = "ready";
  }

  // the map of the song (sections), read from the server: nothing is computed here
  private async loadStemMap(hash: string) {
    const gen = this.loadGen;
    this.stemMap = null;
    try {
      const r = await fetch(`/api/stems/map?hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}`);
      const j = (await r.json()) as { map: StemMap | null };
      if (gen !== this.loadGen) return;
      this.stemMap = j.map;
      this.fxMap = null;
      void fetch(`/api/stems/fx?hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}`)
        .then((x) => x.json() as Promise<{ fx: FxMap | null }>)
        .then((x) => { if (gen === this.loadGen) this.fxMap = x.fx; })
        .catch(() => undefined);
      // the Stem Sample Pad's samples, found once in the background while the song is ready (cached on the server)
      if (this.bpm > 0)
        void fetch(`/api/stems/samples?hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}&bpm=${this.bpm.toFixed(1)}&offset=${this.beatGridOffset.toFixed(2)}`).catch(() => undefined);
      let p = { pitch: null as { contour: number[]; hop: number } | null };
      let nj = { notes: null as StemNotes | null };
      try {
        p = (await (await fetch(`/api/stems/pitch?read=1&hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}`)).json()) as { pitch: { contour: number[]; hop: number } | null };
        nj = (await (await fetch(`/api/stems/notes?read=1&hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}`)).json()) as { notes: StemNotes | null };
        nj.notes = nj.notes && alignLegacyNotes(nj.notes);
      } catch {
        // no pitch or notes: proceed without them
      }
      if (gen === this.loadGen) {
        this.stemNotes = nj.notes;
        if (this.stemMap && nj.notes) this.stemMap = { ...this.stemMap, notes: { other: nj.notes.other, drums: nj.notes.drums } };
      }
      if (gen === this.loadGen && this.stemMap && p.pitch) this.stemMap = { ...this.stemMap, voice: p.pitch.contour, voiceStep: p.pitch.hop * 4 };
      if (gen === this.loadGen && (!nj.notes || !p.pitch)) this.analysisPending = true;
      let attempts = 0;
      while (this.loadGen === gen && (!nj.notes || !p.pitch || (nj.notes.rev ?? 1) < NOTES_REV) && attempts < 45) {
        await new Promise(r => setTimeout(r, 4000));
        attempts++;
        let np = { pitch: null as { contour: number[]; hop: number } | null };
        let nnj = { notes: null as StemNotes | null };
        try {
          np = (await (await fetch(`/api/stems/pitch?read=1&hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}`)).json()) as { pitch: { contour: number[]; hop: number } | null };
          nnj = (await (await fetch(`/api/stems/notes?read=1&hash=${hash}&model=${this.stemModel}${this.stemOptsQS()}`)).json()) as { notes: StemNotes | null };
          nnj.notes = nnj.notes && alignLegacyNotes(nnj.notes);
        } catch {
          // no pitch or notes: proceed without them
        }
        if (this.loadGen === gen) {
          if (nnj.notes && (!nj.notes || (nnj.notes.rev ?? 1) > (nj.notes.rev ?? 1))) {
            this.stemNotes = nnj.notes;
            if (this.stemMap) this.stemMap = { ...this.stemMap, notes: { other: nnj.notes.other, drums: nnj.notes.drums } };
            nj.notes = nnj.notes;
          }
          if (this.stemMap && np.pitch && !p.pitch) {
            this.stemMap = { ...this.stemMap, voice: np.pitch.contour, voiceStep: np.pitch.hop * 4 };
            p.pitch = np.pitch;
          }
        }
      }
      if (this.loadGen === gen) this.analysisPending = !nj.notes || !p.pitch;
    } catch {
      // no map: the DJ simply works without it
    }
  }

  // query-string suffix carrying the current quality opts, shared by every
  // /api/stems/* call so cache hits/misses stay consistent across them
  stemOptsQS(): string {
    return `${this.stemUltra ? "&ultra=1" : ""}${this.stemLossless ? "&wav=1" : ""}${this.stemDenoiseVocals ? "&denoise=1" : ""}`;
  }

  // polls /api/stems/progress every ~1.2s while a separation is running for
  // `hash`, updating stemProgress live. `gen` pins this poll to the load that
  // started it — if the track changes mid-separation, polling for the old
  // job stops touching this deck's fields (same generation-guard pattern as
  // probeStems/prefetchStems/ensureStems).
  private pollStemProgress(hash: string, model: Deck["stemModel"], gen: number) {
    this.stopStemProgressPoll();
    const qs = this.stemOptsQS();
    this.stemProgressTimer = setInterval(async () => {
      if (this.loadGen !== gen || (this.stemStatus !== "prefetching" && this.stemStatus !== "working")) {
        this.stopStemProgressPoll();
        return;
      }
      try {
        const r = await fetch(`/api/stems/progress?hash=${hash}&model=${model}${qs}`);
        if (!r.ok || this.loadGen !== gen) return;
        const { progress } = (await r.json()) as { progress: number | null };
        if (this.loadGen === gen) this.stemProgress = progress;
      } catch {
        /* offline / route missing — leave the last known value showing */
      }
    }, 1200);
  }
  private stopStemProgressPoll() {
    if (this.stemProgressTimer) {
      clearInterval(this.stemProgressTimer);
      this.stemProgressTimer = null;
    }
    this.stemProgress = null;
  }

  // cheap check: does the server already have separated stems for this track +
  // model? (no separation is launched). Lets the UI show "instant" before a click.
  // Returns the probe result (or null if it no-op'd / a different track or setting
  // is now loaded on this deck by the time it resolves) — callers that persist
  // the result elsewhere (e.g. the library's "stems available" badge) MUST use
  // this return value rather than re-reading deck.stemHash after the await, since
  // that field may have moved on to a newer track by then.
  // anyQuality (a song just loaded): stems prepared with other settings than the deck's are taken as they are, rather than computed again.
  async probeStems(anyQuality = false): Promise<{ hash: string; cached: boolean } | null> {
    if (this._streamOnly) return null;
    if (this.preparedHash) return { hash: this.preparedHash, cached: true }; // prepared stems: already known to be there
    const gen = this.loadGen;
    this.stemCached = false;
    if (!this.rawBlob || this.stemReady) return null;
    try {
      const res = await fetch(`/api/stems/separate?probe=1&model=${this.stemModel}${this.stemOptsQS()}`, {
        method: "POST",
        body: this.rawBlob,
      });
      if (!res.ok) return null;
      const { cached, hash } = (await res.json()) as { cached: boolean; hash: string };
      if (this.loadGen !== gen) return null; // a different track/setting loaded meanwhile — discard
      if (this.preparedHash) return { hash: this.preparedHash, cached: true }; // adopted while this probe was in flight
      if (!cached && anyQuality && hash) {
        const f = ((await fetch(`/api/stems/status?find=${hash}&six=1`).then((r) => r.json())) as { found?: { model: Deck["stemModel"]; qs: string }[] }).found?.[0];
        if (this.loadGen !== gen) return null;
        if (f && (await this.adoptPreparedStems({ hash, model: f.model, ultra: f.qs.includes("ultra=1"), lossless: f.qs.includes("wav=1") }))) return { hash, cached: true };
        if (this.loadGen !== gen) return null;
      }
      this.stemCached = !!cached;
      if (hash) this.stemHash = hash;
      // a background prefetch just finished — drop the "préparation…" badge
      if (cached && this.stemStatus === "prefetching") this.stemStatus = "none";
      return { hash, cached };
    } catch {
      /* offline / route missing — leave as-is */
      return null;
    }
  }

  // Ask the server to separate this track in the background (low priority, niced)
  // so the stems are ready on disk before the user ever presses STEMS. Returns
  // immediately; the actual Demucs run happens server-side while the deck idles.
  // Caller should poll probeStems() to flip the "cached" badge once it lands.
  async prefetchStems(): Promise<void> {
    if (this._streamOnly) return;
    if (!this.rawBlob || this.stemReady || this.stemCached) return;
    if (!this.playbackGate()) return;
    if (getMemLevel() === "critical") return; // four decoded stems cost ~350 MB: not now
    // don't stomp on a live, foreground separation
    if (this.stemStatus === "working") return;
    const model = this.stemModel;
    const gen = this.loadGen;
    this.stemStatus = "prefetching";
    try {
      const res = await fetch(`/api/stems/separate?prefetch=1&model=${model}${this.stemOptsQS()}`, {
        method: "POST",
        body: this.rawBlob,
      });
      if (!res.ok) {
        if (this.loadGen === gen && this.stemStatus === "prefetching") this.stemStatus = "none";
        return;
      }
      const { hash, cached } = (await res.json()) as { hash: string; cached: boolean };
      if (this.loadGen !== gen || this.stemModel !== model) return; // track/settings swapped meanwhile
      if (hash) this.stemHash = hash;
      if (cached) {
        this.stemCached = true;
        if (this.stemStatus === "prefetching") this.stemStatus = "none";
      } else {
        this.pollStemProgress(hash, model, gen); // else: leave status "prefetching"; the poller will clear it when ready
      }
    } catch {
      if (this.loadGen === gen && this.stemStatus === "prefetching") this.stemStatus = "none";
    }
  }

  setSynthRoute(src: AudioNode, dst: AudioNode) {
    this.synthRoute = { src, dst };
  }

  // input of stem i's chain (filter, drive, FX, fader): the stem modules play their sounds here, so the deck fader,
  // the crossfader and the stem's effects apply to them too; several sources can share it
  stemInput(i: number): AudioNode | null { return this.stemSynthIn[i] ?? null; }
  // the stem as it plays, before its fader and FX (a vocoder listens here; the stem modules' sounds are not in it)
  stemPreTap(i: number): AudioNode | null { return this.stemPre[i] ?? null; }
  // the Slicer on one stem: it ducks the stem before its fader and plays its slices into the fader
  stemSliceGate(i: number): GainNode | null { return this.stemPre[i] ?? null; }
  stemSliceInput(i: number): AudioNode | null { return this.stemGains[i] ?? null; }

  get stemSynthIndex(): number | null {
    return this.synthStem;
  }

  get stemSynthKeep(): boolean {
    return this.synthKeep;
  }

  // The DJ synth goes through stem i's chain (filter, drive, FX, then the deck fader and crossfader):
  // keep=false mutes the stem (REMPLACER), keep=true keeps it under the synth (DOUBLER);
  // null gives the synth back to the master. One deck at a time.
  setStemSynth(i: number | null, keep = false) {
    const route = this.synthRoute;
    if (!route) return;
    if (Deck.synthHolder && Deck.synthHolder !== this) Deck.synthHolder.releaseStemSynth();
    this.releaseStemSynth();
    if (i === null || i < 0 || i >= this.stemSynthIn.length) return;
    route.src.disconnect(route.dst);
    route.src.connect(this.stemSynthIn[i]);
    this.synthStem = i;
    this.synthStemVol = this.stemVol[i] ?? 1;
    this.synthKeep = keep;
    if (!keep) this.setStemVol(i, 0);
    Deck.synthHolder = this;
  }

  releaseStemSynth() {
    const route = this.synthRoute;
    if (!route || this.synthStem === null) return;
    route.src.disconnect(this.stemSynthIn[this.synthStem]);
    route.src.connect(route.dst);
    if (!this.synthKeep) this.setStemVol(this.synthStem, this.synthStemVol);
    this.synthStem = null;
    this.synthKeep = false;
    if (Deck.synthHolder === this) Deck.synthHolder = null;
  }

  // per-stem volume (0..1+); index follows stemNames order
  // the beat grid moved to sit on the kick drum (the drum machine recalibrates a song whose grid lands a sixteenth off)
  setGridOffset(sec: number): void {
    if (!Number.isFinite(sec)) return;
    this.gridByHand = this.loadGen;
    if (this.bpm > 0) {
        const period = 240 / this.bpm; // within a bar: which beat is the first one is kept
        this.beatGridOffset = ((sec % period) + period) % period;
    } else {
        this.beatGridOffset = Math.max(0, sec);
    }
  }

  setStemVol(i: number, v: number) {
    if (i < 0 || i >= this.stemVol.length) return;
    this.stopStemRamp(i);
    this.applyStemVol(i, v, 0.012);
  }

  // a stem goes to its new level over `sec` seconds (smooth curve), never with a step: what the intelligent DJ uses
  // to take stems down and bring them back. Any other change of that stem cancels the ramp.
  // power: the two levels cross on an equal-power law (the sum of power stays constant through the change), the way two stems trade places
  // The fade itself runs on the audio clock (one scheduled curve), so a busy page never makes it stair-step; a light timer only keeps stemVol (what the faders and the Remix read) in step with it.
  rampStemVol(i: number, to: number, sec: number, power = false) {
    if (i < 0 || i >= this.stemVol.length) return;
    this.stopStemRamp(i);
    const g = this.stemGains[i]?.gain;
    const from = g ? g.value : this.stemVol[i];
    if (sec <= 0.06 || Math.abs(to - from) < 0.005 || !g) {
      this.applyStemVol(i, to, 0.012);
      return;
    }
    const at = (k: number) => {
      const e = 0.5 - 0.5 * Math.cos(Math.PI * k); // slow start, slow end
      return power ? equalPower(from, to, e) : from + (to - from) * e;
    };
    const N = Math.max(16, Math.min(128, Math.round(sec * 60)));
    const curve = new Float32Array(N);
    for (let k = 0; k < N; k++) curve[k] = at(k / (N - 1));
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(from, now);
    g.setValueCurveAtTime(curve, now, sec);
    this.stemCurve.set(i, now + sec);
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
      this.stemVol[i] = at(k);
      if (k >= 1) { // finished: the curve holds its last value by itself
        window.clearInterval(id);
        this.stemRamps.delete(i);
        this.stemRampTo.delete(i);
        this.stemCurve.delete(i);
        this.recomputeStemMakeup();
      }
    }, 40);
    this.stemRamps.set(i, id);
    this.stemRampTo.set(i, to);
  }

  private stemRamps = new Map<number, number>();
  private stemRampTo = new Map<number, number>(); // where each ramp in progress is heading
  private stemCurve = new Map<number, number>(); // context time at which a stem's scheduled fade ends
  private stopStemRamp(i: number) {
    const id = this.stemRamps.get(i);
    if (id !== undefined) window.clearInterval(id);
    this.stemRamps.delete(i);
    this.stemRampTo.delete(i);
    const end = this.stemCurve.get(i);
    if (end !== undefined) { // stopped in the middle: hold the level reached, then whatever comes next starts from there
      this.stemCurve.delete(i);
      const g = this.stemGains[i]?.gain;
      if (g && end > this.ctx.currentTime) {
        const cur = g.value, now = this.ctx.currentTime;
        g.cancelScheduledValues(now);
        g.setValueAtTime(cur, now);
        this.stemVol[i] = cur;
      }
    }
  }

  // the level a stem is heading to: the end of its ramp in progress, else its current level (a level read mid-fade is not the one to come back to)
  stemSettledVol(i: number): number {
    return this.stemRampTo.get(i) ?? this.stemVol[i] ?? 1;
  }

  private applyStemVol(i: number, v: number, tc: number) {
    this.stemVol[i] = v;
    const g = this.stemGains[i]?.gain;
    if (g) g.setTargetAtTime(v, this.ctx.currentTime, tc);
    this.recomputeStemMakeup();
  }

  // Per-stem DJ FX pedalboard. Created on first use and spliced between the stem's
  // drive and its output point, so stems that never use it cost nothing.
  stemFxRack(i: number): FXRack | null {
    if (i < 0 || i >= this.stemOut.length) return null;
    let r = this.stemDjFx[i];
    if (!r) {
      r = new FXRack(this.ctx, STEM_FX);
      r.setClock(() => this.fxClock());
      const drive = this.stemDrive[i];
      drive.disconnect(this.stemOut[i]);
      drive.connect(r.input);
      r.output.connect(this.stemOut[i]);
      this.stemDjFx[i] = r;
    }
    return r;
  }

  // true when at least one DJ effect is engaged on stem i
  hasStemDjFx(i: number): boolean {
    const r = this.stemDjFx[i];
    return !!r && FX_LIST.some((fx) => r.getWet(fx.id) > 0);
  }

  // every stem back to a dry sound: filter, drive, reverb/delay sends, DJ FX, Rack routing
  resetStemFx() {
    for (let i = 0; i < this.stemFilter.length; i++) {
      this.setStemFilter(i, 0);
      this.setStemDrive(i, 0);
      this.setStemReverbSend(i, 0);
      this.setStemDelaySend(i, 0);
      this.stemDjFx[i]?.resetAll();
    }
    this.rack.clearTargets();
  }

  // whether any stem effect is on (drives the FX OFF button)
  get hasStemFx(): boolean {
    return (
      this.stemFilterX.some((x) => Math.abs(x) > 0.01) ||
      this.stemDriveAmt.some((v) => v > 0.01) ||
      this.stemReverbSend.some((v) => v > 0.01) ||
      this.stemDelaySend.some((v) => v > 0.01) ||
      this.rack.hasTargets ||
      this.stemDjFx.some((_, i) => this.hasStemDjFx(i))
    );
  }

  // ---- shared per-stem Reverb/Delay sends (see field comments above) ----
  setStemReverbSend(i: number, v: number) {
    if (i < 0 || i >= this.stemReverbSendGain.length) return;
    this.stemReverbSend[i] = Math.min(1, Math.max(0, v));
    this.stemReverbSendGain[i].gain.value = this.stemReverbSend[i] * 0.9 * (this.stemFxVol[i] ?? 0.4); // headroom
  }
  setStemDelaySend(i: number, v: number) {
    if (i < 0 || i >= this.stemDelaySendGain.length) return;
    this.stemDelaySend[i] = Math.min(1, Math.max(0, v));
    this.stemDelaySendGain[i].gain.value = this.stemDelaySend[i] * 0.8 * (this.stemFxVol[i] ?? 0.4);
  }
  // level of one stem's reverb and delay returns, 0..1
  setStemFxVol(i: number, v: number) {
    if (i < 0 || i >= this.stemFxVol.length) return;
    this.stemFxVol[i] = Math.min(1, Math.max(0, v));
    this.setStemReverbSend(i, this.stemReverbSend[i] ?? 0);
    this.setStemDelaySend(i, this.stemDelaySend[i] ?? 0);
  }

  setStemReverbDecay(sec: number) {
    this.stemReverbConv.buffer = makeReverbImpulse(this.ctx, Math.min(6, Math.max(0.3, sec)));
  }
  setStemDelayTime(sec: number) {
    this.stemDelayNode.delayTime.value = Math.min(1.5, Math.max(0.02, sec));
  }
  setStemDelayFeedback(v: number) {
    this.stemDelayFb.gain.value = Math.min(0.9, Math.max(0, v));
  }

  // ---- dedicated per-stem FX (see field comments above) — always live,
  // no targeting step: turning the knob IS the effect ----
  // bipolar filter: -1..0 = lowpass sweep, 0 = bypass, 0..1 = highpass sweep
  // (same curve as the whole-deck setFilter, just one instance per stem)
  setStemFilter(i: number, x: number) {
    if (i < 0 || i >= this.stemFilter.length) return;
    this.stemFilterX[i] = x;
    applyStemFilter(this.stemFilter[i], x);
  }
  setStemDrive(i: number, amt: number) {
    if (i < 0 || i >= this.stemDrive.length) return;
    const v = Math.min(1, Math.max(0, amt));
    this.stemDriveAmt[i] = v;
    this.stemDrive[i].curve = driveCurve(v);
  }

  // Automatic makeup gain on the stem bus. Treating stems as roughly
  // uncorrelated, total power ≈ Σ v_i². With every fader at 1 that's N (the full
  // mix); as faders drop we scale the bus by √(N / Σv_i²) so the perceived level
  // stays stable. Boost-only and capped at +12 dB so near-silence can't blow up.
  private recomputeStemMakeup() {
    if (!this.stemBus) return;
    const n = this.stemVol.length;
    if (!this.stemMakeup || n === 0) {
      this.stemBus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.03);
      return;
    }
    let power = 0;
    for (const v of this.stemVol) power += v * v;
    const makeup = power > 1e-4 ? Math.sqrt(n / power) : 1;
    const target = Math.min(this.makeupCap, Math.max(1, makeup)); // never cut
    // the compensation rises slowly and falls fast: when the faders come back up it is already gone, so nothing comes back louder
    this.stemBus.gain.setTargetAtTime(target, this.ctx.currentTime, target > this.stemBus.gain.value ? 0.25 : 0.1);
  }

  makeupCap = 4; // ≤ +12 dB by default; the Remix lowers it to +6 dB while it directs
  setMakeupCap(x: number) { this.makeupCap = Math.max(1, Math.min(4, x)); this.recomputeStemMakeup(); }

  // toggle the auto makeup gain (and reapply / reset the bus immediately)
  setStemMakeup(on: boolean) {
    this.stemMakeup = on;
    this.recomputeStemMakeup();
  }

  // toggle stem playback on/off, seamlessly if currently playing
  setStemsActive(on: boolean) {
    this.stemsWanted = on; // remembers intent across the next track loaded here
    this.scheduleStemRelease(on);
    if (on && !this.stemReady) return;
    if (on === this.stemsActive) return;
    const resume = this._playing;
    if (resume) this.pause(); // captures position into pausedAt
    this.stemsActive = on;
    if (resume) this.play(true);
  }

  // stems switched off for 45 seconds give their memory back (a 4-minute song: about 85 MB per stem);
  // switching them on again reloads them from the disk cache in a few seconds (ensureStems, prepared path)
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;
  static STEM_RELEASE_MS = 45_000;
  private scheduleStemRelease(on: boolean) {
    if (this.releaseTimer) clearTimeout(this.releaseTimer);
    this.releaseTimer = null;
    if (on || !this.stemReady || !this.stemHash) return;
    const gen = this.loadGen;
    this.releaseTimer = setTimeout(() => {
      this.releaseTimer = null;
      if (gen !== this.loadGen) return;
      this.releaseInactiveStems();
    }, Deck.STEM_RELEASE_MS);
  }
  // what the stems hold in memory right now, for the memory plan and the gauge
  memState(): DeckMem {
    const bytes = this.stemBuffers.reduce((t, b) => t + bufferBytes(b), 0);
    return { stemsActive: this.stemsActive, stemsLoaded: this.stemReady, reloadable: !!this.stemHash && !this.engraved.size, bytes };
  }
  // gives the stem buffers back (the memory governor, or the 2-minute timer): only stems that are off and that the
  // server's disk can hand back; returns the megabytes freed
  releaseInactiveStems(): number {
    const m = this.memState();
    if (m.stemsActive || !m.stemsLoaded || !m.reloadable) return 0;
    this.preparedHash = this.stemHash; // the stems are on the server's disk: the fast path reloads them
    this.stemCached = true;
    this.stemBuffers = [];
    this.stemStatus = "none";
    return toMB(m.bytes);
  }

  // separate the loaded track into stems (count per the chosen model) via the
  // server, fetch + decode them. Idempotent; updates stemStatus throughout.
  async ensureStems(): Promise<void> {
    if (this.stemReady) {
      this.stemStatus = "ready";
      return;
    }
    // prepared in advance: straight from the cache (allowed while playing, nothing is computed)
    if (this.preparedHash && this.stemCached && (await this.loadPreparedStems())) return;
    if (!this.stemCached && !this.playbackGate()) {
      this.stemStatus = "blocked";
      return;
    }
    if (!this.rawBlob) {
      this.stemStatus = "error";
      return;
    }
    if (this._streamOnly) {
      this.stemStatus = "error"; // a long track is never decoded, so its stems can't be either
      return;
    }
    this.stemStatus = "working";
    const model = this.stemModel;
    const gen = this.loadGen;
    try {
      const stemOpts = this.stemOptsQS();
      // the /separate POST below blocks server-side until the whole Demucs run
      // finishes, so progress has to come from a side-channel poll — compute
      // the content hash ourselves (matches the server's hashBytes()) so we
      // can start polling immediately, without waiting on that response.
      const hash = await sha1Hex16(await this.rawBlob.arrayBuffer());
      if (this.loadGen === gen) this.pollStemProgress(hash, model, gen);
      const res = await fetch(`/api/stems/separate?model=${model}${stemOpts}`, {
        method: "POST",
        body: this.rawBlob,
      });
      if (!res.ok) throw new Error(await res.text());
      const { stems } = (await res.json()) as { hash: string; stems: string[] };
      // user may have swapped tracks or the model/quality while we were separating — bail if so
      if (this.loadGen !== gen || this.stemModel !== model) return;
      const bufs = await this.decodeStems(stems, (n) => `/api/stems/${hash}/${n}?model=${model}${stemOpts}`, gen);
      if (this.loadGen !== gen || this.stemModel !== model) return;
      this.installStems(stems, bufs, hash);
    } catch (e) {
      if (this.loadGen === gen) this.stemStatus = "error"; // a newer track's own status shouldn't be clobbered
      console.error("[stems]", e);
    } finally {
      if (this.loadGen === gen) this.stopStemProgressPoll();
    }
  }

  get effectiveBPM() {
    return this.bpm ? Math.round(this.bpm * this.rate * 10) / 10 : 0;
  }

  // current pitch as a percentage (-x..+x), inverse of setPitch
  get pitchPct() {
    return (this.rate - 1) * 100;
  }

  get fxRack(): FXRack { return this.fx; }
  // current playback rate (tempo × scratch), for tools that follow the deck
  get playRate(): number { return this.effRate; }
  // active deck loop as [start, end] in track seconds, or null
  get loopRange(): [number, number] | null { return this.loopActive ? [this.loopStart, this.loopEnd] : null; }
  // post-fader output of stem i, to listen to it (e.g. the drums for a sidechain)
  stemTap(i: number): AudioNode | null { return this.stemOut[i] ?? null; }
  // 8D of one stem: its settings, and a change of them
  stem8D(i: number): Spatial8DOpts | null { return this.stemSpatial[i]?.opts ?? null; }
  setStem8D(i: number, p: Partial<Spatial8DOpts>): void { this.stemSpatial[i]?.set(p); }
  stem8DTurn(i: number): number { return this.stemSpatial[i]?.turnNow ?? 0; }
  // every active stem in 8D at once, spread around the head (each starts at its own angle) so the mix becomes ultra-spatial
  setAll8D(on: boolean, p: Partial<Spatial8DOpts> = {}): void {
    const n = Math.max(1, this.stemNames.length);
    for (let i = 0; i < n; i++) this.stemSpatial[i]?.set({ ...p, on, phase: i / n });
  }
  // the crowd plays through the deck's fader, after its EQ and FX
  crowdInput(): AudioNode { return this.volume; }
  setAudience(k: number) {
    this.audience = Math.min(1, Math.max(0, k));
    if (!this.audience && !this.audienceFx) return;
    if (!this.audienceFx) { this.audienceFx = new VirtualCrowd(this); this.audienceFx.setOpts(this.audienceOpts); }
    this.audienceFx.setLevel(this.audience);
  }
  audienceCheer() { this.audienceFx?.cheer(); }
  setAudienceOpts(p: Partial<CrowdOpts>) {
    this.audienceOpts = { ...this.audienceOpts, ...p };
    this.audienceFx?.setOpts(this.audienceOpts);
  }
  get retouchFx(): Retouch { return this.retouch; }

  public fxClock(): ClockInfo | null {
    if (!this.bpm || !this.rate) return null;
    const spb = 60 / this.bpm;
    const rel = (((this.position() - this.beatGridOffset) % spb) + spb) % spb;
    return {
      bpm: this.bpm * this.rate,
      toNextBeat: this._playing ? (spb - rel) / this.rate : 0,
      nextBeat: Math.floor((this.position() - this.beatGridOffset) / spb) + 1,
      playing: this._playing
    };
  }

  // Pump the stems on the beat (sidechain feel): every stem but the drums dips to
  // (1 - depth) on each beat and comes back over releaseBeats, so the kick stays punchy.
  // Scheduled on the audio clock, looking ahead a quarter second.
  setStemPump(on: boolean, depth = 0.8, releaseBeats = 0.5): void {
    if (this.pumpTimer) {
      clearInterval(this.pumpTimer);
      this.pumpTimer = null;
    }
    const now = this.ctx.currentTime;
    for (const o of this.stemOut) {
      o.gain.cancelScheduledValues(now);
      o.gain.setValueAtTime(1, now);
    }
    this.pumpLast = -1;
    if (!on) return;
    this.pumpTimer = setInterval(() => {
      const c = this.fxClock();
      if (!c || !c.playing) return;
      const spb = 60 / c.bpm;
      const t0 = this.ctx.currentTime;
      const horizon = t0 + 0.25;
      let t = t0 + c.toNextBeat;
      while (t < horizon) {
        if (t > this.pumpLast + spb * 0.5) {
          this.stemNames.forEach((name, i) => {
            if (name === "drums" || !this.stemOut[i]) return;
            const g = this.stemOut[i].gain;
            g.setValueAtTime(1, t); // a 3 ms attack instead of a step: no click on each beat
            g.linearRampToValueAtTime(1 - depth, t + 0.003);
            g.linearRampToValueAtTime(1, t + releaseBeats * spb);
          });
          this.pumpLast = t;
        }
        t += spb;
      }
    }, 50);
  }

  // FX rack — each effect has an independent wet level (0..1)
  setFxWet(name: FxName, v: number) {
    this.fx.setWet(name, v);
  }
  // p1 / p2 of an effect (e.g. sweep position), exposed for the dance tools
  setFxParam(name: FxName, key: "p1" | "p2", v: number) {
    this.fx.setParam(name, key, v);
  }
  // beat division of a tempo-synced effect (index in BEAT_DIVS)
  setFxBeat(name: FxName, idx: number) {
    this.fx.setBeat(name, idx);
  }
  getFxWet(name: FxName): number {
    return this.fx.getWet(name);
  }

  // beat loop of n beats from current position
  setBeatLoop(beats: number) {
    emitDj({ kind: "loop" });
    if (!this.buffer || !this.bpm) return;
    const secPerBeat = 60 / this.bpm;
    const rawStart = this.position();
    const start = this.quantize ? this.snapToBeat(rawStart) : rawStart;
    this.loopStart = start;
    this.loopEnd = Math.min(start + secPerBeat * beats, this.duration);
    this.loopActive = true;
    this.goOn(wrap(rawStart, [this.loopStart, this.loopEnd]));
  }

  // the playing song goes on from `at` without losing the beat
  private goOn(at: number): void {
    if (!this._playing) return;
    this.stopSources();
    this.pausedAt = at;
    this._playing = false;
    this.play(true);
  }
  // n beats further or back, in time (seconds when the tempo is unknown); inside a loop the loop goes along
  beatJump(beats: number, seconds = 0): void {
    if (!this.name) return;
    if (!this.bpm) { this.seek(this.position() + seconds); return; }
    const spb = 60 / this.bpm;
    if (this.loopActive) { this.changeLoop({ move: beats }); return; }
    const at = jumpTo(this.position(), beats, spb, this.duration);
    if (this._playing && this.buffer && !this._bufferLoading && !this._streamOnly) this.goOn(at); else this.seek(at);
  }
  changeLoop(how: { times?: number; move?: number }): boolean {
    if (!this.loopActive || !this.bpm) return false;
    const next = changeLoop([this.loopStart, this.loopEnd], how, this.position(), 60 / this.bpm, this.duration);
    if (!next) return false;
    [this.loopStart, this.loopEnd] = next.range;
    if (this._playing) this.goOn(next.pos); else this.pausedAt = next.pos;
    return true;
  }
  get loopBeats(): number { return this.loopActive && this.bpm ? ((this.loopEnd - this.loopStart) * this.bpm) / 60 : 0; }

  // loop over an explicit passage [from, to] in seconds (e.g. the waveform selection)
  setLoopRange(from: number, to: number) {
    if (!this.buffer) return;
    const start = Math.max(0, Math.min(from, to));
    const end = Math.min(this.duration, Math.max(from, to));
    if (!(end - start > 0.01)) return;
    this.loopStart = start;
    this.loopEnd = end;
    this.loopActive = true;
    if (this._playing) {
      this.stopSources();
      this.pausedAt = start;
      this._playing = false;
      this.play();
    } else {
      this.pausedAt = start;
    }
  }

  clearLoop() {
    if (!this.loopActive) return;
    const pos = this.position();
    this.loopActive = false;
    this.goOn(pos);
  }

  // beat loop of n beats on ONE stem, from its current position — the other
  // stems keep playing untouched. Mutates the live AudioBufferSourceNode
  // directly (Web Audio allows changing loop/loopStart/loopEnd mid-playback),
  // so there's no stop/restart click and no risk of desyncing the other stems.
  // opts.quantize (default true) snaps the loop-in point to the nearest beat
  // instead of the exact click position, for a cleaner capture.
  // Returns whether the loop actually engaged — false on every silent-no-op
  // guard below (stems off, not ready, BPM unknown, bad index). The panel uses
  // this to decide whether to show the loop as active, instead of assuming a
  // click always "took" (see stemLoopBeatsVal comment above).
  setStemBeatLoop(i: number, beats: number, opts?: { quantize?: boolean; start?: number }): boolean {
    if (!this.stemsActive || !this.stemReady || !this.bpm) return false;
    if (i < 0 || i >= this.stemGains.length) return false;
    const secPerBeat = 60 / this.bpm;
    const rawStart = this.position();
    let start = opts?.start !== undefined
      ? Math.max(0, opts.start)
      : (opts?.quantize ?? true)
        ? Math.max(0, Math.round((rawStart - this.beatGridOffset) / secPerBeat) * secPerBeat + this.beatGridOffset)
        : rawStart;
    // at the very end of the track there is no room left for the loop: take the last bars instead
    start = Math.max(0, Math.min(start, this.duration - secPerBeat * beats));
    const end = Math.min(start + secPerBeat * beats, this.duration);
    this.stemLoopActive[i] = true;
    this.stemLoopStart[i] = start;
    this.stemLoopEnd[i] = end;
    this.stemLoopBeatsVal[i] = beats;
    this.stemLoopWrapCount[i] = 0;
    const src = this.activeSources[i];
    if (src) {
      src.loopStart = start;
      src.loopEnd = end;
      src.loop = true;
    }
    this.scheduleStemLoopWrap(i);
    return true;
  }

  clearStemLoop(i: number) {
    if (i < 0 || i >= this.stemGains.length) return;
    this.stemLoopBeatsVal[i] = null;
    if (!this.stemLoopActive[i]) return;
    this.stemLoopActive[i] = false;
    this.clearStemLoopTimer(i);
    const src = this.activeSources[i];
    if (src) src.loop = false;
    // restore full volume in case the loop was cleared mid-fade
    const g = this.stemGains[i];
    if (g) {
      g.gain.cancelScheduledValues(this.ctx.currentTime);
      g.gain.value = this.stemVol[i] ?? 1;
    }
    this.resyncStem(i);
  }

  // every stem loop off, each stem back in place
  clearAllStemLoops() {
    for (let i = 0; i < this.stemLoopActive.length; i++) this.clearStemLoop(i);
  }

  // Slip: once a stem loop is released, restart that stem at the deck's timeline position
  // so it plays in time with the other stems again (a 10 ms dip hides the jump).
  private resyncStem(i: number) {
    const old = this.activeSources[i];
    const buf = this.stemBuffers[i];
    if (!this._playing || !this.stemsActive || !old || !buf) return;
    const DIP = 0.01;
    const now = this.ctx.currentTime;
    const when = now + DIP;
    let pos = this.startOffset + (when - this.startCtxTime) * this.effRate;
    if (this.loopActive && pos >= this.loopEnd) {
      const len = this.loopEnd - this.loopStart;
      pos = this.loopStart + ((pos - this.loopStart) % len);
    }
    if (pos >= this.duration - 0.02) return;
    const src = this.buildSource(buf, this.stemPre[i], i === 0, i);
    src.start(when, pos);
    old.onended = () => old.disconnect();
    try {
      old.stop(when);
    } catch {
      /* already stopped */
    }
    this.activeSources[i] = src;
    const g = this.stemGains[i].gain;
    const base = this.stemVol[i] ?? 1;
    g.cancelScheduledValues(now);
    g.setValueAtTime(base, now);
    g.linearRampToValueAtTime(0, when);
    g.linearRampToValueAtTime(base, when + DIP);
  }

  // halve/double the CURRENT loop length live, keeping the same start point —
  // the classic loop-resize gesture (½ / ×2) on real DJ hardware. Returns
  // whether it actually resized (false if no loop is active on this stem).
  resizeStemLoop(i: number, factor: 0.5 | 2): boolean {
    if (i < 0 || i >= this.stemGains.length || !this.stemLoopActive[i]) return false;
    const start = this.stemLoopStart[i];
    const newLen = Math.max(0.01, (this.stemLoopEnd[i] - start) * factor);
    const end = Math.min(start + newLen, this.duration);
    this.stemLoopEnd[i] = end;
    if (this.stemLoopBeatsVal[i] != null) this.stemLoopBeatsVal[i] = this.stemLoopBeatsVal[i]! * factor;
    this.stemLoopWrapCount[i] = 0;
    const src = this.activeSources[i];
    if (src) src.loopEnd = end;
    this.scheduleStemLoopWrap(i);
    return true;
  }

  // Returns current loop position (0-1) and wrap count
  stemLoopStatus(i: number): { phase: number; wraps: number; start: number; end: number } | null {
    if (i < 0 || i >= Deck.STEM_MAX) return null;
    if (!this.stemLoopActive[i]) return null;
    const start = this.stemLoopStart[i];
    const len = this.stemLoopEnd[i] - start;
    if (!(len > 0)) return null;
    const phase = ((((this.position() - start) % len) + len) % len) / len;
    return { phase, wraps: this.stemLoopWrapCount[i] ?? 0, start, end: this.stemLoopEnd[i] };
  }

  // Shifts loop window by given beats while keeping length
  shiftStemLoop(i: number, beats: number): boolean {
    if (i < 0 || i >= this.stemGains.length) return false;
    if (!this.stemLoopActive[i] || !this.bpm) return false;
    const len = this.stemLoopEnd[i] - this.stemLoopStart[i];
    const delta = beats * (60 / this.bpm);
    const start = Math.max(0, Math.min(this.stemLoopStart[i] + delta, this.duration - len));
    const end = start + len;
    const forward = start > this.stemLoopStart[i];
    this.stemLoopStart[i] = start;
    this.stemLoopEnd[i] = end;
    this.stemLoopWrapCount[i] = 0;
    const src = this.activeSources[i];
    if (src) {
      if (forward) {
        src.loopEnd = end;
        src.loopStart = start;
      } else {
        src.loopStart = start;
        src.loopEnd = end;
      }
    }
    this.scheduleStemLoopWrap(i);
    return true;
  }

  // "smooth" loop boundary: a short fade-to-silence-and-back centred on every
  // loop seam so successive repeats don't click/thump. 0 = off (hard cut).
  setStemLoopSmooth(i: number, ms: number) {
    if (i < 0 || i >= Deck.STEM_MAX) return;
    this.stemLoopSmoothMs[i] = Math.max(0, Math.min(80, ms));
    if (this.stemLoopActive[i]) this.scheduleStemLoopWrap(i);
  }

  // "Roll" mode: after `repeats` wraps the loop releases itself and the stem
  // continues on naturally from wherever the track would be — as opposed to
  // "Lock" (repeats = null), which stays looped until manually cleared.
  setStemLoopRoll(i: number, repeats: number | null) {
    if (i < 0 || i >= Deck.STEM_MAX) return;
    this.stemLoopRollAt[i] = repeats;
  }

  // Snapshot the current loop configuration of stem `i` so it can be saved in presets/library
  // per-stem waveform peaks, cached per decoded buffer (freed together with it)
  private stemPeakCache = new WeakMap<AudioBuffer, Float32Array>();
  getStemPeaks(i: number): Float32Array | null {
    const buf = this.stemBuffers[i];
    if (!buf) return null;
    let peaks = this.stemPeakCache.get(buf);
    if (!peaks) {
      peaks = buildWaveformPeaks(buf, 1200);
      this.stemPeakCache.set(buf, peaks);
    }
    return peaks;
  }

  getStemLoopState(i: number): { active: boolean; beats: number | null; start: number; end: number; smoothMs: number; rollAt: number | null } | null {
    if (i < 0 || i >= Deck.STEM_MAX) return null;
    return {
      active: !!this.stemLoopActive[i],
      beats: this.stemLoopBeatsVal[i] ?? null,
      start: this.stemLoopStart[i] ?? 0,
      end: this.stemLoopEnd[i] ?? 0,
      smoothMs: this.stemLoopSmoothMs[i] ?? 10,
      rollAt: this.stemLoopRollAt[i] ?? null,
    };
  }

  // Recall and engage a saved loop for stem `i`
  recallStemLoop(i: number, saved: { beats?: number | null; start?: number; end?: number; smoothMs?: number; rollAt?: number | null }): boolean {
    if (!this.stemsActive || !this.stemReady || i < 0 || i >= this.stemGains.length) return false;
    if (saved.smoothMs !== undefined) this.stemLoopSmoothMs[i] = saved.smoothMs;
    if (saved.rollAt !== undefined) this.stemLoopRollAt[i] = saved.rollAt;

    if (saved.beats != null && this.bpm) {
      return this.setStemBeatLoop(i, saved.beats);
    } else if (saved.start !== undefined && saved.end !== undefined && saved.end > saved.start) {
      this.stemLoopActive[i] = true;
      this.stemLoopStart[i] = saved.start;
      this.stemLoopEnd[i] = saved.end;
      this.stemLoopBeatsVal[i] = saved.beats ?? null;
      this.stemLoopWrapCount[i] = 0;
      const src = this.activeSources[i];
      if (src) {
        src.loopStart = saved.start;
        src.loopEnd = saved.end;
        src.loop = true;
      }
      this.scheduleStemLoopWrap(i);
      return true;
    }
    return false;
  }

  private clearStemLoopTimer(i: number) {
    const t = this.stemLoopWrapTimer[i];
    if (t) {
      clearTimeout(t);
      this.stemLoopWrapTimer[i] = null;
    }
  }

  // precisely schedules the NEXT loop-wrap instant for stem `i` (via a
  // recursively-recomputed setTimeout, so no drift accumulates), and at that
  // instant applies the smoothing duck and/or counts toward Roll release.
  // Schedules the next loop seam for stem `i`. The smoothing duck is scheduled on the
  // AUDIO clock at the exact seam instant; the setTimeout only wakes up early to queue
  // it, so timer jitter (busy CPU, separation running) cannot move the dip off the loop
  // point. Seam bookkeeping (count, Roll release) runs once the seam has passed.
  private scheduleStemLoopWrap(i: number) {
    this.clearStemLoopTimer(i);
    if (!this.stemLoopActive[i] || !this._playing) return;
    const start = this.stemLoopStart[i];
    const len = (this.stemLoopEnd[i] - start) / Math.max(0.01, this.effRate);
    if (!(len > 0) || !isFinite(len)) return;
    const posNow = this.startOffset + (this.ctx.currentTime - this.startCtxTime) * this.effRate;
    const sinceStart = Math.max(0, posNow - start);
    const untilWrapSec = len - (sinceStart % len);
    const seamAt = this.ctx.currentTime + untilWrapSec; // audio-clock instant of the seam
    const smoothMs = this.stemLoopSmoothMs[i] ?? 0;
    const fadeSec = Math.min(untilWrapSec * 0.9, smoothMs / 1000);
    const WAKE_AHEAD = 0.15; // seconds before the seam at which the timer queues the duck
    const wakeInMs = Math.max(0, (untilWrapSec - WAKE_AHEAD) * 1000);
    this.stemLoopWrapTimer[i] = setTimeout(() => {
      if (!this.stemLoopActive[i]) return;
      if (fadeSec > 0.0005) {
        const g = this.stemGains[i];
        const base = this.stemVol[i] ?? 1;
        const now = this.ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.setValueAtTime(base, Math.max(now, seamAt - fadeSec / 2));
        g.gain.linearRampToValueAtTime(0, seamAt);
        g.gain.linearRampToValueAtTime(base, seamAt + fadeSec / 2);
      }
      const afterMs = Math.max(0, (seamAt - this.ctx.currentTime) * 1000 + 5);
      this.stemLoopWrapTimer[i] = setTimeout(() => {
        if (!this.stemLoopActive[i]) return;
        this.stemLoopWrapCount[i]++;
        const rollAt = this.stemLoopRollAt[i];
        if (rollAt != null && this.stemLoopWrapCount[i] >= rollAt) {
          this.clearStemLoop(i); // Roll: release — the stem continues naturally
          return;
        }
        this.scheduleStemLoopWrap(i);
      }, afterMs);
    }, wakeInMs);
  }

  get hasLoop() {
    return this.loopActive;
  }

  // whole-track repeat toggle (the song restarts automatically at the end)
  toggleRepeat(): boolean {
    this.repeat = !this.repeat;
    return this.repeat;
  }

  // copy a slice of ONE isolated stem from the current position (or active loop)
  // into an AudioBuffer — lets the sampler or exporter grab isolated stems
  captureStemSlice(stemIdx: number, beats = 4): AudioBuffer | null {
    if (!this.stemReady || stemIdx < 0 || stemIdx >= this.stemBuffers.length) return null;
    const stemBuf = this.stemBuffers[stemIdx];
    if (!stemBuf) return null;

    const secPerBeat = this.bpm ? 60 / this.bpm : 0.5;
    let startSec = this.position();
    let durSec = secPerBeat * beats;

    // If this stem is actively looping, grab the exact active loop window
    if (this.stemLoopActive[stemIdx]) {
      startSec = this.stemLoopStart[stemIdx];
      durSec = Math.max(0.05, this.stemLoopEnd[stemIdx] - startSec);
    }

    const sr = stemBuf.sampleRate;
    const startSample = Math.max(0, Math.floor(startSec * sr));
    const len = Math.min(Math.floor(durSec * sr), stemBuf.length - startSample);
    if (len <= 0) return null;

    const ch = stemBuf.numberOfChannels;
    const out = this.ctx.createBuffer(ch, len, sr);
    for (let c = 0; c < ch; c++) {
      const src = stemBuf.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0; i < len; i++) dst[i] = src[startSample + i] || 0;
    }
    return out;
  }

  // copy a slice of the loaded track from the current position into a new
  // buffer — used by the sampler to "grab" a chunk of the playing song.
  captureSlice(beats = 4): AudioBuffer | null {
    if (!this.buffer) return null;
    const secPerBeat = this.bpm ? 60 / this.bpm : 0.5;
    const dur = Math.min(secPerBeat * beats, 4);
    const sr = this.buffer.sampleRate;
    const startSample = Math.floor(this.position() * sr);
    const len = Math.min(Math.floor(dur * sr), this.buffer.length - startSample);
    if (len <= 0) return null;
    const ch = this.buffer.numberOfChannels;
    const out = this.ctx.createBuffer(ch, len, sr);
    for (let c = 0; c < ch; c++) {
      const src = this.buffer.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0; i < len; i++) dst[i] = src[startSample + i] || 0;
    }
    return out;
  }

  // hard clear: stop playback, drop the loaded track entirely (so the deck is
  // "— vide —" again) and return every control to neutral. Per-deck PANIC.
  // stop every timer and source of this deck so a replaced engine can be garbage-collected
  // the boxes of the « Effets VST » module: on one stem, or on the whole song (-1). Nothing in the path until the first one is asked for
  private fxAt: AudioNode[] = [];
  private fxChains = new Map<number, FxChain>();
  vstFxChain(i: number): FxChain {
    let c = this.fxChains.get(i); if (c) return c;
    const from = i < 0 ? this.rack.output : this.fxAt[i], to = i < 0 ? this.volume : this.stemBus;
    this.fxChains.set(i, (c = new FxChain(this.ctx))); from.connect(c.input); c.output.connect(to); from.disconnect(to); return c;
  }

  dispose() {
    for (const c of this.fxChains.values()) c.close();
    this.setStemPump(false);
    this.stopStemProgressPoll();
    for (let i = 0; i < this.stemLoopWrapTimer.length; i++) this.clearStemLoopTimer(i);
    this.stopSources();
    this.cleanupMediaEl();
    this.fx.dispose();
    for (const r of this.stemDjFx) r?.dispose();
    this.rack.dispose();
    this.life.abort();
  }

  unload() {
    this.hotCues = [null, null, null, null];
    this.cleanupMediaEl();
    this.stopSources();
    this._playing = false;
    this.buffer = null;
    this.name = "";
    this.duration = 0;
    this.bpm = 0;
    this.key = null;
    this.peaks = new Float32Array(0);
    this.cuePoint = 0;
    this.pausedAt = 0;
    this.startOffset = 0;
    this.loopActive = false;
    this.sourceLink = "";
    this.coverArt = "";
    this._streamOnly = false;
    this.rawBlob = null;
    this.origin = null;
    this.clearStems();
    this.loadGen++;
    this.reset();
  }

  // reset every control to neutral but keep the loaded buffer and playback going
  reset() {
    this.setTrim(1);
    this.setVolume(1);
    this.setEQ("low", 0);
    this.setEQ("mid", 0);
    this.setEQ("high", 0);
    this.keyShift = 0;
    this.setFilter(0);
    this.setPitch(0);
    this.scratch(0);
    this.clearLoop();
    this.repeat = false;
    this.fx.resetAll();
    this.retouch.reset();
  }

  eqDb(band: "low" | "mid" | "high"): number {
    return this[band].gain.value;
  }

  // capture the current mixer/FX state so it can be stored with a track
  getSettings(): DeckSettings {
    const fx: Partial<Record<FxName, number>> = {};
    const fxp: Partial<Record<FxName, { beat: number; p1: number; p2: number }>> = {};
    for (const m of FX_LIST) {
      fx[m.id] = this.fx.getWet(m.id);
      fxp[m.id] = { beat: this.fx.getBeat(m.id), p1: this.fx.getParam(m.id, "p1"), p2: this.fx.getParam(m.id, "p2") };
    }
    return {
      trim: this.trim.gain.value,
      volume: this.volume.gain.value,
      low: this.low.gain.value,
      mid: this.mid.gain.value,
      high: this.high.gain.value,
      filter: this.filterX,
      pitch: this.pitchPct,
      fx,
      fxp,
      rack: this.rack.export(),
      retouch: this.retouch.export(),
      hot: [...this.hotCues],
    };
  }

  // restore a previously captured state
  applySettings(s: DeckSettings) {
    this.setTrim(s.trim);
    this.setVolume(s.volume);
    this.setEQ("low", s.low);
    this.setEQ("mid", s.mid);
    this.setEQ("high", s.high);
    this.setFilter(s.filter);
    this.setPitch(s.pitch);
    for (const m of FX_LIST) {
      const p = s.fxp?.[m.id];
      if (p) {
        this.fx.setBeat(m.id, p.beat);
        this.fx.setParam(m.id, "p1", p.p1);
        this.fx.setParam(m.id, "p2", p.p2);
      }
      if (typeof s.fx[m.id] === "number") this.setFxWet(m.id, s.fx[m.id] as number);
    }
    if (s.rack) this.rack.import(s.rack);
    if (s.retouch) this.retouch.import(s.retouch);
    if (Array.isArray(s.hot)) this.hotCues = [0, 1, 2, 3].map((k) => (typeof s.hot?.[k] === "number" ? (s.hot[k] as number) : null));
  }

  getLevel(): number {
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    return sum / (arr.length * 255);
  }

  // live spectrum for the spectral view
  get fftBins(): number {
    return this.analyser.frequencyBinCount;
  }
  getSpectrum(arr: Uint8Array<ArrayBuffer>) {
    this.analyser.getByteFrequencyData(arr);
  }

  // time-domain samples for the oscilloscope view
  get fftSize(): number {
    return this.analyser.fftSize;
  }
  getWaveform(arr: Uint8Array<ArrayBuffer>) {
    this.analyser.getByteTimeDomainData(arr);
  }
}
