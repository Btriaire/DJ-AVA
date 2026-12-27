import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { nextGrid } from "./stemJam";
import { BAR_BEATS, followsTempo, gridPeriod, heartPeriod } from "../tenebresGrid";
import { onModuleGate } from "./moduleGate";
import { perEngine, tickEvery } from "./perEngine";
import { busLevel } from "../tenebresMix";
import {
  heartBpm,
  infrasoundHz,
  dissonanceRatio,
  scareGapSec,
  silenceBeforeSec,
  bellPeriodSec,
  scareKind,
  clampTension,
  type ScareKind,
} from "../tenebresPeur";

const MODULE_ID = "tenebres";
const MS_PER_SEC = 1000;
const PARAM_SMOOTH_SEC = 0.03;
const STOP_FADE_SEC = 1.5;
const TICK_MS = 1000;
const BUFFER_TAIL_SEC = 0.05;

const DEFAULT_TENSION = 0.3;
const DEFAULT_LEVEL = 0.8;
const LEVEL_MIN = 0;
const LEVEL_MAX = 1;
const HEART_FLOOR = 0.0001;

const HEART_TICK_MS = 25;
const HEART_HORIZON_SEC = 0.12;
const HEART_MAX_PER_TICK = 8;
const HEART_FIRST_HZ = 55;
const HEART_SECOND_HZ = 45;
const HEART_SECOND_OFFSET_SEC = 0.18;
const HEART_ENVELOPE_SEC = 0.12;
const HEART_ATTACK_SEC = 0.01;
const HEART_PEAK = 0.55;
const MIN_BPM = 1;

const INFRA_GAIN = 0.18;
const INFRA_FILTER_HZ = 120;

const BELL_BASE_HZ = 220;
const BELL_RATIOS: readonly number[] = [1, 2.76, 5.4, 8.9];
const BELL_GAIN = 0.3;
const BELL_ATTACK_SEC = 0.01;
const BELL_DECAY_SEC = 6;
const BELL_JITTER = 0.2;

const WHISPER_GAIN = 0.12;
const WHISPER_FILTER_HZ = 2000;
const WHISPER_MIN_SEC = 8;
const WHISPER_MAX_SEC = 20;

const ANGOISSE_PREFIX = "/tenebres/voix/angoisse-";
const ANGOISSE_COUNT = 5;
const CHANT_PREFIX = "/tenebres/voix/chant-";
const CHANT_COUNT = 6;
const CRI_PREFIX = "/tenebres/voix/cri-";
const CRI_COUNT = 8;
const BOOM_PREFIX = "/tenebres/orage/boom-";
const BOOM_COUNT = 4;

const WHISPER_GROUPS: readonly { prefix: string; count: number }[] = [
  { prefix: ANGOISSE_PREFIX, count: ANGOISSE_COUNT },
  { prefix: CHANT_PREFIX, count: CHANT_COUNT },
];

const SCARE_GAIN = 0.8;
const SCARE_SOUFFLE: ScareKind = "sursaut-souffle";
const SCARE_CRI: ScareKind = "sursaut-cri";
const SCARE_COUP: ScareKind = "sursaut-coup";
const SURSAUT_SOUFFLE_SEC = 1.2;
const SURSAUT_SOUFFLE_FILTER_HZ = 300;
const SCARE_ATTACK_SEC = 0.01;
const SCARE_RELEASE_SEC = 0.05;

const NOISE_SCALE = 2;
const NOISE_OFFSET = 1;

type PeurSettings = {
  tension: number;
  level: number;
  heart: boolean;
  infra: boolean;
  bells: boolean;
  whispers: boolean;
  scares: boolean;
  auto: boolean;
};

class TenebresPeur {
  private readonly engine: DJEngine;
  private readonly ctx: AudioContext;
  private readonly bus: GainNode;

  readonly s: PeurSettings = {
    tension: DEFAULT_TENSION,
    level: DEFAULT_LEVEL,
    heart: true,
    infra: true,
    bells: true,
    whispers: true,
    scares: true,
    auto: false,
  };

  private open = false;
  private runningFlag = false;
  private busConnected = false;
  private tickStarted = false;
  private generation = 0;

  private heartTimer: ReturnType<typeof setInterval> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly scareTimeouts = new Set<ReturnType<typeof setTimeout>>();

  private readonly nodes = new Set<AudioNode>();
  private readonly sources = new Set<AudioScheduledSourceNode>();
  private readonly bufferCache = new Map<string, AudioBuffer>();

  private nextHeartAt = 0;
  private nextBellAt = Number.POSITIVE_INFINITY;
  private nextWhisperAt = Number.POSITIVE_INFINITY;
  private nextScareAt = Number.POSITIVE_INFINITY;

  private infraOscA: OscillatorNode | null = null;
  private infraOscB: OscillatorNode | null = null;
  private infraFilter: BiquadFilterNode | null = null;
  private infraGain: GainNode | null = null;

  constructor(engine: DJEngine) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0;
    this.ensureBusConnected();

    onModuleGate(MODULE_ID, (open) => {
      this.open = open;
      if (!open) {
        this.stop();
      }
      this.applyLevel();
    }, engine.lifeSignal);
  }

  set(patch: Partial<PeurSettings>): void {
    let tensionChanged = false;

    if (typeof patch.tension === "number") {
      const nextTension = clampTension(patch.tension);
      if (nextTension !== this.s.tension) {
        this.s.tension = nextTension;
        tensionChanged = true;
      }
    }

    if (typeof patch.level === "number") {
      this.s.level = Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, patch.level));
    }

    if (typeof patch.heart === "boolean") {
      this.s.heart = patch.heart;
    }
    if (typeof patch.infra === "boolean") {
      this.s.infra = patch.infra;
    }
    if (typeof patch.bells === "boolean") {
      this.s.bells = patch.bells;
    }
    if (typeof patch.whispers === "boolean") {
      this.s.whispers = patch.whispers;
    }
    if (typeof patch.scares === "boolean") {
      this.s.scares = patch.scares;
    }
    if (typeof patch.auto === "boolean") {
      this.s.auto = patch.auto;
    }

    if (this.runningFlag) {
      if (tensionChanged && this.s.infra) {
        this.startInfra();
      }
      this.syncLayers();
      this.applyLevel();
    }
  }

  start(): void {
    if (this.runningFlag) return;

    this.runningFlag = true;
    this.generation += 1;

    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    this.ensureBusConnected();

    const now = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(now);
    this.applyLevel();

    this.startTick();
    this.startHeart();
    this.startInfra();

    this.nextBellAt = this.s.bells
      ? now + this.nextBellDelay()
      : Number.POSITIVE_INFINITY;
    this.nextWhisperAt = this.s.whispers
      ? now + this.nextWhisperDelay()
      : Number.POSITIVE_INFINITY;
    this.nextScareAt =
      this.s.scares && this.s.auto
        ? now + scareGapSec(Math.random, this.s.tension)
        : Number.POSITIVE_INFINITY;
  }

  stop(): void {
    this.runningFlag = false;
    this.stopHeart();
    this.clearPendingScares();

    this.nextBellAt = Number.POSITIVE_INFINITY;
    this.nextWhisperAt = Number.POSITIVE_INFINITY;
    this.nextScareAt = Number.POSITIVE_INFINITY;

    if (this.stopTimer !== null) return;

    const now = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(now);
    this.bus.gain.setValueAtTime(Math.max(HEART_FLOOR, this.bus.gain.value), now);
    this.bus.gain.linearRampToValueAtTime(0, now + STOP_FADE_SEC);

    const generation = ++this.generation;
    this.stopTimer = setTimeout(() => {
      this.stopTimer = null;
      if (this.generation !== generation || this.runningFlag) return;

      this.stopAllNodes();
      const current = this.ctx.currentTime;
      this.bus.gain.cancelScheduledValues(current);
      this.bus.gain.setValueAtTime(0, current);
    }, STOP_FADE_SEC * MS_PER_SEC);
  }

  running(): boolean {
    return this.runningFlag;
  }

  scare(kind?: ScareKind): void {
    if (!this.runningFlag || !this.s.scares) return;

    const chosen = kind ?? scareKind(Math.random);
    const delay = this.quantizedDelay(silenceBeforeSec(this.s.tension));

    const timeoutId: ReturnType<typeof setTimeout> = setTimeout(() => {
      this.scareTimeouts.delete(timeoutId);
      if (!this.runningFlag || !this.s.scares) return;
      this.playScare(chosen);
    }, delay * MS_PER_SEC);

    this.scareTimeouts.add(timeoutId);
  }

  private applyLevel(): void {
    this.bus.gain.setTargetAtTime(
      busLevel(this.s.level, this.open),
      this.ctx.currentTime,
      PARAM_SMOOTH_SEC,
    );
  }

  private ensureBusConnected(): void {
    if (this.busConnected) return;
    try {
      this.bus.connect(this.engine.masterIn);
      this.busConnected = true;
    } catch {
      // Connexion déjà établie.
    }
  }

  private startTick(): void {
    if (this.tickStarted) return;
    this.tickStarted = true;
    tickEvery(this.engine, TICK_MS, () => {
      this.onTick();
    });
  }

  private onTick(): void {
    if (!this.runningFlag) return;

    const now = this.ctx.currentTime;

    if (this.s.bells && now >= this.nextBellAt) {
      this.scheduleBell(now);
      this.nextBellAt = now + this.nextBellDelay();
    }

    if (this.s.whispers && now >= this.nextWhisperAt) {
      this.nextWhisperAt = now + this.nextWhisperDelay();
      void this.playWhisper();
    }

    if (this.s.scares && this.s.auto && now >= this.nextScareAt) {
      this.scare();
      this.nextScareAt = now + scareGapSec(Math.random, this.s.tension);
    }
  }

  private syncLayers(): void {
    if (!this.runningFlag) return;

    const now = this.ctx.currentTime;

    if (this.s.heart) {
      this.startHeart();
    } else {
      this.stopHeart();
    }

    if (this.s.infra) {
      this.startInfra();
    } else {
      this.stopInfra();
    }

    if (this.s.bells) {
      if (!Number.isFinite(this.nextBellAt)) {
        this.nextBellAt = now + this.nextBellDelay();
      }
    } else {
      this.nextBellAt = Number.POSITIVE_INFINITY;
    }

    if (this.s.whispers) {
      if (!Number.isFinite(this.nextWhisperAt)) {
        this.nextWhisperAt = now + this.nextWhisperDelay();
      }
    } else {
      this.nextWhisperAt = Number.POSITIVE_INFINITY;
    }

    if (this.s.scares && this.s.auto) {
      if (!Number.isFinite(this.nextScareAt)) {
        this.nextScareAt = now + scareGapSec(Math.random, this.s.tension);
      }
    } else {
      this.nextScareAt = Number.POSITIVE_INFINITY;
    }
  }

  private startHeart(): void {
    if (!this.s.heart || this.heartTimer !== null) return;

    this.nextHeartAt = this.ctx.currentTime;
    this.heartTimer = setInterval(() => {
      this.pumpHeart();
    }, HEART_TICK_MS);
    this.pumpHeart();
  }

  private stopHeart(): void {
    if (this.heartTimer === null) return;
    clearInterval(this.heartTimer);
    this.heartTimer = null;
  }

  private pumpHeart(): void {
    if (!this.runningFlag || !this.s.heart) return;

    const now = this.ctx.currentTime;
    if (this.nextHeartAt < now) {
      this.nextHeartAt = now;
    }

    let guard = 0;
    while (
      this.nextHeartAt < now + HEART_HORIZON_SEC &&
      guard < HEART_MAX_PER_TICK
    ) {
      this.scheduleBeat(this.nextHeartAt);
      const deck = this.gridDeck();
      if (deck !== null) {
        // Heartbeat locked to the song:
        const beat = gridPeriod(deck.bpm, deck.playRate, 1);
        const div = heartPeriod(this.s.tension, beat) / beat;
        this.nextHeartAt = nextGrid(deck, div).at;
      } else {
        const bpm = Math.max(MIN_BPM, heartBpm(this.s.tension));
        this.nextHeartAt += 60 / bpm;
      }
      guard += 1;
    }
  }

  private scheduleBeat(at: number): void {
    this.scheduleThump(at, HEART_FIRST_HZ);
    this.scheduleThump(at + HEART_SECOND_OFFSET_SEC, HEART_SECOND_HZ);
  }

  private scheduleThump(at: number, hz: number): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(hz, at);

    gain.gain.setValueAtTime(HEART_FLOOR, at);
    gain.gain.exponentialRampToValueAtTime(HEART_PEAK, at + HEART_ATTACK_SEC);
    gain.gain.exponentialRampToValueAtTime(HEART_FLOOR, at + HEART_ENVELOPE_SEC);

    osc.connect(gain);
    gain.connect(this.bus);

    this.trackNode(gain);
    this.trackSource(osc);

    osc.onended = () => {
      this.releaseNode(osc);
      this.releaseNode(gain);
    };

    osc.start(at);
    osc.stop(at + HEART_ENVELOPE_SEC + BUFFER_TAIL_SEC);
  }

  private startInfra(): void {
    if (!this.s.infra) return;

    if (
      this.infraOscA !== null &&
      this.infraOscB !== null &&
      this.infraFilter !== null &&
      this.infraGain !== null
    ) {
      this.updateInfra();
      return;
    }

    const now = this.ctx.currentTime;
    const hz = infrasoundHz(this.s.tension);

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    oscA.type = "sine";
    oscB.type = "sine";
    oscA.frequency.setValueAtTime(hz, now);
    oscB.frequency.setValueAtTime(hz * dissonanceRatio(this.s.tension), now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(INFRA_FILTER_HZ, now);

    gain.gain.setValueAtTime(INFRA_GAIN * this.s.tension, now);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus);

    this.infraOscA = oscA;
    this.infraOscB = oscB;
    this.infraFilter = filter;
    this.infraGain = gain;

    this.trackSource(oscA);
    this.trackSource(oscB);
    this.trackNode(filter);
    this.trackNode(gain);

    oscA.start(now);
    oscB.start(now);
  }

  private updateInfra(): void {
    if (
      this.infraOscA === null ||
      this.infraOscB === null ||
      this.infraGain === null
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const hz = infrasoundHz(this.s.tension);

    this.infraOscA.frequency.setTargetAtTime(hz, now, PARAM_SMOOTH_SEC);
    this.infraOscB.frequency.setTargetAtTime(
      hz * dissonanceRatio(this.s.tension),
      now,
      PARAM_SMOOTH_SEC,
    );
    this.infraGain.gain.setTargetAtTime(
      INFRA_GAIN * this.s.tension,
      now,
      PARAM_SMOOTH_SEC,
    );
  }

  private stopInfra(): void {
    if (this.infraOscA !== null) {
      try {
        this.infraOscA.stop();
      } catch {
        // Déjà arrêté.
      }
    }
    if (this.infraOscB !== null) {
      try {
        this.infraOscB.stop();
      } catch {
        // Déjà arrêté.
      }
    }

    if (this.infraOscA !== null) this.releaseNode(this.infraOscA);
    if (this.infraOscB !== null) this.releaseNode(this.infraOscB);
    if (this.infraFilter !== null) this.releaseNode(this.infraFilter);
    if (this.infraGain !== null) this.releaseNode(this.infraGain);

    this.infraOscA = null;
    this.infraOscB = null;
    this.infraFilter = null;
    this.infraGain = null;
  }

  private scheduleBell(at: number): void {
    const gain = this.ctx.createGain();

    gain.gain.setValueAtTime(HEART_FLOOR, at);
    gain.gain.exponentialRampToValueAtTime(BELL_GAIN, at + BELL_ATTACK_SEC);
    gain.gain.exponentialRampToValueAtTime(HEART_FLOOR, at + BELL_DECAY_SEC);
    gain.connect(this.bus);
    this.trackNode(gain);

    let remaining = BELL_RATIOS.length;

    for (const ratio of BELL_RATIOS) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(BELL_BASE_HZ * ratio, at);
      osc.connect(gain);

      this.trackSource(osc);

      osc.onended = () => {
        this.releaseNode(osc);
        remaining -= 1;
        if (remaining === 0) {
          this.releaseNode(gain);
        }
      };

      osc.start(at);
      osc.stop(at + BELL_DECAY_SEC + BUFFER_TAIL_SEC);
    }
  }

  private nextBellDelay(): number {
    const period = bellPeriodSec(this.s.tension);
    return period * this.randomBetween(1 - BELL_JITTER, 1 + BELL_JITTER);
  }

  private nextWhisperDelay(): number {
    return this.randomBetween(WHISPER_MIN_SEC, WHISPER_MAX_SEC);
  }

  private async playWhisper(): Promise<void> {
    const group = WHISPER_GROUPS[this.randomInt(0, WHISPER_GROUPS.length - 1)];
    if (group === undefined) return;

    const url = this.indexedFile(group.prefix, group.count);
    const buffer = await this.loadBuffer(url);
    if (buffer === null || !this.runningFlag || !this.s.whispers) return;

    this.playBuffer(buffer, WHISPER_GAIN * this.s.tension, WHISPER_FILTER_HZ);
  }

  // Master deck when it plays; null keeps the scare timing free.
  private gridDeck(): Deck | null {
    const deck = this.engine.masterDeck();
    if (deck === null || !deck.playing || !followsTempo(deck.bpm, deck.playRate)) return null;
    return deck;
  }

  // Delay until the next bar of the song that is at least minSec away; free timing without a deck.
  private quantizedDelay(minSec: number): number {
    const deck = this.gridDeck();
    if (deck === null) return minSec;
    const now = this.ctx.currentTime;
    const bar = gridPeriod(deck.bpm, deck.playRate, BAR_BEATS);
    let at = nextGrid(deck, BAR_BEATS).at;
    while (at - now < minSec && bar > 0) at += bar;
    return Math.max(0, at - now);
  }

  // Sub drop with a short noise crack, so every scare hits with weight.
  private playImpact(): void {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.7);
    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.55, now + 0.005);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    osc.connect(oscGain);
    oscGain.connect(this.bus);
    osc.start(now);
    osc.stop(now + 0.85);
    this.trackSource(osc);

    const crack = this.ctx.createBufferSource();
    crack.buffer = this.createNoiseBuffer(0.05);
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1800;
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.6, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    crack.connect(hp);
    hp.connect(crackGain);
    crackGain.connect(this.bus);
    crack.start(now);
    this.trackSource(crack);
  }

  private playScare(kind: ScareKind): void {
    this.playImpact();
    if (kind === SCARE_SOUFFLE) {
      this.playSouffle();
      return;
    }

    if (kind === SCARE_CRI) {
      const url = this.indexedFile(CRI_PREFIX, CRI_COUNT);
      void this.playScareBuffer(url);
      return;
    }

    if (kind === SCARE_COUP) {
      const url = this.indexedFile(BOOM_PREFIX, BOOM_COUNT);
      void this.playScareBuffer(url);
    }
  }

  private playSouffle(): void {
    const now = this.ctx.currentTime;
    const buffer = this.createNoiseBuffer(SURSAUT_SOUFFLE_SEC);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(SURSAUT_SOUFFLE_FILTER_HZ, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(HEART_FLOOR, now);
    gain.gain.exponentialRampToValueAtTime(SCARE_GAIN, now + SCARE_ATTACK_SEC);
    gain.gain.setValueAtTime(
      SCARE_GAIN,
      now + SURSAUT_SOUFFLE_SEC - SCARE_RELEASE_SEC,
    );
    gain.gain.exponentialRampToValueAtTime(
      HEART_FLOOR,
      now + SURSAUT_SOUFFLE_SEC,
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus);

    this.trackSource(source);
    this.trackNode(filter);
    this.trackNode(gain);

    source.onended = () => {
      this.releaseNode(source);
      this.releaseNode(filter);
      this.releaseNode(gain);
    };

    source.start(now);
    source.stop(now + SURSAUT_SOUFFLE_SEC + BUFFER_TAIL_SEC);
  }

  private async playScareBuffer(url: string): Promise<void> {
    const buffer = await this.loadBuffer(url);
    if (buffer === null || !this.runningFlag || !this.s.scares) return;
    this.playBuffer(buffer, SCARE_GAIN, null);
  }

  private playBuffer(
    buffer: AudioBuffer,
    gainValue: number,
    filterHz: number | null,
  ): void {
    const now = this.ctx.currentTime;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainValue, now);
    gain.connect(this.bus);
    this.trackNode(gain);

    let filter: BiquadFilterNode | null = null;

    if (filterHz !== null) {
      filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(filterHz, now);
      source.connect(filter);
      filter.connect(gain);
      this.trackNode(filter);
    } else {
      source.connect(gain);
    }

    this.trackSource(source);

    source.onended = () => {
      this.releaseNode(source);
      if (filter !== null) {
        this.releaseNode(filter);
      }
      this.releaseNode(gain);
    };

    source.start(now);
    source.stop(now + buffer.duration + BUFFER_TAIL_SEC);
  }

  private createNoiseBuffer(duration: number): AudioBuffer {
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < data.length; index += 1) {
      data[index] = Math.random() * NOISE_SCALE - NOISE_OFFSET;
    }

    return buffer;
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached !== undefined) return cached;

    try {
      const response = await fetch(url);
      if (!response.ok) return null;

      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.toLowerCase().includes("text/html")) return null;

      const data = await response.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(data);
      this.bufferCache.set(url, buffer);
      return buffer;
    } catch {
      return null;
    }
  }

  private indexedFile(prefix: string, count: number): string {
    return `${prefix}${this.randomInt(1, count)}.ogg`;
  }

  private randomInt(min: number, max: number): number {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  private randomBetween(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  private clearPendingScares(): void {
    for (const timeout of this.scareTimeouts) {
      clearTimeout(timeout);
    }
    this.scareTimeouts.clear();
  }

  private trackNode(node: AudioNode): void {
    this.nodes.add(node);
  }

  private trackSource(source: AudioScheduledSourceNode): void {
    this.nodes.add(source);
    this.sources.add(source);
  }

  private releaseNode(node: AudioNode): void {
    this.nodes.delete(node);
    this.sources.delete(node as AudioScheduledSourceNode);
    try {
      node.disconnect();
    } catch {
      // Déjà déconnecté.
    }
  }

  private stopAllNodes(): void {
    const sources = Array.from(this.sources);
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        // Déjà arrêté.
      }
    }

    const nodes = Array.from(this.nodes);
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Déjà déconnecté.
      }
    }

    this.sources.clear();
    this.nodes.clear();

    this.infraOscA = null;
    this.infraOscB = null;
    this.infraFilter = null;
    this.infraGain = null;

    try {
      this.bus.disconnect();
    } catch {
      // Déjà déconnecté.
    }
    this.busConnected = false;
  }
}

export const tenebresPeur = perEngine((engine) => new TenebresPeur(engine));
