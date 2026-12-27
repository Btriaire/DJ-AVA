// A song of ACE Music Studio: its card, and the sound arithmetic the server and the screen share.
export type SongOp = "new" | "extend" | "replace" | "cut" | "vary" | "cover" | "import" | "stems" | "crop" | "inspired";
export interface Song {
  id: string; title: string; op: SongOp; parent: string | null; style: string; lyrics: string; language: string; bpm: number; key: string;
  sources?: string[]; sourceAt?: number; // the sounds it comes from, as DJSynth names their stems, and where it starts in them (seconds)
  seconds: number; created: number; liked: boolean; score: boolean; peaks: number[]; editable: boolean; // editable: the engine has what it needs to go on from it
}
export type Stereo = [Float32Array, Float32Array];
export const RATE = 48000;

export function peaksOf(pcm: Float32Array, n = 600): number[] { // interleaved stereo
  const out: number[] = [], step = pcm.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.floor(i * step), e = Math.floor((i + 1) * step); k < e; k++) m = Math.max(m, Math.abs(pcm[k])); out.push(Math.round(m * 1000) / 1000); }
  return out;
}

export function wavHeader(frames: number): Uint8Array { // 16 bits, stereo
  const b = new DataView(new ArrayBuffer(44)), t = (at: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(at + i, s.charCodeAt(i)); };
  t(0, "RIFF"); b.setUint32(4, 36 + frames * 4, true); t(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); t(36, "data"); b.setUint32(40, frames * 4, true);
  return new Uint8Array(b.buffer);
}

const power = (s: Stereo) => { let p = 0; for (const c of s) for (let i = 0; i < c.length; i++) p += c[i] * c[i]; return Math.sqrt(p / Math.max(1, s[0].length + s[1].length)); };
// how loud the remade part must play to take the place of what it replaces
export const matchGain = (was: Stereo, now: Stereo) => { const a = power(was), b = power(now); return a > 1e-5 && b > 1e-5 ? Math.min(4, Math.max(0.25, a / b)) : 1; };

export function mixParts(parts: { data: Stereo; gain: number; at?: number }[]): Stereo { // at: where the part starts, in samples; never above full scale
  const n = Math.max(0, ...parts.map((p) => (p.gain ? (p.at ?? 0) + p.data[0].length : 0))), out: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (const { data, gain, at = 0 } of parts) if (gain) for (let c = 0; c < 2; c++) for (let i = 0; i < data[c].length; i++) out[c][at + i] += data[c][i] * gain;
  let top = 0;
  for (const c of out) for (let i = 0; i < c.length; i++) top = Math.max(top, Math.abs(c[i]));
  if (top > 0.98) for (const c of out) for (let i = 0; i < c.length; i++) c[i] *= 0.98 / top;
  return out;
}

export function without(s: Stereo, from: number, to: number, fade = 960): Stereo { // a passage taken out, the ends crossed over 20 ms
  return s.map((c) => {
    const f = Math.max(0, Math.min(fade, from, c.length - to)), out = new Float32Array(from + c.length - to - f);
    out.set(c.subarray(0, from)); out.set(c.subarray(to + f), from);
    for (let i = 0; i < f; i++) { const x = (i + 1) / (f + 1), at = from - f + i; out[at] = c[at] * (1 - x) + c[to + i] * x; }
    return out;
  }) as Stereo;
}

export function twice(s: Stereo, from: number, to: number, fade = 960): Stereo { // a passage played two times, the seam crossed over 20 ms
  return s.map((c) => {
    const f = Math.min(fade, from, to - from), out = new Float32Array(c.length + to - from);
    out.set(c.subarray(0, to)); out.set(c.subarray(from), to);
    for (let i = 0; i < f; i++) { const x = (i + 1) / (f + 1), at = to - f + i; out[at] = c[at] * (1 - x) + c[from - f + i] * x; }
    return out;
  }) as Stereo;
}

export const ring = (n: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return { x: 50 + 38 * Math.cos(a), y: 50 + 38 * Math.sin(a) }; });
// how loud each point of the surface plays, from how near the finger is: the nearest one is full.
// Ported from MagnetaRT (https://github.com/eyalamirmusic/MagnetaRT), itself from Magenta RealTime (Copyright Google LLC, Apache-2.0). Changed: distances in hundredths of the surface, the loudest brought to 1.
export function surfaceLevels(at: { x: number; y: number }, nodes: { x: number; y: number }[]): number[] {
  const d = nodes.map((n) => Math.hypot(n.x - at.x, n.y - at.y)), on = d.findIndex((v) => v < 1);
  if (on >= 0) return d.map((_, i) => (i === on ? 1 : 0));
  const w = d.map((v) => 1 / v ** 2), top = Math.max(...w);
  return w.map((v) => v / top);
}

// the marks of the ruler: every bar, or every 2, 4, 8… bars so that the numbers have room; in seconds without a tempo
export function marks(total: number, bpm: number, width: number): { at: number; label: string }[] {
  const unit = bpm > 0 ? 240 / bpm : 1, room = 46 / Math.max(1, width / Math.max(1, total));
  let step = 1;
  while (unit * step < room) step *= 2;
  const out = [];
  for (let i = 0; i * unit < total; i += step) out.push({ at: i * unit, label: bpm > 0 ? String(i + 1) : `${Math.floor((i * unit) / 60)}:${String(Math.floor(i * unit) % 60).padStart(2, "0")}` });
  return out;
}
export const snap = (t: number, bpm: number) => (bpm > 0 ? Math.max(0, Math.round((t * bpm) / 60) * (60 / bpm)) : Math.max(0, t));

export function selfTest(): void {
  const is = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`studioSong ${what}: ${JSON.stringify(a)}`); };
  is(peaksOf(new Float32Array([0, -0.5, 0.25, 0]), 2), [0.5, 0.25], "peaks");
  const h = new DataView(wavHeader(10).buffer); is([h.getUint32(4, true), h.getUint32(40, true), h.getUint32(24, true)], [76, 40, 48000], "wav");
  const flat = (n: number, v: number): Stereo => [new Float32Array(n).fill(v), new Float32Array(n).fill(v)];
  is([matchGain(flat(4, 0.5), flat(4, 0.25)), matchGain(flat(4, 0), flat(4, 1)), matchGain(flat(4, 1), flat(4, 0.01))], [2, 1, 4], "gain");
  const m = mixParts([{ data: flat(4, 0.8), gain: 1 }, { data: flat(2, 0.8), gain: 1 }, { data: flat(4, 9), gain: 0 }]);
  is([m[0].length, +m[0][0].toFixed(2), +m[0][3].toFixed(2)], [4, 0.98, 0.49], "mix");
  is(mixParts([{ data: flat(2, 0.5), gain: 1, at: 3 }])[0].join(), "0,0,0,0.5,0.5", "mix later");
  is([surfaceLevels({ x: 50, y: 50 }, [{ x: 50, y: 40 }, { x: 50, y: 70 }]), surfaceLevels({ x: 5, y: 5 }, [{ x: 5, y: 5 }, { x: 9, y: 9 }])], [[1, 0.25], [1, 0]], "surface");
  const cut = without(flat(100, 0.5), 40, 60, 10); is([cut[0].length, Math.min(...cut[0]) > 0.49, Math.max(...cut[0]) < 0.51], [70, true, true], "cut");
  const two = twice([Float32Array.from([1, 2, 3, 4, 5]), new Float32Array(5)], 1, 3, 0); is([...two[0]], [1, 2, 3, 2, 3, 4, 5], "twice"); is(Math.min(...twice(flat(100, 0.5), 40, 60, 10)[0]) > 0.49, true, "twice seam");
  is([marks(16, 120, 184).map((m) => m.label), marks(10, 0, 920).length, snap(1.1, 120)], [["1", "3", "5", "7"], 10, 1], "ruler");
  is(without(flat(100, 0.5), 0, 60, 10)[0].length, 40, "cut at the start");
}
