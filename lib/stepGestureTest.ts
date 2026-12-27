// Fixed contract of the sequencer key gestures
import { dragValue, lockAxis, paintRange, sliceLabel } from "./stepGesture";

export function stepGestureTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  check(dragValue(3, -16, 8) === 5 && dragValue(3, 16, 8) === 1, "8 px a value, up raises");
  check(dragValue(3, -400, 8) === 7 && dragValue(3, 400, 8) === -1, "clamped: the top slice and silence, no wrap");
  check(dragValue(0, 8, 8) === -1 && dragValue(-1, -8, 8) === 0, "silence is one step below the first slice");
  check(dragValue(3, -3, 8) === 3 && dragValue(3, -5, 8) === 4, "rounds to the nearest step");
  check(dragValue(2.6, 0, 16) === 3 && dragValue(Number.NaN, -8, 16) === 0 && dragValue(2, Number.NaN, 16) === 2, "bad numbers are tolerated");
  check(dragValue(2, -8, 0) === -1, "no slices, only silence");
  check(lockAxis(2, 3) === null && lockAxis(0, -5) === "y" && lockAxis(6, 2) === "x" && lockAxis(-7, 7) === "y", "axis lock after 4 px, the larger move wins (a tie goes to vertical)");
  check(paintRange(2, 5, 16).join() === "2,3,4,5" && paintRange(5, 2, 16).join() === "5,4,3,2" && paintRange(4, 4, 16).join() === "4", "the keys passed over, both ends");
  check(paintRange(-3, 40, 16).join() === Array.from({ length: 16 }, (_, i) => i).join() && paintRange(1, 2, 0).length === 0 && paintRange(Number.NaN, 2, 8).length === 0, "clamped to the row, empty when there is none");
  check(sliceLabel(-1) === "--" && sliceLabel(0) === "01" && sliceLabel(15) === "16" && sliceLabel(Number.NaN) === "--", "labels");
  return fails;
}
