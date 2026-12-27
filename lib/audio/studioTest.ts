// Checks the DSP of public/studio-worklet.js under Node: its cores run without Web Audio
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createKFilterCoefficients } from "./loudness";

type Buf = Float32Array;
interface Step { set(m: object): void; process(a: Buf, b: Buf, c: Buf, d: Buf, frame: number): void }
interface Final { set(m: object): void; process(a: Buf, b: Buf, c: Buf, d: Buf, e: Buf, f: Buf, frame: number): void; meter: Record<string, number>; read(s: number, n: number): [Buf, Buf]; lim: { delay: number } }
const SR = 48000;

export function studioTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, what: string) => { if (!ok) fails.push(what); };
  const box = {} as { StepFxCore: new (sr: number) => Step; FinalCore: new (sr: number, k: object, mem: number) => Final };
  new Function("exportsBox", readFileSync(join(process.cwd(), "public/studio-worklet.js"), "utf8"))(box);
  const sine = (n: number, f: number, a: number, ph = 0) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR + ph));
  const peak = (b: Buf, from = 0, to = b.length) => { let m = 0; for (let i = from; i < to; i++) m = Math.max(m, Math.abs(b[i])); return m; };
  const jumpiest = (b: Buf, from: number, to: number) => { let m = 0; for (let i = from + 1; i < to; i++) m = Math.max(m, Math.abs(b[i] - b[i - 1])); return m; };

  const final = (x: Buf, y: Buf, set: object, mem = 5) => {
    const c = new box.FinalCore(SR, createKFilterCoefficients(SR), mem); c.set(set);
    const l = new Float32Array(x.length), r = new Float32Array(x.length);
    for (let i = 0; i + 128 <= x.length; i += 128) c.process(x.subarray(i, i + 128), y.subarray(i, i + 128), x.subarray(i, i + 128), y.subarray(i, i + 128), l.subarray(i, i + 128), r.subarray(i, i + 128), i);
    return { c, l, r };
  };
  const N = SR * 4 - ((SR * 4) % 128);
  // 997 Hz at -23 dBFS in both channels reads -23 LUFS (EBU Tech 3341); nothing is changed on the way but the delay
  const ref = sine(N, 997, 10 ** (-23 / 20)), a = final(ref, ref, { limit: true, ceil: 0.89 }), d = a.c.lim.delay;
  check(Math.abs(a.c.meter.i + 23) < 0.15 && Math.abs(a.c.meter.s + 23) < 0.15, `loudness ${a.c.meter.i}`);
  let off = 0; for (let i = d; i < N; i++) off = Math.max(off, Math.abs(a.l[i] - ref[i - d]));
  check(off < 1e-6, `a quiet sound comes out as it went in (${off})`);
  check(a.c.meter.corr > 0.95, "mono correlation");
  // the memory gives back what was heard
  const [m] = a.c.read(N - 5000, 5000); check(m.every((v, i) => v === a.l[N - 5000 + i]), "memory");
  const q = new Float32Array(128); a.c.process(q, q, q, q, q.slice(), q.slice(), N + 1000);
  const [z] = a.c.read(N - 100, 1100); check(z[50] === a.l[N - 50] && peak(z, 100, 1100) === 0, "a pause is silence in the memory, not a new start");
  // 12 dB too loud with hard starts: never above the ceiling, also between the samples (a 12 kHz sine at 45 degrees hides 3 dB)
  const hot = sine(N, 12000, 2, Math.PI / 4); for (let i = 0; i < N; i++) if (Math.floor(i / 6000) % 2) hot[i] = 0;
  const h = final(hot, hot, { limit: true, ceil: 0.89 });
  check(peak(h.l) <= 0.89 * 0.74, `true peak ${peak(h.l)}`); // samples at 0.707 of the real peak
  const kick = Float32Array.from({ length: N }, (_, i) => (i % 24000 < 4000 ? 3 * Math.sin(i * 0.008) : 0));
  check(peak(final(kick, kick, { limit: true, ceil: 0.89 }).l) <= 0.8901, "loud kicks stay under the ceiling");
  // width 0 = mono; mono bass keeps a high side
  const w = final(sine(N, 500, 0.3), sine(N, 700, 0.3), { width: 0 }); check(Math.abs(w.l[N - 200] - w.r[N - 200]) < 1e-3, "width 0 is mono");
  const low = sine(N, 40, 0.3), inv = low.map((v) => -v); check(peak(final(low, inv, { mono: 1 }).l, N / 2) < 0.12, "side bass removed");

  const L = 6000, step = (x: Buf, lane: number, on: boolean, amt = 1) => {
    const c = new box.StepFxCore(SR), steps = new Uint8Array(128); if (lane >= 0) for (let s = 0; s < 16; s++) steps[lane * 16 + s] = s % 2;
    c.set({ on, steps, amt: new Float32Array(8).fill(amt), clock: { run: true, t0: 0, len: L } });
    const l = new Float32Array(x.length), r = new Float32Array(x.length);
    for (let i = 0; i + 128 <= x.length; i += 128) c.process(x.subarray(i, i + 128), x.subarray(i, i + 128), l.subarray(i, i + 128), r.subarray(i, i + 128), i);
    return { l, r };
  };
  const s = sine(N, 220, 0.5), same = (o: Buf, from: number, to: number) => { for (let i = from; i < to; i++) if (Math.abs(o[i] - s[i]) > 1e-3) return false; return true; };
  check(same(step(s, 0, false).l, 0, N - 128) && same(step(s, -1, true).l, 0, N - 128), "step fx off or empty: nothing changes");
  const gate = step(s, 0, true).l; check(peak(gate, L + 1500, 2 * L - 10) < 0.01 && same(gate, 2 * L + 1500, 3 * L - 10), "gate shuts its step only");
  const rev = step(s, 3, true).l; let back = 0; for (let i = 1500; i < L; i++) back = Math.max(back, Math.abs(rev[L + i] - s[L - 1 - i])); check(back < 1e-2, `reverse ${back}`);
  const rep = step(s, 2, true, 0).l; let again = 0; for (let i = 1500; i < 3000; i++) again = Math.max(again, Math.abs(rep[L + 3000 + i] - s[L + i])); check(again < 1e-2, `repeat ${again}`);
  for (const lane of [0, 2, 3, 4, 6]) { const j = jumpiest(step(s, lane, true, 0.7).l, 100, N - 128); check(j < 0.06, `lane ${lane} clicks (${j})`); }
  const imp = new Float32Array(N); imp[L + 2000] = 1; const ec = step(imp, 7, true).l; check(Math.abs(ec[L + 2000 + 3 * L]) > 0.3 && peak(ec, N - 6000, N - 128) < 0.2, "echo rings and dies");
  for (let lane = 0; lane < 8; lane++) check(step(s, lane, true, 1).l.every(Number.isFinite), `lane ${lane} finite`);
  return fails;
}
