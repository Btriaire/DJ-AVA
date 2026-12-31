import { encodeWav, packBundle, tempoRatio, uniqueName, unpackBundle } from "../soundBank";
import type { BundleItem, SoundKind, SoundMeta } from "../soundBank";
import { listSoundMetas, readSoundWav, removeSound, writeMeta, writeSound } from "../soundBankStore";
import { perEngine } from "./perEngine";
import { onFreeMemory } from "@/lib/memory";

function sortByCreatedAt(list: SoundMeta[]): SoundMeta[] {
  return list.slice().sort((a, b) => a.createdAt - b.createdAt);
}

function durationSeconds(channels: Float32Array[], sampleRate: number): number {
  let maxLength = 0;
  for (const channel of channels) {
    if (channel.length > maxLength) maxLength = channel.length;
  }
  return sampleRate > 0 ? maxLength / sampleRate : 0;
}

function createId(): string {
  const time = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10);
  return `snd-${time}-${random}`;
}

export class SoundBankRuntime {
  metas: SoundMeta[] = [];
  armed: string | null = null;

  private readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
  }

  async refresh(): Promise<void> {
    try {
      const list = await listSoundMetas();
      this.metas = sortByCreatedAt(list);

      const ids = new Set(this.metas.map((item) => item.id));
      for (const id of Array.from(this.cache.keys())) {
        if (!ids.has(id)) this.cache.delete(id);
      }
      if (this.armed !== null && !ids.has(this.armed)) this.armed = null;
    } catch {
      // Keep the current view when IndexedDB is unavailable.
    }
  }

  release(): void {
    // decoded sounds are read again from IndexedDB when a pad needs them
    this.cache.clear();
  }

  meta(id: string): SoundMeta | undefined {
    return this.metas.find((item) => item.id === id);
  }

  buffer(id: string): AudioBuffer | null {
    const cached = this.cache.get(id);
    return cached === undefined ? null : cached;
  }

  async load(id: string): Promise<AudioBuffer | null> {
    const cached = this.cache.get(id);
    if (cached !== undefined) return cached;

    const pending = this.loading.get(id);
    if (pending !== undefined) return pending;

    const promise = this.loadInternal(id);
    this.loading.set(id, promise);

    try {
      return await promise;
    } finally {
      if (this.loading.get(id) === promise) this.loading.delete(id);
    }
  }

  private async loadInternal(id: string): Promise<AudioBuffer | null> {
    if (this.meta(id) === undefined) return null;

    try {
      const wav = await readSoundWav(id);
      if (wav === null) return null;

      const decoded = await this.ctx.decodeAudioData(wav);
      if (this.meta(id) !== undefined) this.cache.set(id, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  rateFor(id: string, targetBpm: number): number {
    const current = this.meta(id);
    if (current === undefined) return 1;
    return tempoRatio(current.bpm, targetBpm, current.keepPitch);
  }

  async save(input: { name: string; kind: SoundKind; stem: string; bars: number; bpm: number; sampleRate: number; channels: Float32Array[]; song?: string }): Promise<SoundMeta | null> {
    const taken = this.metas.map((item) => item.name);
    const name = uniqueName(input.name, taken);
    const createdAt = Date.now();

    let id = createId();
    while (this.meta(id) !== undefined) id = createId();

    let wav: ArrayBuffer;
    try {
      wav = encodeWav(input.channels, input.sampleRate);
    } catch {
      return null;
    }

    const meta: SoundMeta = {
      id,
      name,
      kind: input.kind,
      stem: input.stem,
      bars: input.bars,
      bpm: input.bpm,
      sampleRate: input.sampleRate,
      channels: input.channels.length,
      seconds: durationSeconds(input.channels, input.sampleRate),
      keepPitch: true,
      tags: [],
      ...(input.song ? { song: input.song } : {}),
      createdAt,
    };

    try {
      const written = await writeSound(meta, wav);
      if (!written) return null;
    } catch {
      return null;
    }

    this.metas = sortByCreatedAt([...this.metas, meta]);
    return meta;
  }

  async rename(id: string, name: string): Promise<void> {
    const current = this.meta(id);
    if (current === undefined) return;

    const taken = this.metas.filter((item) => item.id !== id).map((item) => item.name);
    const nextName = uniqueName(name, taken);
    if (nextName === current.name) return;

    const next: SoundMeta = { ...current, name: nextName };
    try {
      if (await writeMeta(next)) this.replaceMeta(next);
    } catch {
      // Leave the in-memory view unchanged when storage fails.
    }
  }

  async setKeepPitch(id: string, on: boolean): Promise<void> {
    const current = this.meta(id);
    if (current === undefined) return;
    if (current.keepPitch === on) return;

    const next: SoundMeta = { ...current, keepPitch: on };
    try {
      if (await writeMeta(next)) this.replaceMeta(next);
    } catch {
      // Leave the in-memory view unchanged when storage fails.
    }
  }

  async setTags(id: string, tags: string[]): Promise<void> {
    const current = this.meta(id);
    if (current === undefined) return;

    const nextTags = tags.slice();
    const same =
      nextTags.length === current.tags.length &&
      nextTags.every((tag, index) => tag === current.tags[index]);
    if (same) return;

    const next: SoundMeta = { ...current, tags: nextTags };
    try {
      if (await writeMeta(next)) this.replaceMeta(next);
    } catch {
      // Leave the in-memory view unchanged when storage fails.
    }
  }

  async remove(id: string): Promise<void> {
    this.metas = this.metas.filter((item) => item.id !== id);
    this.cache.delete(id);
    this.loading.delete(id);
    if (this.armed === id) this.armed = null;

    try {
      await removeSound(id);
    } catch {
      // The in-memory removal already happened; ignore storage errors.
    }
  }

  arm(id: string | null): void {
    if (id !== null && this.meta(id) === undefined) {
      this.armed = null;
      return;
    }
    this.armed = id;
  }

  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private asked = 0; // the last listening asked for: a slower load does not start over a newer one

  // One sound at a time: a new one replaces the one being heard. onStart comes with the sound, onEnd when it is over or
  // replaced; false = the sound could not be read.
  async audition(id: string, onStart?: () => void, onEnd?: () => void): Promise<boolean> {
    this.stopAudition();
    const turn = this.asked;
    const buffer = await this.load(id).catch(() => null);
    if (buffer === null) return false;
    if (turn !== this.asked) return true;
    try {
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(this.out);
      const mine = { source, gain };
      source.onended = () => {
        gain.disconnect();
        if (this.playing === mine) this.playing = null;
        onEnd?.();
      };
      source.start();
      this.playing = mine;
      onStart?.();
      return true;
    } catch {
      return false;
    }
  }

  stopAudition(): void {
    this.asked += 1;
    const now = this.ctx.currentTime;
    this.playing?.gain.gain.setTargetAtTime(0, now, 0.008); // no click
    this.playing?.source.stop(now + 0.05);
    this.playing = null;
  }

  async exportBundle(ids?: string[]): Promise<string> {
    const wanted = ids === undefined ? null : new Set(ids);
    const items: BundleItem[] = [];

    for (const meta of this.metas) {
      if (wanted !== null && !wanted.has(meta.id)) continue;

      let wav: ArrayBuffer | null = null;
      try {
        wav = await readSoundWav(meta.id);
      } catch {
        wav = null;
      }
      if (wav !== null) items.push({ meta, wav });
    }

    try {
      return packBundle(items);
    } catch {
      return "";
    }
  }

  async importBundle(text: string): Promise<number> {
    let items: BundleItem[] | null;
    try {
      items = unpackBundle(text);
    } catch {
      return 0;
    }
    if (items === null) return 0;

    let added = 0;
    for (const item of items) {
      if (this.meta(item.meta.id) !== undefined) continue;

      try {
        if (await writeSound(item.meta, item.wav)) {
          this.metas = sortByCreatedAt([...this.metas, item.meta]);
          added += 1;
        }
      } catch {
        // Ignore a failed item and continue with the rest of the bundle.
      }
    }

    return added;
  }

  private replaceMeta(meta: SoundMeta): void {
    const index = this.metas.findIndex((item) => item.id === meta.id);
    if (index === -1) return;

    const next = this.metas.slice();
    next[index] = meta;
    this.metas = sortByCreatedAt(next);
  }
}

export const soundBank = perEngine((engine) => {
  const runtime = new SoundBankRuntime(engine.ctx, engine.masterIn);
  onFreeMemory(() => runtime.release(), engine.lifeSignal);
  return runtime;
});
