// What the Slicer panel draws so that you can SEE what it does: the current bar cut in slices, each slice as a small waveform,
// and the order the pattern plays them in. Plain functions, no DOM.

// the peaks of `count` slices of a signal, `bins` values each (the biggest absolute sample in each bin, 0..1), starting at startSec
export function slicePeaks(x: Float32Array, sampleRate: number, startSec: number, sliceSec: number, count: number, bins = 24): number[][] {
  const out: number[][] = [];
  if (!(sampleRate > 0) || !(sliceSec > 0) || !(count >= 1) || !(bins >= 1)) return out;
  for (let s = 0; s < Math.floor(count); s++) {
    const a = (startSec + s * sliceSec) * sampleRate;
    const row: number[] = [];
    for (let b = 0; b < Math.floor(bins); b++) {
      const i0 = Math.max(0, Math.floor(a + (b * sliceSec * sampleRate) / bins)), i1 = Math.min(x.length, Math.max(i0 + 1, Math.floor(a + ((b + 1) * sliceSec * sampleRate) / bins)));
      let m = 0;
      for (let i = i0; i < i1; i++) { const v = Math.abs(x[i]); if (v > m) m = v; }
      row.push(Math.min(1, m));
    }
    out.push(row);
  }
  return out;
}

// the start of the bar the playhead is in, on the Slicer's own grid (the DÉCALAGE moves the first beat by quarters of a bar)
export function currentBarStart(pos: number, gridOffset: number, bpm: number, shiftQuarters: number): number {
  if (!(bpm > 0) || !Number.isFinite(pos)) return 0;
  const barSec = 240 / bpm, o = gridOffset + (Math.max(0, Math.min(3, shiftQuarters)) * barSec) / 4;
  return o + Math.floor((pos - o) / barSec) * barSec;
}

// which step plays which slice, in words for the display ("1 2 3 4" in order, "8 7 6 5" reversed, "-" for silence)
export function orderLine(pattern: number[], steps: number): string {
  return pattern.slice(0, Math.max(0, steps)).map((v) => (v < 0 ? "-" : String(v + 1))).join(" ");
}

// the shape of a pattern in one word: what the DJ hears it as
export function describePattern(pattern: number[], steps: number): string {
  const p = pattern.slice(0, steps);
  if (p.length === 0) return "";
  if (p.every((v) => v < 0)) return "Silence : rien ne joue";
  if (p.every((v, i) => v === i)) return "Dans l'ordre : le morceau tel quel";
  if (p.every((v, i) => v === steps - 1 - i)) return "À l'envers : la mesure rejouée de la fin au début";
  const silent = p.filter((v) => v < 0).length;
  if (silent >= steps / 3) return `Haché : ${silent} pas sur ${steps} sont muets`;
  const distinct = new Set(p.filter((v) => v >= 0)).size;
  if (distinct <= steps / 4) return `Bégayé : seulement ${distinct} tranche${distinct > 1 ? "s" : ""} se répètent`;
  if (distinct <= steps / 2) return `Répété : ${distinct} tranches différentes sur ${steps} pas`;
  return "Mélangé : les tranches changent de place";
}
