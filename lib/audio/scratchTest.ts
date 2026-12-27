// Checks public/vinyl-worklet.js under Node. The "song" is a ramp: what comes out is the place of the needle.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile, technique } from "../scratchMath";

type Buf = Float32Array;
interface Vinyl { g: number; load(l: Buf, r: Buf, zero: number): void; play(m: object): void; grab(m: object): void; move(s: number): void; stop(): void; process(l: Buf, r: Buf, f: number): void }
export function scratchTest(): string[] {
  const fails: string[] = [], check = (ok: boolean, what: string) => { if (!ok) fails.push(what); };
  const box = {} as { VinylCore: new (sr: number) => Vinyl };
  new Function("exportsBox", readFileSync(join(process.cwd(), "public/vinyl-worklet.js"), "utf8"))(box);
  const SR = 48000, N = SR * 10, zero = SR * 5, ramp = Float32Array.from({ length: N }, (_, i) => (i - zero) / SR + 10);
  const run = (id: string, seconds: number, extra: object = {}) => {
    const t = technique(id)!, c = new box.VinylCore(SR), n = Math.round((seconds * SR) / 128) * 128, l = new Float32Array(n), r = new Float32Array(n);
    c.load(ramp, ramp, zero);
    c.play({ ...compile(t, 0.5), beat: 0, f0: 0, bps: 2, once: t.once, jump: t.jump, ...extra });
    for (let i = 0; i < n; i += 128) c.process(l.subarray(i, i + 128), r.subarray(i, i + 128), i);
    return { c, l };
  };
  const sec = (l: Buf, t: number) => l[Math.round(t * SR)] - 10; // the place heard at t seconds (120 bpm: a beat is 0.5 s)
  const baby = run("baby", 1).l;
  check(Math.abs(sec(baby, 0.125) - 0.125) < 0.002 && Math.abs(sec(baby, 0.375) - 0.125) < 0.002, `baby is half way, going then coming (${sec(baby, 0.125)})`);
  const fwd = run("forward", 1).l;
  check(sec(fwd, 0.125) > 0.1 && Math.abs(fwd[Math.round(0.4 * SR)]) < 1e-3, "forward hides the way back");
  const roll = run("roll1/2", 1).l;
  check(Math.abs(sec(roll, 0.1) - 0.1) < 0.002 && Math.abs(sec(roll, 0.35) - 0.1) < 0.002, "a roll plays the same moment again");
  check(Math.abs(roll[Math.round(0.2495 * SR)]) < 1, "the fader hides the jump of a roll");
  const cens = run("censor", 1).l;
  check(Math.abs(sec(cens, 0.6) + 0.6) < 0.002, "censor goes backwards at the speed of the song");
  const late = run("baby", 1, { beat: -1, once: true }).l;
  check(late[Math.round(0.4 * SR)] === 0 && sec(late, 0.625) > 0.1, "a solo waits for its bar");
  const h = run("baby", 0.2);
  h.c.stop(); const o = new Float32Array(1280); h.c.process(o, o.slice(), 9600);
  check(Math.abs(o[1279]) < 0.01, "let go, it stops at once");
  const c = new box.VinylCore(SR); c.load(ramp, ramp, zero); c.grab({ beat: 0, f0: 0, bps: 2 });
  const l = new Float32Array(SR - (SR % 128));
  for (let i = 0; i < l.length; i += 128) { if (i < SR / 2) c.move((i / SR) * 0.8); c.process(l.subarray(i, i + 128), l.slice(i, i + 128), i); }
  check(Math.abs(sec(l, 0.4) - 0.32) < 0.03, `the hand is followed (${sec(l, 0.4)})`);
  check(Math.abs(l[l.length - 1]) < 1e-3, "a still hand is silent");
  return fails;
}
