// Runnable check of the 6-operator FM engine (public/dx7-worklet.js) rendered offline: pitch, decay, brightness, release, scheduling, polyphony, algorithms, every patch
import { createRequire } from "module";
import { DX7_PATCHES, dx7Patch, type Dx7Patch } from "./dx7Patches";
import { DX7_ALGORITHMS, algorithmLayout } from "./dx7Algorithms";

type Engine = { setPatch(p: unknown): void; noteOn(m: number, v: number, id: number, at: number): void; noteOff(id: number, at: number): void; render(out: Float32Array, n: number): void; activeCount(): number };
const req = createRequire(process.cwd() + "/");
const core = req("./public/dx7-worklet.js") as { Dx7: new (sr: number) => Engine; ALGORITHMS: Record<number, { carriers: number[]; mods: Record<number, number[]>; fb: number }>; ALGORITHM_IDS: number[]; orderOf(a: unknown): number[] };

const SR = 44100;
function render(p: Dx7Patch, notes: { midi: number; vel?: number; at?: number; off?: number }[], sec: number): { out: Float32Array; dx: Engine } {
  const dx = new core.Dx7(SR);
  dx.setPatch(p);
  notes.forEach((n, i) => { dx.noteOn(n.midi, n.vel ?? 0.8, i + 1, n.at ?? 0); if (n.off !== undefined) dx.noteOff(i + 1, n.off); });
  const out = new Float32Array(Math.round(sec * SR));
  for (let i = 0; i < out.length; i += 128) dx.render(out.subarray(i, Math.min(out.length, i + 128)), Math.min(128, out.length - i));
  return { out, dx };
}
const rms = (x: Float32Array, a: number, b: number) => { let s = 0; const i0 = Math.round(a * SR), i1 = Math.round(b * SR); for (let i = i0; i < i1; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, i1 - i0)); };
const peak = (x: Float32Array) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return m; };
function goertzel(x: Float32Array, a: number, b: number, f: number): number {
  const i0 = Math.round(a * SR), i1 = Math.round(b * SR), w = (2 * Math.PI * f) / SR, c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = i0; i < i1; i++) { const s = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i - i0)) / (i1 - i0))) + c * s1 - s2; s2 = s1; s1 = s; }
  return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / (i1 - i0);
}
// the share of the energy that sits in the sample-to-sample difference: a cheap brightness
const bright = (x: Float32Array, a: number, b: number) => { let d = 0, e = 1e-12; const i0 = Math.round(a * SR), i1 = Math.round(b * SR); for (let i = i0 + 1; i < i1; i++) { const q = x[i] - x[i - 1]; d += q * q; e += x[i] * x[i]; } return d / e; };

export function dx7EngineTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  // algorithms: carriers, every operator wired, modulators evaluated before what they feed
  const carriers: Record<number, number> = { 1: 2, 2: 2, 5: 3, 7: 2, 8: 2, 9: 2, 16: 1, 17: 1, 22: 4, 31: 5, 32: 6 };
  for (const [id, n] of Object.entries(carriers)) check(core.ALGORITHMS[Number(id)]?.carriers.length === n, `algorithm ${id}: ${n} carriers`);
  check(core.ALGORITHM_IDS.length === Object.keys(carriers).length, "the offered algorithms are the ones checked here");
  for (const id of core.ALGORITHM_IDS) {
    const a = core.ALGORITHMS[id];
    const order = core.orderOf(a);
    const heard = new Set<number>(a.carriers);
    const feeds = new Set<number>(Object.values(a.mods).flat());
    check([1, 2, 3, 4, 5, 6].every((o) => heard.has(o) || feeds.has(o)), `algorithm ${id}: every operator is heard or modulates one`);
    check(order.length === 6 && new Set(order).size === 6, `algorithm ${id}: order lists the six operators`);
    check(Object.entries(a.mods).every(([t, ms]) => ms.every((m) => order.indexOf(m) < order.indexOf(Number(t)))), `algorithm ${id}: modulators come before their targets`);
  }

  // the table the panel draws from is the one the engine plays
  check(JSON.stringify(DX7_ALGORITHMS) === JSON.stringify(core.ALGORITHMS), "the panel's algorithm table equals the worklet's");
  for (const id of core.ALGORITHM_IDS) {
    const lay = algorithmLayout(DX7_ALGORITHMS[id]);
    check(lay.nodes.length === 6 && new Set(lay.nodes.map((n) => n.op)).size === 6, `layout ${id}: six operators`);
    check(lay.nodes.filter((n) => n.carrier).every((n) => n.row === lay.rows - 1), `layout ${id}: carriers on the bottom row`);
    check(lay.edges.every((e) => lay.nodes.find((n) => n.op === e.from)!.row < lay.nodes.find((n) => n.op === e.to)!.row), `layout ${id}: every modulator sits above what it feeds`);
  }

  // E.PIANO 1, A4: pitch, decay, brightness falling as the note dies (the FM electric piano)
  const ep = dx7Patch("epiano1");
  const { out: a4 } = render(ep, [{ midi: 69, vel: 0.8, off: 3 }], 4);
  const f0 = goertzel(a4, 0.2, 0.6, 440);
  check(f0 > 3 * goertzel(a4, 0.2, 0.6, 330) && f0 > 3 * goertzel(a4, 0.2, 0.6, 560), "e.piano A4: the strongest partial is 440 Hz");
  check(rms(a4, 0.1, 0.2) > 1.5 * rms(a4, 1.5, 1.6), `e.piano decays: ${rms(a4, 0.1, 0.2).toFixed(4)} then ${rms(a4, 1.5, 1.6).toFixed(4)}`);
  check(bright(a4, 0.02, 0.08) > 1.3 * bright(a4, 1.0, 1.2), `e.piano gets darker: ${bright(a4, 0.02, 0.08).toFixed(5)} then ${bright(a4, 1.0, 1.2).toFixed(5)}`);
  check(rms(a4, 3.5, 3.9) < 0.02 * rms(a4, 0.1, 0.3), "after the key is released the note dies away");
  check(![...a4].some((v) => !Number.isFinite(v)), "no NaN");

  // pitch follows the keyboard
  const { out: a5 } = render(ep, [{ midi: 81, off: 3 }], 2);
  check(goertzel(a5, 0.2, 0.6, 880) > 3 * goertzel(a5, 0.2, 0.6, 440), "an octave up is 880 Hz");

  // velocity: harder is louder and brighter
  const soft = render(ep, [{ midi: 69, vel: 0.2, off: 2 }], 1).out, hard = render(ep, [{ midi: 69, vel: 1, off: 2 }], 1).out;
  check(rms(hard, 0.02, 0.2) > 1.2 * rms(soft, 0.02, 0.2), "velocity: louder");
  check(bright(hard, 0.01, 0.1) > bright(soft, 0.01, 0.1), "velocity: brighter");

  // organ (algorithm 32): steady, with the partials of its drawbars
  const org = render(dx7Patch("organ"), [{ midi: 57, off: 3 }], 3).out;
  check(Math.abs(rms(org, 0.5, 0.6) - rms(org, 2.0, 2.1)) < 0.1 * rms(org, 0.5, 0.6), "organ holds its level");
  const g = (f: number) => goertzel(org, 0.5, 0.9, f);
  check(g(110) > 0.1 * g(220) && g(440) > 0.3 * g(220) && g(660) > 0.05 * g(220) && g(330) < 0.2 * g(220), "organ partials: the sub octave, 1x, 2x and 3x of A3, and nothing in between");

  // a note scheduled at 0.5 s is silent before and sounds after
  const late = render(ep, [{ midi: 60, at: 0.5, off: 2 }], 1.2).out;
  check(rms(late, 0, 0.499) === 0 && rms(late, 0.55, 0.7) > 0.001, "a scheduled note starts when told, to the sample");

  // polyphony: more notes than voices, no blow-up
  const many = render(ep, Array.from({ length: 24 }, (_, i) => ({ midi: 48 + i, vel: 0.9, at: i * 0.01 })), 1);
  check(many.dx.activeCount() <= 16, `at most 16 voices: ${many.dx.activeCount()}`);
  check(peak(many.out) < 2 && ![...many.out].some((v) => !Number.isFinite(v)), `24 notes at once stay in range (peak ${peak(many.out).toFixed(2)})`);

  // every patch: sounds, stays in range, ends after release
  for (const p of DX7_PATCHES) {
    const r = render(p, [{ midi: 60, vel: 0.8, off: 1.5 }, { midi: 67, vel: 0.8, off: 1.5 }, { midi: 72, vel: 0.8, off: 1.5 }], 5);
    const pk = peak(r.out);
    check(pk > 0.05 && pk < 1.2, `${p.id}: peak ${pk.toFixed(2)} between 0.05 and 1.2`);
    check(![...r.out].some((v) => !Number.isFinite(v)), `${p.id}: no NaN`);
    check(rms(r.out, 4.5, 5) < 0.02 * pk, `${p.id}: silent after release (${rms(r.out, 4.5, 5).toFixed(4)})`);
    check(core.ALGORITHM_IDS.includes(p.algorithm) && p.name.length <= 10, `${p.id}: an offered algorithm, a name that fits the display`);
  }
  check(new Set(DX7_PATCHES.map((p) => p.id)).size === DX7_PATCHES.length && DX7_PATCHES.length >= 12, "twelve patches or more, ids unique");
  return fails;
}
