// DOUCEUR: one knob 0..1 for what the old DOUCE switch did, and further. 0 touches nothing (the module even leaves the graph);
// 0.5 is exactly the old DOUCE (the module's own cutoff, -30 dB threshold, ratio 4, 85 % gain, the shared room, the original under it at
// the module's bed level); beyond 0.5 the sound closes more (cutoff down to a third octave-steps, ratio 6, more room, more original kept).
export interface SoftSettings {
  bypass: boolean; // true at 0: no filter and no compressor in the signal path
  cutoff: number; // Hz of the low-pass
  threshold: number; // dB of the slow glue compressor
  ratio: number;
  gain: number; // output gain
  space: number; // how far the stem's reverb send and FX return are raised to the shared room (1 = the old DOUCE)
  bed: number; // share of the module's bed level the original keeps under it when replaced (1 = the old DOUCE)
}

export function softLaw(amount: number, cutoffAtOld: number): SoftSettings {
  const s = Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 0;
  const old = Math.max(200, Math.min(20000, cutoffAtOld));
  const a = Math.min(1, s * 2); // 0..1 up to the old DOUCE
  const e = Math.max(0, s * 2 - 1); // 0..1 beyond it
  return {
    bypass: s === 0,
    cutoff: 20000 * Math.pow(old / 20000, a) * Math.pow(0.125, e), // a log sweep: the same ear distance per step, three octaves further at 1
    threshold: -30 * a - 6 * e,
    ratio: 1 + 3 * a + 2 * e,
    gain: 1 - 0.15 * a - 0.1 * e,
    space: a + 0.5 * e,
    bed: a + 0.6 * e,
  };
}
