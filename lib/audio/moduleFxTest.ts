// Fixed contract of the module effects: the generated impulse (no audio context)
import { impulseResponse } from "./moduleFx";

export function moduleFxTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const ir = impulseResponse(44100, 1, 3);
  check(ir.length === 2 && ir[0].length === 44100 && ir[1].length === 44100, "stereo, one second long");
  check(ir.every((c) => c.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)), "finite, within -1..1");
  const rms = (c: Float32Array, a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += c[i] * c[i]; return Math.sqrt(s / (b - a)); };
  check(rms(ir[0], 2000, 6000) > 4 * rms(ir[0], 36000, 40000), "the tail fades");
  check(rms(ir[0], 0, 44100) > 0.01, "it is not silent");
  let same = true; for (let i = 0; i < 4000; i++) if (ir[0][i] !== ir[1][i]) same = false;
  check(!same, "the two channels differ (a wide tail)");
  check(JSON.stringify(Array.from(impulseResponse(8000, 0.2, 2, 7)[0].slice(0, 50))) === JSON.stringify(Array.from(impulseResponse(8000, 0.2, 2, 7)[0].slice(0, 50))), "deterministic for a seed");
  check(impulseResponse(8000, 0.2, 2, 7)[0][200] !== impulseResponse(8000, 0.2, 2, 8)[0][200], "another seed, another tail");
  check(impulseResponse(8000, -5, -1).every((c) => c.length >= 1), "bad parameters do not crash");
  return fails;
}
