// Struck metal, glass, wood and strings. The resonators and the plucked string are those of rondocode (Vijay Pemmaraju, MIT), written for one hit at a time.
export interface Material { id: string; name: string; ratios: number[]; amps: number[]; decays: number[] }
export const MATERIALS: Material[] = [
  { id: "bell", name: "Cloche", ratios: [0.56, 0.92, 1.19, 1.71, 2, 2.74, 3, 3.76, 4.07], amps: [1, 0.6, 0.9, 0.5, 0.55, 0.35, 0.3, 0.2, 0.15], decays: [1, 0.9, 0.85, 0.7, 0.9, 0.6, 0.6, 0.5, 0.4] },
  { id: "bar", name: "Barre", ratios: [1, 3.98, 10.65], amps: [1, 0.35, 0.12], decays: [1, 0.5, 0.3] },
  { id: "drum", name: "Fût", ratios: [1, 1.59, 2.14, 2.3, 2.65, 2.92], amps: [1, 0.6, 0.45, 0.4, 0.3, 0.25], decays: [1, 0.5, 0.4, 0.35, 0.3, 0.25] },
  { id: "glass", name: "Verre", ratios: [1, 2.32, 4.25, 6.63, 9.38], amps: [1, 0.5, 0.35, 0.2, 0.12], decays: [1, 0.9, 0.8, 0.7, 0.6] },
  { id: "string", name: "Câble", ratios: [], amps: [], decays: [] },
];
export function strike(material: string, hz: number, decay: number, damp: number, sr: number, seed = 1): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(Math.min(3, decay * 1.1 + 0.03) * sr)), m = MATERIALS.find((x) => x.id === material) ?? MATERIALS[0];
  if (m.id === "string") { // Karplus-Strong: one period of noise turning in a delay line that loses its highs
    const len = Math.max(2, sr / hz), n = Math.round(len), loss = Math.pow(0.001, 1 / (decay * hz)), dull = Math.min(0.95, damp);
    let x = seed || 1, last = 0;
    for (let i = 0; i < out.length; i++) {
      if (i < n) { x = (x * 16807) % 2147483647; out[i] = (x / 2147483647) * 2 - 1; continue; }
      const at = i - len, k = Math.floor(at), y = k < 0 ? 0 : out[k] + (out[k + 1] - out[k]) * (at - k);
      last = (1 - dull) * y + dull * last; out[i] = last * loss;
    }
  } else for (let k = 0; k < m.ratios.length; k++) {
    const f = hz * m.ratios[k]; if (f >= sr * 0.49) continue;
    const r = Math.exp(-6.9 / (Math.max(0.01, decay * m.decays[k]) * sr)), w = (2 * Math.PI * f) / sr, a = m.amps[k] * Math.pow(1 - damp * 0.7, k);
    const a1 = 2 * r * Math.cos(w), a2 = r * r;
    let y1 = a * Math.sin(w), y2 = 0;
    for (let i = 1; i < out.length; i++) { out[i] += y1; const y = a1 * y1 - a2 * y2; y2 = y1; y1 = y; }
  }
  let peak = 1e-6; for (const v of out) peak = Math.max(peak, Math.abs(v));
  const fade = Math.min(out.length, Math.round(sr * 0.02));
  for (let i = 0; i < out.length; i++) out[i] *= (0.8 / peak) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}
// k hits spread as evenly as they can over n steps, turned by rot; the first hit is on the first step
export const spread = (i: number, k: number, n: number, rot = 0): boolean => k > 0 && ((((i - rot) % n) + n) % n * k) % n < k;

export interface Part { mat: string; note: number; decay: number; damp: number; len: number; hits: number; rot: number; vol: number; mute: boolean }
export const DEGREES = [0, 2, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24]; // a minor scale without its hard notes, over two octaves
const P = (mat: string, note: number, decay: number, damp: number, len: number, hits: number, rot = 0, vol = 0.7): Part => ({ mat, note, decay, damp, len, hits, rot, vol, mute: false });
export const SCENES: { id: string; name: string; parts: Part[] }[] = [
  { id: "usine", name: "Usine", parts: [P("bar", 0, 0.25, 0.2, 16, 5), P("bell", 4, 0.6, 0.4, 12, 2, 3, 0.5), P("drum", 0, 0.3, 0.3, 16, 3, 2, 0.8), P("glass", 7, 0.15, 0.1, 5, 2, 1, 0.4)] },
  { id: "rail", name: "Voie ferrée", parts: [P("bar", 2, 0.12, 0.1, 8, 3), P("bar", 4, 0.12, 0.1, 6, 2, 1, 0.55), P("string", 0, 0.5, 0.4, 16, 2, 6, 0.6), P("drum", 2, 0.18, 0.5, 7, 2, 0, 0.6)] },
  { id: "temple", name: "Temple", parts: [P("bell", 0, 2, 0.3, 32, 1), P("bell", 3, 1.2, 0.3, 24, 2, 5, 0.5), P("bar", 6, 0.5, 0.2, 7, 2, 2, 0.5), P("bar", 9, 0.35, 0.2, 5, 1, 1, 0.45)] },
  { id: "verre", name: "Verrerie", parts: [P("glass", 4, 0.4, 0.1, 9, 2), P("glass", 7, 0.3, 0.1, 7, 2, 2, 0.5), P("glass", 11, 0.2, 0, 5, 1, 3, 0.4), P("bar", 0, 0.3, 0.3, 16, 3, 0, 0.6)] },
  { id: "tribu", name: "Tribu", parts: [P("drum", 0, 0.35, 0.2, 16, 5), P("drum", 3, 0.2, 0.3, 12, 5, 2, 0.6), P("drum", 5, 0.14, 0.4, 7, 3, 0, 0.55), P("bar", 7, 0.1, 0.2, 5, 2, 1, 0.4)] },
  { id: "cables", name: "Câbles", parts: [P("string", 0, 0.8, 0.3, 16, 3), P("string", 4, 0.5, 0.4, 11, 3, 1, 0.6), P("string", 7, 0.3, 0.2, 7, 2, 2, 0.5), P("bell", 6, 0.8, 0.5, 32, 1, 12, 0.35)] },
];
export function randomParts(rand: () => number = Math.random): Part[] {
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(rand() * l.length)];
  return [0, 1, 2, 3].map((i) => { const len = i === 0 ? 16 : pick([5, 7, 9, 11, 12, 16]); return P(pick(MATERIALS).id, i === 0 ? 0 : 1 + Math.floor(rand() * (DEGREES.length - 1)), 0.08 + rand() ** 2 * 1.2, rand() * 0.6, len, Math.max(1, Math.round(len * (0.15 + rand() * 0.3))), Math.floor(rand() * len), 0.45 + rand() * 0.35); });
}
export function cleanParts(x: unknown): Part[] | null {
  if (!Array.isArray(x) || x.length !== 4) return null;
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  return x.map((p: Partial<Part> | null, i) => { const d = SCENES[0].parts[i], len = Math.round(num(p?.len, 3, 32, d.len)); return { mat: MATERIALS.some((m) => m.id === p?.mat) ? p!.mat! : d.mat, note: Math.round(num(p?.note, 0, DEGREES.length - 1, d.note)), decay: num(p?.decay, 0.05, 2.5, d.decay), damp: num(p?.damp, 0, 1, d.damp), len, hits: Math.round(num(p?.hits, 0, len, 1)), rot: Math.round(num(p?.rot, 0, len - 1, 0)), vol: num(p?.vol, 0, 1, d.vol), mute: p?.mute === true }; });
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`metalMath: ${what}`); };
  const line = (k: number, n: number, rot = 0) => Array.from({ length: n }, (_, i) => (spread(i, k, n, rot) ? "x" : ".")).join("");
  must(line(4, 16) === "x...x...x...x..." && line(5, 7).split("x").length === 6 && line(0, 8) === "........" && line(1, 5, 2) === "..x..", "spread hits");
  for (const m of MATERIALS) {
    const b = strike(m.id, 220, 0.4, 0.2, 24000), rms = (a: number, z: number) => Math.sqrt(b.slice(a, z).reduce((s, v) => s + v * v, 0) / (z - a));
    must(b.every(Number.isFinite) && Math.max(...b.map(Math.abs)) <= 0.81 && rms(0, 2400) > 0.02 && rms(8000, 9600) < rms(0, 2400) * 0.2, `${m.id} rings and dies`);
  }
  let x = 3; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 50; i++) { const p = randomParts(rand); must(JSON.stringify(cleanParts(p)) === JSON.stringify(p), "random parts are valid"); }
  must(cleanParts([1]) === null && SCENES.every((s) => JSON.stringify(cleanParts(s.parts)) === JSON.stringify(s.parts)), "scenes are valid");
}
