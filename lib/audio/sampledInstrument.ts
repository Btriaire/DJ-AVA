// A real instrument played from per-note samples, long notes kept alive by crossfaded restarts (MaRuche/Falken)
import { instrument, nearestZone, noteName, zonesFor } from "@/lib/sampleFont";
import { normGain } from "./sampleLevel";
import { leadingSilence } from "./jamPrecision";
import { lighten, parseWebSfz, pickAll, pickRegion, regionRate, type SfzRegion } from "@/lib/websfz";
import { fetchSample, readBank } from "@/lib/ownInstruments";

const MAX_VOICES = 48;
interface Voice { by: number; offBy?: number; at: number; stop: (at: number, seconds?: number) => void }
export interface Strike { attack?: number; release?: number; detune?: number; until?: number }

export class SampledInstrument {
  readonly out: GainNode;
  current: string | null = null;
  done = 0;
  total = 0;
  failed = false;
  private buffers = new Map<number, AudioBuffer>();
  private ends: number[] = [];
  // a multisampled bank (velocity layers, round robins), when the instrument has one
  private sfz: { playable: SfzRegion[]; files: Map<SfzRegion, string>; buffers: Map<string, AudioBuffer>; own?: { light: boolean } } | null = null;
  private rr = 0;
  private turns = new Map<number, number>(); // how many times each key was struck: the takes come in turn key by key
  private voices = new Set<Voice>();
  private strikes = 0;
  message = ""; // what the user should know of the bank: lightened, sounds missing, not readable

  constructor(private ctx: BaseAudioContext, private maxFiles = Infinity) { // maxFiles: the most sounds a bank from the network may keep, where several are stacked
    this.out = new GainNode(ctx, { gain: 0.8 });
  }

  async load(id: string): Promise<boolean> {
    if (id === this.current) return this.ready();
    this.current = id;
    this.done = 0;
    this.failed = false;
    this.message = "";
    this.buffers.clear();

    const inst = instrument(id);
    if (!inst) {
      this.failed = true;
      return false;
    }
    this.sfz = null;
    if (id.startsWith("own:")) return this.loadOwn(id);
    if (inst.sfz) return this.loadSfz(id, inst.sfz, inst.sfzPath);

    const zones = zonesFor(inst);
    this.total = zones.length;
    const queue = [...zones];

    const worker = async () => {
      while (queue.length && this.current === id) {
        const z = queue.shift()!;
        try {
          const res = await fetch(`/api/samples/${id}/${noteName(z)}.mp3`);
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          let audioBuf = await this.ctx.decodeAudioData(buf);
          // the soundfont is recorded about 15 dB low: every sample is brought to the same playing level once, here
          const chans = Array.from({ length: audioBuf.numberOfChannels }, (_, c) => audioBuf.getChannelData(c));
          const g = normGain(chans, audioBuf.sampleRate);
          for (const ch of chans) for (let i = 0; i < ch.length; i++) ch[i] *= g;
          audioBuf = this.trim(audioBuf);
          if (this.current === id) {
            this.buffers.set(z, audioBuf);
          }
        } catch {
          // Skip failed loads
        } finally {
          if (this.current === id) this.done++;
        }
      }
    };

    await Promise.all([worker(), worker(), worker(), worker()]);
    this.failed = !this.ready();
    return this.ready();
  }

  // the sample starts on its attack: any silence before it is cut once, here
  private trim(buf: AudioBuffer): AudioBuffer {
    const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const n = leadingSilence(chans, buf.sampleRate);
    if (n <= 0) return buf;
    const out = this.ctx.createBuffer(buf.numberOfChannels, buf.length - n, buf.sampleRate);
    chans.forEach((ch, c) => out.getChannelData(c).set(ch.subarray(n)));
    return out;
  }

  // a bank from danigb/samples: every region's file loaded once, ONE level for the whole instrument so the
  // velocity layers keep their real dynamics (a soft note stays soft)
  private async loadSfz(id: string, sfz: string, sfzPath: string | undefined): Promise<boolean> {
    this.buffers.clear();
    const res = await fetch(`/api/sfz?p=${encodeURIComponent(sfz)}`).catch(() => null);
    if (!res?.ok) { this.failed = true; return false; }
    const bank = parseWebSfz(await res.json()), { baseUrl } = bank, { regions } = lighten(bank.regions, () => 1, this.maxFiles);
    const BASE = "https://danigb.github.io/samples/";
    let dir = baseUrl.startsWith(BASE) ? decodeURIComponent(baseUrl.slice(BASE.length)) : sfz.slice(0, sfz.lastIndexOf("/") + 1);
    if (dir && !dir.endsWith("/")) dir += "/";
    const files = new Map(regions.map((r) => [r, `${dir}${sfzPath ?? r.path}${r.sample}.ogg`.replace(/\\/g, "/")] as const));
    return this.loadBank(id, regions, files, async (f) => { const r = await fetch(`/api/sfz?p=${encodeURIComponent(f)}`); if (!r.ok) throw new Error("sample"); return this.trim(await this.ctx.decodeAudioData(await r.arrayBuffer())); });
  }

  // an instrument of the user's folder; its sounds are not trimmed, their loops and their stereo pairs count from the first frame
  private async loadOwn(id: string): Promise<boolean> {
    try {
      const bank = await readBank(id);
      if (this.current !== id) return false;
      const ok = await this.loadBank(id, bank.regions, new Map(bank.regions.map((r) => [r, r.sample] as const)), async (f) => this.ctx.decodeAudioData(await fetchSample(f)), { light: bank.light });
      if (this.current === id) this.message = [bank.light && "allégé pour tenir en mémoire", bank.missing > 0 && `${bank.missing} son${bank.missing > 1 ? "s" : ""} introuvable${bank.missing > 1 ? "s" : ""}`].filter(Boolean).join(", ");
      return ok;
    } catch (e) { if (this.current === id) { this.failed = true; this.message = (e as Error).message; } return false; }
  }

  // forgets the sounds: the memory is given back, the next load() starts afresh
  unload(): void { this.silence(); this.current = null; this.buffers.clear(); this.sfz = null; this.turns.clear(); this.done = this.total = 0; }

  private async loadBank(id: string, regions: SfzRegion[], files: Map<SfzRegion, string>, get: (file: string) => Promise<AudioBuffer>, own?: { light: boolean }): Promise<boolean> {
    const queue = [...new Set(files.values())];
    this.total = queue.length;
    this.done = 0;
    const loaded = new Map<string, AudioBuffer>();
    const worker = async () => {
      while (queue.length && this.current === id) {
        const f = queue.shift()!;
        try {
          loaded.set(f, await get(f));
        } catch {
          // a missing sample: its neighbours cover the note
        } finally {
          if (this.current === id) this.done++;
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (this.current !== id) return false;
    // the level is set on each region as it will sound (its own volume included: VCSL lifts quiet takes by up to 40 dB),
    // then lowered if the loud regions would clip on their own at full velocity
    const playable = regions.filter((r) => loaded.has(files.get(r)!));
    const chans = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
    // set on the loudest layer (what a full-velocity note plays), like the soundfont samples; softer layers stay softer
    const top = Math.max(...playable.map((r) => r.hivel));
    const gains = playable.filter((r) => r.hivel === top).map((r) => { const b = loaded.get(files.get(r)!)!; return normGain(chans(b), b.sampleRate, -18, 60) / 10 ** (r.volume / 20); }).sort((x, y) => x - y);
    let g = gains[gains.length >> 1] ?? 1;
    const peakOf = new Map<AudioBuffer, number>();
    for (const b of loaded.values()) { let pk = 0; for (const ch of chans(b)) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > pk) pk = v; } peakOf.set(b, pk); }
    // ponytail: 90th percentile, not the max: one boosted quiet take with a stray click must not turn the whole bank down (the master limiter catches it)
    const peaks = playable.map((r) => peakOf.get(loaded.get(files.get(r)!)!)! * 10 ** (r.volume / 20)).sort((x, y) => x - y);
    const loudest = peaks[Math.floor(peaks.length * 0.9)] ?? 0;
    if (loudest * g * 0.9 > 1) g = 1 / (loudest * 0.9);
    for (const b of loaded.values()) for (const ch of chans(b)) for (let i = 0; i < ch.length; i++) ch[i] *= g;
    this.sfz = { playable, files, buffers: loaded, own };
    this.failed = !this.ready();
    return this.ready();
  }

  ready(): boolean {
    const n = this.sfz ? this.sfz.buffers.size : this.buffers.size;
    return !!this.current && n > 0 && n >= Math.ceil(this.total / 2);
  }

  hold = 0; // 0..1 notes held longer (x1 to x4)
  releaseExtra = 0; // seconds added to the release tail
  vibRate = 5; // Hz of the pitch LFO
  vibDepth = 0; // 0..1: up to 40 cents either way (0 = none)
  // the pitch LFO of a note: a sine at vibRate moving the detune by up to 40 cents
  private vibrato(source: AudioBufferSourceNode, from: number, to: number) {
    if (this.vibDepth < 0.01) return;
    const lfo = new OscillatorNode(this.ctx, { type: "sine", frequency: this.vibRate });
    const depth = new GainNode(this.ctx, { gain: 40 * this.vibDepth });
    lfo.connect(depth).connect(source.detune);
    lfo.start(from);
    lfo.stop(to);
  }

  // the drums of the bank by name, when it is a kit that names them
  pads(): { midi: number; label: string }[] {
    const seen = new Map<number, string>();
    for (const r of this.sfz?.playable ?? []) if (r.label && !seen.has(r.lokey)) seen.set(r.lokey, r.label);
    return [...seen].map(([midi, label]) => ({ midi, label })).sort((a, b) => a.midi - b.midi);
  }

  // where its sounds lie on the keyboard and in velocity, for the picture
  zones(): { lokey: number; hikey: number; lovel: number; hivel: number }[] {
    if (this.sfz) return this.sfz.playable;
    const z = [...this.buffers.keys()].sort((a, b) => a - b);
    return z.map((n, i) => ({ lokey: i ? Math.floor((z[i - 1] + n) / 2) + 1 : 0, hikey: i < z.length - 1 ? Math.floor((n + z[i + 1]) / 2) : 127, lovel: 0, hivel: 127 }));
  }
  get sounding(): number { return this.voices.size; }
  get megabytes(): number { let n = 0; for (const b of this.sfz ? this.sfz.buffers.values() : this.buffers.values()) n += b.length * b.numberOfChannels * 4; return n / 1048576; }

  // cuts everything that sounds
  silence(): void { for (const v of [...this.voices]) v.stop(this.ctx.currentTime, 0.02); }

  // a note held as long as wanted: gives back what lets it go. Loops, takes, envelopes and mutes are those of the bank
  strike(midi: number, when: number, vel: number, o: Strike = {}): (at?: number) => void {
    if (!this.ready()) return () => {};
    when = Math.max(when, this.ctx.currentTime);
    const v127 = Math.round(1 + vel * 126), turn = this.turns.get(midi) ?? 0, by = ++this.strikes, mine: Voice[] = [];
    this.turns.set(midi, turn + 1);
    let parts: { r: SfzRegion; buffer: AudioBuffer; cutoff: number }[];
    if (this.sfz) {
      const { playable, files, buffers, own } = this.sfz, one = own ? null : pickRegion(playable, midi, v127, turn);
      parts = (own ? pickAll(playable, midi, v127, turn, Math.random(), own.light) : one ? [one] : []).map((r) => ({ r, buffer: buffers.get(files.get(r)!)!, cutoff: r.cutoff ?? 20000 }));
    } else {
      const { zone } = nearestZone(midi, [...this.buffers.keys()]);
      parts = [{ r: { sample: "", lokey: 0, hikey: 127, lovel: 0, hivel: 127, center: zone, volume: 0, tune: 0, seqLength: 1, seqPosition: 1, release: 0.3, offset: 0, path: "" }, buffer: this.buffers.get(zone)!, cutoff: 1500 + vel * 9000 }];
    }
    for (const { r } of parts) if (r.group !== undefined) for (const v of [...this.voices]) if (v.offBy === r.group && v.by !== by) v.stop(when, 0.008);
    for (const { r, buffer, cutoff } of parts) {
      const c = this.ctx, fps = r.rate ?? buffer.sampleRate, src = new AudioBufferSourceNode(c, { buffer, playbackRate: regionRate(r, midi), detune: o.detune ?? 0 }), env = new GainNode(c, { gain: 0 });
      const loop = r.loop === null ? null : r.loop ?? (r.wrap ? [0, buffer.length * (fps / buffer.sampleRate)] : null), nodes: AudioNode[] = [src, env];
      if (loop && loop[0] / fps < buffer.duration) { src.loop = true; src.loopStart = loop[0] / fps; src.loopEnd = Math.min(buffer.duration, loop[1] / fps); }
      let last: AudioNode = src;
      if (cutoff < 19000) { const f = new BiquadFilterNode(c, { type: "lowpass", frequency: cutoff }); last.connect(f); nodes.push((last = f)); }
      last.connect(env); last = env;
      if (r.pan) { const p = new StereoPannerNode(c, { pan: r.pan }); last.connect(p); nodes.push((last = p)); }
      last.connect(this.out);
      const peak = 0.9 * 10 ** (r.volume / 20) * (this.sfz ? 0.3 + 0.7 * vel : vel), attack = Math.max(0.002, r.attack ?? 0, o.attack ?? 0), release = Math.min(8, Math.max(0.03, (this.sfz?.own ? r.release : r.release || null) ?? 0.25) + (o.release ?? 0) + this.releaseExtra), g = env.gain;
      g.setValueAtTime(0, when); g.linearRampToValueAtTime(peak, when + attack);
      if (r.decay && (r.sustain ?? 1) < 1) g.setTargetAtTime(peak * (r.sustain ?? 1), when + attack, r.decay / 4);
      let gone = false, ending = Infinity;
      const voice: Voice = {
        by, offBy: r.offBy, at: when,
        stop: (at, seconds = release) => {
          at = Math.max(at, when + 0.003);
          if (gone || at + seconds >= ending) return;
          ending = at + seconds;
          g.cancelAndHoldAtTime(at); g.setTargetAtTime(0, at, seconds / 5);
          src.stop(at + seconds * 1.4);
        },
      };
      src.onended = () => { gone = true; this.voices.delete(voice); for (const n of nodes) n.disconnect(); };
      this.vibrato(src, when, o.until ?? when + 20);
      src.start(when, Math.min(buffer.duration - 0.01, r.offset / fps));
      this.voices.add(voice); if (!r.oneShot) mine.push(voice);
      if (o.until !== undefined && !r.oneShot) voice.stop(o.until);
    }
    while (this.voices.size > MAX_VOICES) { const old = this.voices.values().next().value!; this.voices.delete(old); old.stop(this.ctx.currentTime, 0.02); }
    return (at = this.ctx.currentTime) => { for (const v of mine) v.stop(at); };
  }

  note(midi: number, when: number, dur: number, vel: number, kind: "pluck" | "stab" | "pad", detune = 0): void {
    if (!this.ready()) return;
    dur *= 1 + 3 * this.hold;
    if (this.sfz?.own) { const at = Math.max(when, this.ctx.currentTime); this.strike(midi, at, vel, { detune, attack: kind === "pad" ? 0.12 : 0, until: at + (kind === "stab" ? Math.min(dur, 0.25) : dur) }); return; }
    this.ends = this.ends.filter(e => e > this.ctx.currentTime);
    if (this.ends.length >= 24) return;

    when = Math.max(when, this.ctx.currentTime);

    // which sample, how fast, how loud: from the bank (key, velocity layer, round robin) or the nearest soundfont zone
    let buffer: AudioBuffer | undefined, rate: number, peak: number, cutoff: number, offset = 0, release = kind === "pad" ? 0.6 : 0.25;
    if (this.sfz) {
      const r = pickRegion(this.sfz.playable, midi, Math.round(1 + vel * 126), this.rr++);
      if (!r) return;
      buffer = this.sfz.buffers.get(this.sfz.files.get(r)!);
      rate = regionRate(r, midi);
      peak = 0.9 * 10 ** (r.volume / 20) * (0.3 + 0.7 * vel); // the layer already brings the timbre of the velocity
      cutoff = 20000;
      offset = r.offset / (buffer?.sampleRate ?? 44100);
      if (r.release !== null) release = Math.min(3, Math.max(0.05, r.release));
    } else {
      const near = nearestZone(midi, Array.from(this.buffers.keys()));
      buffer = this.buffers.get(near.zone);
      rate = near.rate;
      peak = vel * 0.9;
      cutoff = 1500 + vel * 9000;
    }
    release += this.releaseExtra;
    if (!buffer) return;

    const attack = kind === "pad" ? 0.12 : 0.003;
    const d = kind === "stab" ? Math.min(dur, 0.25) : dur;
    const end = when + d;
    const bufferEndAt = when + (buffer.duration - offset) / rate;
    const holdEnd = Math.max(when + attack + 0.01, end);

    if (kind === "pad" && holdEnd > bufferEndAt - 0.35) {
      // long sustain: segment 0 from the start with its attack; segment k >= 1 starts at when + k*seg - fade, skips the
      // attack (offset 0.4 s) and fades in while the one before fades out over the same 0.25 s; the last one releases
      const fade = 0.25, seg = (buffer.duration - offset) / rate - 0.6, starts: number[] = [];
      for (let k = 0; k < 8; k++) { const t = k === 0 ? when : when + k * seg - fade; if (k > 0 && t >= holdEnd) break; starts.push(t); }
      starts.forEach((t, k) => {
        const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
        source.detune.value = detune;
        this.vibrato(source, t, holdEnd + release + 0.02);
        const filter = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: cutoff });
        const env = new GainNode(this.ctx);
        source.connect(filter).connect(env).connect(this.out);
        const g = env.gain;
        g.setValueAtTime(0, t);
        g.linearRampToValueAtTime(peak, t + (k === 0 ? attack : fade));
        const next = starts[k + 1];
        if (next !== undefined) {
          g.setValueAtTime(peak, next);
          g.linearRampToValueAtTime(0, next + fade);
          source.start(t, k === 0 ? offset : offset + 0.4);
          source.stop(next + fade + 0.02);
        } else {
          g.setValueAtTime(peak, holdEnd);
          g.linearRampToValueAtTime(0, holdEnd + release);
          source.start(t, k === 0 ? offset : offset + 0.4);
          source.stop(holdEnd + release + 0.02);
        }
      });
      this.ends.push(holdEnd + release);
    } else {
      // Original single-source path
      const releaseStart = Math.max(when + attack + 0.01, Math.min(end, bufferEndAt - 0.05));

      const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
      const filter = new BiquadFilterNode(this.ctx, {
        type: "lowpass",
        frequency: cutoff,
      });
      const env = new GainNode(this.ctx);

      source.detune.value = detune;
      this.vibrato(source, when, releaseStart + release + 0.02);
      source.connect(filter).connect(env).connect(this.out);

      env.gain.setValueAtTime(0, when);
      env.gain.linearRampToValueAtTime(peak, when + attack);
      env.gain.setValueAtTime(peak, releaseStart);
      env.gain.linearRampToValueAtTime(0, releaseStart + release);

      source.start(when, offset);
      source.stop(releaseStart + release + 0.02);

      this.ends.push(releaseStart + release);
    }
  }

  chord(midis: number[], when: number, dur: number, vel: number, kind: "pluck" | "stab" | "pad", strum = 0, dir: "down" | "up" = "down"): void {
    const sorted = [...midis].sort((a, b) => dir === "down" ? a - b : b - a);
    sorted.forEach((midi, i) => this.note(midi, when + i * strum, dur, vel, kind));
  }
}
