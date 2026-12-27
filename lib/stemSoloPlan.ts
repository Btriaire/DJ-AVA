// lib/stemSoloPlan.ts

export function soloTargets(stemNames: string[], solo: string | null, invert: boolean): number[] {
  if (solo === null || !stemNames.includes(solo)) {
    return stemNames.map(() => 1);
  }

  return stemNames.map((name) => {
    const isSolo = name === solo;
    if (invert) {
      return isSolo ? 0 : 1;
    }
    return isSolo ? 1 : 0;
  });
}

export function fadeSeconds(bars: number, bpm: number, rate: number): number {
  const beat = bpm > 0 ? 60 / bpm : 0.5;
  return (bars * 4 * beat) / Math.max(0.25, rate);
}

export function nextRefrainAfter(
  refrains: { start: number; end: number }[],
  t: number
): { start: number; end: number } | null {
  for (const r of refrains) {
    if (r.start > t) {
      return r;
    }
  }
  return null;
}
