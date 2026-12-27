// Loops, jumps and markers that keep the beat (as Mixxx does): the song may change place, never its phase.
export type Range = [number, number];
export const wrap = (pos: number, [a, b]: Range): number => (pos >= b && b > a ? a + ((pos - a) % (b - a)) : pos);

// n beats further or back; a jump that would leave the song is made shorter by whole beats
export function jumpTo(pos: number, beats: number, spb: number, dur: number): number {
  const want = pos + beats * spb;
  if (want < 0) return want + Math.ceil(-want / spb - 1e-9) * spb;
  const over = want - (dur - 0.05);
  return over > 0 ? Math.max(0, want - Math.ceil(over / spb - 1e-9) * spb) : want;
}
// the loop halved, doubled or carried further, and where the song goes on; null: not possible
export function changeLoop([a, b]: Range, how: { times?: number; move?: number }, pos: number, spb: number, dur: number): { range: Range; pos: number } | null {
  const len = (b - a) * (how.times ?? 1), by = (how.move ?? 0) * spb, range: Range = [a + by, a + by + len];
  if (len < spb / 32 - 1e-6 || range[0] < 0 || range[1] > dur) return null;
  return { range, pos: wrap(pos + by, range) };
}
// a marker reached in the middle of a beat is joined in the middle of a beat; beatAt: the beat nearest to pos
export function cueInTime(cue: number, pos: number, beatAt: number, spb: number): number {
  const at = cue + pos - beatAt;
  return at < 0 ? at + spb : at;
}

export function selfTest(): void {
  const near = (x: number | undefined, y: number, what: string) => { if (x === undefined || Math.abs(x - y) > 1e-9) throw new Error(`loopMath: ${what} (${x})`); };
  near(jumpTo(10.2, 4, 0.5, 60), 12.2, "jump"); near(jumpTo(0.7, -4, 0.5, 60), 0.2, "a jump before the start keeps the phase"); near(jumpTo(59.2, 8, 0.5, 60), 59.7, "and past the end");
  const half = changeLoop([10, 12], { times: 0.5 }, 11.7, 0.5, 60); near(half?.range[1], 11, "half"); near(half?.pos, 10.7, "half keeps the beat");
  const on = changeLoop([10, 12], { move: 4 }, 11, 0.5, 60); near(on?.range[0], 12, "move"); near(on?.pos, 13, "moves the song too");
  if (changeLoop([58, 60], { times: 2 }, 58, 0.5, 60) || changeLoop([1, 2], { move: -4 }, 1, 0.5, 60)) throw new Error("loopMath: out of the song");
  near(cueInTime(30, 10.6, 10.5, 0.5), 30.1, "marker in time"); near(cueInTime(0, 10.4, 10.5, 0.5), 0.4, "marker at the start");
}
