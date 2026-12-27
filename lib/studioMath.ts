// The decisions of the Studio module, without any audio: what the mastering assistant sets, the step patterns, where a capture starts.

export const BANDS = [40, 80, 160, 400, 1000, 2500, 6000, 12000];
export const BAND_LABELS = ["40", "80", "160", "400", "1k", "2,5k", "6k", "12k"];
const EDGES = [28, 57, 113, 253, 632, 1581, 3873, 8485, 17000];
// how loud each band of a finished record usually is (dB per octave, 1 kHz = 0): full low end, falling towards the treble
const FINISHED = [4, 7, 5, 2.5, 0, -3, -7.5, -13];

export type StyleId = "stream" | "club" | "warm" | "bright" | "model";
export const STYLES: { id: StyleId; label: string; title: string; lufs: number; tilt: number[]; mono: number }[] = [
  { id: "stream", label: "Propre", title: "Équilibre naturel, niveau des plateformes d'écoute (-14 LUFS)", lufs: -14, tilt: [0, 0, 0, 0, 0, 0, 0, 0], mono: 0 },
  { id: "club", label: "Club", title: "Plus fort (-9 LUFS), basses pleines et bien au centre", lufs: -9, tilt: [1.5, 2, 0.5, -1, 0, 0.5, 1, 1], mono: 1 },
  { id: "warm", label: "Chaud", title: "Bas-médiums ronds, aigus adoucis (-12 LUFS)", lufs: -12, tilt: [0.5, 1, 1.5, 1, 0, -0.5, -1.5, -2], mono: 0 },
  { id: "bright", label: "Brillant", title: "Plus d'air et de présence (-12 LUFS)", lufs: -12, tilt: [0, 0, -0.5, -1, 0, 1, 2, 2.5], mono: 0 },
  { id: "model", label: "Modèle", title: "La couleur et le niveau du morceau que tu as retenu comme modèle", lufs: -12, tilt: [0, 0, 0, 0, 0, 0, 0, 0], mono: 0 },
];

export interface Model { levels: number[]; lufs: number }
export interface Master { eq: number[]; gain: number; width: number; mono: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

// the energy of each band (dB per octave) from a sum of power spectra
export function bandLevels(power: ArrayLike<number>, sampleRate: number): number[] {
  const hz = sampleRate / 2 / power.length;
  return BANDS.map((_, b) => {
    const from = Math.max(1, Math.round(EDGES[b] / hz)), to = Math.min(power.length, Math.max(from + 1, Math.round(EDGES[b + 1] / hz)));
    let e = 0;
    for (let i = from; i < to; i++) e += power[i];
    return 10 * Math.log10(Math.max(1e-20, e / Math.log2(EDGES[b + 1] / EDGES[b])));
  });
}

// What the assistant sets after listening: a gentle EQ towards the style (never more than 5 dB), the gain that reaches its loudness.
export function designMaster(levels: number[], lufs: number, corr: number, style: StyleId, model: Model | null): Master {
  const st = STYLES.find((s) => s.id === style) ?? STYLES[0];
  const wanted = style === "model" && model ? model.levels : FINISHED.map((v, i) => v + st.tilt[i]);
  const target = style === "model" && model ? clamp(model.lufs, -20, -7) : st.lufs;
  const top = Math.max(...levels);
  // a band that is not in the music (a voice alone has no sub) is left alone: raising it would only bring noise up
  const diff = levels.map((v, i) => (v < top - 45 ? null : wanted[i] - v));
  const present = diff.filter((d): d is number => d !== null);
  const mid = present.length ? mean(present) : 0;
  const eq = diff.map((d) => (d === null ? 0 : Math.round(clamp((d - mid) * 0.6, -5, 5) * 10) / 10));
  // the loudness the EQ itself adds or takes, counted without the deep bass that the ear hears less
  const pow = levels.map((v, i) => 10 ** (v / 10) * (i < 1 ? 0.2 : 1));
  const change = 10 * Math.log10(pow.reduce((s, p, i) => s + p * 10 ** (eq[i] / 10), 0) / Math.max(1e-20, pow.reduce((s, p) => s + p, 0)));
  return { eq, gain: Math.round(clamp(target - lufs - change, -12, 12) * 10) / 10, width: corr < 0.15 ? 0.8 : corr > 0.9 ? 1.15 : 1, mono: st.mono };
}

export const LANES: { id: string; label: string; title: string; hue: number; amount: string }[] = [
  { id: "gate", label: "Coupe", title: "Le son se tait sur ce pas", hue: 25, amount: "Profondeur" },
  { id: "filter", label: "Filtre", title: "Le son s'assombrit sur ce pas", hue: 70, amount: "Fermeture" },
  { id: "repeat", label: "Répète", title: "Le début du pas est rejoué plusieurs fois", hue: 110, amount: "Répétitions" },
  { id: "reverse", label: "Inverse", title: "Le pas d'avant est rejoué à l'envers", hue: 155, amount: "Dosage" },
  { id: "brake", label: "Frein", title: "Le son ralentit comme une bande qu'on freine", hue: 195, amount: "Ralenti" },
  { id: "crush", label: "Lo-fi", title: "Son dégradé d'un vieux sampleur", hue: 240, amount: "Usure" },
  { id: "pan", label: "Balance", title: "Le son saute d'un côté à l'autre", hue: 290, amount: "Largeur" },
  { id: "echo", label: "Écho", title: "Ce pas part en écho et résonne sur les suivants", hue: 335, amount: "Envoi" },
];

const row = (...on: number[]) => Array.from({ length: 16 }, (_, i) => (on.includes(i) ? 1 : 0));
const none = row();
export const PRESETS: { id: string; label: string; title: string; steps: number[][] }[] = [
  { id: "hache", label: "Hachoir", title: "Un pas sur deux coupé", steps: [row(1, 3, 5, 7, 9, 11, 13, 15), none, none, none, none, none, none, none] },
  { id: "fill", label: "Fin de mesure", title: "Rien ne change, sauf le dernier temps qui bégaie et part en écho", steps: [none, none, row(12, 13, 14), none, none, none, none, row(15)] },
  { id: "casse", label: "Beat cassé", title: "Répétitions, retours en arrière et trous", steps: [row(7), none, row(3, 10, 11), row(6, 14), none, none, none, none] },
  { id: "dub", label: "Dub", title: "Des coups choisis partent en écho, le reste s'assombrit", steps: [row(5, 13), row(8, 9, 10, 11), none, none, none, none, none, row(4, 12)] },
  { id: "bande", label: "Cassette", title: "La bande freine deux fois par mesure", steps: [none, none, none, none, row(7, 15), row(4, 5, 6, 7), none, none] },
  { id: "pingpong", label: "Ping-pong", title: "Le son passe d'une oreille à l'autre", steps: [none, none, none, none, none, none, row(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15), none] },
];

// A new idea at each press: the first beat stays clean so the groove holds, few effects at once.
export function surprise(random: () => number = Math.random): number[][] {
  const out = LANES.map(() => [...none]);
  for (let s = 2; s < 16; s++) if (random() < (s >= 12 ? 0.6 : 0.3)) out[Math.min(7, Math.floor(random() * 8))][s] = 1;
  return out;
}

// The last whole bars that have been heard: from and to, in seconds of the audio clock. lag = how late the end of the chain is.
export function lastBars(now: number, clock: { bpm: number; toNextBeat: number; nextBeat?: number }, bars: number, lag: number): { start: number; end: number } {
  const beat = 60 / clock.bpm, next = clock.nextBeat ?? 0;
  const into = (((next % 4) + 4) % 4 || 4) * beat - clock.toNextBeat; // how far we are in the bar
  let end = now - into + lag;
  if (end > now) end -= beat * 4;
  return { start: end - bars * beat * 4, end };
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`studio: ${what}`); };
  const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;
  // a record that already has the wanted balance is left as it is, whatever its level
  const flat = designMaster(FINISHED.map((v) => v - 30), -14, 0.6, "stream", null);
  must(flat.eq.every((v) => v === 0) && flat.gain === 0 && flat.width === 1, "nothing to correct");
  const dull = designMaster(FINISHED.map((v, i) => v - (i > 5 ? 6 : 0)), -18, 0.6, "stream", null);
  must(dull.eq[7] > 1 && dull.eq[1] < 0 && dull.gain > 2, "a dull quiet record gets treble and level");
  must(designMaster(FINISHED.map((v, i) => (i === 0 ? -90 : v)), -14, 0.6, "club", null).eq[0] === 0, "no sub: no sub boost");
  must(designMaster([60, -30, 60, -30, 60, -30, 60, -30], -60, 0, "club", null).eq.every((v) => Math.abs(v) <= 5), "bounded");
  const model = { levels: FINISHED.map((v, i) => v + i), lufs: -10 };
  const like = designMaster(FINISHED, -14, 0.6, "model", model);
  must(like.eq[7] > like.eq[0] && like.gain > 0, "towards the model");
  // white power: 3 dB more per octave-wide band as they go up
  const lv = bandLevels(new Float32Array(4096).fill(1), 48000);
  must(near(lv[5] - lv[4], 10 * Math.log10(2.5), 0.4), "bands");
  // 120 bpm, beat 5 comes in 0.25 s: we are 0.25 s into the second bar
  const r = lastBars(10, { bpm: 120, toNextBeat: 0.25, nextBeat: 5 }, 2, 0);
  must(near(r.end, 9.75) && near(r.end - r.start, 4), "last whole bars");
  must(near(lastBars(10, { bpm: 120, toNextBeat: 0.5, nextBeat: 1 }, 1, 0.01).end, 8.01), "a bar still inside the chain waits for the next capture");
  must(PRESETS.every((p) => p.steps.length === LANES.length && p.steps.every((l) => l.length === 16)), "patterns");
  must(surprise(() => 0).every((l) => l[0] === 0 && l[1] === 0), "the first beat stays clean");
}
