import {
  parseSfz,
  pickRegion,
  foldToChanter,
  playbackRate,
  regionGain,
  type SfzRegion,
} from "../tenebresSfz";

export type CornemuseBankName = "full" | "small";

export const SAMPLE_RATE = 44100;

export const CORNEMUSE_BANKS: { id: CornemuseBankName; label: string; hint: string }[] = [
  { id: "full", label: "FreePats complete", hint: "Cornemuse reelle, 26 echantillons (CC0)" },
  { id: "small", label: "FreePats legere", hint: "Cornemuse reelle, 14 zones (CC0)" },
];

export function sampleUrl(bank: CornemuseBankName, sample: string): string {
  const encoded = sample
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return "/tenebres/cornemuse/" + bank + "/" + encoded;
}

export function loopPoints(
  region: SfzRegion,
  duration: number,
): { start: number; end: number } | null {
  if (!region.loop || !Number.isFinite(duration) || duration <= 0) {
    return null;
  }

  const startSample = region.loopStart;
  const endSample = region.loopEnd;

  if (
    typeof startSample !== "number" ||
    typeof endSample !== "number" ||
    !Number.isFinite(startSample) ||
    !Number.isFinite(endSample)
  ) {
    return null;
  }

  if (endSample <= startSample) {
    return null;
  }

  const start = startSample / SAMPLE_RATE;
  const end = Math.min(endSample / SAMPLE_RATE, duration);

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return null;
  }

  return { start, end };
}

export function gainFor(region: SfzRegion, level: number): number {
  return Math.min(1, Math.max(0.0001, level * 0.5 * regionGain(region)));
}

export interface NoteOptions {
  bank: CornemuseBankName;
  when?: number;
  velocity?: number;
  duration?: number;
  fold?: boolean;
}

export interface CornemuseVoice {
  stop(when?: number): void;
}

interface CornemuseBankData {
  regions: SfzRegion[];
  buffers: Map<string, AudioBuffer>;
  samples: string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normaliseBuffer(buffer: AudioBuffer): void {
  let peak = 0;

  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < data.length; index += 1) {
      const value = Math.abs(data[index]);
      if (value > peak) {
        peak = value;
      }
    }
  }

  if (peak <= 0) {
    return;
  }

  const scale = 0.9 / peak;

  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < data.length; index += 1) {
      data[index] *= scale;
    }
  }
}

export class CornemuseSampler {
  private readonly context: BaseAudioContext;
  private readonly master: GainNode;
  private readonly cache = new Map<CornemuseBankName, CornemuseBankData>();
  private readonly pending = new Map<CornemuseBankName, Promise<boolean>>();
  private readonly voices = new Set<CornemuseVoice>();
  private counter = 0;
  private disposed = false;

  constructor(context: BaseAudioContext, destination?: AudioNode) {
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 1;
    this.master.connect(destination ?? context.destination);
  }

  ready(bank: CornemuseBankName): boolean {
    const data = this.cache.get(bank);

    if (!data || data.regions.length === 0 || data.samples.length === 0) {
      return false;
    }

    return data.samples.every((sample) => data.buffers.has(sample));
  }

  load(bank: CornemuseBankName): Promise<boolean> {
    if (this.disposed) {
      return Promise.resolve(false);
    }

    if (this.ready(bank)) {
      return Promise.resolve(true);
    }

    const existing = this.pending.get(bank);
    if (existing) {
      return existing;
    }

    const promise: Promise<boolean> = this.loadBank(bank)
      .then(
        (ok) => {
          if (!ok) {
            this.cache.delete(bank);
          }
          return ok;
        },
        () => {
          this.cache.delete(bank);
          return false;
        },
      )
      .finally(() => {
        if (this.pending.get(bank) === promise) {
          this.pending.delete(bank);
        }
      });

    this.pending.set(bank, promise);
    return promise;
  }

  noteOn(midi: number, options: NoteOptions): CornemuseVoice | null {
    if (this.disposed || !this.ready(options.bank)) {
      return null;
    }

    const data = this.cache.get(options.bank);
    if (!data) {
      return null;
    }

    const key = options.fold === false ? midi : foldToChanter(midi);
    const selection = this.counter++;
    const region = pickRegion(data.regions, key, selection);

    if (!region) {
      return null;
    }

    const buffer = data.buffers.get(region.sample);
    if (!buffer) {
      return null;
    }

    const when = Math.max(0, options.when ?? this.context.currentTime);
    const velocity = options.velocity ?? 1;
    const release = clamp(region.ampegRelease, 0.05, 0.5);
    const target = gainFor(region, velocity);

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate(region, key);

    const points = loopPoints(region, buffer.duration);

    if (points) {
      source.loop = true;
      source.loopStart = points.start;
      source.loopEnd = points.end;
    } else if (
      region.loop &&
      (!Number.isFinite(region.loopStart) ||
        !Number.isFinite(region.loopEnd) ||
        (region.loopStart === 0 && region.loopEnd === 0))
    ) {
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = buffer.duration;
    } else {
      source.loop = false;
    }

    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(target, when + 0.02);

    if (options.duration !== undefined && Number.isFinite(options.duration)) {
      const endAt = when + Math.max(0, options.duration);
      gain.gain.setValueAtTime(target, endAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, endAt + release);
    }

    source.connect(gain);
    gain.connect(this.master);

    let stopped = false;

    const voice: CornemuseVoice = {
      stop: (stopWhen?: number): void => {
        if (stopped) {
          return;
        }

        stopped = true;
        const at = Math.max(0, stopWhen ?? this.context.currentTime);

        try {
          gain.gain.cancelScheduledValues(at);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), at);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + release);
        } catch {
          // Ignore automation errors from mocked audio contexts.
        }

        try {
          source.stop(at + release);
        } catch {
          // Ignore double-stop or already-ended errors.
        }
      },
    };

    source.onended = () => {
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors.
      }

      try {
        gain.disconnect();
      } catch {
        // Ignore disconnect errors.
      }

      this.voices.delete(voice);
    };

    this.voices.add(voice);
    source.start(when);

    return voice;
  }

  stopAll(when?: number): void {
    for (const voice of Array.from(this.voices)) {
      voice.stop(when);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stopAll();
    this.voices.clear();
    this.cache.clear();
    this.pending.clear();

    try {
      this.master.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
  }

  private async loadBank(bank: CornemuseBankName): Promise<boolean> {
    const sfzResponse = await fetch(sampleUrl(bank, "cornemuse.sfz"));

    if (sfzResponse.ok === false) {
      throw new Error("Unable to fetch cornemuse SFZ for bank " + bank);
    }

    const sfzText = await sfzResponse.text();
    const regions = parseSfz(sfzText);

    if (!regions || regions.length === 0) {
      throw new Error("No regions parsed for cornemuse bank " + bank);
    }

    const samples = Array.from(
      new Set(
        regions
          .map((region) => region.sample)
          .filter(
            (sample): sample is string =>
              typeof sample === "string" && sample.length > 0,
          ),
      ),
    );

    if (samples.length === 0) {
      throw new Error("No samples listed for cornemuse bank " + bank);
    }

    const buffers = new Map<string, AudioBuffer>();

    await Promise.all(
      samples.map(async (sample) => {
        const sampleResponse = await fetch(sampleUrl(bank, sample));

        if (sampleResponse.ok === false) {
          throw new Error("Unable to fetch cornemuse sample " + sample);
        }

        const bytes = await sampleResponse.arrayBuffer();
        const buffer = await this.context.decodeAudioData(bytes);
        normaliseBuffer(buffer);
        buffers.set(sample, buffer);
      }),
    );

    this.cache.set(bank, { regions, buffers, samples });
    return true;
  }
}
