// "Voix humaines": human variations of the song's vocal, rendered once at preparation (TD-PSOLA, sample-aligned
// with the vocal stem) and played in sync with the deck, inside the vocal stem's chain.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { JamModule, jamChanged, type PadDef } from "./jamModules";
import { perEngine, tickEvery } from "./perEngine";
import { onFreeMemory } from "@/lib/memory";
import { syncDecision, withRate, type SyncState } from "@/lib/syncPlan";

export const VOICE_LOOKS: { id: string; label: string; sub: string; layers: [string, number][] }[] = [
  { id: "double", label: "Doublage", sub: "deux prises à gauche et à droite", layers: [["double", 0.9]] },
  { id: "choir", label: "Chœur", sub: "tierce, quinte et octave en dessous", layers: [["third_up", 0.6], ["fifth_up", 0.45], ["octave_down", 0.5]] },
  { id: "third_up", label: "Tierce +", sub: "harmonie au-dessus, dans la gamme", layers: [["third_up", 0.8]] },
  { id: "third_down", label: "Tierce −", sub: "harmonie en dessous", layers: [["third_down", 0.8]] },
  { id: "octave_down", label: "Octave grave", sub: "la même voix une octave plus bas", layers: [["octave_down", 0.8]] },
  { id: "girl", label: "Voix femme", sub: "plus aiguë, timbre plus clair", layers: [["girl", 0.9]] },
  { id: "man", label: "Voix homme", sub: "plus grave, timbre plus sombre", layers: [["man", 0.9]] },
  { id: "child", label: "Enfant", sub: "très aiguë et petite", layers: [["child", 0.9]] },
  { id: "whisper", label: "Chuchoté", sub: "le souffle des mots, sans la note", layers: [["whisper", 0.9]] },
  { id: "crowd", label: "Foule", sub: "six voix légèrement décalées", layers: [["crowd", 0.8]] },
];

// the gain of every layer for the looks switched on (weights add up, capped at 1)
export function layerGains(looks: Set<string>, level: number): Map<string, number> {
  const g = new Map<string, number>();
  for (const l of VOICE_LOOKS) if (looks.has(l.id)) for (const [name, w] of l.layers) g.set(name, Math.min(1, (g.get(name) ?? 0) + w));
  for (const [k, v] of g) g.set(k, v * level);
  return g;
}

// one rendered layer, kept on the song position. A small drift or speed change is followed by nudging the speed of the
// running source (lib/syncPlan.ts); only a real jump restarts it, and the restart is crossfaded so it is never a click.
const XFADE = 0.015;
export class SyncVoice {
  readonly gain: GainNode;
  private cur: { src: AudioBufferSourceNode; env: GainNode } | null = null;
  private state: SyncState | null = null;
  constructor(private ctx: AudioContext, private buffer: AudioBuffer, out: AudioNode) {
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(out);
  }
  setLevel(v: number) {
    this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.08);
  }
  sync(d: Deck) {
    if (!d.playing) return this.stop();
    const now = this.ctx.currentTime;
    const want = d.position();
    const act = syncDecision(this.cur ? this.state : null, now, want, d.playRate);
    if (act.kind === "keep") return;
    if (act.kind === "rate" && this.cur && this.state) {
      this.state = withRate(this.state, now, act.rate);
      this.cur.src.playbackRate.setValueAtTime(act.rate, now);
      return;
    }
    // a jump: the new source fades in while the old one fades out
    const at = now + 0.005;
    const offset = Math.max(0, Math.min(this.buffer.duration, want + 0.005 * d.playRate));
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = d.playRate;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(1, at + XFADE);
    src.connect(env).connect(this.gain);
    src.start(at, offset);
    this.fadeOut(this.cur, at);
    this.cur = { src, env };
    this.state = { startAt: at, offset, rate: d.playRate };
  }
  private fadeOut(c: { src: AudioBufferSourceNode; env: GainNode } | null, at: number) {
    if (!c) return;
    c.env.gain.cancelScheduledValues(at);
    c.env.gain.setValueAtTime(c.env.gain.value, at);
    c.env.gain.linearRampToValueAtTime(0, at + XFADE);
    try { c.src.stop(at + XFADE + 0.01); } catch { /* already stopped */ }
  }
  stop() {
    if (!this.cur) return;
    this.fadeOut(this.cur, this.ctx.currentTime);
    this.cur = null;
    this.state = null;
  }
}

// one rendered layer of this song (null when it was not prepared): the crowd sings the harmonies with it
export async function loadLayer(d: Deck, name: string): Promise<AudioBuffer | null> {
  try {
    const r = await fetch(`/api/stems/layers?hash=${d.stemHash}&model=${d.stemModel}${d.stemOptsQS()}&name=${name}`);
    if (!r.ok) return null;
    return await d.ctx.decodeAudioData(await r.arrayBuffer());
  } catch {
    return null;
  }
}

export class VoiceLab extends JamModule {
  looks = new Set<string>();
  level = 0.8;
  available: string[] = [];
  state: "idle" | "loading" | "rendering" | "ready" = "idle";
  private loadedFor = "";
  private lastPoll = 0;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private voices = new Map<string, SyncVoice>();

  constructor(engine: DJEngine) {
    super(engine, "vocals");
    onFreeMemory(() => this.buffers.clear(), engine.lifeSignal); // decoded again from the server when a voice is next needed
    this.gateModule("voicelab");
    tickEvery(engine, 50, () => this.tick());
  }

  private key(d: Deck): string { return d.stemHash ? `${d.stemHash}|${d.stemModel}|${d.stemOptsQS()}` : ""; }
  private url(d: Deck, name?: string): string {
    return `/api/stems/layers?hash=${d.stemHash}&model=${d.stemModel}${d.stemOptsQS()}${name ? `&name=${name}` : ""}`;
  }
  private async list(d: Deck) {
    this.lastPoll = performance.now();
    try {
      const j = (await (await fetch(this.url(d))).json()) as { layers: string[] };
      this.available = j.layers ?? [];
    } catch {
      this.available = [];
    }
    this.state = this.available.length ? "ready" : "rendering";
    if (this.state === "ready") void this.apply(); // looks asked for while rendering start now
    jamChanged();
  }
  private buffer(d: Deck, name: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(name);
    if (!p) {
      p = fetch(this.url(d, name)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? d.ctx.decodeAudioData(b) : null)).catch(() => null);
      this.buffers.set(name, p);
    }
    return p;
  }
  // every layer at the gain the looks ask for (loading the ones never heard yet)
  private async apply() {
    const d = this.deck();
    const want = layerGains(this.looks, this.level);
    for (const name of want.keys()) {
      if (this.voices.has(name) || !this.available.includes(name)) continue;
      const b = await this.buffer(d, name);
      if (b && !this.voices.has(name) && this.loadedFor === this.key(d)) this.voices.set(name, new SyncVoice(d.ctx, b, this.bus));
    }
    for (const [name, v] of this.voices) v.setLevel(want.get(name) ?? 0);
    jamChanged();
  }
  async setLook(id: string, on: boolean) {
    if (on) this.looks.add(id); else this.looks.delete(id);
    await this.apply();
  }
  setLevel(v: number) {
    this.level = v;
    void this.apply();
  }
  private tick() {
    const d = this.deck();
    this.route(d);
    const k = this.key(d);
    if (k !== this.loadedFor) {
      for (const v of this.voices.values()) { v.stop(); v.gain.disconnect(); }
      this.voices.clear();
      this.buffers.clear();
      this.available = [];
      this.loadedFor = k;
      this.state = k ? "loading" : "idle";
      if (k) void this.list(d);
      jamChanged();
    } else if (this.state === "rendering" && performance.now() - this.lastPoll > 5000) {
      void this.list(d);
    }
    for (const v of this.voices.values()) v.sync(d);
  }
  pads(): PadDef[] {
    return VOICE_LOOKS.map((l) => ({ id: l.id, label: l.label, sub: l.sub, mode: "toggle" as const, isOn: () => this.looks.has(l.id), run: (on: boolean) => void this.setLook(l.id, on) }));
  }
  protected keep(): string[] { return ["level"]; }
  protected resetFields() {
    this.looks.clear();
    this.level = 0.8;
    void this.apply();
  }
  warning(): string | null {
    if (!this.deck().stemHash) return "Prépare les stems du morceau pour créer ses voix.";
    if (this.state === "rendering") return "Les voix de ce morceau sont en préparation (environ 30 s), elles arrivent toutes seules.";
    return null;
  }
}

export const voiceLab = perEngine((engine) => new VoiceLab(engine), "djsynth.voicelab.v1");

export function voiceLabTest(): void {
  const g = layerGains(new Set(["choir", "third_up"]), 1);
  if (g.get("third_up") !== 1 || g.get("fifth_up") !== 0.45 || g.has("double")) throw new Error("voicelab gains");
  if (layerGains(new Set(), 1).size !== 0) throw new Error("voicelab empty");
}
