// Runs the rack processors (public/rack-worklet.js) outside the browser and checks what each one promises.
import { readFileSync } from "node:fs";
import { GATE_PATTERNS, roomImpulse, shapeMakeup, DRIVE_SHAPES, driveGain, sideGain } from "../lib/audio/Rack";

const SR = 48000, N = 128;
type Proc = { process(i: Float32Array[][], o: Float32Array[][]): boolean; port: { onmessage: (e: { data: unknown }) => void } };
const clock = { t: 0, f: 0 };
function load(): Map<string, new (o: unknown) => Proc> {
  const reg = new Map<string, new (o: unknown) => Proc>();
  class Base { port = { onmessage: () => {}, postMessage: () => {} }; }
  const code = readFileSync("public/rack-worklet.js", "utf8").replace(/\bcurrentTime\b/g, "clock.t").replace(/\bcurrentFrame\b/g, "clock.f");
  new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", "clock", code)(Base, (n: string, c: new (o: unknown) => Proc) => reg.set(n, c), SR, clock);
  return reg;
}
type Sound = (t: number, ch: number) => number;
export function rackKernelTest(): void {
  const reg = load();
  const run = (name: string, opt: object, init: Record<string, number>, x: Sound, sec: number, beat?: { beat: number; bpm: number }, during?: (p: Proc, block: number) => void) => {
    clock.t = clock.f = 0;
    const p = new (reg.get(name)!)({ processorOptions: { ...opt, init } });
    if (beat) p.port.onmessage({ data: { ...beat, at: 0 } });
    const blocks = Math.round((sec * SR) / N), out = [new Float32Array(blocks * N), new Float32Array(blocks * N)];
    for (let b = 0; b < blocks; b++) {
      during?.(p, b);
      const i = [0, 1].map((ch) => Float32Array.from({ length: N }, (_, k) => x((b * N + k) / SR, ch))), o = [new Float32Array(N), new Float32Array(N)];
      p.process([i], [o]);
      o.forEach((d, ch) => out[ch].set(d, b * N));
      clock.f += N; clock.t = clock.f / SR;
    }
    if (out.some((d) => d.some((v) => !Number.isFinite(v)))) throw new Error(`rack ${name} not finite`);
    return out;
  };
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`rack kernel: ${m}`); };
  const rms = (d: Float32Array, a: number, b: number) => { let s = 0; for (let i = a * SR | 0; i < b * SR; i++) s += d[i] ** 2; return Math.sqrt(s / ((b - a) * SR)); };
  const sin = (f: number, a: number): Sound => (t) => a * Math.sin(2 * Math.PI * f * t);
  const beats: Sound = (t) => Math.sin(2 * Math.PI * 180 * t) * 0.8 * Math.exp(-(t % 0.5) * 12); // a hit every half second
  const dB = (a: number, b: number) => 20 * Math.log10(a / b);

  // limiter: a sound far above the ceiling never passes it; CIBLE raises a quiet sound
  const lim = run("rack-dyn", { mode: "loud" }, { target: 0, punch: 0.5, ceil: -6 }, (t) => 1.6 * Math.sin(2 * Math.PI * 90 * t) * (t % 0.3 < 0.05 ? 1 : 0.2), 2);
  ok(lim[0].every((v) => Math.abs(v) <= 0.50119 + 1e-4), "ceiling");
  const quiet = sin(440, 0.05);
  ok(dB(rms(run("rack-dyn", { mode: "loud" }, { target: 0.5, punch: 0.5, ceil: -1 }, quiet, 6)[0], 5, 6), rms(run("rack-dyn", { mode: "loud" }, { target: 0, punch: 0.5, ceil: -1 }, quiet, 6)[0], 5, 6)) > 8, "loudness lift");
  // comp: the peaks come down against the body, the loudness stays
  const raw = run("rack-dyn", { mode: "comp" }, { thresh: 0, ratio: 1, gain: 0, attack: 0.004, release: 0.18, keep: 0 }, beats, 5)[0];
  const hits: Sound = (t) => beats(t, 0) * (t % 1 < 0.5 ? 1 : 0.15); // one strong, one weak
  const cmp = run("rack-dyn", { mode: "comp" }, { thresh: -40, ratio: 10, gain: 0, attack: 0.002, release: 0.05, keep: 0 }, hits, 6)[0];
  const flat = run("rack-dyn", { mode: "comp" }, { thresh: 0, ratio: 1, gain: 0, attack: 0.004, release: 0.18, keep: 0 }, hits, 6)[0];
  const gap = (d: Float32Array) => dB(rms(d, 5.02, 5.2), rms(d, 5.52, 5.7));
  const crest = (d: Float32Array) => { let p = 0; for (let i = 4 * SR; i < 5 * SR; i++) p = Math.max(p, Math.abs(d[i])); return dB(p, rms(d, 4, 5)); };
  ok(gap(cmp) < gap(flat) - 8 && Math.abs(dB(rms(cmp, 5, 6), rms(flat, 5, 6))) < 4 && cmp.every((v) => Math.abs(v) <= 1), `comp: gap ${gap(cmp).toFixed(1)} against ${gap(flat).toFixed(1)}, level ${dB(rms(cmp, 5, 6), rms(flat, 5, 6)).toFixed(1)}`);
  // transient: ATTAQUE sharpens, SUSTAIN at 0 empties the tail; both neutral = untouched
  const tr = (attack: number, sustain: number) => run("rack-dyn", { mode: "transient" }, { attack, sustain }, beats, 5)[0];
  ok(crest(tr(1, 0.5)) > crest(raw) + 1.5 && dB(rms(tr(0.25, 0), 4.3, 4.5), rms(raw, 4.3, 4.5)) < -3, "transient");
  ok(Math.abs(dB(rms(tr(0.25, 0.5), 4, 5), rms(raw, 4, 5))) < 0.05, "transient neutral");
  // multiband: the split adds back up to the input
  const mix: Sound = (t) => 0.02 * (Math.sin(2 * Math.PI * 250 * t) + Math.sin(2 * Math.PI * 4000 * t));
  const mb = run("rack-dyn", { mode: "multi" }, { lo: 0, mid: 0, hi: 0, gLo: 0, gMid: 0, gHi: 0 }, mix, 1)[0];
  ok([...mb].every((v, i) => Math.abs(v - mix(i / SR, 0)) < 1e-5), "multiband split");
  // comb: it sings the asked note, high ones included (the browser's own delay loop could not go above 344 Hz)
  for (const f of [110, 440, 880]) {
    const c = run("rack-comb", {}, { tune: f, reso: 0.95, damp: 0.3, move: 0, rate: 0, chord: 0, beats: 0 }, (t) => (t < 0.0005 ? 1 : 0), 0.6)[0];
    let best = 0, at = 0;
    for (let lag = Math.floor(SR / f / 1.4); lag < (SR / f) * 1.4; lag++) { let s = 0; for (let i = 2000; i < 8000; i++) s += c[i] * c[i + lag]; if (s > best) { best = s; at = lag; } }
    ok(Math.abs(at - SR / f) <= 1, `comb ${f} Hz: ${SR / at}`);
  }
  // gate: open on the beat, shut on the second half of the step, whatever the starting position
  const pats = { patterns: GATE_PATTERNS.map((p) => p.steps) };
  for (const start of [0, 0.4]) {
    const g = run("rack-gate", pats, { pattern: 0, depth: 1, width: 0.5, smooth: 0, rate: 99, beats: 0.5 }, () => 1, 2, { beat: start, bpm: 120 })[0];
    const v = (beat: number) => g[Math.round(((beat - start) / 2) * SR)];
    ok(v(2.1) > 0.98 && v(2.35) < 0.02 && v(2.6) > 0.98 && v(2.85) < 0.02, `gate grid ${start}`);
  }
  ok(run("rack-gate", pats, { pattern: 1, depth: 0, width: 0.5, smooth: 0, rate: 8, beats: 0 }, () => 1, 0.5)[0].every((v) => v > 0.999), "gate depth 0 is transparent");
  // glitch: REPEAT really loops the slice, for as long as it is held
  const noise = Float32Array.from({ length: SR * 6 }, (_, i) => Math.sin(i * i * 0.00001) * 0.5);
  const slice = Math.round(0.1 * SR);
  const gl = run("rack-glitch", {}, { time: 0.1, fb: 0.4, repeat: 0, reverse: 0, chance: 0, beats: 0 }, (t) => noise[Math.round(t * SR)] ?? 0, 5, undefined, (p, b) => { if (b === 375) p.port.onmessage({ data: { set: { repeat: 1 } } }); })[0];
  for (const t of [1.3, 4.2]) for (let i = 0; i < slice; i += 7) ok(Math.abs(gl[t * SR + i] - gl[t * SR + i + slice]) < 1e-3, `repeat ${t}`);
  ok(rms(gl, 4, 5) > 0.2, "repeat still sounds");
  // phaser: stable at full feedback, and it moves
  const ph = run("rack-phaser", {}, { depth: 1, fb: 0.9, width: 1, stages: 2, rate: 1, beats: 0 }, sin(900, 0.3), 3);
  ok(ph[0].every((v) => Math.abs(v) < 3) && [...Array(10)].map((_, i) => rms(ph[0], 1 + i / 10, 1.1 + i / 10)).sort((a, b) => a - b).every((v, i, a) => i || a[9] > v * 1.5), "phaser");

  const energy = (sec: number) => roomImpulse(SR, sec, 0.6)[0].reduce((s, v) => s + v * v, 0);
  ok(Math.abs(energy(0.3) / energy(6) - 1) < 1e-3, "room level");
  for (const f of DRIVE_SHAPES) for (const v of [0, 0.4, 1]) { const m = shapeMakeup(f, driveGain(v)); ok(m > 0.05 && m < 1.6, "drive makeup"); }
  ok(sideGain(1) === 1 && sideGain(0) === 0, "surround 100 % is untouched");
  ok(GATE_PATTERNS.every((p) => /^[x.]+$/.test(p.steps) && 16 % p.steps.length === 0), "gate patterns");
}
