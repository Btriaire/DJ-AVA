// How a stem's level moves inside a scene: flat, rising, falling, or breathing in cycles. The grid draws it, the engine plays it.
export type CellShape = "flat" | "rise" | "fall" | "pulse" | "swell" | "gate";
export const CELL_SHAPES: CellShape[] = ["flat", "rise", "fall", "pulse", "swell", "gate"];
export const SHAPE_LABEL: Record<CellShape, string> = { flat: "Constant", rise: "Montée", fall: "Descente", pulse: "Respiration", swell: "Crescendo répété", gate: "Hachée" };
export const CYCLE_BARS = [1, 2, 4, 8]; // bars per cycle a cell can run at
export const DEFAULT_CYCLE = 2;
export function nextCycle(c: number): number {
  const i = CYCLE_BARS.indexOf(c);
  return CYCLE_BARS[(i + 1) % CYCLE_BARS.length]; // an unknown value restarts at the first
}
const FLOOR = 0.4; // a shape never takes a stem below 40 % of its level: it breathes, it does not disappear

// the share of the cell's level at progress p (0..1) through the scene; a pulse makes one swell every `bars` bars
export function shapeFactor(shape: CellShape, p: number, sceneBars = 8, cycleBars = 2): number {
  const x = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
  switch (shape) {
    case "rise": return FLOOR + (1 - FLOOR) * x;
    case "fall": return 1 - (1 - FLOOR) * x;
    case "pulse": {
      const cycles = Math.max(1, sceneBars / Math.max(1, cycleBars));
      return FLOOR + (1 - FLOOR) * (0.5 - 0.5 * Math.cos(2 * Math.PI * cycles * x)); // starts low, swells, ends low: whole cycles only
    }
    case "swell": { // rises through each cycle, lets go in its last tenth: the build that keeps starting over
      const cycles = Math.max(1, Math.round(sceneBars / Math.max(1, cycleBars)));
      const ph = (cycles * x) % 1;
      return FLOOR + (1 - FLOOR) * (ph < 0.9 ? ph / 0.9 : (1 - ph) / 0.1);
    }
    case "gate": { // a trance gate: full for half a cycle, down for the other half, with soft edges (never a click)
      const cycles = Math.max(1, Math.round(sceneBars / Math.max(1, cycleBars)));
      return FLOOR + (1 - FLOOR) * (0.5 + 0.5 * Math.tanh(2.5 * Math.cos(2 * Math.PI * cycles * x)));
    }
    default: return 1;
  }
}

export function nextShape(s: CellShape): CellShape {
  return CELL_SHAPES[(CELL_SHAPES.indexOf(s) + 1) % CELL_SHAPES.length];
}

// what each role does to the stems by itself: a build opens up, a break breathes, an outro lets go
export function defaultShape(role: string, stem: string): CellShape {
  if (role === "build" && (stem === "other" || stem === "vocals")) return "rise";
  if (role === "break" && stem === "other") return "pulse";
  if (role === "outro") return "fall";
  return "flat";
}

// the progress of the playhead through a scene, 0..1 (0 before it, 1 after it)
export function sceneProgress(pos: number, start: number, end: number): number {
  if (!(end > start) || !Number.isFinite(pos)) return 0;
  return Math.max(0, Math.min(1, (pos - start) / (end - start)));
}
