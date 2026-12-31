// Plays AVA Music Studio tracks together at sample accuracy with real-time Logic Pro Channel Strips (HPF, 3-band EQ, Compressor, Pan, Phase, Aux Bus 1 Space Designer Reverb, Aux Bus 2 Tempo Stereo Delay, and Volume Automation) + identical OfflineAudioContext bounce.
import {
  buildReverbImpulse,
  DEFAULT_STRIP,
  evalAutomation,
  isStripActive,
  stripOf,
  type ChannelStrip,
} from "./studioStrip";
import type { Stereo } from "./studioSong";
import { addSound, LightSound, lightOf, playSound } from "./lightSound";
import { caughtUp } from "./studioScenes";
import { FxChain, loadFx, tailOf, type FxClock, type Insert } from "./fxPlugs";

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
  auto?: GainNode; // the drawn volume, apart from the fader: one never erases the other
  gain: GainNode;
  fx?: FxChain;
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
  setP(nodes.gain.gain, level);
}

// a compressor makes the sound wait 6 ms even at rest: the notes played by hand go round it
const cut = new WeakSet<StripNodes>();
const AHEAD = 6; // seconds of a sound made of pieces that are handed to the context in advance
function shortcut(n: StripNodes, idle: boolean): void {
  if (idle) {
    if (cut.has(n)) return;
    if (n.high && n.comp) n.high.disconnect(n.comp);
    if (n.comp && n.makeup) n.comp.disconnect(n.makeup);
    if (n.high && n.makeup) n.high.connect(n.makeup);
    cut.add(n);
  } else {
    if (!cut.has(n)) return;
    if (n.high && n.makeup) n.high.disconnect(n.makeup);
    if (n.high && n.comp) n.high.connect(n.comp);
    if (n.comp && n.makeup) n.comp.connect(n.makeup);
    cut.delete(n);
  }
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
  const fx = new FxChain(ctx);
  const phase = ctx.createGain();
  const pan = ctx.createStereoPanner();
  const auto = ctx.createGain();
  const gain = ctx.createGain();

  hpf.connect(low);
  low.connect(mid);
  mid.connect(high);
  high.connect(comp);
  comp.connect(makeup);
  makeup.connect(phase);
  phase.connect(fx.input);
  fx.output.connect(pan);
  pan.connect(auto);
  auto.connect(gain);
  gain.connect(out);

  const all: AudioNode[] = [hpf, low, mid, high, comp, makeup, phase, pan, auto, gain];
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

  const nodes: StripNodes = { input: hpf, hpf, low, mid, high, comp, makeup, phase, fx, pan, auto, gain, revSend, delSend, all };
  fx.set(s.inserts);
  applyStripParams(nodes, s, part.level, now, true);
  return nodes;
}

function scheduleAutomation(gain: GainNode | undefined, part: Part, at: number, when: number, until: number): void {
  const auto = part.strip?.auto;
  if (!auto?.length || !gain) return;
  const end = Math.min(until, part.start + part.buf.duration);
  if (end <= at) return;
  gain.gain.setValueAtTime(evalAutomation(auto, at), when);
  for (const pt of auto) {
    if (pt.t > at && pt.t < end) {
      gain.gain.linearRampToValueAtTime(evalAutomation(auto, pt.t), when + (pt.t - at));
    }
  }
  gain.gain.linearRampToValueAtTime(evalAutomation(auto, end), when + (end - at));
}

export class StudioPlayer {
  private parts: Part[] = [];
  private strips = new Map<string, StripNodes>();
  private aux: AuxBuses | null = null;
  private live: { src: AudioBufferSourceNode; end: number; id: string }[] = [];
  private wait: { id: string; sound: LightSound; to: AudioNode; a: number; b: number; when: number; done: number }[] = []; // the sounds made of pieces, still to be handed over: from a to b (seconds in the sound), a heard at when
  private from = 0; // place in the song, in seconds, at the time t0 of the context
  private t0 = 0;
  private next = 0; // context time of the next pass of the cycle
  private cycle: { a: number; b: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private bpm = 120;
  private clocks: FxClock[] = []; // where the beats are, for the effects that follow the tempo
  private keys: { part: Part; nodes: StripNodes; aux: AuxBuses | null } | null = null; // the strip the instrument played by hand goes through
  private seen = ""; // the track whose needles are read
  readonly master: FxChain;
  private grid: (() => { beat: number; phase: number }) | null = null; // where the beats really fall, in seconds; asked only when an effect needs it
  playing = false;
  private jams: { loops: Map<string, { a: number; b: number; next: number }>; coming: { id: string; win: { a: number; b: number } | null; when: number }[]; back: number } | null = null; // the scenes: each part turns in its own place of the song
  private out: AudioNode;

  constructor(private ctx: AudioContext, out: AudioNode) {
    this.master = new FxChain(ctx);
    this.master.output.connect(out);
    this.out = this.master.input;
  }

  private tick(at: number, when: number): void {
    if (this.master.empty && !this.parts.some((p) => p.strip?.inserts?.length)) return;
    const g = this.grid?.() ?? { beat: 60 / this.bpm, phase: 0 }, c = { at: when, beat: (at - g.phase) / g.beat, bpm: 60 / g.beat };
    this.clocks = [...this.clocks.slice(-3), c];
    this.master.clock(c);
    this.strips.forEach((n) => n.fx?.clock(c));
    this.keys?.nodes.fx?.clock(c);
  }

  private late(): void { if (this.playing && !this.clocks.length) { const now = Math.max(this.t0, this.ctx.currentTime); this.tick(this.position(now), now); } } // the first effect comes while it plays
  setGrid(g: () => { beat: number; phase: number }): void { this.grid = g; }
  setMaster(list: Insert[]): void { this.master.set(list); this.late(); }

  // the notes played by hand go through the console strip of their track
  playInto(part: Omit<Part, "buf" | "start"> | null): AudioNode | null {
    if (part && this.keys?.part.id === part.id) return this.keys.nodes.input;
    this.keys?.nodes.fx?.close();
    [...(this.keys?.nodes.all ?? []), ...(this.keys?.aux?.all ?? [])].forEach((n) => n.disconnect());
    this.keys = null;
    if (!part) return null;
    const aux = createAuxBuses(this.ctx, this.out, this.bpm), p = { ...part, start: 0, buf: null as unknown as AudioBuffer };
    this.keys = { part: p, aux, nodes: createStripNodes(this.ctx, this.out, aux, p, this.ctx.currentTime) };
    shortcut(this.keys.nodes, stripOf(p.strip).comp <= 0.01);
    return this.keys.nodes.input;
  }

  // the needles and the curve of the window that is open: "" for the whole mix, null when it closes
  watch(id: string | null): void { this.seen = id ?? "-"; this.master.watch(id === ""); this.strips.forEach((n, k) => n.fx?.watch(k === id)); }
  fxOf(id: string): FxChain | undefined { return id === "" ? this.master : this.strips.get(id)?.fx; }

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
        for (const c of this.clocks) nodes.fx?.clock(c);
        if (p.id === this.seen) nodes.fx?.watch(true);
      }
      scheduleAutomation(nodes.auto, p, a, when + (a - at), b);
      const light = lightOf(p.buf);
      if (light) this.wait.push({ id: p.id, sound: light, to: nodes.input, a: a - p.start, b: b - p.start, when: when + a - at, done: a - p.start });
      else for (const l of playSound(this.ctx, p.buf, nodes.input, when + a - at, a - p.start, b - a)) this.live.push({ ...l, id: p.id });
    }
    this.feed();
  }

  // hundreds of notes and loops are not started all at once: each piece goes a few seconds before it is heard
  private feed(): void {
    const now = this.ctx.currentTime;
    this.live = this.live.filter((l) => l.end > now);
    for (const w of this.wait) {
      const upto = Math.min(w.b, w.a + now + AHEAD - w.when), rate = w.sound.sampleRate;
      if (upto <= w.done) continue;
      const first = (at: number) => Math.max(at / rate, w.a), l = w.sound.pieces.filter((p) => first(p.at) >= w.done && first(p.at) < upto);
      if (l.length) for (const x of playSound(this.ctx, new LightSound(l, w.sound.length, rate) as unknown as AudioBuffer, w.to, w.when, w.a, w.b - w.a)) this.live.push({ ...x, id: w.id });
      w.done = upto;
    }
    this.wait = this.wait.filter((w) => w.done < w.b);
    if (this.wait.length) this.run();
  }

  private run(): void {
    this.timer ??= setInterval(() => {
      const c = this.cycle, now = this.ctx.currentTime;
      this.feed();
      this.spin();
      if (!c || this.next - now > 0.6) return;
      this.tick(c.a, this.next);
      this.put(c.a, this.next, c.b);
      this.next += c.b - c.a;
    }, 150);
  }

  play(parts: Part[], at: number, cycle: { a: number; b: number } | null, bpm = 120, silent = false): void {
    this.stop();
    void this.ctx.resume();
    this.bpm = bpm > 0 ? bpm : 120;
    this.parts = parts;
    this.cycle = cycle && at < cycle.b ? cycle : null;
    this.from = at;
    this.t0 = this.ctx.currentTime + 0.05;
    this.playing = true;
    this.clocks = [];
    this.tick(at, this.t0);
    if (silent) return;
    this.put(at, this.t0, this.cycle ? this.cycle.b : Infinity);
    if (!this.cycle) return;
    this.next = this.t0 + this.cycle.b - at;
    this.run();
  }

  // the scenes: nothing plays until turn() says which part loops what, and when (seconds since the start)
  jam(parts: Part[], bpm = 120): void {
    const back = this.position();
    this.play(parts, 0, null, bpm, true);
    this.jams = { loops: new Map(), coming: [], back };
    this.run();
  }
  get jamming(): boolean { return !!this.jams; }
  jamTime(): number { return this.jams ? Math.max(0, this.ctx.currentTime - this.t0) : 0; }
  turn(id: string, win: { a: number; b: number } | null, at: number): void {
    const j = this.jams, when = Math.max(this.ctx.currentTime + 0.02, this.t0 + at);
    if (!j) return;
    j.coming = [...j.coming.filter((c) => c.id !== id || c.when < when - 0.001), { id, win, when }];
    this.spin();
  }
  private spin(): void {
    const j = this.jams, soon = this.ctx.currentTime + 0.6;
    if (!j) return;
    const fill = (until: number) => { for (const [id, l] of j.loops) { l.next = caughtUp(l.next, l.b - l.a, this.ctx.currentTime); for (; l.next < until; l.next += l.b - l.a) this.put(l.a, l.next, l.b, id); } };
    for (const c of j.coming.filter((x) => x.when < soon).sort((a, b) => a.when - b.when)) {
      fill(c.when); // what loops until then is heard, even for a moment
      for (const l of this.live) if (l.id === c.id) { try { l.src.stop(c.when); } catch { /* not started */ } }
      this.wait = this.wait.map((w) => (w.id === c.id ? { ...w, b: Math.min(w.b, w.a + c.when - w.when) } : w)).filter((w) => w.done < w.b);
      if (c.win && c.win.b - c.win.a > 0.05) j.loops.set(c.id, { ...c.win, next: c.when }); else j.loops.delete(c.id);
    }
    j.coming = j.coming.filter((x) => x.when >= soon);
    fill(soon);
  }

  level(id: string, v: number): void {
    const p = this.parts.find((x) => x.id === id);
    if (p) p.level = v;
    for (const n of [this.strips.get(id), this.keys?.part.id === id ? this.keys.nodes : null]) n?.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
  }

  setStrip(id: string, strip: ChannelStrip | undefined): void {
    const p = this.parts.find((x) => x.id === id);
    const before = JSON.stringify(p?.strip?.auto ?? []);
    if (p) p.strip = strip;
    const nodes = this.strips.get(id), now = this.ctx.currentTime;
    if (this.keys?.part.id === id) { applyStripParams(this.keys.nodes, stripOf(strip), this.keys.part.level, now); shortcut(this.keys.nodes, stripOf(strip).comp <= 0.01); this.keys.nodes.fx?.set(strip?.inserts); }
    if (!nodes || !p) return;
    applyStripParams(nodes, stripOf(strip), p.level, now, false);
    nodes.fx?.set(strip?.inserts);
    this.late();
    if (!nodes.auto || JSON.stringify(strip?.auto ?? []) === before) return;
    nodes.auto.gain.cancelScheduledValues(now); // the volume was drawn again while it plays
    if (!strip?.auto?.length) { nodes.auto.gain.setTargetAtTime(1, now, 0.015); return; }
    for (const [at, when, until] of this.passes(now)) { const a = Math.max(at, p.start); scheduleAutomation(nodes.auto, p, a, when + (a - at), until); }
  }

  swap(id: string, buf: AudioBuffer, start?: number): void { // another sound for one part, or another place: the others go on without a gap
    const p = this.parts.find((x) => x.id === id);
    if (!p) return;
    p.buf = buf;
    p.start = start ?? p.start;
    if (!this.playing || this.jams) return; // in the scenes, the next turn of the loop takes the new sound
    const passes = this.passes(this.ctx.currentTime);
    for (const { src } of this.live.filter((l) => l.id === id)) { try { src.stop(passes[0][1]); } catch { /* not started */ } }
    this.live = this.live.filter((l) => l.id !== id);
    this.wait = this.wait.filter((w) => w.id !== id);
    for (const [at, when, until] of passes) this.put(at, when, until, id);
  }

  private passes(now: number): [number, number, number][] { // what is left to play from now, and the passes of the cycle already prepared: place, moment, end
    const c = this.cycle, when = Math.max(this.t0, now + 0.02), out: [number, number, number][] = [];
    let at = this.position(now) + when - Math.max(this.t0, now);
    if (c && at >= c.b) at -= c.b - c.a;
    out.push([at, when, c ? c.b : Infinity]);
    if (c) for (let t = when + c.b - at; t < this.next - 0.001; t += c.b - c.a) out.push([c.a, t, c.b]);
    return out;
  }

  position(now = this.ctx.currentTime): number { // the clock moves between two readings: whoever compares gives the one it read
    if (!this.playing) return this.from;
    if (this.jams) return this.jams.back;
    const t = this.from + Math.max(0, now - this.t0), c = this.cycle;
    return c && t >= c.b ? c.a + ((t - c.b) % (c.b - c.a)) : t;
  }

  stop(): void {
    this.from = this.position();
    this.playing = false;
    this.jams = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const { src } of this.live) { try { src.stop(); } catch { /* not started */ } src.disconnect(); }
    this.strips.forEach((n) => n.fx?.close());
    this.strips.forEach((n) => n.all.forEach((node) => { try { node.disconnect(); } catch { /* ignore */ } }));
    this.strips.clear();
    if (this.aux) {
      this.aux.all.forEach((node) => { try { node.disconnect(); } catch { /* ignore */ } });
      this.aux = null;
    }
    this.live = [];
    this.wait = [];
  }
}

// Offline bounce with identical Channel Strip, Aux Reverb/Delay, and Volume Automation rendering.
export async function renderMixOffline(
  parts: Part[],
  from: number,
  to: number,
  rate: number,
  bpm = 120,
  o: { phase?: number; master?: Insert[]; tail?: boolean } = {} // tail: what rings after the end is kept, up to the last sound
): Promise<Stereo> {
  const onMaster = !!o.master?.some((x) => x.on), anyStrip = onMaster || parts.some((p) => p.level > 0 && isStripActive(p.strip));
  const dur = Math.max(0.05, to - from);
  const len = Math.max(1, Math.round(dur * rate));

  if (!anyStrip || typeof OfflineAudioContext === "undefined") {
    const out: Stereo = [new Float32Array(len), new Float32Array(len)];
    for (const p of parts) if (p.level > 0) addSound(p.buf, out, Math.round((from - p.start) * rate), p.level);
    let top = 0;
    for (const c of out) for (let i = 0; i < len; i++) { const v = Math.abs(c[i]); if (v > top) top = v; }
    if (top > 0.98) for (const c of out) for (let i = 0; i < len; i++) c[i] *= 0.98 / top;
    return out;
  }

  const rings = Math.max(0, ...parts.filter((p) => p.level > 0).map((p) => Math.max((p.strip?.reverb ?? 0) > 0.01 || (p.strip?.delay ?? 0) > 0.01 ? 2.5 : 0, tailOf(p.strip?.inserts)))) + tailOf(o.master);
  const tailSamples = o.tail ? Math.round(rings * rate) : 0;
  const ctx = new OfflineAudioContext(2, len + tailSamples, rate);
  if (onMaster || parts.some((p) => p.level > 0 && p.strip?.inserts?.length)) await loadFx(ctx);
  const master = new FxChain(ctx), clock = { at: 0, beat: ((from - (o.phase ?? 0)) * bpm) / 60, bpm };
  master.output.connect(ctx.destination);
  master.clock(clock);
  if (onMaster) { master.set(o.master); master.open(); }
  const aux = createAuxBuses(ctx, master.input, bpm);

  for (const p of parts) {
    if (p.level <= 0) continue;
    const a = Math.max(from, p.start);
    const b = Math.min(to, p.start + p.buf.duration);
    if (b <= a) continue;
    const nodes = createStripNodes(ctx, master.input, aux, { ...p, strip: p.strip ?? DEFAULT_STRIP }, 0);
    nodes.fx?.clock(clock);
    if (p.strip?.inserts?.length) nodes.fx?.open();
    scheduleAutomation(nodes.auto, p, a, a - from, b);
    playSound(ctx, p.buf, nodes.input, a - from, a - p.start, b - a);
  }

  const rendered = await ctx.startRendering();
  const all = [0, 1].map((k) => rendered.getChannelData(Math.min(k, rendered.numberOfChannels - 1)));
  let n = len + tailSamples;
  while (n > len && Math.abs(all[0][n - 1]) + Math.abs(all[1][n - 1]) < 2e-4) n--; // to the last sound
  const [L, R] = all.map((c) => c.slice(0, n));
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0.99) {
    const sc = 0.99 / peak;
    for (let i = 0; i < n; i++) {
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
