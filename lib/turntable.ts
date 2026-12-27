// The geometry of a club turntable, in millimetres on its 453 x 353 mm chassis
export const TT = { w: 453, h: 353, cx: 176, cy: 176, platter: 166, record: 151, label: 50, px: 372, py: 88, arm: 230, first: 146, last: 60 };
const PC = Math.hypot(TT.px - TT.cx, TT.py - TT.cy), TO_SPINDLE = Math.atan2(TT.cy - TT.py, TT.cx - TT.px);
export const REST = (102 * Math.PI) / 180; // the arm on its rest, right of the platter
export const TURN = 1.8; // seconds in a turn at 33 1/3

// where the arm points (radians, clockwise from the right) for a needle at r mm from the spindle, and back
export const armAt = (r: number): number => TO_SPINDLE - Math.acos((PC * PC + TT.arm * TT.arm - r * r) / (2 * PC * TT.arm));
export const radiusAt = (a: number): number => Math.sqrt(PC * PC + TT.arm * TT.arm - 2 * PC * TT.arm * Math.cos(TO_SPINDLE - a));
// place in the song (0..1) <-> groove
export const grooveOf = (k: number): number => TT.first - Math.max(0, Math.min(1, k)) * (TT.first - TT.last);
export const placeOf = (r: number): number | null => (r > TT.first + 14 ? null : Math.max(0, Math.min(1, (TT.first - r) / (TT.first - TT.last))));

// how loud each groove is, 0..1: loud passages are cut wider and catch more light
export function grooveLoudness(peaks: ArrayLike<number>, n: number): number[] {
  const out = Array.from({ length: n }, (_, i) => { const a = Math.floor((i * peaks.length) / n), b = Math.max(a + 1, Math.floor(((i + 1) * peaks.length) / n)); let s = 0; for (let k = a; k < b; k++) s += Math.abs(peaks[k] ?? 0); return s / (b - a); });
  const top = Math.max(...out, 0);
  return top > 0 ? out.map((v) => v / top) : out;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`turntable: ${what}`); };
  for (const r of [60, 100, 146]) {
    const a = armAt(r), x = TT.px + TT.arm * Math.cos(a) - TT.cx, y = TT.py + TT.arm * Math.sin(a) - TT.cy;
    must(Math.abs(Math.hypot(x, y) - r) < 1e-6 && Math.abs(radiusAt(a) - r) < 1e-6, `needle on the groove ${r}`);
  }
  must(radiusAt(REST) > TT.platter + 10 && placeOf(radiusAt(REST)) === null, "the rest is off the platter");
  must(Math.abs((placeOf(grooveOf(0.3)) ?? 0) - 0.3) < 1e-9 && armAt(TT.last) > armAt(TT.first), "the arm moves inwards");
  must(grooveLoudness([0, 0, -2, 2, 1, 1], 3).join() === "0,1,0.5" && grooveLoudness([], 2).join() === "0,0", "loudness");
}
