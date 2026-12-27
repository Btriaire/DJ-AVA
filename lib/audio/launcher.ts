// The launcher: the things a song offers to launch (lib/launchables.ts, found at preparation), played on the next grid line over the song.
// A clip is cut from the song's own stems; it replaces what those stems are doing for its length (they dip, then come back), or, in SOLO, everything else dips.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { onModuleGate, moduleOpen } from "./moduleGate";
import { onFreeMemory } from "@/lib/memory";
import { jamChanged } from "./jamModules";
import { nextGrid } from "./stemJam";
import { perEngine, tickEvery } from "./perEngine";
import { ensurePrep, onPrepChange } from "./remixPrepStore";
import type { Launchable } from "../launchables";

export type LaunchMode = "replace" | "solo";
interface Playing { src: AudioBufferSourceNode; gain: GainNode; endAt: number; ducked: { k: number; back: number }[] }

export class Launcher {
  side: "A" | "B" = "A";
  mode: LaunchMode = "replace";
  level = 0.9;
  clips: Launchable[] = [];
  status: "idle" | "working" | "ready" | "empty" = "idle";
  private key = "";
  private buffers = new Map<string, AudioBuffer>();
  private playing = new Map<string, Playing>();

  constructor(private engine: DJEngine) {
    onModuleGate("launcher", (open) => { if (!open) this.stopAll(); }, engine.lifeSignal);
    tickEvery(engine, 400, () => this.watch());
    onPrepChange(() => { this.key = ""; });
    // clips are cut again on the next launch
    onFreeMemory(() => this.buffers.clear(), engine.lifeSignal);
  }

  deck(): Deck { return this.side === "A" ? this.engine.deckA : this.engine.deckB; }
  setSide(side: "A" | "B"): void { this.side = side; this.key = ""; jamChanged(); }
  setMode(m: LaunchMode): void { this.mode = m; jamChanged(); }
  setLevel(v: number): void { this.level = v; for (const p of this.playing.values()) p.gain.gain.setTargetAtTime(v, this.engine.ctx.currentTime, 0.05); }

  // the list follows the song on the deck: a new song, a new reading
  private watch(): void {
    if (!moduleOpen("launcher")) {
      if (this.key !== "") {
        this.key = "";
        this.clips = [];
        this.buffers.clear();
        this.status = "idle";
        jamChanged();
      }
      return;
    }
    const d = this.deck();
    if (!d.stemReady || d.stemNames.length === 0 || !(d.bpm > 0)) return;
    const key = `${d.stemHash || d.name}|${d.bpm}|${d.beatGridOffset}`;
    if (key === this.key) return;
    this.key = key;
    this.stopAll();
    this.buffers.clear();
    this.status = "working";
    jamChanged();
    void ensurePrep(d).then((prep) => {
      if (this.key !== key) return;
      this.clips = (prep?.launch ?? []).map((l) => this.snapped(d, l));
      this.status = this.clips.length > 0 ? "ready" : "empty";
      jamChanged();
    });
  }

  // a clip begins and ends on the deck's own bar line (or beat line, for a phrase) when the reading put it less than 0.6 of a beat away: the grid of a reading made without the loaded grid may be a beat off
  private snapped(d: Deck, l: Launchable): Launchable {
    const unit = (60 / d.bpm) * (l.beats === 4 ? 4 : 1);
    const k = Math.round((l.start - d.beatGridOffset) / unit);
    const delta = d.beatGridOffset + k * unit - l.start;
    return l.kind !== "phrase" && Math.abs(delta) <= (60 / d.bpm) * 0.6 ? { ...l, start: l.start + delta, end: l.end + delta } : l;
  }

  byKind(kind: Launchable["kind"]): Launchable[] { return this.clips.filter((c) => c.kind === kind); }
  isPlaying(id: string): boolean { return this.playing.has(id); }

  // the clip as audio: the sum of its stems over its span, a few ms of fade in, 20-40 ms out, cut 30 ms before its end (no click, no tail into the next bar)
  private bufferOf(d: Deck, l: Launchable): AudioBuffer | null {
    const hit = this.buffers.get(l.id);
    if (hit) return hit;
    const bufs = l.stems.map((n) => d.getStemBuffer(d.stemNames.indexOf(n))).filter((b): b is AudioBuffer => !!b);
    if (bufs.length === 0) return null;
    const sr = bufs[0].sampleRate;
    const a = Math.max(0, Math.round(l.start * sr)), b = Math.min(bufs[0].length, Math.round((l.end - 0.03) * sr));
    if (b - a < sr * 0.1) return null;
    const ctx = this.engine.ctx;
    const out = ctx.createBuffer(2, b - a, sr);
    const voice = l.kind === "phrase";
    const fin = Math.round((voice ? 0.015 : 0.003) * sr), fout = Math.round((voice ? 0.04 : 0.02) * sr);
    const norm = 1 / Math.sqrt(Math.max(1, bufs.length * 0.5)); // headroom for the sum
    for (let c = 0; c < 2; c++) {
      const o = out.getChannelData(c);
      for (const buf of bufs) { const src = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)); for (let i = 0; i < o.length; i++) o[i] += src[a + i] * norm; }
      for (let i = 0; i < fin && i < o.length; i++) o[i] *= i / fin;
      for (let i = 0; i < fout && i < o.length; i++) o[o.length - 1 - i] *= i / fout;
    }
    this.buffers.set(l.id, out);
    return out;
  }

  launch(id: string): boolean {
    const d = this.deck();
    const l = this.clips.find((c) => c.id === id);
    if (!l || !d.stemReady) return false;
    const buf = this.bufferOf(d, l);
    if (!buf) return false;
    this.stop(id);
    const ctx = this.engine.ctx;
    const at = d.playing && d.bpm > 0 ? nextGrid(d, l.beats).at : ctx.currentTime + 0.01;
    const rate = d.playRate || 1;
    const len = buf.duration / rate;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = this.level;
    // one stem alone goes through that stem's chain (its effects), a mix goes to the master
    const one = l.stems.length === 1 ? d.stemNames.indexOf(l.stems[0]) : -1;
    const out = (d.stemsActive && one >= 0 ? d.stemInput(one) : null) ?? this.engine.masterIn;
    src.connect(gain).connect(out);
    src.start(at);
    // what the clip replaces dips while it plays and comes back after: its own stems, or in SOLO every stem
    const ducked: Playing["ducked"] = [];
    const targets = this.mode === "solo" ? d.stemNames : l.stems;
    const waitMs = Math.max(0, (at - ctx.currentTime) * 1000 - 60);
    window.setTimeout(() => {
      if (this.playing.get(id)?.src !== src) return;
      targets.forEach((n) => {
        const k = d.stemNames.indexOf(n);
        if (k < 0) return;
        const back = d.stemSettledVol(k);
        ducked.push({ k, back });
        d.rampStemVol(k, back * (this.mode === "solo" && !l.stems.includes(n) ? 0.06 : 0.12), 0.08, true);
      });
    }, waitMs);
    const entry: Playing = { src, gain, endAt: at + len, ducked };
    this.playing.set(id, entry);
    window.setTimeout(() => this.release(id, src), (at + len - ctx.currentTime) * 1000 + 40);
    src.onended = () => this.release(id, src);
    jamChanged();
    return true;
  }

  private release(id: string, src: AudioBufferSourceNode): void {
    const p = this.playing.get(id);
    if (!p || p.src !== src) return;
    this.playing.delete(id);
    const d = this.deck();
    for (const { k, back } of p.ducked) d.rampStemVol(k, back, 0.15, true);
    jamChanged();
  }

  stop(id: string): void {
    const p = this.playing.get(id);
    if (!p) return;
    const t = this.engine.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + 0.03);
    try { p.src.stop(t + 0.05); } catch { /* already stopped */ }
    this.release(id, p.src);
  }
  stopAll(): void { for (const id of [...this.playing.keys()]) this.stop(id); }
}

export const launcher = perEngine((engine) => new Launcher(engine));
