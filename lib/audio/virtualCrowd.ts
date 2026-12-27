// VIRTUAL CROWD: a synthetic concert audience under a deck. A babbling bed that follows the song's energy,
// hands clapping on beats 2 and 4 in the loud parts, a cheer when a section lifts, and the crowd singing
// along with the vocal stem (taken before its fader, so it still sings when the singer is muted).
import type { Deck } from "./Deck";
import { makeReverbImpulse } from "./Deck";
import { onDj, type DjEvent } from "./djEvents";
import { Fatigue, bedFloor, crowdGain, jitter, nextRise, talkDuck, variedIndex } from "./crowdBrain";
import { SyncVoice, loadLayer } from "./voiceLab";
import type { StemMap } from "@/lib/stemAnalysis";
import { onFreeMemory } from "@/lib/memory";

export type CrowdEvent = { t: number; kind: "clap" | "cheer"; v: number };

export function rng(seed: number): () => number {
  let t = seed;
  return function() {
    t += 0x6D2B79F5;
    let k = t;
    k = Math.imul(k ^ k >>> 15, k | 1);
    k ^= k + Math.imul(k ^ k >>> 7, k | 61);
    return ((k ^ k >>> 14) >>> 0) / 4294967296;
  };
}

const crowdCurvesCache = new WeakMap<StemMap, { energy: number[]; drums: number[]; cheers: number[] }>();

export function crowdCurves(map: StemMap): { energy: number[]; drums: number[]; cheers: number[] } {
  if (crowdCurvesCache.has(map)) {
    return crowdCurvesCache.get(map)!;
  }

  const energy = map.energy.map(e => Math.max(0, Math.min(1, e)));
  const drums = map.drums.slice().sort((a, b) => a - b);
  const percentileIndex = Math.floor(0.9 * (drums.length - 1));
  const percentile = drums[percentileIndex];
  const drumsNormalized = percentile === 0 ? new Array(map.drums.length).fill(0) : map.drums.map(d => Math.max(0, Math.min(1, d / percentile)));

  // a lift: the next 4 s louder than the last 4 s by 0.25; the cheer lands where the jump is the largest
  const cheers: number[] = [];
  const n = energy.length, mean = (a: number, b: number) => energy.slice(a, b).reduce((s, e) => s + e, 0) / (b - a);
  const lift = (i: number) => (i >= 8 && i + 8 <= n ? mean(i, i + 8) - mean(i - 8, i) : 0);
  // a song with a flat energy still gets its biggest lift cheered (when it lifts by 0.1 at least)
  let maxLift = 0;
  for (let i = 8; i + 8 <= n; i++) maxLift = Math.max(maxLift, lift(i));
  const need = Math.max(0.1, Math.min(0.25, 0.9 * maxLift));
  for (let i = 8; i + 8 <= n; i++) {
    if (lift(i) < need) continue;
    while (i + 1 + 8 <= n && lift(i + 1) > lift(i)) i++;
    if (!cheers.length || i * map.hop - cheers[cheers.length - 1] >= 16) cheers.push(i * map.hop);
    while (i + 8 <= n && lift(i) >= need) i++;
  }
  // the ovation: when the last loud moment of the song ends
  let last = n - 1;
  while (last > 0 && energy[last] < 0.5) last--;
  if (last > 16 && last < n - 1) cheers.push((last + 1) * map.hop);

  for (let i = 1; i < map.sections.length; i++) {
    if (map.sections[i].kind === "peak" && map.sections[i - 1].kind !== "peak") {
      const sectionStart = map.sections[i].start;
      const isWithinRange = cheers.some(cheer => Math.abs(cheer - sectionStart) <= 8);
      if (!isWithinRange) {
        cheers.push(sectionStart);
      }
    }
  }

  cheers.sort((a, b) => a - b);

  const result = { energy, drums: drumsNormalized, cheers };
  crowdCurvesCache.set(map, result);
  return result;
}

export function crowdEvents(map: StemMap | null, bpm: number, offset: number, from: number, to: number): CrowdEvent[] {
  if (!map || bpm <= 0 || map.energy.length === 0) {
    return [];
  }

  const c = crowdCurves(map);
  const events: CrowdEvent[] = [];

  const beat = 60 / bpm;
  let k = Math.max(1, Math.ceil((from - offset) / beat));
  if (k % 2 === 0) k++;
  for (; ; k += 2) {
    const b = offset + k * beat;
    if (b >= to) break;
    if (b >= from) {
      const energy = c.energy[Math.min(Math.floor(b / map.hop), c.energy.length - 1)];
      const drums = c.drums[Math.min(Math.floor(b / map.hop), c.drums.length - 1)];
      if (energy >= 0.6 && drums >= 0.5) {
        const v = Math.max(0, Math.min(1, 0.4 + 0.6 * energy));
        events.push({ t: b, kind: "clap", v });
      }
    }
  }

  for (const t of c.cheers) {
    if (t >= from && t < to) {
      const energy = c.energy[Math.min(Math.floor(t / map.hop), c.energy.length - 1)];
      const v = Math.max(0, Math.min(1, 0.6 + 0.4 * energy));
      events.push({ t, kind: "cheer", v });
    }
  }

  events.sort((a, b) => a.t - b.t);
  return events;
}

export function selfTest(): void {
  const map = {
    hop: 0.5,
    duration: 20,
    energy: [...Array(16).fill(0.2), ...Array(24).fill(0.9)],
    drums: [...Array(16).fill(0.01), ...Array(24).fill(0.08)],
    sections: [{ start: 0, end: 20, kind: "normal", level: 0.7 }]
  } as unknown as StemMap;

  const events = crowdEvents(map, 120, 0, 0, 20);
  const claps = events.filter((e) => e.kind === "clap"), cheers = events.filter((e) => e.kind === "cheer");
  if (claps.length !== 12 || claps[0].t !== 8.5 || claps.some((e, i) => e.t !== 8.5 + i)) throw new Error("claps on beats 2 and 4 from the loud part");
  if (cheers.length !== 1 || cheers[0].t < 6 || cheers[0].t > 8) throw new Error("one cheer at the lift");
  const flat = { ...map, energy: [...Array(40).fill(0.7), 0.85, 0.85, ...Array(18).fill(0.85), ...Array(10).fill(0.1)] } as unknown as StemMap;
  const fc = crowdCurves(flat).cheers;
  if (fc.length !== 2 || fc[0] < 18 || fc[0] > 22 || fc[1] !== 30) throw new Error("a flat song cheers its biggest lift and its end");
  if (crowdEvents(map, 120, 0, 9, 10).filter((e) => e.kind === "clap").map((e) => e.t).join() !== "9.5") throw new Error("a window finds its own clap");

  if (crowdEvents(null, 120, 0, 0, 8).length !== 0) {
    throw new Error("crowdEvents test 3 failed");
  }

  const c1 = crowdCurves(map);
  const c2 = crowdCurves(map);
  if (c1 !== c2) {
    throw new Error("crowdCurves cache test failed");
  }
}

export function bedLevel(map: StemMap | null, t: number): number {
  if (!map || map.energy.length === 0) return 0.35;
  const index = Math.min(map.energy.length - 1, Math.max(0, Math.floor(t / map.hop)));
  const e = map.energy[index];
  return bedFloor(e);
}

export function clapSamples(sr: number, seed: number): [Float32Array, Float32Array] {
  const len = Math.floor(0.35 * sr);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  const rand = rng(seed);
  const numHands = 60;

  for (let i = 0; i < numHands; i++) {
    const startOffset = Math.max(0.03 + gaussian(rand) * 0.012, 0) * sr;
    const startSample = Math.floor(startOffset);
    const gain = 0.4 + rand() * 0.6;
    const pan = rand();
    const leftGain = Math.cos(pan * Math.PI / 2) * gain;
    const rightGain = Math.sin(pan * Math.PI / 2) * gain;

    let y = 0;
    let xPrev = 0;

    for (let j = startSample; j < len; j++) {
      const t = (j - startSample) / sr;
      if (t > 0.012) break;

      const x = (rand() * 2 - 1) * Math.exp(-t / 0.004);
      y = 0.9 * (y + x - xPrev);
      xPrev = x;

      left[j] += y * leftGain;
      right[j] += y * rightGain;
    }
  }

  normalize(left, right, 0.9);
  return [left, right];
}

// ---- synthesis helpers (written after two failed MaRuche rounds)
class Biquad {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  private b0 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  bandpass(f: number, q: number, sr: number): void {
    const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
    this.b0 = alpha / a0; this.b2 = -alpha / a0; this.a1 = (-2 * Math.cos(w)) / a0; this.a2 = (1 - alpha) / a0;
  }
  run(x: number): number {
    const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

function gaussian(r: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

function normalize(l: Float32Array, r: Float32Array, peak: number): void {
  let max = 0;
  for (let i = 0; i < l.length; i++) max = Math.max(max, Math.abs(l[i]), Math.abs(r[i]));
  if (max < 1e-9) return;
  const s = peak / max;
  for (let i = 0; i < l.length; i++) { l[i] *= s; r[i] *= s; }
}

// 40 people talking: noise through two drifting formants per voice, syllables with pauses, seamless loop
export function babbleSamples(sr: number, sec: number, seed: number): [Float32Array, Float32Array] {
  const n = Math.floor(sec * sr), fade = Math.floor(0.5 * sr), total = n + fade;
  const L = new Float32Array(total), R = new Float32Array(total), rand = rng(seed);
  const smooth = 1 - Math.exp(-1 / (0.02 * sr));
  for (let v = 0; v < 40; v++) {
    const p = rand(), gl = Math.cos((p * Math.PI) / 2), gr = Math.sin((p * Math.PI) / 2);
    const b1 = new Biquad(), b2 = new Biquad();
    let f1 = 300 + 600 * rand(), f2 = 1000 + 1600 * rand(), t1 = f1, t2 = f2, g = 0, tg = 0, next = 0;
    for (let j = 0; j < total; j++) {
      if (j >= next) {
        next = j + Math.floor((0.15 + 0.2 * rand()) * sr);
        t1 = 300 + 600 * rand(); t2 = 1000 + 1600 * rand();
        tg = rand() < 0.25 ? 0 : 0.2 + 0.8 * rand();
      }
      if (j % 64 === 0) {
        f1 += (t1 - f1) * 0.08; f2 += (t2 - f2) * 0.08;
        b1.bandpass(f1, 6, sr); b2.bandpass(f2, 6, sr);
      }
      g += (tg - g) * smooth;
      const x = rand() * 2 - 1, y = (b1.run(x) + b2.run(x)) * g;
      L[j] += y * gl; R[j] += y * gr;
    }
  }
  const a = Math.exp((-2 * Math.PI * 3000) / sr);
  let yl = 0, yr = 0;
  for (let j = 0; j < total; j++) { yl = (1 - a) * L[j] + a * yl; yr = (1 - a) * R[j] + a * yr; L[j] = yl; R[j] = yr; }
  // the tail past n fades out over the head, so sample n-1 runs into sample 0 without a click
  for (let j = 0; j < fade; j++) { const w = j / fade; L[j] = L[j] * w + L[n + j] * (1 - w); R[j] = R[j] * w + R[n + j] * (1 - w); }
  const l = L.slice(0, n), r = R.slice(0, n);
  normalize(l, r, 0.9);
  return [l, r];
}

// a cheer: the babble louder plus "woo" voices gliding up then down, and some breath
export function cheerSamples(sr: number, sec: number, seed: number): [Float32Array, Float32Array] {
  const [l, r] = babbleSamples(sr, sec, seed), n = l.length, rand = rng(seed + 1);
  for (let j = 0; j < n; j++) { l[j] *= 0.6; r[j] *= 0.6; }
  for (let v = 0; v < 25; v++) {
    const f0 = 220 + 300 * rand(), vr = 5 + 2 * rand(), start = Math.floor(0.4 * rand() * sr);
    const life = Math.min((1.2 + (sec - 1.2) * rand()) * sr, n - start);
    const p = rand(), gl = Math.cos((p * Math.PI) / 2) * 0.5, gr = Math.sin((p * Math.PI) / 2) * 0.5;
    const formant = new Biquad(), body = new Biquad();
    body.bandpass(900, 2, sr);
    let phase = 0;
    for (let k = 0; k < life; k++) {
      const q = k / life, t = k / sr;
      const f = f0 * (q < 0.4 ? 1 + 0.3 * (q / 0.4) : 1.3 - 0.5 * ((q - 0.4) / 0.6)) * (1 + 0.015 * Math.sin(2 * Math.PI * vr * t));
      if (k % 64 === 0) formant.bandpass(2.2 * f, 3, sr);
      phase += f / sr; if (phase >= 1) phase -= 1;
      const saw = 2 * phase - 1, env = Math.min(1, t / 0.15) * (q > 0.6 ? (1 - q) / 0.4 : 1);
      const y = (formant.run(saw) + body.run(saw)) * env;
      l[start + k] += y * gl; r[start + k] += y * gr;
    }
  }
  const breath = new Biquad();
  breath.bandpass(2500, 1, sr);
  for (let j = 0; j < n; j++) {
    const t = j / sr, y = breath.run(rand() * 2 - 1) * 0.15;
    const swell = Math.min(1, t / 0.4) * (t > sec / 2 ? (sec - t) / (sec / 2) : 1);
    l[j] = (l[j] + y) * swell; r[j] = (r[j] + y) * swell;
  }
  normalize(l, r, 0.9);
  return [l, r];
}

export function synthTest(): void {
  const sr = 8000, [l, r] = babbleSamples(sr, 1, 3);
  if (l.length !== sr || r.length !== sr) throw new Error("babble length");
  let diff = 0, peak = 0;
  for (let i = 0; i < l.length; i++) { diff += Math.abs(l[i] - r[i]); peak = Math.max(peak, Math.abs(l[i])); }
  if (!(diff > 1)) throw new Error("babble keeps stereo");
  if (!(peak <= 0.9 + 1e-6 && peak > 0.3)) throw new Error("babble normalised");
  // the loop point is no louder a step than the signal's usual step
  let step = 0;
  for (let i = 1; i < l.length; i++) step += Math.abs(l[i] - l[i - 1]);
  if (Math.abs(l[0] - l[l.length - 1]) > 8 * (step / l.length)) throw new Error("babble loop clicks");
  const [cl] = clapSamples(sr, 11);
  let first = -1;
  for (let i = 0; i < cl.length; i++) if (Math.abs(cl[i]) > 0.05) { first = i; break; }
  if (first < 0 || first / sr > 0.03) throw new Error("clap starts early");
  const [ch] = cheerSamples(sr, 2, 21);
  if (ch.length !== 2 * sr || !ch.every(Number.isFinite)) throw new Error("cheer");
}

// ---- the player, one per deck
export type CrowdOpts = { venue: VenueId; claps: boolean; cheers: boolean; sing: boolean; distance: number };
export const CROWD_DEFAULTS: CrowdOpts = { venue: "salle", claps: true, cheers: true, sing: true, distance: 0.5 };

// DISTANCE: where you stand relative to the venue. 0.5 is the venue as it is; towards 1 the crowd is further (darker, more room, less direct sound,
// every shout arrives a little late as sound does), towards 0 it is right on you.
export function crowdDistance(v: { lowpass: number; wet: number }, distance: number): { lowpass: number; wet: number; dry: number; pre: number } {
  const d = Number.isFinite(distance) ? Math.max(0, Math.min(1, distance)) : 0.5;
  const x = (d - 0.5) * 2; // -1 (on top of the crowd) .. +1 (far away)
  const wet = Math.max(0.03, Math.min(0.92, v.wet * (1 + 0.9 * x)));
  return {
    lowpass: Math.max(1200, Math.min(16000, v.lowpass * Math.pow(2, -1.4 * x))),
    wet,
    dry: Math.max(0.15, 1 - 0.5 * wet - 0.25 * Math.max(0, x)),
    pre: 0.15 * Math.max(0, x), // seconds: the longest a shout can arrive late
  };
}

export class VirtualCrowd {
  level = 0;
  opts: CrowdOpts = { ...CROWD_DEFAULTS };
  private ctx: AudioContext;
  private out: GainNode;
  private venueIn: GainNode;
  private lowpass: BiquadFilterNode;
  private room: ConvolverNode;
  private dry: GainNode;
  private wet: GainNode;
  private bedGain: GainNode;
  private singIn: GainNode;
  private singGain: GainNode;
  private beds: AudioBufferSourceNode[] = [];
  private kit: CrowdKit | null = null;
  private hypeKit: HypeKit | null = null; // real one-shots: shouts, woos, whistles, roars, a build-up
  private lastBuild = -1; // the drop the build-up was last started for
  private kitFor: VenueId | null = null;
  private bedBuf: AudioBuffer | null = null; // synthesized fallback when the recordings cannot load
  private clapBufs: AudioBuffer[] = [];
  private cheerBuf: AudioBuffer | null = null;
  private singSrc: AudioNode | null = null;
  private singStem = -1;
  private lastTo: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private lfos: OscillatorNode[] = [];
  private lfoOn = false;
  private fatigue = new Fatigue();
  private unsubDj: (() => void) | null = null;
  private harmonies: SyncVoice[] = []; // the song's own third and fifth, sung by the crowd
  private harmoniesFor = "";
  private lastCheer = -1; // the shout played last, never twice in a row
  private duck!: GainNode;

  constructor(private deck: Deck) {
    const ctx = (this.ctx = deck.ctx);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.duck = ctx.createGain();
    this.duck.gain.value = 1;
    this.out.connect(this.duck);
    this.duck.connect(deck.crowdInput());
    // the venue: distance (low-pass) then dry + room
    this.venueIn = ctx.createGain();
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = "lowpass";
    this.room = ctx.createConvolver();
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.venueIn.connect(this.lowpass);
    this.lowpass.connect(this.dry).connect(this.out);
    this.lowpass.connect(this.room).connect(this.wet).connect(this.out);
    this.bedGain = ctx.createGain();
    this.bedGain.gain.value = 0;
    this.bedGain.connect(this.venueIn);
    // sing-along: three slowly wandering copies of the voice, band-limited and thrown into a big room
    this.singIn = ctx.createGain();
    this.singGain = ctx.createGain();
    this.singGain.gain.value = 0;
    const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), room = ctx.createConvolver();
    hp.type = "highpass"; hp.frequency.value = 250;
    lp.type = "lowpass"; lp.frequency.value = 2600;
    room.buffer = makeReverbImpulse(ctx, 3.2);
    [0.021, 0.034, 0.047].forEach((d, i) => {
      const delay = ctx.createDelay(0.1), lfo = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
      delay.delayTime.value = d;
      lfo.frequency.value = [0.31, 0.47, 0.63][i];
      depth.gain.value = 0.003;
      g.gain.value = 0.33;
      lfo.connect(depth).connect(delay.delayTime);
      this.singIn.connect(delay).connect(g).connect(hp);
      this.lfos.push(lfo);
    });
    hp.connect(lp).connect(room).connect(this.singGain).connect(this.out);
    this.applyVenue();
    this.unsubDj = onDj((e) => this.onDjEvent(e));
  }

  private toBuffer([l, r]: [Float32Array, Float32Array]): AudioBuffer {
    const b = this.ctx.createBuffer(2, l.length, this.ctx.sampleRate);
    b.getChannelData(0).set(l); b.getChannelData(1).set(r);
    return b;
  }

  private buildSynth(): void {
    const sr = this.ctx.sampleRate;
    if (!this.bedBuf) this.bedBuf = this.toBuffer(babbleSamples(sr, 8, 7));
    if (!this.clapBufs.length) this.clapBufs = [11, 12, 13].map((s) => this.toBuffer(clapSamples(sr, s)));
    if (!this.cheerBuf) this.cheerBuf = this.toBuffer(cheerSamples(sr, 4, 21));
  }

  private applyVenue(): void {
    const v = VENUES[this.opts.venue], t = this.ctx.currentTime;
    this.room.buffer = makeReverbImpulse(this.ctx, v.room);
    const law = crowdDistance(v, this.opts.distance);
    this.lowpass.frequency.setTargetAtTime(law.lowpass, t, 0.05);
    this.dry.gain.setTargetAtTime(law.dry, t, 0.05);
    this.wet.gain.setTargetAtTime(law.wet * 1.5, t, 0.05);
  }

  // the recordings of the venue, loaded once; the bed restarts on them when they arrive
  private ensureKit(): void {
    const v = this.opts.venue;
    if (this.kitFor === v) return;
    this.kitFor = v;
    void loadHypeKit(this.ctx, v).then((h) => { if (this.opts.venue === v) this.hypeKit = h; });
    void loadCrowdKit(this.ctx, v).then((kit) => {
      if (this.opts.venue !== v) return;
      this.kit = kit;
      if (!kit) this.buildSynth();
      if (this.level > 0) this.startBed();
    });
  }

  // several copies of the crowd spread across the stereo field, slightly detuned so they never line up
  private startBed(): void {
    this.stopBed();
    const v = VENUES[this.opts.venue];
    const list = this.kit ? this.kit.beds : this.bedBuf ? [this.bedBuf] : [];
    if (!list.length) return;
    const n = this.kit ? v.layers : 1;
    for (let k = 0; k < n; k++) {
      const buf = list[k % list.length], src = this.ctx.createBufferSource(), pan = this.ctx.createStereoPanner(), g = this.ctx.createGain();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 1 + (k % 2 ? 1 : -1) * 0.025 * Math.ceil(k / 2);
      pan.pan.value = n === 1 ? 0 : -0.7 + (1.4 * k) / (n - 1);
      g.gain.value = 1 / Math.sqrt(n);
      src.connect(g).connect(pan).connect(this.bedGain);
      if (n > 2) {
        // each part of the crowd swells and fades on its own slow cycle, so the whole never sounds like one loop
        const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
        lfo.frequency.value = 0.04 + 0.09 * Math.random();
        depth.gain.value = 0.35 / Math.sqrt(n);
        lfo.connect(depth).connect(g.gain);
        lfo.start(this.ctx.currentTime + Math.random() * 8);
        this.bedLfos.push(lfo);
      }
      src.start(this.ctx.currentTime, Math.random() * buf.duration);
      this.beds.push(src);
    }
  }

  private bedLfos: OscillatorNode[] = [];

  private stopBed(): void {
    for (const l of this.bedLfos) { try { l.stop(); } catch { /* not started */ } l.disconnect(); }
    this.bedLfos = [];
    for (const b of this.beds) { try { b.stop(); } catch { /* not started */ } b.disconnect(); }
    this.beds = [];
  }

  // follows the vocal stem: connected before its fader, re-plugged when the stems change
  private plugHarmonies(): void {
  const k = this.deck.stemHash ? `${this.deck.stemHash}|${this.deck.stemModel}|${this.deck.stemOptsQS()}` : "";
  if (k !== this.harmoniesFor) {
      this.harmonies.forEach(v => {
          v.stop();
          v.gain.disconnect();
      });
      this.harmonies = [];
      this.harmoniesFor = k;
      if (k) void this.loadHarmonies(k);
  }
  const on = this.opts.sing && this.level > 0 ? 0.5 : 0;
  this.harmonies.forEach(v => {
      v.setLevel(on);
      v.sync(this.deck);
  });
  }

  private async loadHarmonies(key: string): Promise<void> {
  const bufs = await Promise.all(["third_up", "fifth_up"].map((n) => loadLayer(this.deck, n)));
  if (this.harmoniesFor !== key) return;
  this.harmonies = bufs.filter(b => b !== null).map(b => new SyncVoice(this.ctx, b!, this.singIn));
  }

  private plugVoice(): void {
    const i = this.deck.stemsActive && this.deck.stemReady ? this.deck.stemIndex("vocals") : -1;
    if (i === this.singStem && (i < 0 || this.singSrc)) return;
    if (this.singSrc) { try { this.singSrc.disconnect(this.singIn); } catch { /* already gone */ } }
    this.singSrc = i >= 0 ? this.deck.stemPreTap(i) : null;
    this.singSrc?.connect(this.singIn);
    this.singStem = i;
  }

  setLevel(k: number): void {
    k = Math.min(1, Math.max(0, k));
    const was = this.level;
    this.level = k;
    this.out.gain.setTargetAtTime(crowdGain(k), this.ctx.currentTime, 0.1); // at 100 % about 4 dB under the music with the shouts (was 10: too faint)
    if (k > 0 && was === 0) {
      if (this.stopTimer) { clearTimeout(this.stopTimer); this.stopTimer = null; }
      if (!this.lfoOn) { this.lfos.forEach((o) => o.start()); this.lfoOn = true; }
      this.ensureKit();
      if (!this.beds.length) this.startBed();
      this.setOpts({});
      if (!this.timer) this.timer = setInterval(() => this.tick(), 30);
    } else if (k === 0 && was > 0) {
      this.stopTimer = setTimeout(() => this.halt(), 600);
    }
  }

  private halt(): void {
    this.stopTimer = null;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.stopBed();
    if (this.singSrc) { try { this.singSrc.disconnect(this.singIn); } catch { /* already gone */ } }
    this.singSrc = null;
    this.singStem = -1;
    this.lastTo = null;
  }

  setOpts(p: Partial<CrowdOpts>): void {
    const venue = this.opts.venue;
    this.opts = { ...this.opts, ...p };
    this.singGain.gain.setTargetAtTime(this.opts.sing && this.level > 0 ? 8 : 0, this.ctx.currentTime, 0.1);
    if (this.opts.venue !== venue) {
      this.applyVenue();
      if (this.level > 0) this.ensureKit();
    } else if (p.distance !== undefined) this.applyVenue();
  }

  private play(buf: AudioBuffer, at: number, gain: number, rate = 1, offset = 0, len?: number, fadeIn = 0.004): void {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), pan = this.ctx.createStereoPanner();
    src.buffer = buf;
    src.playbackRate.value = rate;
    // each shout comes from somewhere in the crowd (a random place) and, from afar, arrives a little late
    pan.pan.value = (Math.random() * 2 - 1) * 0.8;
    at += crowdDistance(VENUES[this.opts.venue], this.opts.distance).pre * Math.random();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + fadeIn);
    if (len) g.gain.setTargetAtTime(0, at + fadeIn, len / 4);
    src.connect(g).connect(pan).connect(this.venueIn);
    src.start(at, offset, len);
  }

  // a crowd clap in time: a short cut of a real applause (many hands at once), else the synthesized clap
  private clap(at: number, v: number): void {
    const a = this.kit?.applause, rate = jitter(Math.random()).rate;
    if (a) this.play(a, at, v * 2.4, rate, Math.random() * (a.duration - 0.4), 0.22, 0.003);
    else if (this.clapBufs.length) this.play(this.clapBufs[Math.floor(Math.random() * this.clapBufs.length)], at, v * 0.7, rate);
  }

  // a real shout with an applause swelling under it
  private shout(at: number, v: number): void {
    const k = this.kit;
    if (k?.cheers.length) {
      // a different shout each time, sometimes a second voice on top
      const i = variedIndex(k.cheers.length, this.lastCheer, Math.random());
      this.lastCheer = i;
      const j = jitter(Math.random());
      this.play(k.cheers[i], at, v * 1.2 * j.gain, j.rate);
      if (v > 0.6 && k.cheers.length > 1) {
        const i2 = variedIndex(k.cheers.length, i, Math.random());
        this.play(k.cheers[i2], at + 0.12 + 0.1 * Math.random(), v * 0.6, jitter(Math.random()).rate);
      }
      this.play(k.applause, at, v * 0.8, 1, Math.random() * (k.applause.duration - 5), 4, 0.4);
      const r = this.hypeKit?.roars;
      if (r?.length) this.grain(this.pick(r), at, v * 1.1, 3 + 2 * Math.random(), 0); // a real roar of the room
    } else if (this.cheerBuf) this.play(this.cheerBuf, at, v);
  }

  // a grain of a real recording, from one of its loud moments, placed in the stereo field
  private grain(h: Hype, at: number, gain: number, len: number, pan: number, rate = 1, offset?: number): void {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    src.buffer = h.buf;
    src.playbackRate.value = rate;
    const off = offset ?? Math.max(0, h.spots[Math.floor(Math.random() * h.spots.length)] - 0.2);
    const fade = Math.min(0.25, len / 4);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.03);
    g.gain.setValueAtTime(gain, at + len - fade);
    g.gain.linearRampToValueAtTime(0, at + len);
    p.pan.value = pan;
    src.connect(g).connect(p).connect(this.venueIn);
    src.start(at, Math.min(off, Math.max(0, h.buf.duration - len)), len + 0.05);
  }
  private pick<T>(list: T[]): T { return list[Math.floor(Math.random() * list.length)]; }

  // one cheer now (the button)
  cheer(): void {
    if (this.level > 0) this.shout(this.ctx.currentTime, 0.9);
  }

  private tick(): void {
    const d = this.deck, now = this.ctx.currentTime;
    this.plugVoice();
    this.plugHarmonies();
    if (!d.playing) {
      this.lastTo = null;
      this.bedGain.gain.setTargetAtTime(0.15 * bedLevel(d.stemMap, d.position()), now, 0.5);
      return;
    }
    const pos = d.position(), rate = Math.max(0.25, d.playbackRate);
    const to = pos + 0.15 * rate;
    const from = this.lastTo === null || this.lastTo < pos - 0.3 || this.lastTo > to ? pos : this.lastTo;
    this.lastTo = to;
    this.bedGain.gain.setTargetAtTime(bedLevel(d.stemMap, pos), now, 0.5);
    this.liven(pos, rate, now);
    for (const e of crowdEvents(d.stemMap, d.bpm, d.beatGridOffset, from, to)) {
      const at = now + Math.max(0, (e.t - pos) / rate);
      if (e.kind === "clap") { if (this.opts.claps) this.clap(at, e.v); }
      else if (this.opts.cheers) this.shout(at, e.v);
    }
  }

  // between the claps: shouts, woos and whistles sprinkled at random in the loud parts, and a build-up whose top lands on the next drop
  private liven(pos: number, rate: number, now: number): void {
    const h = this.hypeKit, map = this.deck.stemMap;
    if (!h || !this.opts.cheers) return;
    const e = map?.energy.length ? map.energy[Math.min(map.energy.length - 1, Math.max(0, Math.floor(pos / map.hop)))] : 0.6;
    if (h.hype.length && Math.random() < hypeRate(e, this.opts.venue) * 0.03 * rate) {
      const g = this.fatigue.gain("hype", now);
      this.fatigue.hit("hype", now);
      this.grain(this.pick(h.hype), now + 0.03 * Math.random(), (0.45 + 0.5 * Math.random()) * g, 0.7 + 1.1 * Math.random(), (Math.random() * 2 - 1) * 0.85, 0.96 + 0.08 * Math.random());
    }
    if (h.build && map) {
      const next = nextRise(map.sections.filter((s) => s.kind === "peak").map((s) => s.start), crowdCurves(map).cheers, pos) ?? undefined;
      if (next !== undefined && next !== this.lastBuild) {
        const lead = Math.min(h.build.peak, 8); // the last 8 s of the crescendo, never a 40 s rumble
        const wait = (next - pos) / rate - lead;
        if (wait >= 0 && wait < 0.12) {
          this.lastBuild = next;
          this.grain(h.build, now + wait, 0.8, lead + 1.5, 0, 1, h.build.peak - lead);
        }
      }
    }
  }

  // Réagit aux événements du DJ
  onDjEvent(e: DjEvent): void {
    if (this.level <= 0) return;
    const now = this.ctx.currentTime;
    if (e.kind === "talk") {
      this.duck.gain.setTargetAtTime(talkDuck(e.on), now, 0.15);
      return;
    }
    if (e.kind === "drop") {
      const g = this.fatigue.gain("roar", now);
      this.fatigue.hit("roar", now);
      if (this.hypeKit?.roars.length && this.opts.cheers) {
        this.grain(this.pick(this.hypeKit.roars), now + 0.05, 1.1 * g, 4, 0, 1);
      }
      if (this.opts.cheers) {
        this.shout(now + 0.05, 0.9 * g);
      }
    }
    if (e.kind === "fade" && this.opts.claps) {
      const a = this.kit?.applause;
      if (a) {
        this.play(a, now + 0.02, Math.min(1, 0.5 + e.strength) * 1.6, 1, Math.random() * Math.max(0, a.duration - 3), 2, 0.2);
      }
    }
    if (e.kind === "loop" && this.opts.cheers) {
      const g = this.fatigue.gain("shout", now);
      this.fatigue.hit("shout", now);
      this.shout(now + 0.02, 0.5 * g);
    }
  }

  dispose(): void {
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.halt();
    for (const v of this.harmonies) { v.stop(); v.gain.disconnect(); }
    this.unsubDj?.();
    this.out.disconnect();
  }
}

// ---- real crowds: CC0 recordings from BigSoundBank (Joseph Sardin), one set per venue
export type VenueId = "club" | "salle" | "stade" | "plein" | "arene";
export type Venue = { label: string; hint: string; beds: string[]; layers: number; applause: string; cheers: string[]; room: number; wet: number; lowpass: number };
export const VENUES: Record<VenueId, Venue> = {
  club: {
    label: "Club",
    hint: "Petite salle, 200 personnes tout près",
    beds: ["3515"],
    layers: 1,
    applause: "0019",
    cheers: ["0236", "0237", "2481", "2483"],
    room: 1.0,
    wet: 0.15,
    lowpass: 12000
  },
  salle: {
    label: "Salle",
    hint: "Salle de concert, 2 000 personnes",
    beds: ["3516", "0642"],
    layers: 2,
    applause: "0020",
    cheers: ["2480", "2484", "2485", "2487"],
    room: 2.4,
    wet: 0.35,
    lowpass: 9000
  },
  stade: {
    label: "Stade",
    hint: "Stade, 30 000 personnes, immense et lointain",
    beds: ["3515", "3516", "0642", "0825"],
    layers: 4,
    applause: "0021",
    cheers: ["2480", "2484", "2485", "2487", "0236", "0237"],
    room: 4.5,
    wet: 0.55,
    lowpass: 5000
  },
  arene: {
    label: "Arène",
    hint: "Foule massive vue de loin : 80 000 personnes, toutes les voix à la fois, très grande salle",
    beds: ["3515", "3516", "0642", "0825"],
    layers: 8,
    applause: "0021",
    cheers: ["2480", "2484", "2485", "2487", "0236", "0237"],
    room: 6.5,
    wet: 0.7,
    lowpass: 3600
  },
  plein: {
    label: "Plein air",
    hint: "Festival en plein air, presque sans écho",
    beds: ["3516", "0825"],
    layers: 3,
    applause: "0021",
    cheers: ["2480", "2484", "2487", "0236"],
    room: 0.6,
    wet: 0.08,
    lowpass: 7000
  }
};

export const VENUE_IDS = Object.keys(VENUES) as VenueId[];

export function loopArray(x: Float32Array, s: number, e: number, f: number): Float32Array {
  e = Math.min(e, x.length);
  const L = e - s - f;
  if (L <= f) return x.slice(s, e);
  const out = new Float32Array(L);
  for (let i = 0; i < L; i++) {
    if (i < f) {
      out[i] = x[s + i] * Math.sqrt(i / f) + x[s + L + i] * Math.sqrt(1 - i / f);
    } else {
      out[i] = x[s + i];
    }
  }
  return out;
}

export function normalizeRms(chs: Float32Array[], targetDb: number): void {
  let sumSq = 0;
  for (const ch of chs) {
    for (let i = 0; i < ch.length; i++) {
      sumSq += ch[i] * ch[i];
    }
  }
  const rms = Math.sqrt(sumSq / (chs.length * chs[0].length));
  if (rms < 1e-6) return;
  const gain = Math.pow(10, targetDb / 20) / rms;
  for (const ch of chs) {
    for (let i = 0; i < ch.length; i++) {
      ch[i] *= gain;
    }
  }
}

const clipCache = new Map<string, Promise<AudioBuffer | null>>();
onFreeMemory(() => clipCache.clear()); // the clips are decoded again the next time the crowd plays them

export function loadClip(ctx: BaseAudioContext, id: string, loop?: [number, number]): Promise<AudioBuffer | null> {
  const key = id + (loop ? ":loop" : "");
  if (clipCache.has(key)) return clipCache.get(key)!;
  const promise = (async () => {
    try {
      const response = await fetch(`/api/crowd?id=${id}`);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const chs: Float32Array[] = Array.from({ length: audioBuffer.numberOfChannels }, (_, i) => audioBuffer.getChannelData(i));
      if (loop) {
        const [startSec, endSecFromEnd] = loop;
        const sr = audioBuffer.sampleRate;
        const s = Math.round(startSec * sr);
        const e = audioBuffer.length - Math.round(endSecFromEnd * sr);
        const f = Math.round(0.5 * sr);
        for (let i = 0; i < chs.length; i++) {
          chs[i] = loopArray(chs[i], s, e, f);
        }
      }
      normalizeRms(chs, -20);
      const newBuffer = ctx.createBuffer(audioBuffer.numberOfChannels, chs[0].length, audioBuffer.sampleRate);
      for (let i = 0; i < chs.length; i++) {
        newBuffer.getChannelData(i).set(chs[i]);
      }
      return newBuffer;
    } catch {
      return null;
    }
  })();
  clipCache.set(key, promise);
  promise.then(result => {
    if (result === null) clipCache.delete(key);
  });
  return promise;
}

export type CrowdKit = { beds: AudioBuffer[]; applause: AudioBuffer; cheers: AudioBuffer[] };

export async function loadCrowdKit(ctx: BaseAudioContext, v: VenueId): Promise<CrowdKit | null> {
  const venue = VENUES[v];
  const [beds, [applause], cheers] = await Promise.all([
    Promise.all(venue.beds.map(id => loadClip(ctx, id, [2, 2]))),
    Promise.all([loadClip(ctx, venue.applause, [3, 3])]),
    Promise.all(venue.cheers.map(id => loadClip(ctx, id))),
  ]);
  if (beds.every(bed => bed === null) || applause === null) return null;
  return {
    beds: beds.filter(bed => bed !== null) as AudioBuffer[],
    applause,
    cheers: cheers.filter(cheer => cheer !== null) as AudioBuffer[]
  };
}

export function kitTest(): void {
  const x = new Float32Array(1000);
  for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 0.05);
  const y = loopArray(x, 100, 900, 100);
  if (y.length !== 700) throw new Error("loop length");
  if (Math.abs(y[0] - x[800]) > 1e-6 || Math.abs(y[699] - x[799]) > 1e-6) throw new Error("loop seam");
  const a = [new Float32Array([0.5, -0.5, 0.5, -0.5])];
  normalizeRms(a, -20);
  if (Math.abs(Math.abs(a[0][0]) - 0.1) > 1e-6) throw new Error("rms");
  // distance: the venue as it is at 0.5, darker and wetter and later when further, drier and closer when nearer
  const base = { lowpass: 9000, wet: 0.35 }, mid = crowdDistance(base, 0.5), far = crowdDistance(base, 1), near = crowdDistance(base, 0);
  if (mid.lowpass !== 9000 || Math.abs(mid.wet - 0.35) > 1e-9 || mid.pre !== 0) throw new Error("crowd distance middle");
  if (!(far.lowpass < mid.lowpass && far.wet > mid.wet && far.dry < mid.dry && far.pre > 0)) throw new Error("crowd distance far");
  if (!(near.lowpass > mid.lowpass && near.wet < mid.wet && near.pre === 0)) throw new Error("crowd distance near");
  if (crowdDistance(base, Number.NaN).lowpass !== 9000 || crowdDistance({ lowpass: 100, wet: 5 }, 1).wet > 0.92) throw new Error("crowd distance bounds");
  if (VENUES.arene.layers < 6 || VENUES.arene.lowpass >= VENUES.stade.lowpass || VENUES.arene.room <= VENUES.stade.room) throw new Error("the arena is the biggest, furthest venue");
  for (const v of VENUE_IDS.map((k) => VENUES[k])) if (v.layers < 1 || !v.beds.length || !v.cheers.length || v.wet < 0 || v.wet > 1) throw new Error("venue");
}

// ---- live one-shots from real recordings (Freesound CC0): shouts, woos, whistles, arena roars, a build-up ----
// each file is read for its loud moments ("spots"): a grain is played from one of them, so a long recording gives many different shouts
export interface Hype { buf: AudioBuffer; spots: number[]; peak: number }

// loud moments of an envelope in dB (one value per `hop` s): local maxima within `range` dB of the loudest, at least `gap` s apart
export function hotSpots(db: number[], hop: number, range = 9, gap = 0.4): number[] {
  if (!db.length) return [];
  const top = Math.max(...db), out: number[] = [];
  for (let i = 1; i < db.length - 1; i++) {
    if (db[i] < top - range || db[i] < db[i - 1] || db[i] < db[i + 1]) continue;
    const t = Math.round(i * hop * 1000) / 1000;
    if (out.length && t - out[out.length - 1] < gap) { if (db[i] > db[Math.round(out[out.length - 1] / hop)]) out[out.length - 1] = t; continue; }
    out.push(t);
  }
  return out;
}

const hypeCache = new Map<string, Promise<Hype | null>>();
export function loadHype(ctx: BaseAudioContext, id: string): Promise<Hype | null> {
  let p = hypeCache.get(id);
  if (!p) {
    p = (async () => {
      try {
        const r = await fetch(`/api/crowd?id=${id}`);
        if (!r.ok) return null;
        const b = await ctx.decodeAudioData(await r.arrayBuffer());
        const chs = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
        const hop = 0.05, n = Math.floor(hop * b.sampleRate), db: number[] = [];
        for (let i = 0; i + n <= b.length; i += n) {
          let e = 0;
          for (const c of chs) for (let k = i; k < i + n; k++) e += c[k] * c[k];
          db.push(10 * Math.log10(e / (n * chs.length) + 1e-12));
        }
        const spots = hotSpots(db, hop);
        // the loud moments at about -14 dB RMS, whatever the recording's own level
        const loud = spots.map((t) => db[Math.round(t / hop)]).sort((a, c) => a - c);
        const ref = loud.length ? loud[Math.floor(loud.length / 2)] : Math.max(...db);
        const g = Math.pow(10, (-14 - ref) / 20);
        const out = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
        chs.forEach((c, i) => { const o = out.getChannelData(i); for (let k = 0; k < c.length; k++) o[k] = Math.max(-1, Math.min(1, c[k] * g)); });
        const top = db.indexOf(Math.max(...db)) * hop;
        return { buf: out, spots: spots.length ? spots : [top], peak: top };
      } catch {
        return null;
      }
    })();
    hypeCache.set(id, p);
  }
  return p;
}

// shouts, woos and whistles shared by every venue; the roars depend on the size of the place
export const HYPE_IDS = ["fs182571", "fs182572", "fs353185", "fs852097", "fs365132", "fs397434", "fs397435", "fs84525", "fs333421", "fs455659", "fs187673"];
export const ROAR_IDS: Record<VenueId, string[]> = {
  club: ["fs397434", "fs242861", "fs365132"],
  salle: ["fs645337", "fs455660", "fs242861"],
  stade: ["fs348978", "fs629884", "fs480725", "fs160493"],
  plein: ["fs242861", "fs455660", "fs645337"],
  arene: ["fs348978", "fs629884", "fs480725", "fs160493", "fs242861"],
};
export const BUILD_ID = "fs730908";
export type HypeKit = { hype: Hype[]; roars: Hype[]; build: Hype | null };
export async function loadHypeKit(ctx: BaseAudioContext, v: VenueId): Promise<HypeKit> {
  const [hype, roars, [build]] = await Promise.all([
    Promise.all(HYPE_IDS.map((id) => loadHype(ctx, id))),
    Promise.all(ROAR_IDS[v].map((id) => loadHype(ctx, id))),
    Promise.all([loadHype(ctx, BUILD_ID)]),
  ]);
  return { hype: hype.filter((h): h is Hype => !!h), roars: roars.filter((h): h is Hype => !!h), build };
}

// how many shouts per second at this song energy (0 below the middle, up to 1.4 per second at full energy)
export function hypeRate(energy: number, venue: VenueId): number {
  const size = venue === "stade" ? 1.4 : venue === "club" ? 0.7 : 1;
  return Math.max(0.12, energy - 0.4) * 3.2 * size;
}

export function hypeTest(): void {
  const db = [-60, -20, -60, -60, -15, -60, -18, -60, -60, -50, -60];
  const s = hotSpots(db, 0.1, 9, 0.15);
  if (s.join() !== "0.1,0.4" && s.join() !== "0.1,0.4,0.6") throw new Error(`hype spots ${s.join()}`);
  if (!(hypeRate(0.1, "salle") > 0) || !(hypeRate(1, "stade") > hypeRate(1, "club"))) throw new Error("hype rate");
}
