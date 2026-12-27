// The Gel module, the parts without sound hardware: a pad that loops without a seam, and the way from a key to another
export interface Pcm { l: Float32Array; r: Float32Array }
export const rms = (b: Pcm): number => { let s = 0; for (let i = 0; i < b.l.length; i++) s += b.l[i] * b.l[i] + b.r[i] * b.r[i]; return Math.sqrt(s / Math.max(1, 2 * b.l.length)); };
// the end is laid over the beginning at equal power: the two never look alike, so the level stays even; `level` is the loudness wanted (rms), never over 0.9
export function loopOf(b: Pcm, fold: number, level: number): Pcm {
  const n = b.l.length - fold, one = (x: Float32Array) => {
    const y = x.slice(0, n);
    for (let i = 0; i < fold; i++) { const a = ((i + 0.5) / fold) * (Math.PI / 2); y[i] = x[i] * Math.sin(a) + x[n + i] * Math.cos(a); }
    return y;
  };
  const out = { l: one(b.l), r: one(b.r) }, now = rms(out);
  let peak = 0; for (const x of [out.l, out.r]) for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = now > 0 ? Math.min(level / now, 0.9 / peak) : 0;
  for (const x of [out.l, out.r]) for (let i = 0; i < n; i++) x[i] *= g;
  return out;
}
// shortest way in semitones between two Camelot keys: one step on the wheel is a fifth; 8A and 8B hold the same notes
export function semisTo(from?: string, to?: string): number {
  const a = parseInt(from ?? "", 10), b = parseInt(to ?? "", 10);
  return a && b ? ((((7 * (b - a)) % 12) + 18) % 12) - 6 : 0;
}
// the passage through the pad, k from 0 to 1: the song that leaves, the pad, how far its pitch has slid, and when the next song starts
export const LEAVES = 0.4, ENTERS = 0.65;
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export const passage = (k: number) => ({ xf: ease((k - 0.12) / (LEAVES - 0.12)), pad: k < ENTERS ? ease(k / 0.15) : 1 - ease((k - ENTERS) / (1 - ENTERS)), slide: ease((k - LEAVES) / (ENTERS - LEAVES)) });

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`gelMath: ${what}`); };
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const noise = () => Float32Array.from({ length: 48000 }, rnd), src = { l: noise(), r: noise() }, out = loopOf(src, 8000, 0.1);
  must(out.l.length === 40000 && Math.abs(rms(out) - 0.1) < 1e-3, "length and loudness");
  const part = (a: number, b: number) => rms({ l: out.l.slice(a, b), r: out.r.slice(a, b) });
  must(Math.abs(part(0, 8000) / part(12000, 40000) - 1) < 0.05, "no hollow at the seam");
  const ramp = { l: Float32Array.from({ length: 1000 }, (_, i) => i / 1000), r: new Float32Array(1000) }, lap = loopOf(ramp, 100, 9);
  must(Math.abs(lap.l[0] - lap.l[899]) < 0.02, "the loop meets itself");
  must(rms(loopOf({ l: new Float32Array(100), r: new Float32Array(100) }, 10, 0.1)) === 0, "silence stays silent");
  must(semisTo("8A", "9A") === -5 && semisTo("8A", "3A") === 1 && semisTo("8A", "8B") === 0 && semisTo(undefined, "8B") === 0 && semisTo("1A", "7A") === -6, "keys");
  must(passage(0).pad === 0 && passage(LEAVES).xf === 1 && passage(LEAVES).pad === 1 && passage(ENTERS).slide === 1 && passage(ENTERS).pad === 1 && passage(1).pad === 0, "passage");
}
