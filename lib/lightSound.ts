import type { Stereo } from "./studioSong";

export interface Piece {
  at: number;
  buf: AudioBuffer;
  off: number;
  len: number;
  gain: number;
  env?: readonly (readonly [number, number])[];
}

export const envAt = (env: Piece["env"], i: number): number => {
  if (env === undefined || env.length === 0) return 1;
  const first = env[0]!;
  if (i <= first[0]) return first[1];
  const last = env[env.length - 1]!;
  if (i >= last[0]) return last[1];
  let lo = 0;
  let hi = env.length - 1;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (env[mid]![0] <= i) lo = mid;
    else hi = mid;
  }
  const a = env[lo]!;
  const b = env[hi]!;
  const span = b[0] - a[0];
  if (span <= 0) return b[1];
  return a[1] + ((b[1] - a[1]) * (i - a[0])) / span;
};

export class LightSound {
  readonly numberOfChannels = 2;
  readonly length: number;
  readonly sampleRate: number;
  readonly pieces: readonly Piece[];
  private cache: readonly [WeakRef<Float32Array>, WeakRef<Float32Array>] | null = null;

  constructor(pieces: readonly Piece[], length: number, sampleRate: number) {
    this.length = length;
    this.sampleRate = sampleRate;
    this.pieces = pieces.slice().sort((a, b) => a.at - b.at);
  }

  get duration(): number {
    return this.length / this.sampleRate;
  }

  addTo(out: Stereo, from: number, gain = 1): void {
    const outL = out[0];
    const outR = out[1];
    const outLen = outL.length;
    if (outLen === 0) return;
    const trackStart = from;
    const trackEnd = from + outLen;

    for (const p of this.pieces) {
      const off = Math.max(0, p.off);
      const avail = p.buf.length - off;
      if (avail <= 0 || p.len <= 0) continue;
      const len = Math.min(p.len, avail);
      const pStart = p.at;
      const pEnd = p.at + len;
      if (pEnd <= trackStart || pStart >= trackEnd) continue;

      const t0 = Math.max(pStart, trackStart);
      const t1 = Math.min(pEnd, trackEnd);
      if (t1 <= t0) continue;

      const dstStart = t0 - trackStart;
      const srcStart = off + (t0 - pStart);
      const count = t1 - t0;
      const srcL = p.buf.getChannelData(0);
      const srcR = p.buf.numberOfChannels > 1 ? p.buf.getChannelData(1) : srcL;
      const f = p.gain * gain;
      const env = p.env;

      if (env === undefined || env.length === 0) {
        for (let k = 0; k < count; k++) {
          const si = srcStart + k;
          const di = dstStart + k;
          outL[di] += srcL[si] * f;
          outR[di] += srcR[si] * f;
        }
        continue;
      }

      const localStart = t0 - pStart;
      const localEnd = t1 - pStart;
      const m = env.length;
      let t = localStart;
      let remain = count;
      let di = dstStart;
      let si = srcStart;
      let e = 0;
      while (e + 1 < m && env[e + 1]![0] <= t) e++;

      while (remain > 0 && t < localEnd) {
        while (e + 1 < m && env[e + 1]![0] <= t) e++;
        const p0 = env[e]!;
        let envValue: number;
        let step: number;
        let stop: number;

        if (t < p0[0]) {
          envValue = p0[1];
          step = 0;
          stop = p0[0];
        } else if (e + 1 < m) {
          const p1 = env[e + 1]!;
          const span = p1[0] - p0[0];
          step = span > 0 ? (p1[1] - p0[1]) / span : 0;
          envValue = p0[1] + step * (t - p0[0]);
          stop = p1[0];
        } else {
          envValue = p0[1];
          step = 0;
          stop = localEnd;
        }

        if (stop > localEnd) stop = localEnd;
        let n = Math.ceil(stop - t);
        if (n > remain) n = remain;
        if (n <= 0) {
          if (e + 1 < m) {
            e++;
            continue;
          }
          break;
        }

        let g = envValue * f;
        const dg = step * f;
        for (let k = 0; k < n; k++) {
          const idx = di + k;
          const sidx = si + k;
          outL[idx] += srcL[sidx] * g;
          outR[idx] += srcR[sidx] * g;
          g += dg;
        }

        t += n;
        di += n;
        si += n;
        remain -= n;
      }
    }
  }

  getChannelData(c: number): Float32Array {
    const idx: 0 | 1 = c === 1 ? 1 : 0;
    const cached = this.cache ? this.cache[idx].deref() : undefined;
    if (cached !== undefined) return cached;

    const out: Stereo = [new Float32Array(this.length), new Float32Array(this.length)];
    this.addTo(out, 0, 1);
    this.cache = [new WeakRef(out[0]), new WeakRef(out[1])];
    return out[idx];
  }

  copyFromChannel(dest: Float32Array, c: number, start = 0): void {
    if (dest.length === 0) return;
    const src = this.getChannelData(c);
    const s = Math.max(0, start);
    if (s >= src.length) return;
    const n = Math.min(dest.length, src.length - s);
    dest.set(src.subarray(s, s + n), 0);
  }

  topAt(i: number, n: number): number {
    if (n <= 0) return 0;
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    this.addTo([left, right], i, 1);
    let max = 0;
    for (let k = 0; k < n; k += 5) {
      const v = Math.abs(left[k]!);
      if (v > max) max = v;
    }
    return max;
  }

  cut(from: number, to: number): LightSound {
    const start = Math.max(0, Math.min(this.length, from));
    const end = Math.max(start, Math.min(this.length, to));
    const newLength = end - start;
    if (newLength <= 0) return new LightSound([], 0, this.sampleRate);

    const pieces: Piece[] = [];
    for (const p of this.pieces) {
      const off = Math.max(0, p.off);
      const avail = p.buf.length - off;
      if (avail <= 0 || p.len <= 0) continue;
      const len = Math.min(p.len, avail);
      const pEnd = p.at + len;
      const t0 = Math.max(p.at, start);
      const t1 = Math.min(pEnd, end);
      if (t1 <= t0) continue;

      const newAt = t0 - start;
      const newLen = t1 - t0;
      const newOff = off + (t0 - p.at);
      const np: Piece = {
        at: newAt,
        buf: p.buf,
        off: newOff,
        len: newLen,
        gain: p.gain,
      };

      if (p.env !== undefined) {
        const localStart = t0 - p.at;
        const localEnd = t1 - p.at;
        const envList: [number, number][] = [];
        envList.push([0, envAt(p.env, localStart)]);
        for (const pt of p.env) {
          if (pt[0] > localStart && pt[0] < localEnd) {
            envList.push([pt[0] - localStart, pt[1]]);
          }
        }
        envList.push([newLen, envAt(p.env, localEnd)]);
        np.env = envList;
      }

      pieces.push(np);
    }

    return new LightSound(pieces, newLength, this.sampleRate);
  }
}

export const lightOf = (b: AudioBuffer | null | undefined): LightSound | null => {
  return b instanceof LightSound ? b : null;
};

export const asBuffer = (l: LightSound): AudioBuffer => {
  return l as unknown as AudioBuffer;
};

export function addSound(b: AudioBuffer, out: Stereo, from: number, gain?: number): void {
  const light = b instanceof LightSound ? b : null;
  if (light !== null) {
    light.addTo(out, from, gain);
    return;
  }
  const temp = new LightSound(
    [{ at: 0, buf: b, off: 0, len: b.length, gain: 1 }],
    b.length,
    b.sampleRate
  );
  temp.addTo(out, from, gain);
}

export function topOf(b: AudioBuffer, i: number, n: number): number {
  const light = b instanceof LightSound ? b : null;
  if (light !== null) return light.topAt(i, n);
  if (n <= 0) return 0;
  const data = b.getChannelData(0);
  let max = 0;
  for (let k = 0; k < n; k += 5) {
    const idx = i + k;
    if (idx >= 0 && idx < data.length) {
      const v = Math.abs(data[idx]!);
      if (v > max) max = v;
    }
  }
  return max;
}

// the loudest moment on each side, for the needles
export function topsOf(b: AudioBuffer, i: number, n: number): [number, number] {
  if (i + n <= 0 || i >= b.length) return [0, 0];
  const out: Stereo = [new Float32Array(n), new Float32Array(n)];
  addSound(b, out, i, 1);
  return out.map((c) => { let m = 0; for (let k = 0; k < n; k += 4) m = Math.max(m, Math.abs(c[k]!)); return m; }) as [number, number];
}

export function bytesOf(list: Iterable<AudioBuffer | null | undefined>): number {
  const seen = new Set<AudioBuffer>();
  for (const item of list) {
    if (item === null || item === undefined) continue;
    if (item instanceof LightSound) {
      for (const p of item.pieces) seen.add(p.buf);
    } else {
      seen.add(item);
    }
  }
  let total = 0;
  for (const buf of seen) {
    total += buf.length * buf.numberOfChannels * 4;
  }
  return total;
}

export function playSound(
  ctx: BaseAudioContext,
  b: AudioBuffer,
  dest: AudioNode,
  when: number,
  offset: number,
  dur: number
): { src: AudioBufferSourceNode; end: number }[] {
  const light = b instanceof LightSound ? b : null;

  if (light === null) {
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(dest);
    src.start(when, offset, dur);
    return [{ src, end: when + dur }];
  }

  const result: { src: AudioBufferSourceNode; end: number }[] = [];
  if (dur <= 0) return result;

  const sr = light.sampleRate;
  const windowStart = offset * sr;
  const windowEnd = (offset + dur) * sr;

  for (const p of light.pieces) {
    const off = Math.max(0, p.off);
    const avail = p.buf.length - off;
    if (avail <= 0 || p.len <= 0) continue;
    const len = Math.min(p.len, avail);
    const pStart = p.at;
    const pEnd = p.at + len;
    if (pEnd <= windowStart || pStart >= windowEnd) continue;

    const segStart = Math.max(pStart, windowStart);
    const segEnd = Math.min(pEnd, windowEnd);
    if (segEnd <= segStart) continue;

    const startTime = when + (segStart - windowStart) / sr;
    const sourceOffset = (off + (segStart - pStart)) / sr;
    const segDur = (segEnd - segStart) / sr;
    const endTime = startTime + segDur;

    const src = ctx.createBufferSource();
    src.buffer = p.buf;

    if (p.gain !== 1 || p.env !== undefined) {
      const g = ctx.createGain();
      src.connect(g);
      g.connect(dest);

      const localStart = segStart - pStart;
      const localEnd = segEnd - pStart;
      g.gain.setValueAtTime(p.gain * envAt(p.env, localStart), startTime);

      if (p.env !== undefined) {
        for (const pt of p.env) {
          if (pt[0] > localStart && pt[0] < localEnd) {
            const t = startTime + (pt[0] - localStart) / sr;
            g.gain.linearRampToValueAtTime(p.gain * pt[1], t);
          }
        }
      }

      g.gain.linearRampToValueAtTime(p.gain * envAt(p.env, localEnd), endTime);
    } else {
      src.connect(dest);
    }

    src.start(startTime, sourceOffset, segDur);
    result.push({ src, end: endTime });
  }

  return result;
}

export function selfTest(): void {
  const check = (cond: boolean, msg: string): void => {
    if (!cond) throw new Error(msg);
  };
  const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;

  class FakeBuffer {
    readonly length: number;
    readonly numberOfChannels: number;
    readonly sampleRate: number;
    private readonly data: Float32Array[];

    constructor(channels: Float32Array[], sampleRate: number) {
      this.data = channels;
      this.numberOfChannels = channels.length;
      const first = channels[0];
      this.length = first ? first.length : 0;
      this.sampleRate = sampleRate;
    }

    get duration(): number {
      return this.length / this.sampleRate;
    }

    getChannelData(c: number): Float32Array {
      const ch = this.data[c];
      if (ch === undefined) throw new Error("bad channel");
      return ch;
    }

    copyFromChannel(dest: Float32Array, c: number, start = 0): void {
      const src = this.getChannelData(c);
      const s = Math.max(0, start);
      if (s >= src.length) return;
      const n = Math.min(dest.length, src.length - s);
      dest.set(src.subarray(s, s + n), 0);
    }
  }

  const makeBuffer = (channels: Float32Array[], sr: number): AudioBuffer => {
    return new FakeBuffer(channels, sr) as unknown as AudioBuffer;
  };

  const sr = 10;

  const monoA = makeBuffer([Float32Array.from([1, 2, 3, 4, 5, 6])], sr);
  const stereoB = makeBuffer(
    [
      Float32Array.from([10, 20, 30, 40, 50]),
      Float32Array.from([1, 2, 3, 4, 5]),
    ],
    sr
  );

  const track = new LightSound(
    [
      { at: 1, buf: monoA, off: 2, len: 3, gain: 2 },
      { at: 2, buf: stereoB, off: 0, len: 3, gain: 0.5 },
    ],
    8,
    sr
  );

  const left = track.getChannelData(0);
  const right = track.getChannelData(1);
  const expL = [0, 6, 13, 20, 15, 0, 0, 0];
  const expR = [0, 6, 8.5, 11, 1.5, 0, 0, 0];
  for (let i = 0; i < expL.length; i++) {
    check(near(left[i]!, expL[i]!), "overlap left");
    check(near(right[i]!, expR[i]!), "overlap right");
  }

  const env: readonly (readonly [number, number])[] = [
    [2, 0.2],
    [4, 1],
  ];
  check(near(envAt(env, 0), 0.2), "env before first");
  check(near(envAt(env, 3), 0.6), "env mid ramp");
  check(near(envAt(env, 5), 1), "env after last");

  const ones = makeBuffer([Float32Array.from([1, 1, 1, 1, 1])], sr);
  const envTrack = new LightSound(
    [{ at: 0, buf: ones, off: 0, len: 5, gain: 1, env }],
    5,
    sr
  );
  const envOut = envTrack.getChannelData(0);
  check(near(envOut[2]!, 0.2) && near(envOut[3]!, 0.6) && near(envOut[4]!, 1), "env add");

  const negBuf = makeBuffer([Float32Array.from([1, 2, 3, 4])], sr);
  const negTrack = new LightSound(
    [{ at: 0, buf: negBuf, off: 0, len: 4, gain: 1 }],
    4,
    sr
  );
  const negOut: Stereo = [new Float32Array(6), new Float32Array(6)];
  negTrack.addTo(negOut, -2, 1);
  const negExp = [0, 0, 1, 2, 3, 4];
  for (let i = 0; i < negExp.length; i++) {
    check(near(negOut[0][i]!, negExp[i]!), "from negative left");
    check(near(negOut[1][i]!, negExp[i]!), "from negative right");
  }

  const csr = 100;
  const c1 = makeBuffer(
    [Float32Array.from({ length: 16 }, (_, i) => (i % 7) * 0.2 + 0.1)],
    csr
  );
  const c2 = makeBuffer(
    [
      Float32Array.from({ length: 10 }, (_, i) => (i + 1) * 0.05),
      Float32Array.from({ length: 10 }, (_, i) => (i + 1) * 0.03),
    ],
    csr
  );
  const cutEnv: readonly (readonly [number, number])[] = [
    [0, 0.1],
    [5, 1],
    [12, 0.2],
  ];
  const wholeTrack = new LightSound(
    [
      { at: 2, buf: c1, off: 1, len: 12, gain: 0.7, env: cutEnv },
      { at: 7, buf: c2, off: 2, len: 8, gain: 0.5 },
    ],
    20,
    csr
  );
  const cutTrack = wholeTrack.cut(4, 15);
  check(cutTrack.length === 11, "cut length");
  const wholeL = wholeTrack.getChannelData(0);
  const wholeR = wholeTrack.getChannelData(1);
  const cutL = cutTrack.getChannelData(0);
  const cutR = cutTrack.getChannelData(1);
  for (let i = 0; i < 11; i++) {
    check(near(cutL[i]!, wholeL[4 + i]!), "cut left");
    check(near(cutR[i]!, wholeR[4 + i]!), "cut right");
  }

  const pattern = makeBuffer(
    [new Float32Array(100).fill(0.25), new Float32Array(100).fill(-0.25)],
    100
  );
  const repeatedPieces: Piece[] = [];
  for (let i = 0; i < 100; i++) {
    repeatedPieces.push({ at: i * 100, buf: pattern, off: 0, len: 100, gain: 1 });
  }
  const repeated = new LightSound(repeatedPieces, 10000, 100);
  const other = new LightSound(
    [{ at: 0, buf: pattern, off: 0, len: 100, gain: 1 }],
    100,
    100
  );
  const bytes = bytesOf([asBuffer(repeated), pattern, asBuffer(other)]);
  check(bytes === 100 * 2 * 4, "bytes dedup");

  type StartCall = { when: number; offset: number; dur: number };
  type GainEvent = { kind: "set" | "ramp"; value: number; time: number };

  class FakeSource {
    buffer: AudioBuffer | null = null;
    connected: unknown[] = [];
    startCall: StartCall | null = null;

    connect(node: AudioNode): AudioNode {
      this.connected.push(node);
      return node;
    }

    start(when: number, offset = 0, duration = 0): void {
      this.startCall = { when, offset, dur: duration };
    }
  }

  class FakeGainParam {
    events: GainEvent[] = [];

    setValueAtTime(value: number, time: number): void {
      this.events.push({ kind: "set", value, time });
    }

    linearRampToValueAtTime(value: number, time: number): void {
      this.events.push({ kind: "ramp", value, time });
    }
  }

  class FakeGain {
    gain = new FakeGainParam();
    connected: unknown[] = [];

    connect(node: AudioNode): AudioNode {
      this.connected.push(node);
      return node;
    }
  }

  class FakeCtx {
    sources: FakeSource[] = [];
    gains: FakeGain[] = [];

    createBufferSource(): AudioBufferSourceNode {
      const s = new FakeSource();
      this.sources.push(s);
      return s as unknown as AudioBufferSourceNode;
    }

    createGain(): GainNode {
      const g = new FakeGain();
      this.gains.push(g);
      return g as unknown as GainNode;
    }
  }

  const playBuf1 = makeBuffer([new Float32Array(10).fill(1)], 10);
  const playBuf2 = makeBuffer([new Float32Array(10).fill(0.5)], 10);
  const playEnv: readonly (readonly [number, number])[] = [
    [0, 0.2],
    [6, 1],
    [10, 0.5],
  ];
  const playTrack = new LightSound(
    [
      { at: 0, buf: playBuf1, off: 0, len: 10, gain: 1, env: playEnv },
      { at: 10, buf: playBuf2, off: 0, len: 10, gain: 1 },
    ],
    20,
    10
  );

  const fake = new FakeCtx();
  const dest = {} as unknown as AudioNode;
  const baseCtx = fake as unknown as BaseAudioContext;
  const res = playSound(baseCtx, asBuffer(playTrack), dest, 5, 0.4, 0.8);
  check(res.length === 2, "play count");
  check(fake.sources.length === 2, "play source count");
  check(fake.gains.length === 1, "play gain count");

  const s0 = fake.sources[0]!;
  const s1 = fake.sources[1]!;
  const sc0 = s0.startCall;
  const sc1 = s1.startCall;
  check(sc0 !== null && sc1 !== null, "play start calls");
  if (sc0 !== null && sc1 !== null) {
    check(near(sc0.when, 5) && near(sc0.offset, 0.4) && near(sc0.dur, 0.6), "play mid start");
    check(near(sc1.when, 5.6) && near(sc1.offset, 0) && near(sc1.dur, 0.2), "play next start");
  }
  check(near(res[0]!.end, 5.6) && near(res[1]!.end, 5.8), "play ends");

  const g0 = fake.gains[0]!;
  check(g0.gain.events.length === 3, "gain event count");
  const e0 = g0.gain.events[0]!;
  const e1 = g0.gain.events[1]!;
  const e2 = g0.gain.events[2]!;
  check(e0.kind === "set" && near(e0.time, 5) && near(e0.value, 0.7333333333333333), "gain set");
  check(e1.kind === "ramp" && near(e1.time, 5.2) && near(e1.value, 1), "gain ramp point");
  check(e2.kind === "ramp" && near(e2.time, 5.6) && near(e2.value, 0.5), "gain ramp end");

  const normalFake = new FakeCtx();
  const normalBuf = makeBuffer([new Float32Array(10).fill(1)], 10);
  const normalRes = playSound(
    normalFake as unknown as BaseAudioContext,
    normalBuf,
    dest,
    3,
    0.2,
    0.5
  );
  check(normalRes.length === 1 && normalFake.sources.length === 1, "normal play count");
  const nsc = normalFake.sources[0]!.startCall;
  check(nsc !== null, "normal start call");
  if (nsc !== null) {
    check(near(nsc.when, 3) && near(nsc.offset, 0.2) && near(nsc.dur, 0.5), "normal start args");
  }
  check(near(normalRes[0]!.end, 3.5), "normal end");
}
