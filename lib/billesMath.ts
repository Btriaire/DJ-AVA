// Melodies that are drawn by lot, then remembered: the "deja vu" loop, the weighted scales and the spread of Marbles
// (Mutable Instruments, Emilie Gillet, MIT, see THIRD_PARTY_NOTICES.md), rewritten for the steps of a song.
type Rand = () => number;
const SLOTS = 16, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// A loop of random values. 0: always new. 0.5: the loop repeats exactly. 1: its own values come back in any order.
export class DejaVu {
  private loop: number[];
  private head = 0;
  private step = 0;
  constructor(private rand: Rand) { this.loop = Array.from({ length: SLOTS }, rand); }
  renew(): void { this.loop = this.loop.map(() => this.rand()); }
  next(amount: number, length: number): number {
    const change = this.rand() < (2 * amount - 1) ** 2;
    if (change && amount <= 0.5) { this.loop[this.head] = this.rand(); this.head = (this.head + 1) % SLOTS; this.step = length - 1; }
    else this.step = change ? Math.floor(this.rand() * length) : (this.step + 1) % length;
    return this.loop[(this.head + SLOTS - length + this.step) % SLOTS];
  }
}

// a uniform draw becomes: always the same value (spread 0), a bell around the bias, anything (0.5), or mostly the two ends (1)
export function shape(u: number, spread: number, bias: number): number {
  const z = 2 * clamp(u, 0.001, 0.999) - 1, y = 0.5 + 0.5 * Math.sign(z) * Math.abs(z) ** (4 ** (1 - 2 * spread)) * Math.min(1, spread * 2.5);
  return clamp(clamp(y, 0.001, 0.999) ** (Math.log(clamp(bias, 0.02, 0.98)) / Math.log(0.5)));
}

// how much each of the twelve notes belongs to the key (the scales of Marbles)
export const MINOR = [255, 16, 96, 128, 8, 64, 4, 192, 96, 16, 128, 16], MAJOR = [255, 16, 96, 24, 128, 64, 8, 192, 16, 96, 24, 128];
// a height in octaves becomes a note; the more it is sorted, the fewer notes are left: the key, then its chord, then the root alone
export function quantize(octaves: number, weights: readonly number[], sort: number): number {
  const oct = Math.floor(octaves), u = octaves - oct, cut = 0.04 + sort * 0.92;
  const width = weights.map((w) => clamp(8 * (w / 256 - cut) + 0.5)), sum = width.reduce((a, b) => a + b, 0);
  let left = u * sum;
  for (let i = 0; i < 12; i++) { if (width[i] && left < width[i]) return oct * 12 + i; left -= width[i]; }
  return oct * 12;
}

export const BILLES_KNOBS = {
  dejavu: { name: "Déjà vu", def: 0.42, hint: "0 : jamais pareil. Au milieu : la boucle se répète. Au bout : elle se mélange" },
  density: { name: "Densité", def: 0.45, hint: "Combien de billes tombent" },
  balance: { name: "Grave ou aigu", def: 0.5, hint: "Quelle bille joue le plus" },
  spread: { name: "Étendue", def: 0.45, hint: "Des notes proches, ou des grands sauts" },
  height: { name: "Hauteur", def: 0.45, hint: "Tire les notes vers le grave ou vers l'aigu" },
  sort: { name: "Tri des notes", def: 0.35, hint: "Toute la gamme, puis l'accord, puis une seule note" },
} as const;
export const BODY_KNOBS = { structure: ["Matière", 0.28], brightness: ["Brillance", 0.5], damping: ["Durée", 0.55], position: ["Point de frappe", 0.3], reverb: ["Salle", 0.35], volume: ["Volume", 0.7] } as const;
export type BillesKnob = keyof typeof BILLES_KNOBS;
export type BodyKnob = keyof typeof BODY_KNOBS;
export type Settings = Record<BillesKnob, number>;
export interface Ball { note: number; vel: number }

// three marbles (low, middle, high): each has its rhythm and its melody, remembered apart
export class Marbles {
  private gates: DejaVu[];
  private notes: DejaVu[];
  constructor(private rand: Rand = Math.random) { this.gates = [0, 1, 2].map(() => new DejaVu(rand)); this.notes = [0, 1, 2].map(() => new DejaVu(rand)); }
  renew(): void { for (const d of [...this.gates, ...this.notes]) d.renew(); }
  next(step: number, length: number, s: Settings, weights: readonly number[]): (Ball | null)[] {
    return [0, 1, 2].map((v) => {
      const u = this.gates[v].next(s.dejavu, length), x = this.notes[v].next(s.dejavu, length);
      const strong = step % 4 === 0 ? 1.35 : step % 2 === 0 ? 1 : 0.7, side = 1 - Math.abs(s.balance - v / 2) * 0.8;
      if (u >= s.density * strong * clamp(side) * [0.7, 0.9, 1][v]) return null;
      return { note: (v - 1) * 12 + quantize(shape(x, s.spread, s.height) * 2, weights, s.sort), vel: clamp(0.45 + 0.35 * (strong - 0.7) + 0.35 * this.rand()) };
    });
  }
}

export const MATTERS: { id: string; name: string; body: Partial<Record<BodyKnob, number>> }[] = [
  { id: "corde", name: "Corde", body: { structure: 0.27, brightness: 0.55, damping: 0.6, position: 0.22 } },
  { id: "harpe", name: "Harpe", body: { structure: 0.25, brightness: 0.35, damping: 0.7, position: 0.47 } },
  { id: "marimba", name: "Marimba", body: { structure: 0.6, brightness: 0.2, damping: 0.32, position: 0.1 } },
  { id: "cloche", name: "Cloche", body: { structure: 0.7, brightness: 0.6, damping: 0.8, position: 0.35 } },
  { id: "verre", name: "Verre", body: { structure: 0.82, brightness: 0.75, damping: 0.55, position: 0.6 } },
  { id: "bois", name: "Bois", body: { structure: 0.45, brightness: 0.3, damping: 0.12, position: 0.15 } },
  { id: "gong", name: "Gong", body: { structure: 0.12, brightness: 0.7, damping: 0.95, position: 0.4 } },
];
export const TUNINGS: { id: string; name: string; notes: (minor: boolean) => number[] }[] = [
  { id: "accord", name: "Accord", notes: (m) => [0, 7, 12, m ? 15 : 16] },
  { id: "quintes", name: "Quintes", notes: () => [0, 7, 12, 19] },
  { id: "septieme", name: "Septième", notes: (m) => [0, 7, m ? 10 : 11, m ? 15 : 16] },
  { id: "suspendu", name: "Suspendu", notes: () => [0, 5, 7, 12] },
];
export const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const dejavuText = (v: number): string => (v < 0.15 ? "Jamais pareil" : v < 0.44 ? "Évolue" : v <= 0.56 ? "Se répète" : v < 0.85 ? "Se mélange" : "Au hasard");

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`billesMath: ${what}`); };
  let x = 11; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const take = (amount: number, len: number, n: number) => { const d = new DejaVu(rand); return Array.from({ length: n }, () => d.next(amount, len)); };
  const locked = take(0.5, 5, 40); must(locked.every((v, i) => v === locked[i % 5]) && new Set(locked).size === 5, "half way, the loop repeats exactly");
  must(new Set(take(0, 5, 40)).size === 40, "at zero every value is new");
  must(new Set(take(1, 5, 60)).size === 5 && take(1, 5, 60).some((v, i, a) => v !== a[(i + 5) % 60]), "at one the same values come back in another order");
  const mean = (s: number, b: number) => { let t = 0; for (let i = 0; i < 400; i++) t += shape(rand(), s, b); return t / 400; };
  must(shape(0.1, 0, 0.5) === shape(0.9, 0, 0.5) && mean(0.5, 0.2) < 0.35 && mean(0.5, 0.8) > 0.65, "spread and bias");
  const notes = (sort: number, w: number[]) => [...new Set(Array.from({ length: 400 }, (_, i) => quantize(i / 400, w, sort)))].sort((a, b) => a - b).join();
  must(notes(0.35, MINOR) === "0,2,3,5,7,8,10" || notes(0.35, MINOR) === "0,2,3,7,8,10", `minor scale ${notes(0.35, MINOR)}`);
  must(notes(1, MAJOR) === "0" && notes(0.6, MAJOR).split(",").every((n) => [0, 4, 7, 11].includes(+n)) && quantize(1.0001, MINOR, 0.5) === 12 && quantize(-0.9999, MINOR, 0.5) === -12, "sorted, only the chord then the root is left");
  const m = new Marbles(rand), base = Object.fromEntries(Object.entries(BILLES_KNOBS).map(([k, v]) => [k, v.def])) as Settings;
  const bar = (o: Partial<Settings>, len = 16) => Array.from({ length: 64 }, (_, i) => m.next(i, len, { ...base, ...o }, MINOR));
  const hits = (b: (Ball | null)[][]) => b.flat().filter(Boolean).length;
  must(hits(bar({ density: 0 })) === 0 && hits(bar({ density: 0.2 })) < hits(bar({ density: 0.9 })), "density");
  const loop = bar({ dejavu: 0.5, density: 0.6 }).map((s) => s.map((b) => b?.note ?? null).join()); must(loop.slice(0, 16).join("|") === loop.slice(16, 32).join("|"), "a locked loop of 16 steps gives the same bar again");
  must(bar({ density: 1 }).flat().every((b) => !b || (b.note >= -12 && b.note <= 36 && b.vel > 0.3 && b.vel <= 1)), "notes and strengths stay in range");
}
