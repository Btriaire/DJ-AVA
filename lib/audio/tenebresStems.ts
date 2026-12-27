import type { DJEngine } from "./engine";
import { jamDeck, jamStem, nextGrid } from "./stemJam";
import { pickSlices, type Slice } from "./stemSlices";
import { onModuleGate } from "./moduleGate";
import { perEngine } from "./perEngine";
import {
  type DarkCategory,
  type BankSlice,
  TONES,
  pickSlice,
  playbackRate,
  spectralCentroid,
} from "../tenebresStemBank";
import { sampleGain, busLevel } from "../tenebresMix";

type StemRole = "bass" | "vocals" | "other" | "drums" | "guitar" | "piano";
type ActiveDeck = NonNullable<ReturnType<typeof jamDeck>>;

interface CachedBank {
  buf: AudioBuffer;
  slices: BankSlice[];
}

interface Voice {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  dry: GainNode;
  wet: GainNode;
  convolver: ConvolverNode;
}

const ROLES: Record<DarkCategory, StemRole[]> = {
  impact: ["drums"],
  basse: ["bass"],
  voix: ["vocals"],
  nappe: ["other", "piano", "guitar"],
};

export class TenebresStems {
  private readonly engine: DJEngine;
  private readonly ctx: AudioContext;
  private readonly bus: GainNode;
  private readonly banks = new Map<DarkCategory, CachedBank>();
  private readonly lastIndex = new Map<DarkCategory, number>();
  private readonly voices = new Set<Voice>();
  private readonly reverseCache = new Map<string, AudioBuffer>();
  private impulse: AudioBuffer | null = null;
  private open = true;

  constructor(engine: DJEngine) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.bus = engine.ctx.createGain();
    this.bus.connect(engine.masterIn);

    type GateListener = (open: boolean) => void;
    type GateFn = (
      name: string,
      listener?: GateListener,
    ) => boolean | (() => void) | void;

    const gate = onModuleGate as unknown as GateFn;
    const initial = gate("tenebres", (open) => {
      this.open = open;
      this.applyBus();
    });

    if (typeof initial === "boolean") {
      this.open = initial;
    }

    this.applyBus();
  }

  available(category: DarkCategory): boolean {
    const deck = jamDeck(this.engine, "auto");
    if (!deck) return false;

    const index = this.findStem(deck, category);
    return index >= 0 && deck.getStemBuffer(index) !== null;
  }

  play(category: DarkCategory, quantize = false): boolean {
    const deck = jamDeck(this.engine, "auto");
    if (!deck) return false;

    const stemIndex = this.findStem(deck, category);
    if (stemIndex < 0) return false;

    const buf = deck.getStemBuffer(stemIndex);
    if (!buf) return false;

    const slices = this.getBank(category, deck, stemIndex, buf);
    if (slices.length === 0) return false;

    const picked: unknown = pickSlice(
      slices,
      category,
      this.lastIndex.get(category) ?? null,
      Math.random,
    );

    let index = -1;
    if (typeof picked === "number") {
      index = picked;
    } else if (picked !== null && typeof picked === "object") {
      index = slices.indexOf(picked as BankSlice);
    }

    if (index < 0 || index >= slices.length) return false;
    this.lastIndex.set(category, index);

    const slice = slices[index];
    if (!slice) return false;

    const tone = TONES[category];
    if (!tone) return false;

    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const dry = this.ctx.createGain();
    const wet = this.ctx.createGain();
    const convolver = this.ctx.createConvolver();

    const reverse = Boolean(tone.reverse);
    const playBuffer = reverse
      ? this.reverseSlice(category, index, buf, slice)
      : buf;

    source.buffer = playBuffer;
    source.playbackRate.value = playbackRate(tone.semitones);

    filter.type = "lowpass";
    filter.frequency.value = tone.cutoffHz;
    filter.Q.value = 0.7;

    const wetAmount = Math.max(0, Math.min(1, tone.wet * 0.6));
    dry.gain.value = 1 - wetAmount;
    wet.gain.value = wetAmount;

    convolver.buffer = this.getImpulse();

    source.connect(filter);
    filter.connect(gain);
    gain.connect(dry);
    dry.connect(this.bus);
    gain.connect(convolver);
    convolver.connect(wet);
    wet.connect(this.bus);

    const rms = this.sliceRms(buf, slice.t, slice.dur);
    gain.gain.value = sampleGain(rms) * 0.8;

    const voice: Voice = { source, filter, gain, dry, wet, convolver };

    source.onended = () => {
      this.voices.delete(voice);
      this.disconnectVoice(voice);
    };

    this.voices.add(voice);

    try {
      const when = this.startTime(deck, quantize);
      if (reverse) {
        source.start(when, 0, slice.dur);
      } else {
        source.start(when, slice.t, slice.dur);
      }
      return true;
    } catch {
      this.voices.delete(voice);
      this.disconnectVoice(voice);
      return false;
    }
  }

  stop(): void {
    for (const voice of Array.from(this.voices)) {
      this.stopVoice(voice);
    }
  }

  status(): { deck: "A" | "B" | null; stems: string[] } {
    const deck = jamDeck(this.engine, "auto");
    if (!deck) return { deck: null, stems: [] };

    let deckId: "A" | "B" | null = null;
    if (deck === this.engine.deckA) deckId = "A";
    else if (deck === this.engine.deckB) deckId = "B";

    return {
      deck: deckId,
      stems: deck.stemNames ? Array.from(deck.stemNames) : [],
    };
  }

  private applyBus(): void {
    const now = this.ctx.currentTime;
    const value = busLevel(0.8, this.open);
    this.bus.gain.cancelScheduledValues(now);
    this.bus.gain.setValueAtTime(value, now);
  }

  private findStem(deck: ActiveDeck, category: DarkCategory): number {
    for (const role of ROLES[category]) {
      const index = jamStem(deck, role);
      if (index >= 0) return index;
    }
    return -1;
  }

  private getBank(
    category: DarkCategory,
    deck: ActiveDeck,
    stemIndex: number,
    buf: AudioBuffer,
  ): BankSlice[] {
    const cached = this.banks.get(category);
    if (cached && cached.buf === buf) {
      return cached.slices;
    }

    if (cached && cached.buf !== buf) {
      this.reverseCache.clear();
    }

    const tone = TONES[category];
    const held =
      category === "nappe" && deck.bpm > 0
        ? { beat: 60 / deck.bpm }
        : undefined;

    const data = buf.getChannelData(0);
    const raw: Slice[] = pickSlices(
      data,
      buf.sampleRate,
      12,
      tone.minSec,
      tone.maxSec,
      held,
    );

    const slices: BankSlice[] = raw.map((s) => ({
      t: s.t,
      dur: s.dur,
      score: s.score,
      centroidHz: spectralCentroid(
        data,
        buf.sampleRate,
        s.t,
        s.t + s.dur,
      ),
    }));

    this.banks.set(category, { buf, slices });
    return slices;
  }

  private startTime(deck: ActiveDeck, quantize: boolean): number {
    const now = this.ctx.currentTime + 0.01;
    if (!quantize || deck.bpm <= 0) return now;

    // Land on the real grid of the song (beatGridOffset), not on a fixed origin.
    const next = nextGrid(deck, 1).at;
    return Math.max(now, next);
  }

  private sliceRms(buf: AudioBuffer, t: number, dur: number): number {
    const data = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const start = Math.max(0, Math.floor(t * sr));
    const end = Math.min(data.length, Math.ceil((t + dur) * sr));

    let sum = 0;
    let count = 0;

    for (let i = start; i < end; i += 4) {
      const v = data[i] ?? 0;
      sum += v * v;
      count += 1;
    }

    return count > 0 ? Math.sqrt(sum / count) : 0;
  }

  private reverseSlice(
    category: DarkCategory,
    index: number,
    buf: AudioBuffer,
    slice: BankSlice,
  ): AudioBuffer {
    const key = `${category}:${index}`;
    const cached = this.reverseCache.get(key);
    if (cached) return cached;

    const sr = buf.sampleRate;
    const len = Math.max(1, Math.floor(slice.dur * sr));
    const out = this.ctx.createBuffer(1, len, sr);
    const src = buf.getChannelData(0);
    const dst = out.getChannelData(0);
    const start = Math.max(0, Math.floor(slice.t * sr));

    for (let i = 0; i < len; i += 1) {
      const j = start + (len - 1 - i);
      dst[i] = src[j] ?? 0;
    }

    this.reverseCache.set(key, out);
    return out;
  }

  private getImpulse(): AudioBuffer {
    if (this.impulse) return this.impulse;

    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * 2.5));
    const buf = this.ctx.createBuffer(2, len, sr);

    for (let channel = 0; channel < 2; channel += 1) {
      const data = buf.getChannelData(channel);
      for (let i = 0; i < len; i += 1) {
        const decay = Math.exp((-5 * i) / len);
        data[i] = (Math.random() * 2 - 1) * decay;
      }
    }

    this.impulse = buf;
    return buf;
  }

  private stopVoice(voice: Voice): void {
    const now = this.ctx.currentTime;
    const fade = 0.3;
    const g = voice.gain.gain;

    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0, now + fade);
    } catch {
      // Les paramètres peuvent déjà être arrêtés.
    }

    try {
      voice.source.stop(now + fade + 0.02);
    } catch {
      // Source déjà terminée.
    }
  }

  private disconnectVoice(voice: Voice): void {
    try {
      voice.source.disconnect();
    } catch {
      // Déjà déconnectée.
    }

    try {
      voice.filter.disconnect();
    } catch {
      // Déjà déconnecté.
    }

    try {
      voice.gain.disconnect();
    } catch {
      // Déjà déconnecté.
    }

    try {
      voice.dry.disconnect();
    } catch {
      // Déjà déconnecté.
    }

    try {
      voice.wet.disconnect();
    } catch {
      // Déjà déconnecté.
    }

    try {
      voice.convolver.disconnect();
    } catch {
      // Déjà déconnecté.
    }
  }
}

export const tenebresStems = perEngine(
  (engine: DJEngine) => new TenebresStems(engine),
);
