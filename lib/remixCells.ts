// The edits a user makes in the Remix grid (level, shape, cycle of a cell) are kept per song, style and options,
// so they come back when the plan is rebuilt or the song is loaded again. Pure: the storage is passed in.
import type { Scene } from "./remixPlan";
import { CELL_SHAPES, CYCLE_BARS, type CellShape } from "./remixShapes";
import { TRANS_BEATS, TRANS_STYLES, type TransSpec } from "./remixFx";

export interface CellEdit { level?: number; shape?: CellShape; cycle?: number; tail?: number; trans?: TransSpec }
export type CellEdits = Record<string, CellEdit>;
export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void }

const PREFIX = "djsynth.remixCells.v1:";

// a cell is named by its place in the plan and what the scene is, so a plan that changed shape never takes another scene's edit
export const cellKey = (i: number, sc: Pick<Scene, "role" | "bars">, stem: string): string => `${i}:${sc.role}:${sc.bars}:${stem}`;
export const storeKey = (song: string, recipe: string, optsSignature: string): string => `${PREFIX}${song}|${recipe}|${optsSignature}`;

export function recordEdit(edits: CellEdits, key: string, patch: CellEdit): CellEdits {
  return { ...edits, [key]: { ...edits[key], ...patch } };
}

// put the saved edits on the scenes; only values that are valid are taken
export const TAIL_BEATS = [0, 1, 4, 8]; // none, one beat, one bar, two bars
// the edit of how a scene is entered is kept under the name "_in" of its place
export const entryKey = (i: number, sc: Pick<Scene, "role" | "bars">): string => cellKey(i, sc, "_in");

export function applyEdits(scenes: Scene[], edits: CellEdits): void {
  scenes.forEach((sc, i) => {
    const t = edits[entryKey(i, sc)]?.trans;
    if (t && TRANS_STYLES.some((x) => x.id === t.style) && (t.beats === 0 || TRANS_BEATS.includes(t.beats))) sc.trans = { style: t.style, beats: t.beats };
    for (const stem of Object.keys(sc.levels)) {
      const e = edits[cellKey(i, sc, stem)];
      if (!e) continue;
      if (typeof e.level === "number" && Number.isFinite(e.level)) sc.levels[stem] = Math.max(0, Math.min(1, e.level));
      if (e.shape && CELL_SHAPES.includes(e.shape)) sc.shapes[stem] = e.shape;
      if (typeof e.cycle === "number" && CYCLE_BARS.includes(e.cycle)) sc.cycles[stem] = e.cycle;
      if (typeof e.tail === "number" && TAIL_BEATS.includes(e.tail)) sc.tails[stem] = e.tail;
    }
  });
}

export function loadEdits(store: KeyValueStore | null, key: string): CellEdits {
  try {
    const raw = store?.getItem(key);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as CellEdits) : {};
  } catch { return {}; }
}

export function saveEdits(store: KeyValueStore | null, key: string, edits: CellEdits): void {
  try { store?.setItem(key, JSON.stringify(edits)); } catch { /* storage full or blocked: the edits just do not persist */ }
}
