// Dub techno: chords, moves, rhythms and the scale of the knobs.
const pct = (v: number) => `${Math.round(v * 100)} %`, hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);
const one = (p: number) => p;
export const DUB_KNOBS = {
  cutoff: { name: "Coupure", def: 0.35, val: (p: number) => 120 * Math.pow(40, p), fmt: hz },
  reso: { name: "Résonance", def: 0.2, val: one, fmt: pct },
  env: { name: "Ouverture", def: 0.4, val: one, fmt: pct },
  decay: { name: "Chute", def: 0.35, val: (p: number) => 0.05 * Math.pow(24, p), fmt: (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`) },
  detune: { name: "Largeur", def: 0.4, val: (p: number) => p * 28, fmt: (v: number) => `${Math.round(v)} cents` },
  volume: { name: "Accord", def: 0.6, val: one, fmt: pct },
  send: { name: "Envoi écho", def: 0.6, val: one, fmt: pct },
  feedback: { name: "Répétitions", def: 0.6, val: one, fmt: pct },
  dark: { name: "Couleur écho", def: 0.55, val: (p: number) => 400 * Math.pow(25, p), fmt: hz },
  tape: { name: "Bande usée", def: 0.4, val: one, fmt: pct },
  wet: { name: "Écho", def: 0.7, val: one, fmt: pct },
} as const;
export type DubKnob = keyof typeof DUB_KNOBS;
export const CHORD_KNOBS: DubKnob[] = ["volume", "cutoff", "reso", "env", "decay", "detune"], ECHO_KNOBS: DubKnob[] = ["send", "feedback", "dark", "tape", "wet"];
export const CHORDS = [
  { id: "m9", name: "Mineur 9", notes: [0, 7, 10, 14, 15] }, { id: "m7", name: "Mineur 7", notes: [0, 3, 7, 10] }, { id: "m", name: "Mineur", notes: [0, 7, 12, 15] },
  { id: "m11", name: "Mineur 11", notes: [0, 10, 15, 17, 19] }, { id: "sus", name: "Suspendu", notes: [0, 5, 7, 12] }, { id: "five", name: "Quinte", notes: [0, 7, 12] },
];
export const MOVES: { name: string; path: number[] }[] = [{ name: "Fixe", path: [0] }, { name: "Balance", path: [0, -2] }, { name: "Montée", path: [0, 0, 3, 5] }, { name: "Chicago", path: [0, 3, -2, 0] }];
export const TIMES: [number, string][] = [[1, "1/16"], [2, "1/8"], [8 / 3, "1/4 triolet"], [3, "1/8 pointée"], [4, "1/4"], [6, "1/4 pointée"]]; // in sixteenths
export const RIFFS = [
  { name: "Contretemps", steps: [..."..X...X...X...X."] }, { name: "Un seul", steps: [..."..X............."] }, { name: "Berlin", steps: [..."..X..x....X....."] },
  { name: "Balancier", steps: [..."X..x..x.....X..."] }, { name: "Reggae", steps: [..."....X.......X.x."] }, { name: "Machine", steps: [..."X..X..X..X..X..."] },
];
export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`dubMath: ${what}`); };
  must(RIFFS.every((r) => r.steps.length === 16 && r.steps.every((c) => ".xX".includes(c)) && r.steps.includes("X")), "rhythms");
  must(CHORDS.every((c) => c.notes[0] === 0 && c.notes.every((n, i) => i === 0 || n > c.notes[i - 1])), "chords go up from the root");
  must(Object.values(DUB_KNOBS).every((k) => k.def >= 0 && k.def <= 1 && k.val(1) > k.val(0)), "knobs");
  must(TIMES.every((t, i) => i === 0 || t[0] > TIMES[i - 1][0]), "echo times");
}
