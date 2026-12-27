// Scratches written as scores: where the hand has the record, and when the fader lets it through, in beats.
// The techniques, their numbers and the way to write them come from seyir (MIT, see THIRD_PARTY_NOTICES.md).
export interface Move { beats: number; to: number; curve?: "line" | "decel"; hz?: number; amp?: number }
type Span = readonly [number, number];
export interface Technique {
  id: string; name: string; hint: string; page: "base" | "expert" | "slip";
  moves: Move[]; open: Span[];
  once?: boolean; // played from the press, not on the beat of the song, and silent when it is over
  here?: boolean; // starts from where the song is, not from the chosen sound
  jump?: number; // a loop of that many beats: the record jumps back to its start
}

const S = 0.5; // a stroke, in beats of the song
const bursts = (n: number, every: number, len: number, from = 0): Span[] => Array.from({ length: n }, (_, i) => [from + i * every, from + i * every + len] as const);
const gaps = (beats: number, clicks: number[], len = 0.06): Span[] => {
  let from = 0;
  const out: Span[] = clicks.map((c) => { const s: Span = [from, c - len / 2]; from = c + len / 2; return s; });
  return [...out, [from, beats]];
};
const pushPull = (beats: number, to: number): Move[] => [{ beats, to }, { beats, to: 0 }];
const T = 1 / 3, X = 1 / 6;
const swirl: Move[] = [{ beats: X, to: 0.3 }, { beats: X, to: 0.15 }, { beats: X, to: 0 }];
const roll = (beats: number, name: string): Technique => ({ id: `roll${name}`, name: `Roll ${name}`, hint: `Répète le dernier ${name} de temps tant que tu tiens`, page: "slip", moves: [{ beats, to: beats, curve: "line" }], open: [[0, beats]], here: true, jump: beats });

export const TECHNIQUES: Technique[] = [
  { id: "baby", name: "Baby", hint: "Pousse et tire, fader ouvert : le premier scratch", page: "base", moves: pushPull(0.5, S), open: [[0, 1]] },
  { id: "forward", name: "Forward", hint: "On n'entend que la poussée", page: "base", moves: pushPull(0.5, S), open: [[0, 0.5]] },
  { id: "backward", name: "Backward", hint: "On n'entend que le retour, son à l'envers", page: "base", moves: pushPull(0.5, S), open: [[0.5, 1]] },
  { id: "chirp", name: "Chirp", hint: "Le demi-tour est caché : le son pépie", page: "base", moves: pushPull(0.5, S), open: [[0, 0.32], [0.68, 1]] },
  { id: "transformer", name: "Transformer", hint: "Geste lent, le fader hache en doubles croches", page: "base", moves: [{ beats: 1, to: 1, curve: "line" }, { beats: 1, to: 0, curve: "line" }], open: bursts(8, 0.25, 0.12) },
  { id: "flare", name: "Flare", hint: "Un clic de fader au milieu de chaque geste", page: "base", moves: pushPull(0.5, S), open: gaps(1, [0.25, 0.75]) },
  { id: "crab", name: "Crab", hint: "Quatre doigts sur le fader : quatre sons très courts", page: "base", moves: pushPull(0.5, S), open: [...bursts(4, 0.0625, 0.035), ...bursts(4, 0.0625, 0.035, 0.5)] },
  { id: "scribble", name: "Scribble", hint: "Le bras tremble : petit va-et-vient très rapide", page: "base", moves: [{ beats: 0.5, to: 0.25, curve: "line", hz: 20, amp: 0.06 }, { beats: 0.5, to: 0, curve: "line", hz: 20, amp: 0.06 }], open: [[0, 1]] },
  { id: "stab", name: "Stab", hint: "Un coup sec, puis le silence", page: "expert", moves: [{ beats: 0.25, to: S }, { beats: 0.75, to: 0 }], open: [[0, 0.15]] },
  { id: "flare2", name: "Orbit", hint: "Deux clics par geste : trois sons à l'aller, trois au retour", page: "expert", moves: pushPull(1, 0.75), open: gaps(2, [T, 2 * T, 4 * T, 5 * T]) },
  { id: "flare3", name: "Flare 3", hint: "Trois clics par geste", page: "expert", moves: pushPull(1, 0.75), open: gaps(2, [0.25, 0.5, 0.75, 1.25, 1.5, 1.75]) },
  { id: "twiddle", name: "Twiddle", hint: "Deux doigts rapides au début de chaque geste", page: "expert", moves: pushPull(0.5, S), open: gaps(1, [0.125, 0.25, 0.625, 0.75], 0.04) },
  { id: "tear", name: "Tear", hint: "Le retour s'arrête à mi-chemin : deux sons en un", page: "expert", moves: [{ beats: 0.5, to: S }, { beats: 0.25, to: S / 2 }, { beats: 0.25, to: 0 }], open: [[0, 1]] },
  { id: "clover", name: "Clover", hint: "Deux poussées, deux retours : quatre sons égaux", page: "expert", moves: [S / 2, S, S / 2, 0].map((to) => ({ beats: 0.25, to })), open: [[0, 1]] },
  { id: "swirl", name: "Swirl", hint: "Un aller, deux retours, en triolets rapides", page: "expert", moves: [...swirl, ...swirl], open: [[0, 1]] },
  { id: "hydroplane", name: "Hydroplane", hint: "Un doigt rebondit sur le disque : le son vibre", page: "expert", moves: [{ beats: 1.5, to: 1.25, curve: "line", hz: 30, amp: 0.012 }, { beats: 0.5, to: 0 }], open: [[0, 1.5]] },
  { id: "boomerang", name: "Boomerang", hint: "Ouvre, ferme, tape : en triolets", page: "expert", moves: [S, S / 2, S, S / 2, 0.75 * S, 0].map((to) => ({ beats: T, to })), open: [[0, T], [2 * T, 2 * T + 0.06], [1, 4 * T], [5 * T, 5 * T + 0.06]] },
  { id: "swing", name: "Swing flare", hint: "Trois clics, long-court, comme des croches swinguées", page: "expert", moves: [{ beats: 1, to: 0.35 }, { beats: 2 * T, to: 0.5 }, { beats: T, to: 0 }], open: gaps(2, [2 * T, 1, 5 * T]) },
  roll(1, "1"), roll(0.5, "1/2"), roll(0.25, "1/4"), roll(0.125, "1/8"),
  { id: "censor", name: "Censor", hint: "Le son passe à l'envers : pour masquer un mot", page: "slip", moves: [{ beats: 8, to: -8, curve: "line" }], open: [[0, 8]], once: true, here: true },
  { id: "brake", name: "Frein", hint: "Le disque ralentit et s'arrête", page: "slip", moves: [{ beats: 2, to: 1, curve: "decel" }], open: [[0, 2]], once: true, here: true },
  { id: "backspin", name: "Backspin", hint: "Le disque part en arrière à toute vitesse", page: "slip", moves: [{ beats: 2, to: -6, curve: "decel" }], open: [[0, 2]], once: true, here: true },
  { id: "stutter", name: "Hachoir", hint: "Répète le temps en le hachant en doubles croches", page: "slip", moves: [{ beats: 1, to: 1, curve: "line" }], open: bursts(4, 0.25, 0.12), here: true, jump: 1 },
];
export const technique = (id: string): Technique | undefined => TECHNIQUES.find((t) => t.id === id);
export const beatsOf = (t: { moves: Move[] }): number => t.moves.reduce((n, m) => n + m.beats, 0);

// where the record is, b beats in; spb: seconds a beat of the clock (a trembling hand does not follow the tempo)
export function placeAt(moves: Move[], b: number, spb = 0.5): number {
  let from = 0, start = 0;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (b < start + m.beats || i === moves.length - 1) {
      const u = Math.max(0, Math.min(1, (b - start) / m.beats)), d = m.to - from;
      const p = from + d * (m.curve === "line" ? u : m.curve === "decel" ? 1 - (1 - u) ** 2 : (1 - Math.cos(Math.PI * u)) / 2);
      return p + (m.hz && m.amp ? m.amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * m.hz * (b - start) * spb) : 0);
    }
    start += m.beats; from = m.to;
  }
  return 0;
}

export const RES = 256; // points a beat
// the score as the audio thread reads it: places in seconds of song
export function compile(t: Pick<Technique, "moves" | "open">, songSpb: number, size = 1, spb = songSpb): { pos: Float32Array; open: Span[]; len: number; res: number } {
  const len = beatsOf(t), n = Math.round(len * RES);
  return { pos: Float32Array.from({ length: n + 1 }, (_, i) => placeAt(t.moves, (i * len) / n, spb) * size * songSpb), open: t.open, len, res: n / len };
}

// several techniques one after the other, as one
export function chain(ids: string[]): Pick<Technique, "moves" | "open"> {
  const moves: Move[] = [], open: Span[] = [];
  let at = 0;
  for (const id of ids) {
    const t = technique(id);
    if (!t) continue;
    moves.push(...t.moves); open.push(...t.open.map(([a, b]) => [a + at, b + at] as const));
    at += beatsOf(t);
  }
  return { moves, open };
}
export const SOLOS: { id: string; name: string; hint: string; ids: string[] }[] = [
  { id: "oldschool", name: "Old school", hint: "Baby, chirp et transformer", ids: ["baby", "baby", "chirp", "chirp", "transformer", "baby", "stab"] },
  { id: "orbite", name: "Orbite", hint: "Des flares qui tournent", ids: ["flare2", "flare", "chirp", "flare2", "crab", "flare"] },
  { id: "boombap", name: "Boom bap", hint: "Chirp et flare, crab pour finir", ids: ["chirp", "flare", "chirp", "tear", "transformer", "crab", "crab"] },
  { id: "nerveux", name: "Nerveux", hint: "Scribble, stab et twiddle", ids: ["scribble", "stab", "scribble", "stab", "hydroplane", "twiddle", "crab"] },
];
export function surpriseSolo(rand: () => number = Math.random, beats = 8): string[] {
  const all = TECHNIQUES.filter((t) => t.page !== "slip"), out: string[] = [];
  for (let left = beats; left > 0.5;) {
    const fit = all.filter((t) => beatsOf(t) <= left + 1e-6 && t.id !== out[out.length - 1]);
    const t = fit[Math.floor(rand() * fit.length)];
    out.push(t.id); left -= beatsOf(t);
  }
  return out;
}

// the strongest attack between two moments: what a hand would look for on the record (-1 when nothing sounds)
export function strongestAttack(pcm: Float32Array, sr: number, from: number, to: number): number {
  const hop = Math.round(sr * 0.005), a = Math.max(0, Math.floor(from * sr)), n = Math.floor((Math.min(pcm.length, to * sr) - a) / hop);
  let best = 0, at = -1, slow = 0;
  for (let k = 0; k < n; k++) {
    let e = 0;
    for (let i = a + k * hop; i < a + (k + 1) * hop; i++) e += pcm[i] * pcm[i];
    e = Math.sqrt(e / hop);
    if (k > 0 && e - slow > best) { best = e - slow; at = k; }
    slow = k === 0 ? e : slow + (e - slow) * 0.25;
  }
  return best > 1e-3 ? (a + Math.max(0, at - 1) * hop) / sr : -1;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`scratchMath: ${what}`); };
  must(new Set(TECHNIQUES.map((t) => t.id)).size === TECHNIQUES.length, "two techniques share an id");
  for (const t of TECHNIQUES) {
    const len = beatsOf(t);
    must(t.open.every(([a, b], i) => b > a && a >= 0 && b <= len + 1e-6 && (i === 0 || a >= t.open[i - 1][1])), `${t.id}: fader out of order`);
    if (!t.jump && !t.once) must(Math.abs(placeAt(t.moves, len)) < 1e-9 && Math.abs(len - Math.round(len)) < 1e-6, `${t.id} does not come back on the beat`);
    let last = 0;
    for (let b = 0; b <= len; b += 0.005) { const p = placeAt(t.moves, b); must(Math.abs(p - last) < 0.08, `${t.id} jumps at ${b}`); last = p; }
  }
  for (const s of SOLOS) must(Math.abs(beatsOf(chain(s.ids)) - 8) < 1e-6 && s.ids.every(technique), `${s.id} is not two bars`);
  let seed = 1; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 50; i++) must(Math.abs(beatsOf(chain(surpriseSolo(rand))) - 8) < 1e-6, "surprise is not two bars");
  const pcm = Float32Array.from({ length: 48000 }, (_, i) => (i > 20000 ? 0.6 * Math.exp(-(i - 20000) / 3000) * Math.sin(i * 0.1) : 0.05 * Math.sin(i * 0.03)));
  must(Math.abs(strongestAttack(pcm, 48000, 0, 1) - 20000 / 48000) < 0.012, "attack not found");
  must(strongestAttack(new Float32Array(48000), 48000, 0, 1) === -1, "silence has no attack");
}
