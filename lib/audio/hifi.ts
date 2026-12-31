// The amplifier of the Hi-Fi view: tone, ten bands, loudness, surround and volume, on the finished mix.
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { Late, moveCone, newCone, peakOf } from "./coneMotion";
import { cleanInserts, FxChain, type FxReading, type Insert } from "../fxPlugs";

export const BANDS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export type Field = "stereo" | "large" | "salle" | "club" | "cinema" | "mono";
export const FIELDS: [Field, string][] = [
  ["stereo", "Stéréo"],
  ["large", "Large"],
  ["salle", "Salle"],
  ["club", "Club"],
  ["cinema", "Cinéma"],
  ["mono", "Mono"],
];

export type Speakers = "A" | "B" | "AB";

// the loudspeakers to choose from, and what each adds to the sound: dB in the low end, dB in the high end
export type BoxId = "noyer" | "studio" | "proche" | "panneau" | "colonne" | "pavillon" | "neon";
export const BOXES: readonly [BoxId, string, string, number, number][] = [
  ["noyer", "Noyer", "Trois voies, équilibrée", 0, 0],
  ["studio", "Studio bleu", "Moniteur à pavillon, ample et précis", 1.5, 1],
  ["proche", "Cône blanc", "Petit moniteur sec, peu de graves", -3.5, 1.5],
  ["panneau", "Panneau", "Membrane tendue, fine et aérée", -2, 1],
  ["colonne", "Colonne", "Cinq petits cônes, lisse", 0.5, -0.5],
  ["pavillon", "Pavillon", "Grande caisse, chaude et généreuse", 3, -1.5],
  ["neon", "Néon", "Mini-chaîne, graves gonflés et aigus brillants", 4, 2.5],
];
export const RACK_IDS = ["tube", "tape", "sub", "multi", "excite", "room", "techo", "chorus", "vinyl"] as const;

export interface HifiState {
  power: boolean;
  volume: number;
  bass: number;
  treble: number;
  balance: number;
  bands: number[];
  eqOn: boolean;
  loudness: boolean;
  direct: boolean;
  muting: boolean;
  subsonic: boolean;
  field: Field;
  amount: number;
  speakers: Speakers;
  box: BoxId;
  racks: Insert[]; // the effect racks, in the order the sound goes through them, one of each at most
}

export const HIFI0: HifiState = {
  power: true,
  volume: 0.85,
  bass: 0,
  treble: 0,
  balance: 0,
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  eqOn: true,
  loudness: false,
  direct: false,
  muting: false,
  subsonic: true,
  field: "stereo",
  amount: 0.5,
  speakers: "A",
  box: "noyer",
  racks: [],
};

export const CURVES: Record<string, number[]> = {
  Plat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Rock: [4, 3, 1, 0, -1, 0, 1, 3, 4, 4],
  Disco: [5, 4, 2, 0, -1, -1, 0, 2, 3, 4],
  Jazz: [3, 2, 0, 0, 1, 2, 3, 4, 4, 3],
  Classique: [2, 1, 0, 0, 0, 0, 1, 2, 3, 4],
  Voix: [0, 0, 1, 2, 3, 2, 1, 0, 0, 0],
  Basses: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  Nuit: [0, 0, 0, 0, 0, 0, 0, 0, -2, -4],
};

export function volumeDb(v: number): number {
  if (v <= 0.001) return -Infinity;
  return -60 * (1 - v) ** 1.6;
}

export function clean(o: Partial<HifiState> | undefined): HifiState {
  const s = o ?? {};
  const power = typeof s.power === "boolean" ? s.power : HIFI0.power;
  const volume = typeof s.volume === "number" && isFinite(s.volume) ? Math.min(1, Math.max(0, s.volume)) : HIFI0.volume;
  const bass = typeof s.bass === "number" && isFinite(s.bass) ? Math.min(10, Math.max(-10, s.bass)) : HIFI0.bass;
  const treble = typeof s.treble === "number" && isFinite(s.treble) ? Math.min(10, Math.max(-10, s.treble)) : HIFI0.treble;
  const balance = typeof s.balance === "number" && isFinite(s.balance) ? Math.min(1, Math.max(-1, s.balance)) : HIFI0.balance;
  
  let bands = HIFI0.bands.slice();
  if (Array.isArray(s.bands) && s.bands.length === 10) {
    bands = s.bands.map((b) => (typeof b === "number" && isFinite(b) ? Math.min(12, Math.max(-12, b)) : 0));
  }

  const eqOn = typeof s.eqOn === "boolean" ? s.eqOn : HIFI0.eqOn;
  const loudness = typeof s.loudness === "boolean" ? s.loudness : HIFI0.loudness;
  const direct = typeof s.direct === "boolean" ? s.direct : HIFI0.direct;
  const muting = typeof s.muting === "boolean" ? s.muting : HIFI0.muting;
  const subsonic = typeof s.subsonic === "boolean" ? s.subsonic : HIFI0.subsonic;
  
  const validFields: Field[] = ["stereo", "large", "salle", "club", "cinema", "mono"];
  const field = validFields.includes(s.field as Field) ? (s.field as Field) : HIFI0.field;
  const amount = typeof s.amount === "number" && isFinite(s.amount) ? Math.min(1, Math.max(0, s.amount)) : HIFI0.amount;
  
  const validSpeakers: Speakers[] = ["A", "B", "AB"];
  const speakers = validSpeakers.includes(s.speakers as Speakers) ? (s.speakers as Speakers) : HIFI0.speakers;

  const box = BOXES.some(([id]) => id === s.box) ? s.box! : HIFI0.box;
  const racks = cleanInserts(s.racks).filter((x, i, l) => (RACK_IDS as readonly string[]).includes(x.id) && l.findIndex((y) => y.id === x.id) === i);
  return { power, volume, bass, treble, balance, bands, eqOn, loudness, direct, muting, subsonic, field, amount, speakers, box, racks };
}

export function loudnessDb(v: number): { low: number; high: number } {
  if (v >= 1) return { low: 0, high: 0 };
  if (v <= 0.3) return { low: 9, high: 4 };
  const t = (1 - v) / 0.7;
  return { low: 9 * t, high: 4 * t };
}

export function impulse(rate: number, seconds: number, taps: readonly number[], seed?: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const len = Math.floor(rate * seconds);
  const l = new Float32Array(len);
  const r = new Float32Array(len);
  
  let s = seed ?? 12345;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };

  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const decay = Math.exp(-t * 4);
    const hfDecay = Math.exp(-t * 10);
    const noiseL = (rand() * 2 - 1) * decay;
    const noiseR = (rand() * 2 - 1) * decay;
    l[i] = noiseL * (0.5 + 0.5 * hfDecay);
    r[i] = noiseR * (0.5 + 0.5 * hfDecay);
  }

  for (const tap of taps) {
    const idx = Math.floor(tap * 1000 * rate / 1000);
    if (idx < len) {
      l[idx] += 0.8;
      r[idx] += 0.8;
    }
  }

  return [l, r];
}

export function selfTest(): void {
  if (volumeDb(1) !== 0 || volumeDb(0) !== -Infinity) throw new Error("volumeDb ends");
  if (volumeDb(0.5) >= volumeDb(0.6)) throw new Error("volumeDb not monotonic");
  
  const c1 = clean({ volume: 7, bands: [99], field: "x" as Field });
  if (c1.volume !== 1) throw new Error("clean volume clamp");
  if (c1.bands.length !== 10) throw new Error("clean bands length");
  if (c1.field !== "stereo") throw new Error("clean field default");
  
  const c2 = clean(c1);
  if (c1.bands === c2.bands) throw new Error("clean bands identity");
  
  const ld = loudnessDb(1);
  if (ld.low !== 0 || ld.high !== 0) throw new Error("loudnessDb(1)");
  
  for (const key of Object.keys(CURVES)) {
    const curve = CURVES[key];
    if (curve.length !== 10) throw new Error(`CURVES ${key} length`);
    for (const v of curve) {
      if (Math.abs(v) > 12) throw new Error(`CURVES ${key} range`);
    }
  }
  
  const [l, r] = impulse(44100, 1, [0.019, 0.031, 0.043]);
  if (l.length !== Math.floor(44100 * 1)) throw new Error("impulse length");
  if (l[0] === r[0] && l[1] === r[1]) throw new Error("impulse L/R identical");
  
  const q = Math.floor(l.length / 4);
  let e1 = 0, e4 = 0;
  for (let i = 0; i < q; i++) e1 += l[i] * l[i];
  for (let i = 3 * q; i < l.length; i++) e4 += l[i] * l[i];
  if (e1 < 5 * e4) throw new Error("impulse decay");
}

interface Nodes {
  all: AudioNode[];
  sub: BiquadFilterNode; eq: BiquadFilterNode[]; bass: BiquadFilterNode; treble: BiquadFilterNode; loudLow: BiquadFilterNode; loudHigh: BiquadFilterNode; spkLow: BiquadFilterNode; spkHigh: BiquadFilterNode;
  width: GainNode; rear: GainNode; voice: GainNode; send: GainNode; sum: GainNode;
  conv: ConvolverNode | null; room: Field | null;
  gL: GainNode; gR: GainNode; vol: GainNode;
  tapL: AnalyserNode; tapR: AnalyserNode; spec: AnalyserNode; moves: AnalyserNode[]; bufC: Float32Array<ArrayBuffer>;
  bufL: Float32Array<ArrayBuffer>; bufR: Float32Array<ArrayBuffer>; bufS: Float32Array<ArrayBuffer>;
}
export class Hifi {
  state: HifiState = clean(undefined);
  private readonly ctx: AudioContext;
  private readonly ins: { input: GainNode; output: GainNode };
  private readonly subs = new Set<() => void>();
  private on = false;
  private nodes: Nodes | null = null;
  private fx: FxChain | null = null;
  private heard = { at: -1, l: -90, r: -90 };
  private seen = { at: -1, bands: BANDS.map(() => 0) };
  private cone = { at: 0, all: Array.from({ length: 6 }, newCone), late: new Late() };
  constructor(engine: DJEngine) { this.ctx = engine.ctx; this.ins = engine.hifiInsert; }
  getState = (): HifiState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  // is the stereo in use? Without it the sound goes straight through, and no node is alive
  present(v: boolean): void { this.on = v; this.sync(); }
  set(patch: Partial<HifiState>): void { this.state = clean({ ...this.state, ...patch }); this.sync(); this.subs.forEach((l) => l()); }
  snapshot(): Record<string, unknown> { return { ...this.state }; }
  restore(o: Record<string, unknown> | undefined): void { if (o) this.set(o as Partial<HifiState>); }
  // RMS of both sides after the amplifier, in dBFS: read once per moment too
  levels(): { l: number; r: number } {
    const n = this.nodes;
    if (!n) return { l: -90, r: -90 };
    if (this.heard.at === this.ctx.currentTime) return this.heard;
    const rms = (a: AnalyserNode, buf: Float32Array<ArrayBuffer>) => { a.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.max(-90, 10 * Math.log10(s / buf.length + 1e-9)); };
    this.heard = { at: this.ctx.currentTime, l: rms(n.tapL, n.bufL), r: rms(n.tapR, n.bufR) };
    return this.heard;
  }
  // how far out each cone stands, 0 to 1, moved by the sound itself: low, middle and high of the left side, then of the right one.
  // Told when the ear gets it, not when the computer makes it: a wireless speaker can be a quarter of a second late.
  cones(): number[] {
    const n = this.nodes, c = this.cone, at = this.ctx.currentTime;
    if (n && at > c.at) {
      const dt = at - c.at;
      c.at = at;
      c.late.push(at, n.moves.map((a, i) => { a.getFloatTimeDomainData(n.bufC); return moveCone(c.all[i], peakOf(n.bufC, n.bufC.length - Math.ceil(dt * this.ctx.sampleRate)), dt); }));
    }
    return (n && c.late.read(at - Math.min(0.5, this.ctx.outputLatency || 0))) || [0, 0, 0, 0, 0, 0];
  }
  readings(): FxReading[] { return this.fx?.reading ?? []; }
  // the peak around each of the ten bands, 0 to 1. The display and both loudspeakers ask for it: read once per moment
  spectrum(): number[] {
    const n = this.nodes;
    if (!n) return BANDS.map(() => 0);
    if (this.seen.at === this.ctx.currentTime) return this.seen.bands;
    n.spec.getFloatFrequencyData(n.bufS);
    const hz = this.ctx.sampleRate / n.spec.fftSize;
    this.seen = { at: this.ctx.currentTime, bands: BANDS.map((f) => { let p = -200; for (let i = Math.max(1, Math.floor((f * 0.71) / hz)); i <= Math.min(n.bufS.length - 1, Math.ceil((f * 1.41) / hz)); i++) p = Math.max(p, n.bufS[i]); return Math.max(0, Math.min(1, (p + 80) / 65)); }) };
    return this.seen.bands;
  }
  private volLin(): number {
    const db = volumeDb(this.state.volume);
    return (db === -Infinity ? 0 : 10 ** (db / 20)) * (this.state.muting ? 0.1 : 1);
  }
  private sync(): void {
    const want = this.on && this.state.power;
    if (want && !this.nodes) this.engage();
    if (!want && this.nodes) this.disengage();
    if (this.nodes) this.apply();
  }
  private disengage(): void {
    const n = this.nodes;
    if (!n) return;
    this.nodes = null;
    this.fx?.close(); this.fx = null;
    this.ins.input.disconnect();
    this.ins.input.connect(this.ins.output);
    n.all.forEach((x) => { x.disconnect(); });
  }
  // the room is made when it is asked for: one at a time
  private room(field: Field): void {
    const n = this.nodes, kind = field === "salle" || field === "club" ? field : null;
    if (!n || n.room === kind) return;
    const old = n.conv;
    if (old) setTimeout(() => { n.send.disconnect(old); old.disconnect(); }, 120); // its send has closed by then
    n.room = kind; n.conv = null;
    if (!kind) return;
    const c = this.ctx, conv = c.createConvolver(), [l, r] = kind === "salle" ? impulse(c.sampleRate, 2.4, [0.019, 0.031, 0.043], 7) : impulse(c.sampleRate, 0.8, [0.007, 0.013, 0.021], 11);
    const b = c.createBuffer(2, l.length, c.sampleRate);
    b.copyToChannel(l, 0); b.copyToChannel(r, 1);
    conv.buffer = b; n.send.connect(conv); conv.connect(n.sum);
    n.conv = conv; n.all.push(conv);
  }
  private apply(): void {
    const n = this.nodes;
    if (!n) return;
    const s = this.state;
    const c = this.ctx;
    const to = (p: AudioParam, v: number): void => { p.setTargetAtTime(v, c.currentTime, 0.02); };
    const flat = s.direct;
    for (let i = 0; i < n.eq.length; i++) to(n.eq[i].gain, flat || !s.eqOn ? 0 : s.bands[i] ?? 0);
    const k = s.speakers === "A" ? 0 : s.speakers === "B" ? 1 : 0.5, loud = flat || !s.loudness ? { low: 0, high: 0 } : loudnessDb(s.volume);
    to(n.sub.frequency, s.subsonic ? 20 : 1);
    to(n.bass.gain, flat ? 0 : s.bass); to(n.treble.gain, flat ? 0 : s.treble);
    to(n.loudLow.gain, loud.low); to(n.loudHigh.gain, loud.high);
    const [, , , low, high] = BOXES.find(([id]) => id === s.box)!;
    to(n.spkLow.gain, low + 3.5 * k); to(n.spkHigh.gain, high - 2 * k);
    // the racks sit first, before the amplifier; without any, no processor is made
    if (!this.fx && s.racks.length) {
      const fx = (this.fx = new FxChain(c));
      fx.watch(true);
      this.ins.input.connect(fx.input); fx.output.connect(n.sub); this.ins.input.disconnect(n.sub);
    }
    this.fx?.set(s.racks);
    to(n.width.gain, s.field === "mono" ? 0 : s.field === "large" ? 1 + 1.3 * s.amount : 1);
    to(n.rear.gain, s.field === "cinema" ? 1.1 * s.amount : 0);
    to(n.voice.gain, s.field === "cinema" ? 0.25 * s.amount : 0);
    this.room(s.field);
    to(n.send.gain, s.field === "salle" ? 0.55 * s.amount : s.field === "club" ? 0.6 * s.amount : 0);
    to(n.gL.gain, s.balance > 0 ? 1 - s.balance : 1);
    to(n.gR.gain, s.balance < 0 ? 1 + s.balance : 1);
    to(n.vol.gain, this.volLin());
  }
  private engage(): void {
    const c = this.ctx;
    const ins = this.ins;
    const all: AudioNode[] = [];
    const mk = <T extends AudioNode>(n: T): T => { all.push(n); return n; };
    const gain = (v: number): GainNode => { const n = mk(c.createGain()); n.gain.value = v; return n; };
    const bq = (t: BiquadFilterType, f: number, q = 0.707, g = 0): BiquadFilterNode => {
      const n = mk(c.createBiquadFilter()); n.type = t; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n;
    };
    const mono = <T extends AudioNode>(n: T): T => { n.channelCount = 1; n.channelCountMode = "explicit"; return n; };
    // the Q of a high or low pass is in dB here: -3.01 is the flat one
    const sub = bq("highpass", 1, -3.01), eq = BANDS.map((f, i) => bq(i === 0 ? "lowshelf" : i === 9 ? "highshelf" : "peaking", i === 0 ? 45 : i === 9 ? 11300 : f, 1.41));
    const bass = bq("lowshelf", 100), treble = bq("highshelf", 10000), loudLow = bq("lowshelf", 90), loudHigh = bq("highshelf", 9000), spkLow = bq("lowshelf", 80), spkHigh = bq("highshelf", 7000);
    const tone = gain(1); tone.channelCount = 2; tone.channelCountMode = "explicit";
    [sub, ...eq, bass, treble, loudLow, loudHigh, spkLow, spkHigh, tone].reduce((a: AudioNode, b) => { a.connect(b); return b; });
    const split = mk(c.createChannelSplitter(2));
    const mid = mono(gain(0.5)); const side = mono(gain(1));
    const sideL = mono(gain(0.5)); const sideR = mono(gain(-0.5));
    const width = mono(gain(1)); const anti = mono(gain(-1));
    const merge = mk(c.createChannelMerger(2));
    tone.connect(split); split.connect(mid, 0); split.connect(mid, 1);
    split.connect(sideL, 0); sideL.connect(side); split.connect(sideR, 1); sideR.connect(side);
    side.connect(width); width.connect(anti);
    mid.connect(merge, 0, 0); mid.connect(merge, 0, 1);
    width.connect(merge, 0, 0); anti.connect(merge, 0, 1);
    const hp = bq("highpass", 100, -3.01); const lp = bq("lowpass", 7000, -3.01);
    const dly = mk(c.createDelay(0.1)); dly.delayTime.value = 0.022;
    const rear = gain(0); const rearAnti = gain(-1);
    side.connect(hp); hp.connect(lp); lp.connect(dly); dly.connect(rear);
    rear.connect(merge, 0, 0); rear.connect(rearAnti); rearAnti.connect(merge, 0, 1);
    const bone = bq("peaking", 2500, 0.9, 6); const voice = gain(0);
    mid.connect(bone); bone.connect(voice);
    voice.connect(merge, 0, 0); voice.connect(merge, 0, 1);
    const field = gain(1); const sum = gain(1); const send = gain(0);
    merge.connect(field); field.connect(sum); field.connect(send);
    const split2 = mk(c.createChannelSplitter(2)); const gL = gain(1); const gR = gain(1);
    const merge2 = mk(c.createChannelMerger(2));
    sum.connect(split2); split2.connect(gL, 0); split2.connect(gR, 1);
    gL.connect(merge2, 0, 0); gR.connect(merge2, 0, 1);
    const vol = gain(this.volLin());
    const limiter = mk(c.createDynamicsCompressor());
    limiter.threshold.value = -1.5; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
    const makeup = gain(10 ** (-0.855 / 20)); const split3 = mk(c.createChannelSplitter(2));
    const tapL = mk(c.createAnalyser()); tapL.fftSize = 1024;
    const tapR = mk(c.createAnalyser()); tapR.fftSize = 1024;
    const spec = mk(c.createAnalyser()); spec.fftSize = 4096; spec.smoothingTimeConstant = 0.75;
    merge2.connect(vol); vol.connect(limiter); limiter.connect(makeup);
    makeup.connect(split3); split3.connect(tapL, 0); split3.connect(tapR, 1); makeup.connect(spec);
    const moves = [[bq("lowpass", 110, -3.01)], [bq("highpass", 350, -3.01), bq("lowpass", 2500, -3.01)], [bq("highpass", 4000, -3.01)]].map((f) => { const s = mk(c.createChannelSplitter(2)); [makeup, ...f, s].reduce((a: AudioNode, b) => { a.connect(b); return b; }); return [0, 1].map((k) => { const a = mk(c.createAnalyser()); a.fftSize = 1024; s.connect(a, k); return a; }); });
    this.nodes = {
      all, sub, eq, bass, treble, loudLow, loudHigh, spkLow, spkHigh, width, rear, voice, send, sum, conv: null, room: null, gL, gR, vol, tapL, tapR, spec, moves: [...moves.map((m) => m[0]), ...moves.map((m) => m[1])], bufC: new Float32Array(1024),
      bufL: new Float32Array(1024), bufR: new Float32Array(1024), bufS: new Float32Array(2048),
    };
    try { ins.input.disconnect(ins.output); } catch { /* already apart */ }
    ins.input.connect(sub); makeup.connect(ins.output);
    this.apply();
  }
}

export const hifi = perEngine((e) => new Hifi(e), "djsynth.hifi.v1");
