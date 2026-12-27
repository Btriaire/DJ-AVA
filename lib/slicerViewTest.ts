// Fixed contract of the Slicer picture helpers
import { currentBarStart, describePattern, orderLine, slicePeaks } from "./slicerView";

export function slicerViewTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
  const sr = 1000;
  // four slices of one second: silence, a loud burst, silence, a soft tone
  const x = new Float32Array(4000);
  for (let i = 1000; i < 2000; i++) x[i] = 0.9;
  for (let i = 3000; i < 4000; i++) x[i] = 0.3;
  const pk = slicePeaks(x, sr, 0, 1, 4, 8);
  check(pk.length === 4 && pk.every((r) => r.length === 8), "four slices of eight bins");
  check(pk[0].every((v) => v === 0) && pk[2].every((v) => v === 0) && pk[1].every((v) => near(v, 0.9, 1e-6)) && pk[3].every((v) => near(v, 0.3, 1e-6)), "each slice shows its own signal");
  check(slicePeaks(x, sr, 3.5, 1, 2, 4)[0].some((v) => v > 0) && slicePeaks(x, sr, 3.5, 1, 2, 4)[1].every((v) => v === 0), "a slice past the end is empty, a half one is half");
  check(slicePeaks(x, sr, -2, 1, 1, 4)[0].every((v) => v === 0), "before the start is silence");
  check(slicePeaks(x, 0, 0, 1, 4).length === 0 && slicePeaks(x, sr, 0, 0, 4).length === 0 && slicePeaks(x, sr, 0, 1, 0).length === 0, "nothing to draw");
  // the bar the playhead is in: 120 bpm = 2 s bars, grid offset 0.5 s
  check(near(currentBarStart(0.4, 0.5, 120, 0), -1.5) && near(currentBarStart(0.6, 0.5, 120, 0), 0.5) && near(currentBarStart(4.4, 0.5, 120, 0), 2.5), "bar starts on the grid");
  check(near(currentBarStart(3.2, 0.5, 120, 1), 3) && near(currentBarStart(2.9, 0.5, 120, 1), 1), "shift of one quarter: bars start at 1.0, 3.0");
  check(currentBarStart(5, 0, 0, 0) === 0 && currentBarStart(Number.NaN, 0, 120, 0) === 0, "no tempo, no position");
  check(orderLine([0, 1, 2, 3, 4, 5, 6, 7], 8) === "1 2 3 4 5 6 7 8" && orderLine([7, 6, -1, 4], 4) === "8 7 - 5" && orderLine([1, 2], 0) === "", "the order as words");
  const id = [0, 1, 2, 3, 4, 5, 6, 7], rev = [7, 6, 5, 4, 3, 2, 1, 0];
  check(/telle quelle|ordre/i.test(describePattern(id, 8)) && /envers/i.test(describePattern(rev, 8)), "in order, reversed");
  check(/Haché/.test(describePattern([0, -1, 2, -1, 4, -1, 6, -1], 8)) && /Silence/.test(describePattern(Array(8).fill(-1), 8)), "chopped, silent");
  check(/Bégayé/.test(describePattern([0, 0, 0, 0, 4, 4, 4, 4], 8)) && /Mélangé/.test(describePattern([3, 1, 6, 0, 7, 2, 5, 4], 8)) && describePattern([], 8) === "", "stuttered, shuffled, empty");
  return fails;
}
