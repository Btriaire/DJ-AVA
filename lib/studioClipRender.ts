import { passes, type Clip, type Note } from "./studioClips";
import type { Stereo } from "./studioSong";
import { onFreeMemory } from "./memory";
import { LightSound, type Piece } from "./lightSound";

export interface Deps {
  beat: number;
  rate: number;
  voice: string;
  sound: (src: string) => AudioBuffer | null;
  play: (notes: Note[], beats: number) => Promise<Stereo | null>;
  keep: (s: Stereo) => AudioBuffer;
}

type Env = NonNullable<Piece["env"]>;

const MAX_CACHE_SAMPLES = 6_000_000;
const cache = new Map<string, AudioBuffer>();
let cacheSamples = 0;

function cacheGet(key: string): AudioBuffer | null {
  const hit = cache.get(key);
  if (!hit) return null;
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

function cachePut(key: string, buf: AudioBuffer): void {
  const old = cache.get(key);
  if (old) {
    cache.delete(key);
    cacheSamples -= old.length;
  }
  cache.set(key, buf);
  cacheSamples += buf.length;
  // Keep the newest entry even if it alone exceeds the limit.
  while (cacheSamples > MAX_CACHE_SAMPLES && cache.size > 1) {
    const first = cache.keys().next();
    if (first.done) break;
    const keyToDrop = first.value;
    const value = cache.get(keyToDrop);
    if (value) cacheSamples -= value.length;
    cache.delete(keyToDrop);
  }
}

export const forget = (): void => {
  cache.clear();
  cacheSamples = 0;
};

onFreeMemory(forget);

function envValue(env: Env | undefined, x: number): number {
  if (!env || env.length === 0) return 1;
  if (x <= env[0][0]) return env[0][1];
  const last = env[env.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < env.length; i++) {
    const a = env[i - 1];
    const b = env[i];
    if (x <= b[0]) {
      const dx = b[0] - a[0];
      if (dx <= 0) return b[1];
      const t = (x - a[0]) / dx;
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return last[1];
}

function fadeIn(s: number, start: number, len: number): number {
  if (len <= 0) return 1;
  const x = Math.max(0, Math.min(1, (s - start) / len));
  return Math.sin((Math.PI / 2) * x);
}

function fadeOut(s: number, end: number, len: number): number {
  if (len <= 0) return 1;
  const x = Math.max(0, Math.min(1, (end - s) / len));
  return Math.sin((Math.PI / 2) * x);
}

function buildFadeEnv(
  absStart: number,
  len: number,
  baseEnv: Env | undefined,
  clipStart: number,
  clipEnd: number,
  inLen: number,
  outLen: number
): Env {
  const points: [number, number][] = [];

  const addPoint = (q: number): void => {
    const pos = Math.max(0, Math.min(len, Math.round(q)));
    const abs = absStart + pos;
    const border = envValue(baseEnv, pos);
    const gi = fadeIn(abs, clipStart, inLen);
    const go = fadeOut(abs, clipEnd, outLen);
    points.push([pos, border * gi * go]);
  };

  addPoint(0);
  addPoint(len);

  if (baseEnv) {
    for (const p of baseEnv) addPoint(p[0]);
  }

  const addZone = (z0: number, z1: number): void => {
    const loAbs = Math.max(absStart, z0);
    const hiAbs = Math.min(absStart + len, z1);
    if (hiAbs <= loAbs) return;
    const lo = loAbs - absStart;
    const hi = hiAbs - absStart;
    addPoint(lo);
    addPoint(hi);
    for (let i = 1; i <= 24; i++) {
      addPoint(lo + ((hi - lo) * i) / 25);
    }
  };

  if (inLen > 0) addZone(clipStart, clipStart + inLen);
  if (outLen > 0) addZone(clipEnd - outLen, clipEnd);

  points.sort((a, b) => a[0] - b[0]);

  const deduped: [number, number][] = [];
  for (const p of points) {
    const last = deduped[deduped.length - 1];
    if (last && last[0] === p[0]) last[1] = p[1];
    else deduped.push([p[0], p[1]]);
  }
  return deduped;
}

function stereoOf(left: Float32Array, right: Float32Array): Stereo {
  const base: unknown[] = [left, right];
  const value = Object.assign(base, {
    l: left,
    r: right,
    left,
    right,
    L: left,
    R: right,
    a: left,
    b: right,
    ch0: left,
    ch1: right,
    channels: [left, right],
  });
  return value as unknown as Stereo;
}

function resampleBuffer(buf: AudioBuffer, rate: number, d: Deps): AudioBuffer {
  if (buf.length === 0) {
    return d.keep(stereoOf(new Float32Array(1), new Float32Array(1)));
  }
  const outLen = Math.max(1, Math.round((buf.length * rate) / buf.sampleRate));
  const leftSrc = buf.getChannelData(0);
  const rightSrc = buf.numberOfChannels > 1 ? buf.getChannelData(1) : leftSrc;
  const left = new Float32Array(outLen);
  const right = new Float32Array(outLen);
  const ratio = buf.sampleRate / rate;
  const last = buf.length - 1;

  for (let i = 0; i < outLen; i++) {
    const pos = Math.min(last, i * ratio);
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, last);
    const frac = pos - i0;
    left[i] = leftSrc[i0] + (leftSrc[i1] - leftSrc[i0]) * frac;
    right[i] = rightSrc[i0] + (rightSrc[i1] - rightSrc[i0]) * frac;
  }
  return d.keep(stereoOf(left, right));
}

interface Layout {
  at: number;
  pieces: Piece[];
  length: number;
}

async function buildLayout(clips: Clip[], d: Deps): Promise<Layout | null> {
  if (clips.length === 0) return null;

  let firstAt = clips[0].at;
  let lastEndAbs = Math.round((clips[0].at + clips[0].len) * d.beat * d.rate);
  for (let i = 1; i < clips.length; i++) {
    const c = clips[i];
    if (c.at < firstAt) firstAt = c.at;
    const endAbs = Math.round((c.at + c.len) * d.beat * d.rate);
    if (endAbs > lastEndAbs) lastEndAbs = endAbs;
  }

  const origin = Math.round(firstAt * d.beat * d.rate);
  const pieces: Piece[] = [];
  let maxPieceEndRel = 0;
  const srcBuffers = new Map<string, AudioBuffer | null>();
  const edgeEnvs = new Map<number, Env>();

  const getEdgeEnv = (n: number): Env => {
    const hit = edgeEnvs.get(n);
    if (hit) return hit;
    const f = Math.min(Math.round(0.004 * d.rate), Math.floor(n / 2));
    const points: [number, number][] = [
      [0, 0],
      [f, 1],
      [n - f, 1],
      [n, 0],
    ];
    const env: Env = points;
    edgeEnvs.set(n, env);
    return env;
  };

  const resolveSrc = (src: string): AudioBuffer | null => {
    if (srcBuffers.has(src)) return srcBuffers.get(src) ?? null;
    const raw = d.sound(src);
    if (!raw) {
      srcBuffers.set(src, null);
      return null;
    }
    const out = raw.sampleRate === d.rate ? raw : resampleBuffer(raw, d.rate, d);
    srcBuffers.set(src, out);
    return out;
  };

  for (const c of clips) {
    const gain = c.gain ?? 1;
    const clipPieces: Piece[] = [];

    if (!c.mute) {
      if (c.src !== undefined) {
        const buf = resolveSrc(c.src);
        if (buf) {
          const off = Math.round((c.off ?? 0) * d.beat * d.rate);
          for (const p of passes(c)) {
            const startAbs = Math.round(p.at * d.beat * d.rate);
            const endAbs = Math.round((p.at + p.len) * d.beat * d.rate);
            const n = endAbs - startAbs;
            const len = Math.min(n, buf.length - off);
            if (len <= 0) continue;
            clipPieces.push({
              at: startAbs - origin,
              buf,
              off,
              len,
              gain,
              env: getEdgeEnv(n),
            });
          }
        }
      } else if (c.notes !== undefined) {
        for (const p of passes(c)) {
          const full = p.len >= c.turn;
          const renderLen = full ? c.turn : p.len;
          const notes: Note[] = [];
          for (const note of c.notes) {
            if (note.at >= renderLen) continue;
            const len = full ? note.len : Math.min(note.len, renderLen - note.at);
            if (len <= 0) continue;
            notes.push({
              at: note.at,
              len,
              midi: note.midi + (c.up ?? 0),
              vel: note.vel,
            });
          }
          if (notes.length === 0) continue;

          const beats = renderLen;
          const key = JSON.stringify([d.voice, d.beat, d.rate, beats, notes]);
          let buf = cacheGet(key);
          if (!buf) {
            const st = await d.play(notes, beats);
            if (!st) continue;
            buf = d.keep(st);
            cachePut(key, buf);
          }

          const startAbs = Math.round(p.at * d.beat * d.rate);
          clipPieces.push({
            at: startAbs - origin,
            buf,
            off: 0,
            len: buf.length,
            gain,
          });
        }
      }
    }

    const clipStart = Math.round(c.at * d.beat * d.rate);
    let clipPieceEnd = clipStart;
    for (const pc of clipPieces) {
      const end = origin + pc.at + pc.len;
      if (end > clipPieceEnd) clipPieceEnd = end;
    }
    const clipEnd = Math.max(
      Math.round((c.at + c.len) * d.beat * d.rate),
      clipPieceEnd
    );
    const inLen = c.in !== undefined ? c.in * d.beat * d.rate : 0;
    const outLen = c.out !== undefined ? c.out * d.beat * d.rate : 0;

    for (const pc of clipPieces) {
      const absStart = origin + pc.at;
      const absEnd = absStart + pc.len;
      const touchesIn = inLen > 0 && absEnd > clipStart && absStart < clipStart + inLen;
      const touchesOut = outLen > 0 && absStart < clipEnd && absEnd > clipEnd - outLen;

      if (touchesIn || touchesOut) {
        const env = buildFadeEnv(
          absStart,
          pc.len,
          pc.env,
          clipStart,
          clipEnd,
          inLen,
          outLen
        );
        pieces.push({ ...pc, env });
      } else {
        pieces.push(pc);
      }

      const endRel = pc.at + pc.len;
      if (endRel > maxPieceEndRel) maxPieceEndRel = endRel;
    }
  }

  const length = Math.max(lastEndAbs - origin, maxPieceEndRel);
  return { at: firstAt, pieces, length };
}

export async function lay(
  clips: Clip[],
  d: Deps
): Promise<{ at: number; sound: LightSound } | null> {
  const result = await buildLayout(clips, d);
  if (!result) return null;
  return {
    at: result.at,
    sound: new LightSound(result.pieces, result.length, d.rate),
  };
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function must<T>(value: T | null, message: string): T {
  if (value === null) throw new Error(message);
  return value;
}

function fakeBuffer(
  left: Float32Array,
  right: Float32Array,
  rate: number
): AudioBuffer {
  const length = left.length;
  const channels: Float32Array[] = [left, right];
  const value = {
    length,
    numberOfChannels: 2,
    sampleRate: rate,
    duration: length / rate,
    getChannelData: (channel: number): Float32Array => channels[channel] ?? left,
  };
  return value as unknown as AudioBuffer;
}

type TestStereo = { left: Float32Array; right: Float32Array };

function testStereo(left: Float32Array, right: Float32Array): Stereo {
  const value: TestStereo = { left, right };
  return value as unknown as Stereo;
}

function makeDeps(
  rate: number,
  beat: number,
  voice: string,
  play: (notes: Note[], beats: number) => Promise<Stereo | null>,
  sound: (src: string) => AudioBuffer | null
): Deps {
  return {
    beat,
    rate,
    voice,
    sound,
    play,
    keep: (s: Stereo): AudioBuffer => {
      const st = s as unknown as TestStereo;
      return fakeBuffer(st.left, st.right, rate);
    },
  };
}

function sumPieces(pieces: readonly Piece[], length: number): Float32Array {
  const out = new Float32Array(length);
  for (const p of pieces) {
    const data = p.buf.getChannelData(0);
    const n = Math.min(p.len, data.length - p.off);
    for (let i = 0; i < n; i++) {
      const at = p.at + i;
      if (at >= 0 && at < length) out[at] += data[p.off + i] * p.gain;
    }
  }
  return out;
}

export async function selfTest(): Promise<void> {
  const rate = 1000;
  const beat = 0.01;
  const one: Note = { at: 0, len: 0.5, midi: 60, vel: 1 };

  forget();

  // 3-turn loop: one play, 3 pieces, shared buffer, queue length.
  let plays = 0;
  const dLoop = makeDeps(
    rate,
    beat,
    "loop",
    async (_notes, beats) => {
      plays++;
      const len = Math.round(beats * beat * rate) + 5;
      const data = new Float32Array(len);
      data.fill(1);
      return testStereo(data, data);
    },
    () => null
  );
  const r1 = must(
    await buildLayout(
      [{ id: "loop", at: 0, len: 3, turn: 1, notes: [one] }],
      dLoop
    ),
    "loop layout"
  );
  check(plays === 1, "loop play count");
  check(r1.pieces.length === 3, "loop piece count");
  const shared = r1.pieces[0].buf;
  check(r1.pieces.every((p) => p.buf === shared), "loop shared buffer");
  check(r1.pieces[0].at === 0 && r1.pieces[1].at === 10 && r1.pieces[2].at === 20, "loop positions");
  check(r1.pieces.every((p) => p.len === 15), "loop piece length");
  check(r1.length === 35, "loop total length");
  const s1 = sumPieces(r1.pieces, r1.length);
  check(s1[0] === 1, "loop sum 0");
  check(s1[10] === 2, "loop sum 10");
  check(s1[20] === 2, "loop sum 20");
  check(s1[25] === 1, "loop sum 25");
  check(s1[34] === 1, "loop sum 34");

  // Partial pass: two plays.
  forget();
  plays = 0;
  const dPartial = makeDeps(
    rate,
    beat,
    "partial",
    async (_notes, beats) => {
      plays++;
      const len = Math.round(beats * beat * rate) + 5;
      const data = new Float32Array(len);
      data.fill(1);
      return testStereo(data, data);
    },
    () => null
  );
  const r2 = must(
    await buildLayout(
      [{ id: "partial", at: 0, len: 1.5, turn: 1, notes: [one] }],
      dPartial
    ),
    "partial layout"
  );
  check(plays === 2, "partial play count");
  check(r2.pieces.length === 2, "partial piece count");

  // Mute keeps length.
  const r3 = must(
    await buildLayout(
      [{ id: "mute", at: 0, len: 2, turn: 1, mute: true, notes: [one] }],
      dPartial
    ),
    "mute layout"
  );
  check(plays === 2, "mute no play");
  check(r3.pieces.length === 0, "mute no pieces");
  check(r3.length === 20, "mute length");

  // Gain.
  forget();
  const srcData = new Float32Array(20);
  srcData.fill(1);
  const srcBuf = fakeBuffer(srcData, srcData, rate);
  const dSrc = makeDeps(rate, beat, "gain", async () => null, (src) =>
    src === "g" ? srcBuf : null
  );
  const r4 = must(
    await buildLayout(
      [{ id: "gain", at: 0, len: 1, turn: 1, src: "g", gain: 0.5 }],
      dSrc
    ),
    "gain layout"
  );
  check(r4.pieces.length === 1 && r4.pieces[0].gain === 0.5, "gain value");

  // Src with offset and edge envelope.
  const shortData = new Float32Array(12);
  shortData.fill(1);
  const shortBuf = fakeBuffer(shortData, shortData, rate);
  let soundCalls = 0;
  const dOff = makeDeps(rate, beat, "off", async () => null, (src) => {
    if (src !== "s") return null;
    soundCalls++;
    return shortBuf;
  });
  const r5 = must(
    await buildLayout(
      [{ id: "off", at: 0, len: 2, turn: 1, src: "s", off: 0.5 }],
      dOff
    ),
    "off layout"
  );
  check(soundCalls === 1, "src sound once per src");
  check(r5.pieces.length === 2, "off pieces");
  check(r5.pieces[0].off === 5 && r5.pieces[0].len === 7, "off values");
  check(r5.pieces[0].buf === shortBuf && r5.pieces[1].buf === shortBuf, "src no copy");
  const edge = r5.pieces[0].env;
  check(edge !== undefined, "edge env");
  check(Math.abs(envValue(edge, 0)) < 1e-9, "edge start 0");
  check(Math.abs(envValue(edge, 5) - 1) < 1e-9, "edge middle 1");
  check(Math.abs(envValue(edge, 10)) < 1e-9, "edge end 0");

  // Fade in/out midpoint values.
  const longData = new Float32Array(40);
  longData.fill(1);
  const longBuf = fakeBuffer(longData, longData, rate);
  const dFade = makeDeps(rate, beat, "fade", async () => null, (src) =>
    src === "f" ? longBuf : null
  );
  const r6 = must(
    await buildLayout(
      [{ id: "fade", at: 0, len: 4, turn: 4, src: "f", in: 1, out: 1 }],
      dFade
    ),
    "fade layout"
  );
  const fadeEnv = r6.pieces[0].env;
  check(fadeEnv !== undefined, "fade env");
  check(Math.abs(envValue(fadeEnv, 5) - Math.SQRT1_2) < 0.01, "fade in midpoint");
  check(Math.abs(envValue(fadeEnv, 35) - Math.SQRT1_2) < 0.01, "fade out midpoint");
  check(Math.abs(envValue(fadeEnv, 20) - 1) < 0.01, "fade middle 1");

  // Overlapping clips add.
  const ovData = new Float32Array(20);
  ovData.fill(1);
  const ovBuf = fakeBuffer(ovData, ovData, rate);
  const dOverlap = makeDeps(rate, beat, "overlap", async () => null, (src) =>
    src === "x" ? ovBuf : null
  );
  const r7 = must(
    await buildLayout(
      [
        { id: "a", at: 0, len: 1, turn: 1, src: "x" },
        { id: "b", at: 0.5, len: 1, turn: 1, src: "x" },
      ],
      dOverlap
    ),
    "overlap layout"
  );
  check(r7.length === 15, "overlap length");
  const s7 = sumPieces(r7.pieces, r7.length);
  check(s7[0] === 1, "overlap sum 0");
  check(s7[5] === 2, "overlap sum 5");
  check(s7[9] === 2, "overlap sum 9");
  check(s7[10] === 1, "overlap sum 10");
  check(s7[14] === 1, "overlap sum 14");

  // Forget clears the cache.
  cachePut("forget-test", fakeBuffer(new Float32Array(2), new Float32Array(2), rate));
  check(cache.size > 0, "cache populated");
  forget();
  check(cache.size === 0, "forget clears cache");
  check(cacheSamples === 0, "forget clears samples");
}
