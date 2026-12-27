// Checks the DSP of public/mutable-worklet.js under Node: its cores run without Web Audio
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Buf = Float32Array;
interface Clouds { p: Record<string, number | boolean>; set(p: object): void; trig(f: number): void; process(a: Buf, b: Buf, c: Buf, d: Buf, frame: number): void; view(): { peaks: number[]; grains: number[][] } }
interface Rings { set(p: object): void; strike(e: { frame: number; hz: number; vel: number }): void; process(a: Buf, b: Buf, c: Buf, d: Buf, frame: number): void }
interface Warps { set(p: object): void; process(...b: Buf[]): void }
const SR = 48000;

export function mutableTest(log = false): string[] {
  const fails: string[] = [], check = (ok: boolean, what: string) => { if (log) console.log(ok ? "ok  " : "FAIL", what); if (!ok) fails.push(what); };
  const box = {} as { CloudsCore: new (sr: number, r: () => number) => Clouds; RingsCore: new (sr: number, r: () => number) => Rings; WarpsCore: new () => Warps };
  new Function("exportsBox", readFileSync(join(process.cwd(), "public/mutable-worklet.js"), "utf8"))(box);
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const len = (sec: number) => Math.round((sec * SR) / 128) * 128;
  const sine = (n: number, f: number, a: number) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));
  const peak = (b: Buf, a = 0, z = b.length) => { let m = 0; for (let i = a; i < z; i++) m = Math.max(m, Math.abs(b[i])); return m; };
  const rms = (b: Buf, a = 0, z = b.length) => { let s = 0; for (let i = a; i < z; i++) s += b[i] * b[i]; return Math.sqrt(s / (z - a)); };
  const jump = (b: Buf, a = 0, z = b.length) => { let m = 0; for (let i = a + 1; i < z; i++) m = Math.max(m, Math.abs(b[i] - b[i - 1])); return m; };
  // how much of one frequency is in a piece of sound (Goertzel over a Hann window)
  const at = (b: Buf, f: number, a: number, n: number) => { let x = 0, y = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), t = (2 * Math.PI * f * i) / SR; x += b[a + i] * w * Math.cos(t); y += b[a + i] * w * Math.sin(t); } return (4 * Math.hypot(x, y)) / n; };
  const run = (n: number, fn: (s: (b: Buf) => Buf, i: number) => void) => { for (let i = 0; i < n; i += 128) fn((b) => b.subarray(i, i + 128), i); };
  const cloud = (x: Buf, set: object, more?: (c: Clouds, i: number) => void) => { const c = new box.CloudsCore(SR, rand), l = new Float32Array(x.length), r = new Float32Array(x.length); c.set(set); run(x.length, (s, i) => { more?.(c, i); c.process(s(x), s(x), s(l), s(r), i); }); return { c, l, r }; };
  const N = len(3), tone = sine(N, 440, 0.5), S = SR * 2;

  const same = cloud(tone, { reverb: 0, jitter: 0, spread: 0 });
  check(at(same.l, 440, S, 16384) > 0.1 && peak(same.l) <= 1, `cloud keeps the pitch ${at(same.l, 440, S, 16384).toFixed(3)} peak ${peak(same.l).toFixed(2)}`);
  const up = cloud(tone, { reverb: 0, pitch: 12, jitter: 0 });
  check(at(up.l, 880, S, 16384) > 0.1 && at(up.l, 440, S, 16384) < at(up.l, 880, S, 16384) * 0.1, "one octave up");
  check(jump(same.l, S) < 0.2 && jump(up.l, S) < 0.3, `no click ${jump(same.l, S).toFixed(3)} ${jump(up.l, S).toFixed(3)}`);
  const cut = Float32Array.from(tone, (v, i) => (i < SR ? v : 0)), ice = cloud(cut, { reverb: 0 }, (c, i) => { if (i === len(1)) c.set({ freeze: true }); });
  check(rms(ice.l, SR * 2) > 0.05, `frozen, the sound goes on after the song stops ${rms(ice.l, SR * 2).toFixed(3)}`);
  check(rms(cloud(cut, { reverb: 0, position: 0, size: 0.2, jitter: 0 }).l, SR * 2) < 1e-4, "not frozen, it follows the song into silence");
  const beat = cloud(tone, { reverb: 0, auto: false, density: 0, size: 0.1, texture: 0.9 }, (c, i) => { if (i % 24064 === 0) c.trig(i); });
  check(rms(beat.l, S + 1000, S + 2500) > 0 && beat.l.slice(24064 * 4 + 3000, 24064 * 5 - 200).every((v) => Math.abs(v) < 1e-6) && peak(beat.l, 24064 * 4, 24064 * 4 + 1500) > 0.1, "one grain per step, silence between them");
  const wild = cloud(tone, { feedback: 1, reverb: 1, density: 1, texture: 1, spread: 1 });
  check(wild.l.every(Number.isFinite) && peak(wild.l) <= 1 && peak(wild.r) <= 1, `everything at full stays bounded ${peak(wild.l).toFixed(2)}`);
  check(same.c.view().peaks.length === 128 && same.c.view().grains.every((g) => g[0] >= 0 && g[0] <= 1), "the picture of the memory");

  const silence = new Float32Array(N), ring = (x: Buf, set: object, hits: { frame: number; hz: number; vel: number }[]) => { const c = new box.RingsCore(SR, rand), l = new Float32Array(x.length), r = new Float32Array(x.length); c.set({ reverb: 0, volume: 1, ...set }); for (const h of hits) c.strike(h); run(x.length, (s, i) => c.process(s(x), s(x), s(l), s(r), i)); return { l, r }; };
  const levels: number[] = [];
  for (const hz of [55, 110, 220, 440, 880, 1760]) {
    const b = ring(silence, { damping: 0.45 }, [{ frame: 100, hz, vel: 1 }]), near = [hz - 9, hz, hz + 9].map((f) => at(b.l, f, 4800, 16384));
    levels.push(peak(b.l));
    check(near[1] > near[0] * 1.5 && near[1] > near[2] * 1.5 && peak(b.l, 0, 90) === 0, `string at ${hz} Hz, peak ${peak(b.l).toFixed(3)}, late ${rms(b.l, S).toFixed(4)}`);
  }
  check(Math.max(...levels) / Math.min(...levels) < 4, `even levels ${levels.map((v) => v.toFixed(2)).join(" ")}`);
  const dry = ring(silence, { damping: 0.05 }, [{ frame: 0, hz: 220, vel: 1 }]), long = ring(silence, { damping: 0.9 }, [{ frame: 0, hz: 220, vel: 1 }]);
  check(rms(dry.l, SR) < rms(long.l, SR) * 0.05, `damping ${rms(dry.l, SR).toFixed(5)} ${rms(long.l, SR).toFixed(4)}`);
  const noise = Float32Array.from({ length: N }, () => (rand() * 2 - 1) * 0.4), sung = ring(noise, { song: 1, chord: [110, 165, 220, 262], damping: 0.7 }, []);
  check(at(sung.l, 220, S, 16384) > at(sung.l, 240, S, 16384) * 2 && peak(sung.l) <= 1 && rms(sung.l, S) > 0.03, `the song makes the chord ring ${rms(sung.l, S).toFixed(3)}`);
  const all = ring(noise, { song: 1, damping: 1, brightness: 1, structure: 0.95, reverb: 1 }, Array.from({ length: 40 }, (_, i) => ({ frame: i * 3000, hz: 60 * 1.1 ** (i % 30), vel: 1 })));
  check(all.l.every(Number.isFinite) && peak(all.l) <= 1, "all knobs at full stays bounded");

  const other = sine(N, 300, 0.5), cross = (algo: number, timbre: number, a = tone, b = other) => { const c = new box.WarpsCore(), l = new Float32Array(N), r = new Float32Array(N); c.set({ algo, timbre }); run(N, (s) => c.process(s(a), s(a), s(b), s(b), s(l), s(r))); return l; };
  const rm = cross(3, 0);
  check(at(rm, 740, S, 16384) > at(rm, 440, S, 16384) * 5 && at(rm, 140, S, 16384) > at(rm, 300, S, 16384) * 5, "ring modulation: sum and difference of the two sounds");
  for (let k = 0; k <= 5; k += 0.5) { const o = cross(k, 0.5); check(o.every(Number.isFinite) && peak(o, S) < 1.6 && rms(o, S) > 0.03, `algorithm ${k} level ${rms(o, S).toFixed(3)} peak ${peak(o, S).toFixed(2)}`); }
  check(rms(cross(3, 0.5, tone, silence), S) < 0.001, "ring modulation needs both sounds");
  if (log) { const t = (name: string, fn: () => void) => { const a = performance.now(); fn(); console.log(name, `${(((performance.now() - a) / 3000) * 100).toFixed(1)} % of real time`); }; t("clouds full", () => cloud(tone, { density: 1 })); t("rings busy", () => ring(noise, { song: 1, damping: 0.9, reverb: 0.5 }, Array.from({ length: 40 }, (_, i) => ({ frame: i * 3000, hz: 60 * 1.1 ** (i % 30), vel: 1 })))); t("warps", () => cross(2.5, 0.5)); }
  return fails;
}
