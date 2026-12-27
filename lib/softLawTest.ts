// Fixed contract of the softness law: nothing at 0, exactly the old DOUCE at 0.5, deeper beyond, smooth everywhere
import { softLaw } from "./softLaw";

export function softLawTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;
  const off = softLaw(0, 2800), old = softLaw(0.5, 2800), full = softLaw(1, 2800);
  check(off.bypass && off.cutoff === 20000 && off.threshold === 0 && off.ratio === 1 && off.gain === 1 && off.space === 0 && off.bed === 0, "0: bypass, nothing touched");
  check(!softLaw(0.001, 2800).bypass, "the slightest amount leaves the bypass");
  check(!old.bypass && near(old.cutoff, 2800) && near(old.threshold, -30) && near(old.ratio, 4) && near(old.gain, 0.85) && near(old.space, 1) && near(old.bed, 1), "0.5: the old DOUCE switch, value for value");
  check(near(full.cutoff, 350, 1e-6) && near(full.threshold, -36) && near(full.ratio, 6) && near(full.gain, 0.75) && near(full.space, 1.5) && near(full.bed, 1.6), "1: three octaves lower, deeper compression, more room, more original");
  let mono = true; let prev = softLaw(0, 2800);
  for (let s = 0.02; s <= 1.0001; s += 0.02) { const x = softLaw(s, 2800); if (!(x.cutoff < prev.cutoff && x.threshold < prev.threshold && x.ratio > prev.ratio && x.gain < prev.gain && x.bed > prev.bed && x.space > prev.space)) mono = false; prev = x; }
  check(mono, "every step is softer than the one before, no jump at 0.5");
  check(near(softLaw(0.25, 2800).cutoff, Math.sqrt(20000 * 2800), 1e-6), "a quarter of the way: the geometric mean cutoff");
  check(softLaw(-3, 2800).bypass && near(softLaw(9, 2800).cutoff, 350, 1e-6) && softLaw(Number.NaN, 2800).bypass, "out of range and NaN are clamped");
  check(near(softLaw(0.5, 1500).cutoff, 1500) && near(softLaw(0.5, 99999).cutoff, 20000) && near(softLaw(0.5, 5).cutoff, 200), "each module's own cutoff, bounded");
  return fails;
}
