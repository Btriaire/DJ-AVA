// Plays AVA Music Studio tracks together at sample accuracy with real-time Logic Pro Channel Strips (HPF, 3-band EQ, Compressor, Pan, Phase, Aux Bus 1 Space Designer Reverb, Aux Bus 2 Tempo Stereo Delay, and Volume Automation) + identical OfflineAudioContext bounce.
import {
  buildReverbImpulse,
  DEFAULT_STRIP,
  evalAutomation,
  isStripActive,
  stripOf,
  type ChannelStrip,
} from "./studioStrip";
import { mixParts, type Stereo } from "./studioSong";

export interface Part {
  id: string;
  buf: AudioBuffer;
  start: number;
  level: number;
  strip?: ChannelStrip;
}

interface StripNodes {
  input: AudioNode;
  hpf?: BiquadFilterNode;
  low?: BiquadFilterNode;
  mid?: BiquadFilterNode;
  high?: BiquadFilterNode;
  comp?: DynamicsCompressorNode;
  makeup?: GainNode;
  phase?: GainNode;
  pan?: StereoPannerNode;
  gain: GainNode;
  revSend?: GainNode;
  delSend?: GainNode;
  all: AudioNode[];
}

interface AuxBuses {
  revIn: GainNode;
  delIn: GainNode;
  delNode: DelayNode;
  all: AudioNode[];
}

function createAuxBuses(ctx: BaseAudioContext, out: AudioNode, bpm: number): AuxBuses | null {
  if (typeof ctx.createConvolver !== "function" || typeof ctx.createDelay !== "function" || typeof ctx.createBiquadFilter !== "function") {
    return null;
  }
  const revIn = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.buffer = buildReverbImpulse(ctx, 2.1, 2.6);
  const revOut = ctx.createGain();
  revOut.gain.value = 0.72;
  revIn.connect(conv);
  conv.connect(revOut);
  revOut.connect(out);

  const delIn = ctx.createGain();
  const beat = 60 / (bpm > 0 ? bpm : 120);
  const delNode = ctx.createDelay(2.0);
  delNode.delayTime.value = Math.min(1.5, Math.max(0.08, beat * 0.75));
  const delTone = ctx.createBiquadFilter();
  delTone.type = "lowpass";
  delTone.frequency.value = 3200;
  const delFb = ctx.createGain();
  delFb.gain.value = 0.42;
  const delOut = ctx.createGain();
  delOut.gain.value = 0.68;

  delIn.connect(delNode);
  delNode.connect(delTone);
  delTone.connect(delFb);
  delFb.connect(delNode);
  delTone.connect(delOut);
  delOut.connect(out);

  return { revIn, delIn, delNode, all: [revIn, conv, revOut, delIn, delNode, delTone, delFb, delOut] };
}

function applyStripParams(nodes: StripNodes, strip: ChannelStrip, level: number, now: number, immediate = false): void {
  const setP = (param: AudioParam | undefined, v: number) => {
    if (!param) return;
    if (immediate || typeof param.setTargetAtTime !== "function") param.value = v;
    else param.setTargetAtTime(v, now, 0.015);
  };
  if (nodes.hpf) {
    nodes.hpf.type = strip.hpf > 22 ? "highpass" : "allpass";
    setP(nodes.hpf.frequency, strip.hpf);
  }
  setP(nodes.low?.gain, strip.low);
  setP(nodes.mid?.frequency, strip.midFreq);
  setP(nodes.mid?.gain, strip.mid);
  setP(nodes.high?.gain, strip.high);
  if (nodes.comp) {
    const activeComp = strip.comp > 0.01;
    setP(nodes.comp.threshold, activeComp ? -6 - strip.comp * 28 : 0);
    setP(nodes.comp.ratio, activeComp ? 1.5 + strip.comp * 8.5 : 1);
    setP(nodes.comp.knee, 12);
    setP(nodes.comp.attack, 0.008);
    setP(nodes.comp.release, 0.12);
    setP(nodes.makeup?.gain, activeComp ? 1 + strip.comp * 0.55 : 1);
  }
  setP(nodes.phase?.gain, strip.phase ? -1 : 1);
  setP(nodes.pan?.pan, strip.pan);
  setP(nodes.revSend?.gain, strip.reverb);
  setP(nodes.delSend?.gain, strip.delay);
  if (!strip.auto?.length) setP(nodes.gain.gain, level);
}

function createStripNodes(ctx: BaseAudioContext, out: AudioNode, aux: AuxBuses | null, part: Part, now: number): StripNodes {
  const s = stripOf(part.strip);
  const fullCap =
    typeof ctx.createBiquadFilter === "function" &&
    typeof ctx.createDynamicsCompressor === "function" &&
    typeof ctx.createStereoPanner === "function";

  if (!fullCap) {
    const gain = ctx.createGain();
    gain.gain.value = part.level;
    gain.connect(out);
    return { input: gain, gain, all: [gain] };
  }

  const hpf = ctx.createBiquadFilter();
  hpf.type = s.hpf > 22 ? "highpass" : "allpass";
  hpf.frequency.value = s.hpf;
  hpf.Q.value = 0.7;

  const low = ctx.createBiquadFilter();
  low.type = "lowshelf";
  low.frequency.value = 120;
  low.gain.value = s.low;

  const mid = ctx.createBiquadFilter();
  mid.type = "peaking";
  mid.frequency.value = s.midFreq;
  mid.Q.value = 1.1;
  mid.gain.value = s.mid;

  const high = ctx.createBiquadFilter();
  high.type = "highshelf";
  high.frequency.value = 8000;
  high.gain.value = s.high;

  const comp = ctx.createDynamicsCompressor();
  const makeup = ctx.createGain();
  const phase = ctx.createGain();
  const pan = ctx.createStereoPanner();
  const gain = ctx.createGain();

  hpf.connect(low);
  low.connect(mid);
  mid.connect(high);
  high.connect(comp);
  comp.connect(makeup);
  makeup.connect(phase);
  phase.connect(pan);
  pan.connect(gain);
  gain.connect(out);

  const all: AudioNode[] = [hpf, low, mid, high, comp, makeup, phase, pan, gain];
  let revSend: GainNode | undefined;
  let delSend: GainNode | undefined;
  if (aux) {
    revSend = ctx.createGain();
    revSend.gain.value = s.reverb;
    gain.connect(revSend);
    revSend.connect(aux.revIn);
    all.push(revSend);

    delSend = ctx.createGain();
    delSend.gain.value = s.delay;
    gain.connect(delSend);
    delSend.connect(aux.delIn);
    all.push(delSend);
  }

  const nodes: StripNodes = { input: hpf, hpf, low, mid, high, comp, makeup, phase, pan, gain, revSend, delSend, all };
  applyStripParams(nodes, s, part.level, now, true);
  return nodes;
}

function scheduleAutomation(gain: GainNode, part: Part, at: number, when: number, until: number): void {
  const auto = part.strip?.auto;
  if (!auto?.length || typeof gain.gain.setValueAtTime !== "function") return;
  const end = Math.min(until, part.start + part.buf.duration);
  if (end <= at) return;
  const startVal = part.level * evalAutomation(auto, at);
  gain.gain.setValueAtTime(startVal, when);
  for (const pt of auto) {
    if (pt.t > at && pt.t < end) {
      gain.gain.linearRampToValueAtTime(part.level * pt.v, when + (pt.t - at));
    }
  }
  gain.gain.linearRampToValueAtTime(part.level * evalAutomation(auto, end), when + (end - at));
}

export class StudioPlayer {
  private parts: Part[] = [];
  private strips = new Map<string, StripNodes>();
  private aux: AuxBuses | null = null;
  private live: { src: AudioBufferSourceNode; end: number; id: string }[] = [];
  private from = 0; // place in the song, in seconds, at the time t0 of the context
  private t0 = 0;
  private next = 0; // context time of the next pass of the cycle
  private cycle: { a: number; b: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private bpm = 120;
  playing = false;

  constructor(private ctx: AudioContext, private out: AudioNode) {}

  private ensureAux(): AuxBuses | null {
    if (!this.aux) this.aux = createAuxBuses(this.ctx, this.out, this.bpm);
    return this.aux;
  }

  private put(at: number, when: number, until: number, only?: string): void {
    const aux = this.ensureAux();
    for (const p of this.parts) {
      if (only && p.id !== only) continue;
      const a = Math.max(at, p.start), b = Math.min(until, p.start + p.buf.duration);
      if (b <= a) continue;
      let nodes = this.strips.get(p.id);
      if (!nodes) {
        nodes = createStripNodes(this.ctx, this.out, aux, p, when);
        this.strips.set(p.id, nodes);
      }
      scheduleAutomation(nodes.gain, p, a, when + (a - at), b);
      const src = this.ctx.createBufferSource();
      src.buffer = p.buf;
      src.connect(nodes.input);
      src.start(when + a - at, a - p.start, b - a);
      this.live.push({ src, end: when + b - at, id: p.id });
    }
  }

  play(parts: Part[], at: number, cycle: { a: number; b: number } | null, bpm = 120): void {
    this.stop();
    void this.ctx.resume();
    this.bpm = bpm > 0 ? bpm : 120;
    this.parts = parts;
    this.cycle = cycle && at < cycle.b ? cycle : null;
    this.from = at;
    this.t0 = this.ctx.currentTime + 0.05;
    this.playing = true;
    this.put(at, this.t0, this.cycle ? this.cycle.b : Infinity);
    if (!this.cycle) return;
    this.next = this.t0 + this.cycle.b - at;
    this.timer = setInterval(() => {
      const c = this.cycle!, now = this.ctx.currentTime;
      this.live = this.live.filter((l) => l.end > now);
      if (this.next - now > 0.6) return;
      this.put(c.a, this.next, c.b);
      this.next += c.b - c.a;
    }, 150);
  }

  level(id: string, v: number): void {
    const p = this.parts.find((x) => x.id === id);
    if (p) p.level = v;
    const nodes = this.strips.get(id);
    if (!nodes) return;
    const mult = p?.strip?.auto?.length ? evalAutomation(p.strip.auto, this.position()) : 1;
    nodes.gain.gain.setTargetAtTime(v * mult, this.ctx.currentTime, 0.015);
  }

  setStrip(id: string, strip: ChannelStrip | undefined): void {
    const p = this.parts.find((x) => x.id === id);
    if (p) p.strip = strip;
    const nodes = this.strips.get(id);
    if (!nodes || !p) return;
    applyStripParams(nodes, stripOf(strip), p.level, this.ctx.currentTime, false);
  }

  swap(id: string, buf: AudioBuffer): void { // another sound for one part: the others go on without a gap
    const p = this.parts.find((x) => x.id === id), c = this.cycle;
    if (!p) return;
    p.buf = buf;
    if (!this.playing) return;
    const now = this.ctx.currentTime, when = Math.max(this.t0, now + 0.02);
    let at = this.position(now) + when - Math.max(this.t0, now);
    if (c && at >= c.b) at -= c.b - c.a;
    for (const { src } of this.live.filter((l) => l.id === id)) { try { src.stop(when); } catch { /* not started */ } }
    this.live = this.live.filter((l) => l.id !== id);
    this.put(at, when, c ? c.b : Infinity, id);
    if (c) for (let t = when + c.b - at; t < this.next - 0.001; t += c.b - c.a) this.put(c.a, t, c.b, id); // the passes already prepared
  }

  position(now = this.ctx.currentTime): number { // the clock moves between two readings: whoever compares gives the one it read
    if (!this.playing) return this.from;
    const t = this.from + Math.max(0, now - this.t0), c = this.cycle;
    return c && t >= c.b ? c.a + ((t - c.b) % (c.b - c.a)) : t;
  }

  stop(): void {
    this.from = this.position();
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const { src } of this.live) { try { src.stop(); } catch { /* not started */ } src.disconnect(); }
    this.strips.forEach((n) => n.all.forEach((node) => { try { node.disconnect(); } catch { /* ignore */ } }));
    this.strips.clear();
    if (this.aux) {
      this.aux.all.forEach((node) => { try { node.disconnect(); } catch { /* ignore */ } });
      this.aux = null;
    }
    this.live = [];
  }
}

// Offline bounce with identical Channel Strip, Aux Reverb/Delay, and Volume Automation rendering.
export async function renderMixOffline(
  parts: Part[],
  from: number,
  to: number,
  rate: number,
  bpm = 120
): Promise<Stereo> {
  const anyStrip = parts.some((p) => p.level > 0 && isStripActive(p.strip));
  const dur = Math.max(0.05, to - from);
  const len = Math.max(1, Math.round(dur * rate));

  if (!anyStrip || typeof OfflineAudioContext === "undefined") {
    const slices = parts
      .filter((p) => p.level > 0)
      .map((p) => {
        const outL = new Float32Array(len);
        const outR = new Float32Array(len);
        const srcL = p.buf.getChannelData(0);
        const srcR = p.buf.numberOfChannels > 1 ? p.buf.getChannelData(1) : srcL;
        const off = Math.round((p.start - from) * rate);
        for (let i = Math.max(0, off); i < Math.min(len, off + srcL.length); i++) {
          outL[i] = srcL[i - off];
          outR[i] = srcR[i - off];
        }
        return { data: [outL, outR] as Stereo, gain: p.level };
      });
    return slices.length ? mixParts(slices) : [new Float32Array(len), new Float32Array(len)];
  }

  const hasTail = parts.some((p) => p.level > 0 && ((p.strip?.reverb ?? 0) > 0.01 || (p.strip?.delay ?? 0) > 0.01));
  const tailSamples = hasTail ? Math.round(1.5 * rate) : 0;
  const ctx = new OfflineAudioContext(2, len + tailSamples, rate);
  const aux = createAuxBuses(ctx, ctx.destination, bpm);

  for (const p of parts) {
    if (p.level <= 0) continue;
    const a = Math.max(from, p.start);
    const b = Math.min(to, p.start + p.buf.duration);
    if (b <= a) continue;
    const nodes = createStripNodes(ctx, ctx.destination, aux, { ...p, strip: p.strip ?? DEFAULT_STRIP }, 0);
    scheduleAutomation(nodes.gain, p, a, a - from, b);
    const src = ctx.createBufferSource();
    src.buffer = p.buf;
    src.connect(nodes.input);
    src.start(a - from, a - p.start, b - a);
  }

  const rendered = await ctx.startRendering();
  const L = rendered.getChannelData(0).slice(0, len);
  const R = (rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : rendered.getChannelData(0)).slice(0, len);
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0.99) {
    const sc = 0.99 / peak;
    for (let i = 0; i < len; i++) {
      L[i] *= sc;
      R[i] *= sc;
    }
  }
  return [L, R];
}

export function selfTest(): void { // a sound changed in the middle: every moment of each part is played once, at the right place, by the new sound as soon as it can
  interface Src { buffer: { duration: number }; when: number; at: number; end: number }
  let all: Src[] = [];
  const ctx = { currentTime: 0, resume: async () => {}, createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }), createBufferSource: () => { const s = { buffer: { duration: 0 }, when: 0, at: 0, end: 0, connect() {}, start(when: number, at: number, len: number) { Object.assign(s, { when, at, end: when + len }); }, stop(t: number) { s.end = Math.min(s.end, t); } }; all.push(s); return s; } };
  const buf = (duration: number) => ({ duration }) as AudioBuffer;
  for (const [from, now, cycle] of [[2, 3.2, null], [9, 1.3, { a: 10, b: 14 }], [11, 3.04, { a: 10, b: 14 }]] as const) { // the last one: changed 10 ms before the cycle comes back
    ctx.currentTime = 0; all = [];
    const p = new StudioPlayer(ctx as unknown as AudioContext, {} as AudioNode);
    p.play([{ id: "a", buf: buf(60), start: 0, level: 1 }, { id: "b", buf: buf(40), start: 1, level: 1 }], from, cycle);
    if (p["timer"]) clearInterval(p["timer"]);
    ctx.currentTime = now;
    if (cycle) { p["put"](cycle.a, p["next"], cycle.b); p["next"] += 4; } // the next pass is ready
    p.swap("b", buf(50));
    for (let t = now + 0.001; t < Math.min(now + 6, cycle ? p["next"] : 99); t += 0.007) {
      const place = from + t - 0.05, want = cycle && place >= cycle.b ? cycle.a + ((place - cycle.b) % 4) : place;
      for (const [start, ...sounds] of [[0, 60], [1, t < now + 0.02 ? 40 : 50]]) { const on = all.filter((s) => t >= s.when && t < s.end && (start ? s.buffer.duration !== 60 : s.buffer.duration === 60)); if (on.length !== 1 || !sounds.includes(on[0].buffer.duration) || Math.abs(start + on[0].at + t - on[0].when - want) > 1e-6) throw new Error(`studioPlayer at ${t.toFixed(3)}, ${want.toFixed(3)} wanted: ${JSON.stringify(on)}`); }
    }
  }
}
