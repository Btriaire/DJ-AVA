// Fixed contract of the hardware kit maths: knob angles and steps, the VU needle scale and its ballistics (no DOM)
import { snapToDetent, KNOB_SWEEP, VU_REF, ampToVu, angleOfNorm, arcPath, ballistic, knobArc, knobTicks, nudge, normOf, valueOfNorm, vuAngle, vuLabel } from "./hwMath";

export function hwMathTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

  // knob: 270 degrees from -135 to +135
  check(KNOB_SWEEP === 270, "270 degree sweep");
  check(near(angleOfNorm(0), -135) && near(angleOfNorm(0.5), 0) && near(angleOfNorm(1), 135), "angles at 0, 0.5, 1");
  check(near(angleOfNorm(-3), -135) && near(angleOfNorm(9), 135) && near(angleOfNorm(Number.NaN), -135), "angle is clamped, NaN counts as 0");
  check(near(normOf(5, 0, 10), 0.5) && near(normOf(-1, 0, 10), 0) && near(normOf(11, 0, 10), 1) && near(normOf(3, 3, 3), 0), "normOf clamps, flat range gives 0");
  check(near(normOf(-6, -12, 12), 0.25), "normOf with a negative minimum");
  check(near(valueOfNorm(0.25, -12, 12), -6) && near(valueOfNorm(2, 0, 10), 10) && near(valueOfNorm(-1, 0, 10), 0), "valueOfNorm clamps");
  check(near(valueOfNorm(normOf(7.3, 0, 10), 0, 10), 7.3), "norm round trip");

  // ticks: n marks evenly spread over the sweep, each with its angle and the value it stands for
  const t = knobTicks(11, 0, 10);
  check(t.length === 11 && near(t[0].angle, -135) && near(t[10].angle, 135) && near(t[5].angle, 0), "11 ticks over the sweep");
  check(near(t[0].value, 0) && near(t[5].value, 5) && near(t[10].value, 10), "tick values");
  check(knobTicks(1, 0, 10).length === 1 && knobTicks(0, 0, 10).length === 0 && knobTicks(-2, 0, 10).length === 0, "one tick, none for zero or negative");
  check(knobTicks(2.7, 0, 10).length === 2, "the count is truncated");

  // nudge: keyboard and wheel steps, 100 steps over the range, 10x finer with fine=true, clamped
  check(near(nudge(5, 0, 10, 1, false), 5.1) && near(nudge(5, 0, 10, -1, false), 4.9), "one step is 1% of the range");
  check(near(nudge(5, 0, 10, 1, true), 5.01), "fine is a tenth of that");
  check(nudge(9.99, 0, 10, 1, false) === 10 && nudge(0.05, 0, 10, -1, false) === 0, "clamped at both ends");
  check(near(nudge(0, -12, 12, 5, false), 1.2), "several steps at once");
  check(nudge(3, 5, 5, 1, false) === 5, "a flat range stays at its value");

  // VU: 0 VU is the reference amplitude; the label of a reading
  check(VU_REF > 0 && VU_REF < 1, "the reference is a fraction of full scale");
  check(near(ampToVu(VU_REF), 0, 1e-9), "reference amplitude reads 0 VU");
  check(near(ampToVu(VU_REF * 2), 6.0206, 1e-3) && near(ampToVu(VU_REF / 2), -6.0206, 1e-3), "6 dB per doubling");
  check(ampToVu(0) === -Infinity || ampToVu(0) <= -100, "silence reads very low");
  check(ampToVu(Number.NaN) <= -100 && ampToVu(-1) <= -100, "bad amplitude reads very low");
  check(vuLabel(0) === "0 VU" && vuLabel(2.04) === "+2 VU" && vuLabel(-7.6) === "-8 VU" && vuLabel(-Infinity) === "-∞ VU", "labels");

  // VU needle: the scale runs from -20 to +3 VU over about 100 degrees, 0 VU near the red zone start, monotonic
  const lo = vuAngle(-20), z = vuAngle(0), hi = vuAngle(3);
  check(lo < z && z < hi, "the needle rises with the level");
  check(near(hi - lo, 100, 15), `about 100 degrees of travel: ${(hi - lo).toFixed(1)}`);
  check(near(vuAngle(-40), lo) && near(vuAngle(20), hi) && near(vuAngle(Number.NaN), lo) && near(vuAngle(-Infinity), lo), "pinned at both ends");
  let mono = true; for (let v = -20; v < 3; v += 0.5) if (!(vuAngle(v + 0.5) > vuAngle(v))) mono = false;
  check(mono, "strictly increasing between -20 and +3");
  check(z > (lo + hi) / 2, "0 VU sits in the upper half of the arc (the scale is crowded at the top, as on the real meter)");

  // ballistics: the needle follows the level with a time constant (about 300 ms on a VU), no overshoot
  const up = ballistic(0, 1, 0.3, 0.3);
  check(up > 0.55 && up < 0.7, `one time constant gets 63%: ${up}`);
  check(ballistic(0.5, 0.5, 1, 0.3) === 0.5, "already there");
  check(near(ballistic(0, 1, 100, 0.3), 1, 1e-6) && near(ballistic(1, 0, 100, 0.3), 0, 1e-6), "long dt reaches the target");
  check(ballistic(0.2, 1, 0, 0.3) === 0.2 && ballistic(0.2, 1, -1, 0.3) === 0.2, "no time, no move");
  check(ballistic(0.2, 1, 0.1, 0) === 1, "a zero time constant jumps");
  let prev = 0, ok = true; for (let i = 0; i < 40; i++) { const n = ballistic(prev, 0.8, 0.016, 0.3); if (n < prev || n > 0.8 + 1e-9) ok = false; prev = n; }
  check(ok, "rises monotonically and never overshoots");
  // detents: the nearest of n positions
  check(near(snapToDetent(0.4, 0, 1, 5), 0.5) && near(snapToDetent(0.12, 0, 1, 5), 0) && near(snapToDetent(0.13, 0, 1, 5), 0.25), "snaps to the nearest of 5");
  check(near(snapToDetent(7.2, 0, 7, 8), 7) && near(snapToDetent(-4, 0, 7, 8), 0) && near(snapToDetent(99, 0, 7, 8), 7), "clamps then snaps");
  check(snapToDetent(0.3, 0, 1, 1) === 0.3 && snapToDetent(0.3, 1, 1, 4) === 0.3 && Number.isNaN(snapToDetent(Number.NaN, 0, 1, 4)), "a single position or a flat range leaves the value alone");
  check(near(snapToDetent(-5, -12, 12, 5), -6) && near(snapToDetent(2, -12, 12, 5), 0), "negative ranges");
  const arcIs = (a: [number, number], b: [number, number]) => near(a[0], b[0]) && near(a[1], b[1]);
  check(arcIs(knobArc(0.5, false), [-135, 0]) && arcIs(knobArc(1, false), [-135, 135]), "unipolar ring from the minimum");
  check(arcIs(knobArc(0.25, true), [-67.5, 0]) && arcIs(knobArc(0.75, true), [0, 67.5]) && arcIs(knobArc(0.5, true), [0, 0]), "bipolar ring from the middle");
  const half = arcPath(50, 50, 40, -90, 90);
  check(arcPath(50, 50, 40, 0, 0) === "" && half.startsWith("M10 50") && half.includes(" 0 1 ") && arcPath(50, 50, 40, -135, 135).includes(" 1 1 "), "ring path and its large-arc flag");
  return fails;
}
