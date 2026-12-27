// How long a calculation still takes: what was expected at first, then more and more what the work itself shows.
export function remaining(elapsed: number, expected: number, pct: number): number { // seconds
  const plan = Math.max(0, expected - elapsed), p = Math.min(100, Math.max(0, pct)) / 100;
  return p < 0.1 ? plan : plan * (1 - p) + ((elapsed * (1 - p)) / p) * p;
}
const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export function clockText(elapsed: number, expected: number, pct: number, now: Date): string {
  if (!expected && pct < 10) return `${mm(elapsed)} écoulées`;
  const left = remaining(elapsed, expected, pct), end = new Date(now.getTime() + left * 1000);
  if (left < 5) return `${mm(elapsed)} écoulées · ${pct >= 80 ? "bientôt fini" : "plus long que prévu"}`;
  return `${mm(elapsed)} écoulées · reste environ ${mm(Math.ceil(left / 5) * 5)} · fin vers ${end.getHours()}:${String(end.getMinutes()).padStart(2, "0")}`;
}

export function selfTest(): void {
  const is = (a: unknown, b: unknown, w: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`workClock ${w}: ${JSON.stringify(a)}`); };
  is([remaining(10, 60, 5), remaining(30, 60, 50), remaining(90, 60, 50), remaining(100, 60, 0)], [50, 30, 45, 0], "remaining");
  is([clockText(62, 0, 0, new Date(0)), clockText(70, 60, 0, new Date(0)), clockText(70, 60, 98, new Date(0))], ["1:02 écoulées", "1:10 écoulées · plus long que prévu", "1:10 écoulées · bientôt fini"], "text");
  is(clockText(10, 72, 0, new Date(2026, 0, 1, 18, 59, 10)), "0:10 écoulées · reste environ 1:05 · fin vers 19:00", "end");
}
