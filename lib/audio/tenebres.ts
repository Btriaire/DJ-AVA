import type { DJEngine } from "./engine";
import { onModuleGate } from "./moduleGate";
import { jamChanged } from "./jamModules";
import { perEngine, tickEvery } from "./perEngine";
import { DEFAULT_TENEBRES, TENEBRES_PRESETS, THUNDERS, distanceParams, nextAutoDelay, pickVariant, type TenebresSettings, type ThunderKind } from "../tenebresBank";
import { thunderSamples } from "../tenebresSynth";
import { PIPE_TUNES, DEFAULT_PIPES, normalizePipes, pipeFrequency, noteSeconds, noteAt, droneMidis, type PipeSettings } from "../tenebresPipes";
import { DEFAULT_OPTIONS, roomSeconds, roomWet, varyRate, normalizeOptions, pickSource, type SoundOptions, type RoomId } from "../tenebresOptions";
import { MAX_SAMPLE_VARIANTS, RAIN_URL, sampleUrl, pickSample } from "../tenebresSamples";
import { busLevel, MAX_VOICES, overflow, sampleGain } from "../tenebresMix";
import { tenebresStems } from "./tenebresStems";
import { nextGrid } from "./stemJam";
import { BAR_BEATS, followsTempo } from "../tenebresGrid";
import type { Deck } from "./Deck";
import { CornemuseSampler } from "./tenebresCornemuse";
import type { DarkCategory } from "../tenebresStemBank";
import { BASS_VOICES, DEFAULT_BASS, bassFrequency, driveCurve, bassEnvelope, glideSeconds, type BassSettings } from "../tenebresBass";
import { MARCH_PATTERNS, MARCH_VOICES, DEFAULT_MARCH, clampBpm, stepSeconds, velocityAt, humanizeOffset, type MarchSettings, type MarchVoice } from "../tenebresMarch";
import { VOICES, voiceUrl, voiceRate, nextCryKind, DEFAULT_VOICE, type VoiceKind, type VoiceSettings } from "../tenebresVoices";

const KEY = "djsynth.tenebres.v1";

type StoredState = {
  s: TenebresSettings;
  preset: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function sanitizeSettings(raw: unknown, fallback: TenebresSettings): TenebresSettings {
  if (!isRecord(raw)) return { ...fallback };
  return {
    level: clamp01(numberOr(raw.level, fallback.level)),
    distance: clamp01(numberOr(raw.distance, fallback.distance)),
    intensity: clamp01(numberOr(raw.intensity, fallback.intensity)),
    autoStorm: typeof raw.autoStorm === "boolean" ? raw.autoStorm : fallback.autoStorm,
    autoEverySec: clamp(numberOr(raw.autoEverySec, fallback.autoEverySec), 5, 3600),
    rain: clamp01(numberOr(raw.rain, fallback.rain)),
  };
}

function readStored(): StoredState {
  const fallback: StoredState = { s: { ...DEFAULT_TENEBRES }, preset: "" };
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return fallback;
    const s = sanitizeSettings(parsed.s, DEFAULT_TENEBRES);
    const preset = typeof parsed.preset === "string" ? parsed.preset : "";
    return { s, preset };
  } catch {
    return fallback;
  }
}

export class Tenebres {
  s: TenebresSettings;
  preset: string;

  private readonly ctx: AudioContext;
  private readonly bus: GainNode;

  private open = true;
  // The module starts open: onModuleGate only reports closures and reopenings.
  private autoAt = 0;

  private impulse: AudioBuffer | null = null;
  // Live sound options for this engine instance.
  public o: SoundOptions = { ...DEFAULT_OPTIONS };
  // Cache reverb impulse responses by room.
  private readonly impulses = new Map<RoomId, AudioBuffer>();
  private rainBuffer: AudioBuffer | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastVariants = new Map<ThunderKind, number>();
  // Decoded real recordings per thunder kind, filled once by loadReal.
  private readonly realBuffers = new Map<ThunderKind, AudioBuffer[]>();
  // Last played real sample index per kind, used to avoid immediate repeats.
  private readonly lastReal = new Map<ThunderKind, number>();
  // Decoded real rain loop, stays null when the file is missing.
  private realRain: AudioBuffer | null = null;
  // Public voice settings for the UI.
  v: VoiceSettings = { ...DEFAULT_VOICE };
  // Loaded voice buffers grouped by kind.
  private readonly voiceBuffers = new Map<VoiceKind, AudioBuffer[]>();
  // Last played variant index per kind.
  private readonly lastVoice = new Map<VoiceKind, number>();
  // Last voice kind that was played.
  private lastVoiceKind: VoiceKind | null = null;
  // Next automatic cry time in ms, zero means unscheduled.
  private cryAt = 0;
  // Public bagpipe settings: tune, drone, root, level and breath.
  pp: PipeSettings = { ...DEFAULT_PIPES };
  // Handle of the timer that schedules the next bagpipe note.
  private pipeTimer: ReturnType<typeof setInterval> | null = null;
  // Index of the next note to play inside the current tune.
  private pipeIndex = 0;
  // Audio time at which the next bagpipe note must start.
  private pipeNextAt = 0;
  // Output gain shared by the whole bagpipe section.
  private pipeGain: GainNode | null = null;
  // Drone oscillators currently running.
  private pipeDrones: OscillatorNode[] = [];
  // Cancel callbacks of the bagpipe voices still in flight.
  private readonly pipeVoices = new Set<() => void>();
  // FreePats bagpipe sampler, created on first use with the pipe output as destination.
  private cornemuse: CornemuseSampler | null = null;
  // Current bass patch settings, shared with the settings UI.
  b: BassSettings = { ...DEFAULT_BASS };
  // Last frequency sent to the bass voice, in Hz (used by the glide logic).
  private lastBassHz = 0;
  // Timestamp of the last bass note triggered.
  private lastBassAt = 0;
  // Live march settings, mirrored by the UI panel.
  m: MarchSettings = { ...DEFAULT_MARCH };
  // Interval handle driving the march scheduler.
  private marchTimer: ReturnType<typeof setInterval> | null = null;
  // Index of the next step to be scheduled.
  private marchStep = 0;
  // Audio-context time (ctx.currentTime) of the next due step.
  private marchNextAt = 0;
  // Gain node feeding the march bus.
  private marchGain: GainNode | null = null;
  // Reusable noise buffer for the percussive hits.
  private noiseBuffer: AudioBuffer | null = null;
  // Back-reference to the owning engine.
  private readonly engineRef: DJEngine;
  // Pure cancel callbacks for the bass voices currently sounding.
  private readonly bassStops = new Set<() => void>();
  private lastKind: ThunderKind | null = null;
  private readonly activeSources = new Set<AudioBufferSourceNode>();

  constructor(engine: DJEngine) {
    this.ctx = engine.ctx;
    this.engineRef = engine;

    const restored = readStored();
    this.s = restored.s;
    this.preset = restored.preset;

    const bus = engine.ctx.createGain();
    bus.gain.value = 0;
    bus.connect(engine.masterIn);
    this.bus = bus;

    onModuleGate("tenebres", (open) => {
      this.open = open;
      if (open) {
        this.applyLevel();
        this.startRain();
        this.updateRainGain();
        this.scheduleAuto(true);
      } else {
        this.stopAll();
        this.applyLevel();
      }
    }, engine.lifeSignal);

    tickEvery(engine, 1000, () => {
      this.tickAuto();
      this.tickCries();
    });

    this.applyAll();
    void this.loadReal();
    this.loadVoiceSettings();
    this.loadOptions();
    this.loadPipes();
    void this.loadVoices();
    this.loadBassSettings();
    this.loadMarchSettings();
    // Rhythmic bindings route their notes through this plugin entry.
    engine.plugins.set("tenebres-bass", { play: (midi, vel, sec) => this.playBass(midi, vel, sec) });
  }

  set(patch: Partial<TenebresSettings>): void {
    const merged: unknown = { ...this.s, ...patch };
    this.s = sanitizeSettings(merged, this.s);
    this.preset = "";
    this.applyAll();
    this.save();
    jamChanged();
  }

  usePreset(id: string): void {
    const found = TENEBRES_PRESETS.find((item) => item.id === id);
    if (!found) return;
    this.s = sanitizeSettings(found.s, found.s);
    this.preset = found.id;
    this.applyAll();
    this.save();
    jamChanged();
  }

  reset(): void {
    this.s = { ...DEFAULT_TENEBRES };
    this.preset = "";
    this.applyAll();
    this.save();
    jamChanged();
  }

  trigger(kind: ThunderKind): void {
    if (!this.open) return;
    this.capVoices();

    const def = THUNDERS.find((item) => item.id === kind);
    if (!def) return;

    const previous = this.lastVariants.get(kind);
    const variant = pickVariant(def.variants, previous === undefined ? null : previous, Math.random);
    this.lastVariants.set(kind, variant);
    this.lastKind = kind;
    if (this.tryStems(kind === "rumble" || kind === "distant" ? "nappe" : "impact")) return;

    const ctx = this.ctx;
    const dp = distanceParams(this.s.distance);

    const source = ctx.createBufferSource();
    const real = this.realBuffers.get(kind);
    const hasReal = real !== undefined && real.length > 0;
    const choice = pickSource(this.o.source, hasReal, Math.random);
    if (choice === "real" && real !== undefined && hasReal) {
      const idx = pickSample(real.length, this.lastReal.get(kind) ?? null, Math.random);
      this.lastReal.set(kind, idx);
      source.buffer = real[idx] ?? this.getThunderBuffer(kind, variant);
    } else {
      source.buffer = this.getThunderBuffer(kind, variant);
    }
    source.playbackRate.value = varyRate(this.o.vary, Math.random);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = clamp(dp.cutoffHz, 20, Math.max(40, ctx.sampleRate * 0.45));
    filter.Q.value = 0.7;

    const wetAmount = this.o.room === "dry" ? 0 : clamp01(dp.wet * roomWet(this.o.room) / 0.22);
    const dry = ctx.createGain();
    dry.gain.value = 1 - wetAmount;
    const wet = ctx.createGain();
    wet.gain.value = wetAmount;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.getImpulse();

    const sum = ctx.createGain();

    const delay = ctx.createDelay(2);
    delay.delayTime.value = clamp(dp.delayMs / 1000, 0, 2);

    const out = ctx.createGain();
    const distanceGain = Math.pow(10, dp.gainDb / 20);
    const intensityGain = 0.35 + 0.65 * clamp01(this.s.intensity);
    out.gain.value = clamp(distanceGain * intensityGain, 0, 4);

    source.connect(filter);
    filter.connect(dry);
    dry.connect(sum);
    filter.connect(wet);
    wet.connect(convolver);
    convolver.connect(sum);
    sum.connect(delay);
    delay.connect(out);
    out.connect(this.bus);

    const cleanup = (): void => {
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        filter.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        dry.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        wet.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        convolver.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        sum.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        delay.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        out.disconnect();
      } catch {
        /* already disconnected */
      }
      this.activeSources.delete(source);
    };

    source.onended = () => {
      cleanup();
    };

    this.activeSources.add(source);
    source.start();
  }

  // Returns the number of currently active thunder strikes.
  playing(): number {
    return this.activeSources.size;
  }

  // Returns the kind of the last thunder played.
  lastKindPlayed(): ThunderKind | null {
    return this.lastKind;
  }

  // Returns the seconds until the next automatic storm, or null if none is scheduled.
  nextAutoIn(): number | null {
    if (!this.open || !this.s.autoStorm || this.autoAt <= 0) {
      return null;
    }
    return Math.max(0, (this.autoAt - Date.now()) / 1000);
  }

  realCount(): number {
    let count = 0;
    for (const thunder of THUNDERS) {
      const buffers = this.realBuffers.get(thunder.id);
      if (buffers !== undefined && buffers.length > 0) {
        count += 1;
      }
    }
    if (this.realRain !== null) {
      count += 1;
    }
    return count;
  }

  private async fetchBuffer(url: string): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(url);
      const contentType = response.headers.get("content-type");
      if (!response.ok || (contentType !== null && contentType.toLowerCase().includes("text/html"))) {
        return null;
      }
      const data = await response.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(data);
      return this.normalizeBuffer(decoded);
    } catch {
      return null;
    }
  }

  private async loadReal(): Promise<void> {
    for (const thunder of THUNDERS) {
      const buffers: AudioBuffer[] = [];
      for (let n = 1; n <= MAX_SAMPLE_VARIANTS; n += 1) {
        const buffer = await this.fetchBuffer(sampleUrl(thunder.id, n));
        if (buffer === null) {
          break;
        }
        buffers.push(buffer);
      }
      if (buffers.length > 0) {
        this.realBuffers.set(thunder.id, buffers);
      }
    }

    const rain = await this.fetchBuffer(RAIN_URL);
    if (rain !== null) {
      this.realRain = rain;
      if (this.rainSource !== null) {
        this.stopRain();
        this.startRain();
      }
    }

    jamChanged();
  }

  // Merge voice settings and clamp bounded values.
  setVoice(patch: Partial<VoiceSettings>): void {
    const nextGrave = patch.grave === undefined ? this.v.grave : patch.grave;
    const grave = Number.isFinite(nextGrave) ? Math.min(1, Math.max(0, nextGrave)) : this.v.grave;
    const nextCriesEverySec = patch.criesEverySec === undefined ? this.v.criesEverySec : patch.criesEverySec;
    const criesEverySec = Number.isFinite(nextCriesEverySec) ? Math.min(120, Math.max(5, nextCriesEverySec)) : this.v.criesEverySec;
    const autoCries = patch.autoCries === undefined ? this.v.autoCries : patch.autoCries;
    this.v = { grave, autoCries, criesEverySec };
    this.cryAt = 0;
    this.saveVoiceSettings();
    jamChanged();
  }

  // Count voice kinds that have at least one loaded buffer.
  voiceCount(): number {
    let count = 0;
    for (const voice of VOICES) {
      const buffers = this.voiceBuffers.get(voice.id);
      if (buffers !== undefined && buffers.length > 0) {
        count += 1;
      }
    }
    return count;
  }

  // Return the last voice kind that was triggered.
  lastVoicePlayed(): VoiceKind | null {
    return this.lastVoiceKind;
  }

  triggerVoice(kind: VoiceKind): void {
    if (!this.open) return;
    this.capVoices();

    const buffers = this.voiceBuffers.get(kind);
    if (!buffers || buffers.length === 0) return;

    const idx = pickSample(buffers.length, this.lastVoice.get(kind) ?? null, Math.random);
    this.lastVoice.set(kind, idx);
    this.lastVoiceKind = kind;
    if (this.tryStems("voix")) return;

    const buffer = buffers[idx];
    if (!buffer) return;

    const ctx = this.ctx;
    const dp = distanceParams(this.s.distance);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = voiceRate(this.v.grave, Math.random);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = clamp(dp.cutoffHz, 20, Math.max(40, ctx.sampleRate * 0.45));
    filter.Q.value = 0.7;

    const wetAmount = this.o.room === "dry" ? 0 : clamp01(dp.wet * roomWet(this.o.room) / 0.22);
    const dry = ctx.createGain();
    dry.gain.value = 1 - wetAmount;
    const wet = ctx.createGain();
    wet.gain.value = wetAmount;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.getImpulse();

    const sum = ctx.createGain();

    const delay = ctx.createDelay(2);
    delay.delayTime.value = clamp(dp.delayMs / 1000, 0, 2);

    const out = ctx.createGain();
    out.gain.value = Math.min(4, Math.max(0, Math.pow(10, dp.gainDb / 20) * (0.6 + 0.4 * clamp01(this.s.intensity))));

    source.connect(filter);
    filter.connect(dry);
    dry.connect(sum);
    filter.connect(wet);
    wet.connect(convolver);
    convolver.connect(sum);
    sum.connect(delay);
    delay.connect(out);
    out.connect(this.bus);

    const cleanup = (): void => {
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        filter.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        dry.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        wet.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        convolver.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        sum.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        delay.disconnect();
      } catch {
        /* already disconnected */
      }
      try {
        out.disconnect();
      } catch {
        /* already disconnected */
      }
      this.activeSources.delete(source);
      jamChanged();
    };

    source.onended = cleanup;
    this.activeSources.add(source);
    source.start();
  }

  // Loads persisted voice settings from local storage safely.
  // Merge and normalize a partial sound-options patch.
  public setOptions(patch: Partial<SoundOptions>): void {
    this.o = normalizeOptions({ ...this.o, ...patch });
    this.saveOptions();
    jamChanged();
  }

  // Restore persisted sound options when storage is available.
  private loadOptions(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      const stored = localStorage.getItem("djsynth.tenebres.options.v1");
      if (stored === null) {
        return;
      }
      const parsed: unknown = JSON.parse(stored);
      this.o = normalizeOptions(parsed);
    } catch {
      // Ignore invalid persisted options.
    }
  }

  // Persist current sound options when storage is available.
  private saveOptions(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      localStorage.setItem("djsynth.tenebres.options.v1", JSON.stringify(this.o));
    } catch {
      // Ignore storage write failures.
    }
  }

  // Apply a partial bagpipe patch, sync the live gain and persist it.
  setPipes(patch: Partial<PipeSettings>): void {
    this.pp = normalizePipes({ ...this.pp, ...patch });
    if (this.pp.bank !== "synth") {
      void this.ensureCornemuse().load(this.pp.bank);
    }
    if (this.pipeGain) {
      this.pipeGain.gain.setTargetAtTime(clamp01(this.pp.level), this.ctx.currentTime, 0.05);
    }
    this.savePipes();
    jamChanged();
  }

  // Read the saved bagpipe settings from local storage.
  // Starts the pipe tune and optional drones if the context is open.
  pipesStart(): void {
    if (!this.open || this.pipesRunning()) {
      return;
    }
    if (this.pipeGain === null) {
      const gain = this.ctx.createGain();
      gain.gain.value = clamp01(this.pp.level);
      gain.connect(this.bus);
      this.pipeGain = gain;
    }
    if (this.pp.drone && this.pipeGain !== null && !this.startSampledDrones()) {
      for (const midi of droneMidis(this.pp.root)) {
        const osc = this.ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = pipeFrequency(midi);
        const droneGain = this.ctx.createGain();
        droneGain.gain.value = 0.12;
        osc.connect(droneGain);
        droneGain.connect(this.pipeGain);
        osc.start();
        this.pipeDrones.push(osc);
      }
    }
    this.pipeIndex = 0;
    this.pipeNextAt = this.ctx.currentTime + 0.1;
    this.pipeTimer = setInterval(() => this.schedulePipes(), 30);
    jamChanged();
  }

  // Stops the pipe timer, drones, and any active note voices.
  pipesStop(): void {
    const wasRunning = this.pipeTimer !== null;
    if (this.pipeTimer !== null) {
      clearInterval(this.pipeTimer);
      this.pipeTimer = null;
    }
    for (const drone of this.pipeDrones) {
      try {
        drone.stop();
      } catch {
        // Ignore already stopped drones.
      }
    }
    this.pipeDrones.length = 0;
    const voices = Array.from(this.pipeVoices);
    for (const voice of voices) {
      voice();
    }
    this.pipeVoices.clear();
    if (wasRunning) {
      jamChanged();
    }
  }

  // Schedules pipe notes ahead of the audio clock.
    // Master deck when it plays and the pipes follow the song; null keeps the pipes own tempo.
  private gridDeck(): Deck | null {
    if (!this.pp.follow) return null;
    const deck = this.engineRef.masterDeck();
    if (deck === null || !deck.playing || !followsTempo(deck.bpm, deck.playRate)) return null;
    return deck;
  }

  private schedulePipes(): void {
    if (!this.open) {
      this.pipesStop();
      return;
    }
    const tune = PIPE_TUNES.find((t) => t.id === this.pp.tune) ?? PIPE_TUNES[0];
    if (tune === undefined || tune.notes.length === 0) {
      return;
    }
    const horizon = this.ctx.currentTime + 0.15;
    const deck = this.gridDeck();
    const bpm = deck === null ? tune.bpm : deck.bpm * deck.playRate;
    while (this.pipeNextAt < horizon) {
      if (deck !== null && this.pipeIndex === 0) {
        // Phrases start on the next bar of the song.
        this.pipeNextAt = Math.max(this.pipeNextAt, nextGrid(deck, BAR_BEATS).at);
      }

      const note = noteAt(tune, this.pipeIndex);
      if (note === null) {
        this.pipeIndex = 0;
        continue;
      }
      const seconds = noteSeconds(note.beats, bpm);
      this.playPipeNote(note.midi, this.pipeNextAt, seconds);
      this.pipeNextAt += seconds;
      this.pipeIndex = (this.pipeIndex + 1) % tune.notes.length;
    }
  }

  // Plays one chanter note with vibrato and a short breath noise layer.
  // Lazily creates the FreePats bagpipe sampler routed through the pipe output.
  private ensureCornemuse(): CornemuseSampler {
    if (this.cornemuse === null) {
      this.cornemuse = new CornemuseSampler(this.ctx, this.pipeGain ?? undefined);
    }
    return this.cornemuse;
  }

  // Plays one sampled note when a sampled bank is selected and loaded.
  // Returns false so the caller can fall back to the synth voice.
  private playSampledNote(midi: number, when: number, seconds: number): boolean {
    if (this.pp.bank === "synth") {
      return false;
    }
    const bank = this.pp.bank;
    const sampler = this.ensureCornemuse();
    if (!sampler.ready(bank)) {
      // Start the download once; the synth keeps playing until it lands.
      void sampler.load(bank);
      return false;
    }
    const voice = sampler.noteOn(midi, {
      bank,
      when,
      velocity: this.pp.level,
      duration: seconds,
      fold: true
    });
    if (voice === null) {
      return false;
    }
    this.pipeVoices.add(() => {
      voice.stop();
    });
    return true;
  }

  // Starts the sampled drones when a sampled bank is selected and loaded.
  // Returns false so the caller can fall back to the synthetic drones.
  private startSampledDrones(): boolean {
    if (this.pp.bank === "synth") {
      return false;
    }
    const bank = this.pp.bank;
    const sampler = this.ensureCornemuse();
    if (!sampler.ready(bank)) {
      void sampler.load(bank);
      return false;
    }
    for (const offset of [0, 12]) {
      const voice = sampler.noteOn(this.pp.root + offset, { bank, fold: true });
      if (voice !== null) {
        this.pipeVoices.add(() => {
          voice.stop();
        });
      }
    }
    return true;
  }

  private playPipeNote(midi: number, when: number, seconds: number): void {
    if (this.playSampledNote(midi, when, seconds)) return;
    if (this.pipeGain === null) {
      const gain = this.ctx.createGain();
      gain.gain.value = clamp01(this.pp.level);
      gain.connect(this.bus);
      this.pipeGain = gain;
    }
    const out = this.pipeGain;
    if (out === null) {
      return;
    }
    const frequency = pipeFrequency(midi);
    const duration = Math.max(0.04, seconds);
    const attackEnd = when + 0.03;
    const releaseStart = when + Math.max(0.03, duration - 0.08);
    const end = when + duration;
    const target = Math.max(0.0001, clamp01(this.pp.level * 0.5));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(target, attackEnd);
    env.gain.setValueAtTime(target, releaseStart);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2200;
    filter.Q.value = 0.7;
    env.connect(filter);
    filter.connect(out);

    const saw = this.ctx.createOscillator();
    saw.type = "sawtooth";
    saw.frequency.value = frequency;
    const sawGain = this.ctx.createGain();
    sawGain.gain.value = 0.5;
    saw.connect(sawGain);
    sawGain.connect(env);

    const square = this.ctx.createOscillator();
    square.type = "square";
    square.frequency.value = frequency;
    const squareGain = this.ctx.createGain();
    squareGain.gain.value = 0.25;
    square.connect(squareGain);
    squareGain.connect(env);

    const vibrato = this.ctx.createOscillator();
    vibrato.type = "sine";
    vibrato.frequency.value = 5;
    const vibratoGain = this.ctx.createGain();
    vibratoGain.gain.value = 4;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(saw.frequency);
    vibratoGain.connect(square.frequency);

    const breath = this.ctx.createBufferSource();
    breath.buffer = this.pipeNoiseBuffer(duration);
    const breathFilter = this.ctx.createBiquadFilter();
    breathFilter.type = "bandpass";
    breathFilter.frequency.value = 1200;
    breathFilter.Q.value = 0.8;
    const breathGain = this.ctx.createGain();
    breathGain.gain.value = 0.06;
    breath.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(env);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) {
        return;
      }
      cleaned = true;
      try {
        saw.stop();
      } catch {
        // Ignore already stopped oscillators.
      }
      try {
        square.stop();
      } catch {
        // Ignore already stopped oscillators.
      }
      try {
        vibrato.stop();
      } catch {
        // Ignore already stopped oscillators.
      }
      try {
        breath.stop();
      } catch {
        // Ignore already stopped buffers.
      }
      saw.disconnect();
      sawGain.disconnect();
      square.disconnect();
      squareGain.disconnect();
      vibrato.disconnect();
      vibratoGain.disconnect();
      breath.disconnect();
      breathFilter.disconnect();
      breathGain.disconnect();
      env.disconnect();
      filter.disconnect();
      this.pipeVoices.delete(cleanup);
    };
    saw.onended = cleanup;
    this.pipeVoices.add(cleanup);

    saw.start(when);
    square.start(when);
    vibrato.start(when);
    breath.start(when);
    saw.stop(end);
    square.stop(end);
    vibrato.stop(end);
    breath.stop(end);
  }

  // Builds a short white-noise buffer for the breath layer.
  private pipeNoiseBuffer(seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * Math.max(0.01, seconds)));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private loadPipes(): void {
    if (typeof localStorage === "undefined") return;
    try {
      const raw = localStorage.getItem("djsynth.tenebres.pipes.v1");
      if (raw === null) return;
      const parsed: unknown = JSON.parse(raw);
      this.pp = normalizePipes(parsed);
      if (this.pp.bank !== "synth") {
        void this.ensureCornemuse().load(this.pp.bank);
      }
    } catch {
      // Unreadable storage: keep the current settings untouched.
    }
  }

  // Write the current bagpipe settings to local storage.
  private savePipes(): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem("djsynth.tenebres.pipes.v1", JSON.stringify(this.pp));
    } catch {
      // Storage unavailable: silently skip the write.
    }
  }

  // True while the bagpipe sequencer timer is armed.
  pipesRunning(): boolean {
    return this.pipeTimer !== null;
  }

  // Index of the note currently playing inside the melody.
  pipesIndex(): number {
    return this.pipeIndex;
  }

  private loadVoiceSettings(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      const raw = localStorage.getItem("djsynth.tenebres.voix.v1");
      if (raw === null) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return;
      }
      const candidate = parsed as { grave?: unknown; autoCries?: unknown; criesEverySec?: unknown };
      if (typeof candidate.grave === "number" && Number.isFinite(candidate.grave)) {
        this.v.grave = Math.min(1, Math.max(0, candidate.grave));
      }
      if (typeof candidate.autoCries === "boolean") {
        this.v.autoCries = candidate.autoCries;
      }
      if (typeof candidate.criesEverySec === "number" && Number.isFinite(candidate.criesEverySec)) {
        this.v.criesEverySec = Math.min(120, Math.max(5, candidate.criesEverySec));
      }
    } catch {
      // Ignore unreadable or malformed persisted settings.
    }
  }

  // Persists current voice settings to local storage safely.
  private saveVoiceSettings(): void {
    try {
      localStorage.setItem("djsynth.tenebres.voix.v1", JSON.stringify(this.v));
    } catch {
      // Ignore storage write failures.
    }
  }

  // Fetches and stores available buffers for every voice definition.
  private async loadVoices(): Promise<void> {
    for (const def of VOICES) {
      const buffers: AudioBuffer[] = [];
      for (let n = 1; n <= def.variants; n += 1) {
        const buffer = await this.fetchBuffer(voiceUrl(def.id, n));
        if (buffer === null) {
          break;
        }
        buffers.push(buffer);
      }
      if (buffers.length > 0) {
        this.voiceBuffers.set(def.id, buffers);
      }
    }
    jamChanged();
  }

  // Advances automatic crying when enabled and due.
  private tickCries(): void {
    if (!this.open || !this.v.autoCries) {
      this.cryAt = 0;
      return;
    }
    const now = Date.now();
    if (this.cryAt <= 0) {
      this.cryAt = now + Math.max(1, nextAutoDelay(this.v.criesEverySec, Math.random)) * 1000;
      return;
    }
    if (now < this.cryAt) {
      return;
    }
    this.cryAt = 0;
    this.triggerVoice(nextCryKind(Math.random));
    this.cryAt = now + Math.max(1, nextAutoDelay(this.v.criesEverySec, Math.random)) * 1000;
  }

  // Merge a partial bass patch, validating each field and persisting the result.
  setBass(patch: Partial<BassSettings>): void {
    if (typeof patch.voice === "string" && BASS_VOICES.some((entry) => entry.id === patch.voice)) {
      this.b.voice = patch.voice;
    }
    if (typeof patch.octave === "number" && Number.isFinite(patch.octave)) {
      this.b.octave = Math.min(0, Math.max(-2, Math.round(patch.octave)));
    }
    if (typeof patch.roughness === "number" && Number.isFinite(patch.roughness)) {
      this.b.roughness = clamp01(patch.roughness);
    }
    if (typeof patch.glide === "number" && Number.isFinite(patch.glide)) {
      this.b.glide = clamp01(patch.glide);
    }
    if (typeof patch.level === "number" && Number.isFinite(patch.level)) {
      this.b.level = clamp01(patch.level);
    }
    this.saveBassSettings();
    jamChanged();
  }

  // True while a bass note has been played less than 1.5 s ago.
  bassPlaying(): boolean {
    return Date.now() - this.lastBassAt < 1500;
  }

  // Restore persisted bass settings, keeping the current value for any invalid field.
  private loadBassSettings(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      const raw = localStorage.getItem("djsynth.tenebres.bass.v1");
      if (raw === null) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null) {
        return;
      }
      const data = parsed as Record<string, unknown>;
      if (typeof data.voice === "string") {
        const wanted = data.voice;
        const voiceEntry = BASS_VOICES.find((entry) => entry.id === wanted);
        if (voiceEntry !== undefined) {
          this.b.voice = voiceEntry.id;
        }
      }
      if (
        typeof data.octave === "number" &&
        Number.isInteger(data.octave) &&
        data.octave >= -2 &&
        data.octave <= 0
      ) {
        this.b.octave = data.octave;
      }
      if (
        typeof data.roughness === "number" &&
        Number.isFinite(data.roughness) &&
        data.roughness >= 0 &&
        data.roughness <= 1
      ) {
        this.b.roughness = data.roughness;
      }
      if (
        typeof data.glide === "number" &&
        Number.isFinite(data.glide) &&
        data.glide >= 0 &&
        data.glide <= 1
      ) {
        this.b.glide = data.glide;
      }
      if (
        typeof data.level === "number" &&
        Number.isFinite(data.level) &&
        data.level >= 0 &&
        data.level <= 1
      ) {
        this.b.level = data.level;
      }
    } catch {
      // Corrupted or blocked storage: keep the in-memory settings.
    }
  }

  // Persist the current bass settings to localStorage.
  private saveBassSettings(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      localStorage.setItem("djsynth.tenebres.bass.v1", JSON.stringify(this.b));
    } catch {
      // Storage unavailable or full: the patch stays valid in memory.
    }
  }

  // Merge a partial march configuration into the live settings, validating every field.
  setMarch(patch: Partial<MarchSettings>): void {
    const next: MarchSettings = { ...this.m };
    const pattern = patch.pattern;
    if (typeof pattern === "string" && MARCH_PATTERNS.some((entry) => entry.id === pattern)) {
      if (pattern !== next.pattern && patch.bpm === undefined) {
        const found = MARCH_PATTERNS.find((entry) => entry.id === pattern);
        if (found) {
          next.bpm = found.bpm;
        }
      }
      next.pattern = pattern;
    }
    const bpm = patch.bpm;
    if (typeof bpm === "number" && Number.isFinite(bpm)) {
      next.bpm = clampBpm(bpm);
    }
    const level = patch.level;
    if (typeof level === "number" && Number.isFinite(level)) {
      next.level = clamp01(level);
    }
    const humanize = patch.humanize;
    if (typeof humanize === "number" && Number.isFinite(humanize)) {
      next.humanize = clamp01(humanize);
    }
    const follow = patch.follow;
    if (typeof follow === "boolean") {
      next.follow = follow;
    }
    this.m = next;
    if (this.marchGain !== null) {
      this.marchGain.gain.setTargetAtTime(clamp01(this.m.level), this.ctx.currentTime, 0.03);
    }
    this.saveMarchSettings();
    jamChanged();
  }

  // Report whether the march scheduler is currently running.
  marchRunning(): boolean {
    return this.marchTimer !== null;
  }

  // Return the step index (0 to 15) that was programmed last.
  marchCurrentStep(): number {
    return ((this.marchStep - 1) % 16 + 16) % 16;
  }

  // Resolve the effective march tempo, optionally following the master deck.
  marchBpm(): number {
    if (this.m.follow) {
      const deck = this.engineRef.masterDeck();
      if (deck !== null && Number.isFinite(deck.bpm) && deck.bpm > 0) {
        const rate = deck.playRate || 1;
        if (Number.isFinite(rate)) {
          return clampBpm(deck.bpm * rate);
        }
      }
    }
    return clampBpm(this.m.bpm);
  }

  // Restore the persisted march settings, field by field, from localStorage.
  private loadMarchSettings(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      const raw = localStorage.getItem("djsynth.tenebres.march.v1");
      if (raw === null) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null) {
        return;
      }
      const data = parsed as Record<string, unknown>;
      const next: MarchSettings = { ...this.m };
      const pattern = data.pattern;
      if (typeof pattern === "string" && MARCH_PATTERNS.some((entry) => entry.id === pattern)) {
        next.pattern = pattern;
      }
      const bpm = data.bpm;
      if (typeof bpm === "number" && Number.isFinite(bpm)) {
        next.bpm = clampBpm(bpm);
      }
      const level = data.level;
      if (typeof level === "number" && Number.isFinite(level)) {
        next.level = clamp01(level);
      }
      const humanize = data.humanize;
      if (typeof humanize === "number" && Number.isFinite(humanize)) {
        next.humanize = clamp01(humanize);
      }
      const follow = data.follow;
      if (typeof follow === "boolean") {
        next.follow = follow;
      }
      this.m = next;
    } catch {
      return;
    }
  }

  // Persist the current march settings to localStorage.
  private saveMarchSettings(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      localStorage.setItem("djsynth.tenebres.march.v1", JSON.stringify(this.m));
    } catch {
      return;
    }
  }

  public playBass(midi: number, vel: number, sec: number): void {
    if (this.tryStems("basse")) return;
    if (!this.open) {
      return;
    }

    const v = BASS_VOICES.find((x) => x.id === this.b.voice) ?? BASS_VOICES[0];
    if (v === undefined) {
      return;
    }

    const hz = bassFrequency(midi, this.b.octave);
    const now = this.ctx.currentTime;
    const env = bassEnvelope(sec, v);
    const glide = glideSeconds(this.b.glide, v);
    const nodes: AudioNode[] = [];

    const osc1 = this.ctx.createOscillator();
    osc1.type = v.wave1;
    nodes.push(osc1);

    let osc2: OscillatorNode | null = null;
    if (v.wave2 !== null) {
      osc2 = this.ctx.createOscillator();
      osc2.type = v.wave2;
      osc2.detune.value = v.detuneCents;
      nodes.push(osc2);
    }

    const sub = this.ctx.createOscillator();
    sub.type = "sine";
    nodes.push(sub);

    const subGain = this.ctx.createGain();
    subGain.gain.value = v.sub * 0.8;
    nodes.push(subGain);

    const mix = this.ctx.createGain();
    nodes.push(mix);

    const gain1 = this.ctx.createGain();
    gain1.gain.value = 0.5;
    nodes.push(gain1);
    osc1.connect(gain1).connect(mix);

    if (osc2 !== null) {
      const gain2 = this.ctx.createGain();
      gain2.gain.value = 0.35;
      nodes.push(gain2);
      osc2.connect(gain2).connect(mix);
    }

    sub.connect(subGain).connect(mix);

    if (glide > 0 && this.lastBassHz > 0 && Date.now() - this.lastBassAt < 2000) {
      osc1.frequency.setValueAtTime(this.lastBassHz, now);
      osc1.frequency.exponentialRampToValueAtTime(hz, now + glide);
      if (osc2 !== null) {
        osc2.frequency.setValueAtTime(this.lastBassHz, now);
        osc2.frequency.exponentialRampToValueAtTime(hz, now + glide);
      }
      sub.frequency.setValueAtTime(this.lastBassHz / 2, now);
      sub.frequency.exponentialRampToValueAtTime(hz / 2, now + glide);
    } else {
      osc1.frequency.setValueAtTime(hz, now);
      if (osc2 !== null) {
        osc2.frequency.setValueAtTime(hz, now);
      }
      sub.frequency.setValueAtTime(hz / 2, now);
    }

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = driveCurve(clamp01(0.5 * v.drive + 0.5 * this.b.roughness));
    shaper.oversample = "2x";
    nodes.push(shaper);
    mix.connect(shaper);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = v.cutoffHz;
    filter.Q.value = 1.2;
    nodes.push(filter);
    shaper.connect(filter);

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0, now);
    const peak = clamp01(vel) * 0.9 * clamp01(this.b.level);
    amp.gain.linearRampToValueAtTime(peak, now + env.attack);
    amp.gain.setValueAtTime(peak, now + env.sustainUntil);
    amp.gain.linearRampToValueAtTime(0, now + env.sustainUntil + env.release);
    nodes.push(amp);
    filter.connect(amp).connect(this.bus);

    const stopAt = now + env.sustainUntil + env.release + 0.05;
    osc1.start(now);
    osc1.stop(stopAt);
    if (osc2 !== null) {
      osc2.start(now);
      osc2.stop(stopAt);
    }
    sub.start(now);
    sub.stop(stopAt);

    let stop: () => void = (): void => {};
    const dispose = (): void => {
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors.
        }
      }
      this.bassStops.delete(stop);
    };

    stop = (): void => {
      try {
        osc1.stop();
      } catch {
        // Ignore stop errors.
      }
      if (osc2 !== null) {
        try {
          osc2.stop();
        } catch {
          // Ignore stop errors.
        }
      }
      try {
        sub.stop();
      } catch {
        // Ignore stop errors.
      }
      dispose();
    };

    this.bassStops.add(stop);
    osc1.onended = dispose;

    this.lastBassHz = hz;
    this.lastBassAt = Date.now();
  }

  private stopBass(): void {
    const stops = Array.from(this.bassStops);
    for (const stop of stops) {
      stop();
    }
    this.bassStops.clear();
  }

startMarch(): void {
  if (!this.open || this.marchRunning()) {
    return;
  }
  let marchGain = this.marchGain;
  if (marchGain === null) {
    marchGain = this.ctx.createGain();
    marchGain.connect(this.bus);
    this.marchGain = marchGain;
  }
  marchGain.gain.value = clamp01(this.m.level);
  this.marchStep = 0;
  this.marchNextAt = this.ctx.currentTime + 0.05;
  this.marchTimer = setInterval(() => this.scheduleMarch(), 25);
  jamChanged();
}

stopMarch(): void {
  if (this.marchTimer !== null) {
    clearInterval(this.marchTimer);
    this.marchTimer = null;
    jamChanged();
  }
}

private scheduleMarch(): void {
  if (!this.open) {
    this.stopMarch();
    return;
  }
  const pattern = MARCH_PATTERNS.find((p) => p.id === this.m.pattern) ?? MARCH_PATTERNS[0];
  if (!pattern) {
    return;
  }
  const horizon = this.ctx.currentTime + 0.12;
  while (this.marchNextAt < horizon) {
    for (const voice of MARCH_VOICES) {
      const vel = velocityAt(pattern, voice, this.marchStep);
      if (vel > 0) {
        const jitter = humanizeOffset(this.m.humanize, Math.random);
        const when = Math.max(this.ctx.currentTime, this.marchNextAt + jitter);
        if (pattern.roll === true && voice === "snare") {
          const rollStep = stepSeconds(this.marchBpm()) / 4;
          for (let k = 0; k < 4; k += 1) {
            this.hitMarch(voice, vel * Math.pow(0.85, k), when + rollStep * k);
          }
        } else {
          this.hitMarch(voice, vel, when);
        }
      }
    }
    this.marchStep += 1;
    this.marchNextAt += stepSeconds(this.marchBpm());
  }
}

private hitMarch(voice: MarchVoice, vel: number, when: number): void {
  const out = this.marchGain;
  if (out === null) {
    return;
  }
  if (voice === "snare") {
    // bright noise burst plus a short stick tone
    const snareNoise = this.noise();
    const snareFilter = this.ctx.createBiquadFilter();
    snareFilter.type = "highpass";
    snareFilter.frequency.value = 1800;
    const snareGain = this.ctx.createGain();
    snareGain.gain.setValueAtTime(vel * 0.9, when);
    snareGain.gain.exponentialRampToValueAtTime(0.001, when + 0.16);
    snareNoise.connect(snareFilter);
    snareFilter.connect(snareGain);
    snareGain.connect(out);
    snareNoise.start(when);
    snareNoise.stop(when + 0.2);
    snareNoise.onended = () => {
      try {
        snareNoise.disconnect();
        snareFilter.disconnect();
        snareGain.disconnect();
      } catch {
        // nodes already released
      }
    };
    const stick = this.ctx.createOscillator();
    stick.type = "triangle";
    stick.frequency.value = 190;
    const stickGain = this.ctx.createGain();
    stickGain.gain.setValueAtTime(vel * 0.5, when);
    stickGain.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
    stick.connect(stickGain);
    stickGain.connect(out);
    stick.start(when);
    stick.stop(when + 0.2);
    stick.onended = () => {
      try {
        stick.disconnect();
        stickGain.disconnect();
      } catch {
        // nodes already released
      }
    };
    return;
  }
  if (voice === "kick") {
    // low sine drop for the bass drum
    const kick = this.ctx.createOscillator();
    kick.type = "sine";
    kick.frequency.setValueAtTime(95, when);
    kick.frequency.exponentialRampToValueAtTime(45, when + 0.22);
    const kickGain = this.ctx.createGain();
    kickGain.gain.setValueAtTime(vel, when);
    kickGain.gain.exponentialRampToValueAtTime(0.001, when + 0.45);
    kick.connect(kickGain);
    kickGain.connect(out);
    kick.start(when);
    kick.stop(when + 0.5);
    kick.onended = () => {
      try {
        kick.disconnect();
        kickGain.disconnect();
      } catch {
        // nodes already released
      }
    };
    return;
  }
  if (voice === "timp") {
    // deep resonant sine with a soft low transient
    const timp = this.ctx.createOscillator();
    timp.type = "sine";
    timp.frequency.setValueAtTime(118, when);
    timp.frequency.exponentialRampToValueAtTime(84, when + 0.5);
    const timpGain = this.ctx.createGain();
    timpGain.gain.setValueAtTime(vel * 0.95, when);
    timpGain.gain.exponentialRampToValueAtTime(0.001, when + 1.4);
    timp.connect(timpGain);
    timpGain.connect(out);
    timp.start(when);
    timp.stop(when + 1.5);
    timp.onended = () => {
      try {
        timp.disconnect();
        timpGain.disconnect();
      } catch {
        // nodes already released
      }
    };
    const thump = this.noise();
    const thumpFilter = this.ctx.createBiquadFilter();
    thumpFilter.type = "lowpass";
    thumpFilter.frequency.value = 220;
    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(vel * 0.4, when);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    thump.connect(thumpFilter);
    thumpFilter.connect(thumpGain);
    thumpGain.connect(out);
    thump.start(when);
    thump.stop(when + 0.5);
    thump.onended = () => {
      try {
        thump.disconnect();
        thumpFilter.disconnect();
        thumpGain.disconnect();
      } catch {
        // nodes already released
      }
    };
    return;
  }
  // rim: very short band limited click
  const rim = this.noise();
  const rimFilter = this.ctx.createBiquadFilter();
  rimFilter.type = "bandpass";
  rimFilter.frequency.value = 2600;
  rimFilter.Q.value = 4;
  const rimGain = this.ctx.createGain();
  rimGain.gain.setValueAtTime(vel * 0.8, when);
  rimGain.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
  rim.connect(rimFilter);
  rimFilter.connect(rimGain);
  rimGain.connect(out);
  rim.start(when);
  rim.stop(when + 0.08);
  rim.onended = () => {
    try {
      rim.disconnect();
      rimFilter.disconnect();
      rimGain.disconnect();
    } catch {
      // nodes already released
    }
  };
}

private noise(): AudioBufferSourceNode {
  let buffer = this.noiseBuffer;
  if (buffer === null) {
    // half a second of mono white noise, built once and reused
    const frames = Math.floor(this.ctx.sampleRate * 0.5);
    buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }
  const source = this.ctx.createBufferSource();
  source.buffer = buffer;
  return source;
}

  private applyAll(): void {
    this.applyLevel();
    if (!this.open) {
      this.stopRain();
      this.autoAt = 0;
      return;
    }
    this.startRain();
    this.updateRainGain();
    this.scheduleAuto(true);
  }

  private applyLevel(): void {
    const target = busLevel(this.s.level, this.open);
    this.bus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  private save(): void {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(KEY, JSON.stringify({ s: this.s, preset: this.preset }));
    } catch {
      /* Storage can be blocked; settings remain in memory. */
    }
  }

  private scheduleAuto(force: boolean): void {
    if (!this.open || !this.s.autoStorm) {
      this.autoAt = 0;
      return;
    }
    if (!force && this.autoAt > 0) return;
    const seconds = nextAutoDelay(this.s.autoEverySec, Math.random);
    this.autoAt = Date.now() + Math.max(1, seconds) * 1000;
  }

  private tickAuto(): void {
    if (!this.open || !this.s.autoStorm) {
      this.autoAt = 0;
      return;
    }
    if (this.autoAt <= 0) {
      this.scheduleAuto(true);
      return;
    }
    if (Date.now() < this.autoAt) return;

    this.autoAt = 0;
    const def = THUNDERS[Math.floor(Math.random() * THUNDERS.length)];
    if (def) this.trigger(def.id);
    this.scheduleAuto(true);
  }

  private getThunderBuffer(kind: ThunderKind, variant: number): AudioBuffer {
    const key = `${kind}:${variant}`;
    const cached = this.buffers.get(key);
    if (cached) return cached;

    const samples = thunderSamples(kind, variant, this.ctx.sampleRate);
    const length = Math.max(1, samples.length);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    this.buffers.set(key, buffer);
    return buffer;
  }

  // The old private impulse field is removed; this method caches impulses per room in this.impulses.
  private getImpulse(): AudioBuffer {
    const room = this.o.room;
    const cached = this.impulses.get(room);
    if (cached !== undefined) {
      return cached;
    }
    const seconds = Math.max(0.1, roomSeconds(room));
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * (seconds + 0.2)));
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * Math.pow(1 - i / length, 2.6);
      }
    }
    this.impulses.set(room, buffer);
    return buffer;
  }

  private getRainBuffer(): AudioBuffer {
    if (this.realRain) return this.realRain;
    if (this.rainBuffer) return this.rainBuffer;

    const ctx = this.ctx;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 4));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let low = 0;
    let slow = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      low = low * 0.72 + white * 0.28;
      slow = slow * 0.9995 + white * 0.0005;
      const mod = 0.75 + 0.25 * Math.sin((i / ctx.sampleRate) * Math.PI * 0.37);
      data[i] = (white * 0.35 + low * 0.15 + slow * 2.5) * mod * 0.22;
    }

    const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.08), Math.floor(length / 4));
    for (let i = 0; i < fadeSamples; i += 1) {
      const fade = i / fadeSamples;
      data[i] *= fade;
      data[length - 1 - i] *= fade;
    }

    this.rainBuffer = buffer;
    return buffer;
  }

  private rainTarget(): number {
    const amount = clamp01(this.s.rain);
    // Linear level up to full scale: the previous curve was too quiet to be heard.
    return amount <= 0 ? 0 : 0.5 * amount;
  }

  private startRain(): void {
    if (!this.open || this.s.rain <= 0) {
      this.stopRain();
      return;
    }

    if (this.rainSource) {
      this.updateRainGain();
      return;
    }

    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.getRainBuffer();
    source.loop = true;

    const gain = ctx.createGain();
    gain.gain.value = this.rainTarget();

    source.connect(gain);
    gain.connect(this.bus);
    source.start();

    this.rainSource = source;
    this.rainGain = gain;
  }

  private updateRainGain(): void {
    if (!this.rainGain) return;
    const target = this.open ? this.rainTarget() : 0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  private stopRain(): void {
    const source = this.rainSource;
    const gain = this.rainGain;
    this.rainSource = null;
    this.rainGain = null;

    if (source) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
    }

    if (gain) {
      try {
        gain.disconnect();
      } catch {
        /* already disconnected */
      }
    }
  }

  // Chaque échantillon est ramené au même niveau RMS : les orages réels, les voix et les basses sonnent à égalité.
  private normalizeBuffer(buf: AudioBuffer): AudioBuffer {
    let sum = 0;
    let n = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] * d[i];
        n++;
      }
    }
    const gain = sampleGain(n > 0 ? Math.sqrt(sum / n) : 0);
    if (gain !== 1) {
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) d[i] *= gain;
      }
    }
    return buf;
  }

  // Plusieurs sons peuvent sonner ensemble. Seules les voix au-delà de MAX_VOICES s'éteignent, les plus anciennes d'abord.
  private capVoices(): void {
    const extra = overflow(this.activeSources.size, MAX_VOICES);
    if (extra <= 0) return;
    const oldest = Array.from(this.activeSources).slice(0, extra);
    for (const source of oldest) {
      try {
        source.stop(this.ctx.currentTime + 0.05);
      } catch {
        /* already stopped */
      }
    }
  }

  // Tire le son d'un stem du morceau. Vrai si un son a été joué ; faux renvoie au moteur synthétique ou enregistré.
  private tryStems(category: DarkCategory): boolean {
    if (this.o.source === "stems") return tenebresStems(this.engineRef).play(category, true);
    if (this.o.source === "mix" && Math.random() < 0.5) return tenebresStems(this.engineRef).play(category, true);
    return false;
  }

  stopAll(): void {
    this.autoAt = 0;
    this.cryAt = 0;
    this.stopBass();
    this.stopMarch();
    this.pipesStop();
    this.stopRain();

    const sources = Array.from(this.activeSources);
    this.activeSources.clear();
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    }
  }
}

export const tenebres = perEngine((engine) => new Tenebres(engine));
