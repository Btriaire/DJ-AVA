// Sounds made to be scratched, for when the song itself is not what you want under the needle
export const SOUNDS = [["ah", "Ahh", "Une voix qui tient sa note"], ["bip", "Bip", "Le bip des disques de battle"], ["sirene", "Sirène", "Un son qui monte puis redescend"], ["souffle", "Souffle", "Un coup de bruit, comme une cymbale"]] as const;
export type SoundId = (typeof SOUNDS)[number][0];

export function makeSound(id: SoundId, sr: number): Float32Array<ArrayBuffer> {
  const n = Math.round(sr * 1.4), out = new Float32Array(n), formants = [[730, 90, 1], [1090, 110, 0.6], [2440, 160, 0.3]].map(([hz, wide, gain]) => {
    const r = Math.exp((-Math.PI * wide) / sr); return { a: 2 * r * Math.cos((2 * Math.PI * hz) / sr), b: -r * r, gain: gain * (1 - r), y1: 0, y2: 0 };
  });
  let phase = 0, seed = 7, slow = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (id === "souffle") { seed = (seed * 16807) % 2147483647; const x = seed / 1073741824 - 1; slow += (x - slow) * 0.2; out[i] = (x - slow) * Math.exp(-t * 5); continue; }
    const hz = id === "bip" ? 1000 : id === "sirene" ? 500 + 700 * Math.sin((Math.PI * t) / 1.4) : 150 * (1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * t));
    phase = (phase + hz / sr) % 1;
    if (id === "ah") for (const f of formants) { const y = (phase * 2 - 1) * f.gain + f.a * f.y1 + f.b * f.y2; f.y2 = f.y1; f.y1 = y; out[i] += y; }
    else out[i] = Math.sin(2 * Math.PI * phase) + 0.3 * Math.sin(4 * Math.PI * phase) + 0.15 * Math.sin(6 * Math.PI * phase);
  }
  const top = out.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9);
  for (let i = 0; i < n; i++) out[i] *= (0.7 / top) * Math.min(1, i / (sr * 0.004), (n - i) / (sr * 0.08));
  return out;
}

export function selfTest(): void {
  for (const [id] of SOUNDS) {
    const s = makeSound(id, 48000), top = s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    if (!(top > 0.6 && top < 0.72) || s[0] !== 0 || !s.every(Number.isFinite)) throw new Error(`scratchSounds: ${id} (${top})`);
  }
}
