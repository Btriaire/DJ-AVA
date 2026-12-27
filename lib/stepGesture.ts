// The gestures of a sequencer key, as plain functions: drag up or down to change what it plays (silence at the bottom of the scale),
// the axis a drag locks to (so a slightly slanted drag never paints by accident), and the keys a horizontal drag passes over.
export const STEP_PX = 8; // pixels of drag per value
export const AXIS_LOCK_PX = 4;

// values run -1 (silence), 0, 1 ... n - 1, with no wrap, so silence stays reachable and the top stays the top
export function dragValue(start: number, dy: number, n: number): number {
  if (!(n >= 1)) return -1;
  const v = (Number.isFinite(start) ? Math.round(start) : -1) + Math.round(-(Number.isFinite(dy) ? dy : 0) / STEP_PX);
  return Math.max(-1, Math.min(n - 1, v));
}

export function lockAxis(dx: number, dy: number): "x" | "y" | null {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < AXIS_LOCK_PX) return null;
  return ax > ay ? "x" : "y";
}

// the indices from a to b, both included, in the order the pointer went (for painting a value along a row)
export function paintRange(a: number, b: number, count: number): number[] {
  if (!(count >= 1) || !Number.isFinite(a) || !Number.isFinite(b)) return [];
  const lo = Math.max(0, Math.min(count - 1, Math.round(a))), hi = Math.max(0, Math.min(count - 1, Math.round(b)));
  const out: number[] = [];
  for (let i = lo; lo <= hi ? i <= hi : i >= hi; i += lo <= hi ? 1 : -1) out.push(i);
  return out;
}

// the two digits a key shows: the slice number from 01, "--" for silence
export function sliceLabel(v: number): string {
  return v < 0 || !Number.isFinite(v) ? "--" : String(Math.floor(v) + 1).padStart(2, "0");
}
