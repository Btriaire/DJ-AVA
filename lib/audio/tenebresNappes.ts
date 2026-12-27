import type { DJEngine } from "./engine";
import { onModuleGate } from "./moduleGate";
import { perEngine, tickEvery } from "./perEngine";
import { DEFAULT_NAPPE, NAPPES, chainSeconds, clampNappe, cutoffHz, nappeInfo, nextNappe, pitchCents, type NappeSettings } from "../tenebresNappes";

const REVERB_SECONDS = 2.5;
const WET_MIX = 0.6;

void NAPPES;

type Voice = {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  convolver: ConvolverNode;
  wet: GainNode;
  id: string;
  startedAt: number;
  ended: boolean;
  disposed: boolean;
};

export class TenebresNappes {
  s: NappeSettings = { ...DEFAULT_NAPPE };

  private readonly bus: GainNode;
  private readonly buffers = new Map<string, AudioBuffer>();
  private reverbBuffer: AudioBuffer | null = null;
  private voice: Voice | null = null;
  private chainPending = false;
  private chainCancelled = false;
  private generation = 0;

  constructor(private readonly engine: DJEngine) {
    this.bus = engine.ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(engine.masterIn);

    onModuleGate("tenebres", (open) => {
      if (!open) this.stop();
    }, engine.lifeSignal);

    tickEvery(engine, 1000, () => {
      if (!this.s.chain || this.chainCancelled || this.chainPending) return;
      const voice = this.voice;
      if (!voice) return;
      if (engine.ctx.currentTime - voice.startedAt >= chainSeconds(this.s.chainSec)) {
        this.chainPending = true;
        void this.next().then(
          () => { this.chainPending = false; },
          () => { this.chainPending = false; }
        );
      }
    });
  }

  set(patch: Partial<NappeSettings>): void {
    this.s = clampNappe(patch, this.s);
    if (patch.chain === true) this.chainCancelled = false;

    const voice = this.voice;
    if (!voice) return;
    if (voice.ended && !this.s.chain) {
      this.disposeVoice(voice);
      return;
    }

    const now = this.engine.ctx.currentTime;
    voice.gain.gain.setTargetAtTime(this.s.volume, now, 0.05);
    voice.filter.frequency.setTargetAtTime(cutoffHz(this.s.cutoff), now, 0.05);
    voice.source.detune.setTargetAtTime(pitchCents(this.s.pitch), now, 0.05);
    voice.wet.gain.setTargetAtTime(this.s.reverb * WET_MIX, now, 0.05);
    voice.source.loop = this.s.loop;
  }

  async play(id?: string): Promise<boolean> {
    const targetId = id ?? this.s.nappe;
    if (nappeInfo(targetId).id !== targetId) return false;

    const token = ++this.generation;
    const buffer = await this.loadBuffer(nappeInfo(targetId).file);
    if (!buffer || token !== this.generation) return false;

    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const fade = Math.max(0.001, this.s.fadeSec);
    const previous = this.voice;
    const crossfade = previous !== null && !previous.ended;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = this.s.loop;
    source.detune.value = pitchCents(this.s.pitch);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoffHz(this.s.cutoff);
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    if (crossfade) {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(this.s.volume, now + fade);
    } else {
      gain.gain.value = this.s.volume;
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = this.getReverb();

    const wet = ctx.createGain();
    wet.gain.value = this.s.reverb * WET_MIX;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus);
    gain.connect(convolver);
    convolver.connect(wet);
    wet.connect(this.bus);

    const voice: Voice = {
      source,
      filter,
      gain,
      convolver,
      wet,
      id: targetId,
      startedAt: now,
      ended: false,
      disposed: false
    };

    source.onended = () => {
      voice.ended = true;
      if (this.voice === voice && !this.s.chain) {
        this.disposeVoice(voice);
      }
    };

    this.voice = voice;
    this.s = { ...this.s, nappe: targetId };
    this.chainCancelled = false;

    if (previous) {
      if (previous.ended) {
        this.disposeVoice(previous);
      } else {
        this.fadeOutVoice(previous, this.s.fadeSec);
      }
    }

    source.start(now);
    return true;
  }

  stop(): void {
    this.chainCancelled = true;
    this.generation += 1;

    const voice = this.voice;
    if (!voice) return;
    this.voice = null;

    if (voice.ended) {
      this.disposeVoice(voice);
      return;
    }

    const now = this.engine.ctx.currentTime;
    const fade = Math.max(0.001, this.s.fadeSec);
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + fade);

    try {
      voice.source.stop(now + fade);
    } catch {
      this.disposeVoice(voice);
    }
  }

  playing(): boolean {
    return this.voice !== null && !this.voice.ended;
  }

  currentId(): string | null {
    const voice = this.voice;
    if (!voice || voice.ended) return null;
    return voice.id;
  }

  next(): Promise<boolean> {
    return this.play(nextNappe(this.s.nappe));
  }

  private async loadBuffer(file: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(file);
    if (cached) return cached;

    try {
      const response = await fetch(file);
      if (!response.ok) return null;

      const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
      if (contentType.includes("text/html")) return null;

      const data = await response.arrayBuffer();
      const buffer = await this.engine.ctx.decodeAudioData(data);
      this.buffers.set(file, buffer);
      return buffer;
    } catch {
      return null;
    }
  }

  private getReverb(): AudioBuffer {
    if (this.reverbBuffer) return this.reverbBuffer;

    const ctx = this.engine.ctx;
    const length = Math.max(1, Math.floor(ctx.sampleRate * REVERB_SECONDS));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const t = i / ctx.sampleRate;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-3 * t / REVERB_SECONDS);
      }
    }

    this.reverbBuffer = buffer;
    return buffer;
  }

  private fadeOutVoice(voice: Voice, seconds: number): void {
    if (voice.ended) {
      this.disposeVoice(voice);
      return;
    }

    const now = this.engine.ctx.currentTime;
    const fade = Math.max(0.001, seconds);
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + fade);

    try {
      voice.source.stop(now + fade);
    } catch {
      this.disposeVoice(voice);
    }
  }

  private disposeVoice(voice: Voice): void {
    if (voice.disposed) return;
    voice.disposed = true;
    voice.source.onended = null;

    try { voice.source.disconnect(); } catch {}
    try { voice.filter.disconnect(); } catch {}
    try { voice.gain.disconnect(); } catch {}
    try { voice.convolver.disconnect(); } catch {}
    try { voice.wet.disconnect(); } catch {}

    if (this.voice === voice) this.voice = null;
  }
}

export const tenebresNappes = perEngine((engine) => new TenebresNappes(engine));
