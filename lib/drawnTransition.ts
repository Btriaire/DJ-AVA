// A transition drawn by the user: one curve for each control of the song that leaves and of the one that arrives.
// Four of them are kept, chosen like any other style (idea: seyir, MIT; written for this app).
import type { TransitionType } from "./library";

export const POINTS = 17; // one every 1/16 of the transition
export const LANES = [
  { id: "vol", name: "Volume", rest: 1, low: "muet", high: "à fond" },
  { id: "low", name: "Basses", rest: 1, low: "coupées", high: "normales" },
  { id: "mid", name: "Médiums", rest: 1, low: "coupés", high: "normaux" },
  { id: "high", name: "Aigus", rest: 1, low: "coupés", high: "normaux" },
  { id: "filter", name: "Filtre", rest: 0.5, low: "étouffé", high: "sans basses" },
  { id: "echo", name: "Écho", rest: 0, low: "sans", high: "à fond" },
] as const;
export type LaneId = (typeof LANES)[number]["id"];
export type Side = Record<LaneId, number[]>;
export interface Drawing { name: string; out: Side; inn: Side }
export const DRAWN = ["perso1", "perso2", "perso3", "perso4"] as const satisfies readonly TransitionType[];
export type DrawnType = (typeof DRAWN)[number];
export const isDrawn = (t: string): t is DrawnType => (DRAWN as readonly string[]).includes(t);

const clamp = (v: number) => Math.max(0, Math.min(1, v));
// a curve through a few corners: [when, value]
const curve = (...pts: [number, number][]): number[] => Array.from({ length: POINTS }, (_, i) => {
  const k = i / (POINTS - 1), b = pts.findIndex((p) => p[0] >= k);
  if (b <= 0) return pts[b < 0 ? pts.length - 1 : 0][1];
  const [x0, y0] = pts[b - 1], [x1, y1] = pts[b];
  return y0 + ((y1 - y0) * (k - x0)) / (x1 - x0);
});
const side = (o: Partial<Side>): Side => Object.fromEntries(LANES.map((l) => [l.id, o[l.id] ?? curve([0, l.rest])])) as Side;
export const MODELS: Drawing[] = [
  { name: "Échange des basses", out: side({ vol: curve([0, 1], [0.7, 1], [1, 0]), low: curve([0, 1], [0.44, 1], [0.56, 0]), high: curve([0.6, 1], [1, 0.3]) }), inn: side({ vol: curve([0, 0], [0.35, 1]), low: curve([0.44, 0], [0.56, 1]) }) },
  { name: "Filtres croisés", out: side({ vol: curve([0.6, 1], [1, 0]), filter: curve([0, 0.5], [1, 0.92]) }), inn: side({ vol: curve([0, 0], [0.3, 0.9], [0.6, 1]), filter: curve([0, 0.1], [0.75, 0.5]) }) },
  { name: "Écho puis claque", out: side({ vol: curve([0.69, 1], [0.75, 0]), echo: curve([0.4, 0], [0.7, 0.9]) }), inn: side({ vol: curve([0.81, 0], [0.875, 1]) }) },
  { name: "Fondu très doux", out: side({ vol: curve([0, 1], [0.3, 0.9], [1, 0]) }), inn: side({ vol: curve([0, 0], [0.7, 0.9], [1, 1]), high: curve([0, 0.4], [0.5, 1]) }) },
];

const KEY = "djsynth.drawntransitions.v1";
const sane = (o: unknown, base: Drawing): Drawing => {
  const d = o as Drawing | null;
  const fix = (s: Side | undefined, b: Side): Side => Object.fromEntries(LANES.map((l) => { const v = s?.[l.id]; return [l.id, Array.isArray(v) && v.length === POINTS && v.every((x) => Number.isFinite(x)) ? v.map(clamp) : b[l.id]]; })) as Side;
  return d && typeof d === "object" ? { name: typeof d.name === "string" && d.name ? d.name.slice(0, 40) : base.name, out: fix(d.out, base.out), inn: fix(d.inn, base.inn) } : base;
};
export function loadDrawings(): Drawing[] {
  let saved: unknown = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* storage blocked or damaged: the models */ }
  return MODELS.map((m, i) => sane(Array.isArray(saved) ? saved[i] : null, m));
}
export function saveDrawing(i: number, d: Drawing): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(loadDrawings().map((x, j) => (j === i ? d : x)))); return true; } catch { return false; }
}
export const drawingOf = (t: DrawnType): Drawing => loadDrawings()[DRAWN.indexOf(t)];

export const valueAt = (pts: number[], k: number): number => { const x = clamp(k) * (POINTS - 1), i = Math.min(POINTS - 2, Math.floor(x)); return pts[i] + (pts[i + 1] - pts[i]) * (x - i); };
export interface Levels { gain: number; low: number; mid: number; high: number; filter: number; echo: number }
export function levels(s: Side, k: number): Levels {
  const v = (l: LaneId) => valueAt(s[l], k), f = v("filter") * 2 - 1;
  return { gain: Math.sin((v("vol") * Math.PI) / 2), low: -26 * (1 - v("low")), mid: -26 * (1 - v("mid")), high: -26 * (1 - v("high")), filter: Math.abs(f) < 0.04 ? 0 : f * 0.95, echo: v("echo") }; // two curves crossing half way keep the same power
}
// the pointer went from one place to another: every point between them is drawn
export function paint(pts: number[], from: [number, number], to: [number, number]): number[] {
  const [a, b] = from[0] <= to[0] ? [from, to] : [to, from], out = [...pts], N = POINTS - 1;
  for (let i = Math.max(0, Math.round(a[0] * N)); i <= Math.min(N, Math.round(b[0] * N)); i++) out[i] = clamp(b[0] - a[0] < 1e-6 ? to[1] : a[1] + (b[1] - a[1]) * clamp((i / N - a[0]) / (b[0] - a[0])));
  return out;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`drawnTransition: ${what}`); };
  must(MODELS.length === DRAWN.length, "one model for each place");
  for (const m of MODELS) {
    const a = levels(m.out, 0), z = levels(m.inn, 1), end = levels(m.out, 1);
    must(a.gain === 1 && !a.low && !a.filter && !a.echo, `${m.name}: the song that leaves starts untouched`);
    must(z.gain === 1 && !z.low && !z.mid && !z.high && !z.filter && end.gain < 1e-9, `${m.name}: the new song ends alone and whole`);
  }
  must(Math.abs(valueAt(curve([0, 0], [1, 1]), 0.4) - 0.4) < 1e-9, "a line");
  const p = paint(curve([0, 0]), [0.25, 1], [0.75, 0]);
  must(p[3] === 0 && p[4] === 1 && Math.abs(p[8] - 0.5) < 1e-9 && p[12] === 0, `painting: ${p.join()}`);
  must(paint(curve([0, 0]), [0.5, 0.7], [0.5, 0.7])[8] === 0.7, "a single point");
  const s = sane({ name: "x", out: { vol: [1, 2] } }, MODELS[0]); must(s.name === "x" && s.out.vol === MODELS[0].out.vol, "a damaged drawing falls back on its model");
}
