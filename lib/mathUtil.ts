// The two clamps every module used to define for itself.
export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
