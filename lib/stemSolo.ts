const audible = (v: number) => v > 0.001;

// Solo button of a stem: the new faders, and the mix to come back to. Leaving the solo gives back the mix as it was:
// a stem that was muted before stays muted. `before` is null when no solo is running.
export function soloVolumes(vol: number[], i: number, before: number[] | null, level = 1): { vol: number[]; before: number[] | null } {
  const alone = vol.filter(audible).length === 1;
  if (alone && audible(vol[i])) return { vol: vol.map((v, j) => before?.[j] ?? (j === i ? v : 1)), before: null };
  const mix = alone && before ? before : vol.slice(); // going from one solo to another keeps the first mix
  return { vol: vol.map((_, j) => (j === i ? (audible(mix[i]) ? mix[i] : level) : 0)), before: mix };
}

export function selfTest(): void {
  const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`stem solo ${m}: ${JSON.stringify(a)}`); };
  const one = soloVolumes([0.8, 0, 1, 0.5], 0, null);
  eq(one.vol, [0.8, 0, 0, 0], "on");
  eq(soloVolumes(one.vol, 0, one.before), { vol: [0.8, 0, 1, 0.5], before: null }, "off keeps the muted stem muted");
  const two = soloVolumes(one.vol, 3, one.before);
  eq(two.vol, [0, 0, 0, 0.5], "switch");
  eq(soloVolumes(two.vol, 3, two.before).vol, [0.8, 0, 1, 0.5], "off after a switch");
  eq(soloVolumes([1, 0, 1], 1, null, 0.7).vol, [0, 0.7, 0], "solo of a muted stem is heard");
  eq(soloVolumes([0, 1, 0], 1, null).vol, [1, 1, 1], "alone without a solo opens all");
}
