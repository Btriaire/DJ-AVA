// Fixed contract of the saved cell edits: keyed by scene identity, validated on the way back, survives a broken store
import { applyEdits, cellKey, entryKey, loadEdits, recordEdit, saveEdits, storeKey, type KeyValueStore } from "./remixCells";
import type { Scene } from "./remixPlan";
import { CELL_SHAPES, CYCLE_BARS, DEFAULT_CYCLE, nextCycle, shapeFactor } from "./remixShapes";

const scene = (role: Scene["role"], bars: number): Scene => ({ start: 0, end: 10, bars, role, label: role, levels: { drums: 1, bass: 1 }, wash: 0, washStem: null, kit: null, choir: false, on: true, gapBefore: false, sweep: null, hold: null, add: { beat: false, bass: false, synth: false, harmony: false } as Scene["add"], layer: {} as Scene["layer"], shapes: { drums: "flat", bass: "flat" }, cycles: { drums: DEFAULT_CYCLE, bass: DEFAULT_CYCLE }, tails: { drums: 0, bass: 0 }, trans: { style: "auto", beats: 0 } });

export function remixCellsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const mem = new Map<string, string>();
  const store: KeyValueStore = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) };
  const key = storeKey("abc", "club", "{}");
  let edits = recordEdit({}, cellKey(1, { role: "drop", bars: 8 }, "bass"), { level: 0.35 });
  edits = recordEdit(edits, cellKey(1, { role: "drop", bars: 8 }, "bass"), { shape: "gate", cycle: 4 });
  saveEdits(store, key, edits);
  const back = loadEdits(store, key);
  const scenes = [scene("verse", 16), scene("drop", 8)];
  applyEdits(scenes, back);
  check(scenes[1].levels.bass === 0.35 && scenes[1].shapes.bass === "gate" && scenes[1].cycles.bass === 4, "an edit comes back on the same scene");
  check(scenes[1].levels.drums === 1 && scenes[0].levels.bass === 1, "other cells are untouched");
  const moved = [scene("drop", 8), scene("verse", 16)]; applyEdits(moved, back);
  check(moved[0].levels.bass === 1 && moved[1].levels.bass === 1, "a plan that changed shape never takes another scene's edit");
  const bad = [scene("drop", 8), scene("drop", 8)]; applyEdits(bad, { [cellKey(1, { role: "drop", bars: 8 }, "bass")]: { level: 9, shape: "zigzag" as never, cycle: 3 } });
  check(bad[1].levels.bass === 1 && bad[1].shapes.bass === "flat" && bad[1].cycles.bass === DEFAULT_CYCLE, "an out-of-range level is clamped to 1, an unknown shape or cycle is ignored");
  mem.set("broken", "{not json"); mem.set("array", "[1,2]");
  check(Object.keys(loadEdits(store, "broken")).length === 0 && Object.keys(loadEdits(store, "array")).length === 0 && Object.keys(loadEdits(null, "x")).length === 0, "a broken, wrong or missing store gives no edits");
  saveEdits({ getItem: () => null, setItem: () => { throw new Error("quota"); } }, key, edits);
  check(storeKey("a", "club", "1") !== storeKey("b", "club", "1") && storeKey("a", "club", "1") !== storeKey("a", "dub", "1"), "song and style give different keys");
  // cycles and the new shapes
  check(nextCycle(1) === 2 && nextCycle(8) === 1 && nextCycle(3) === 1, "cycle length goes 1, 2, 4, 8 and round");
  check(Math.abs(shapeFactor("swell", 0, 8, 2) - 0.4) < 1e-9 && Math.abs(shapeFactor("swell", 1, 8, 2) - 0.4) < 1e-9 && shapeFactor("swell", 0.2, 8, 2) > 0.9, "swell starts and ends low, is nearly full late in its first cycle");
  check(Math.abs(shapeFactor("gate", 0, 8, 2) - 1) < 0.02 && Math.abs(shapeFactor("gate", 0.125, 8, 2) - 0.4) < 0.02, "gate is open at the start of a cycle and closed in its second half");
  let step = 0; for (let p = 0; p < 1; p += 0.001) step = Math.max(step, Math.abs(shapeFactor("gate", p + 0.001, 8, 1) - shapeFactor("gate", p, 8, 1)), Math.abs(shapeFactor("swell", p + 0.001, 8, 1) - shapeFactor("swell", p, 8, 1)));
  check(step < 0.15, "no jump between two close points (no click), even at one bar per cycle");
  check(CELL_SHAPES.every((s) => CYCLE_BARS.every((c) => { const v = shapeFactor(s, 0.37, 8, c); return v >= 0.4 - 1e-9 && v <= 1 + 1e-9; })), "every shape at every cycle length stays in 0.4..1");
  // the style of entering a scene and the tail of a stem are kept, and checked on the way back
  const keep = [scene("verse", 16), scene("drop", 8)];
  let e2 = recordEdit({}, entryKey(1, keep[1]), { trans: { style: "filter", beats: 8 } });
  e2 = recordEdit(e2, cellKey(0, keep[0], "bass"), { tail: 4 });
  applyEdits(keep, e2);
  check(keep[1].trans.style === "filter" && keep[1].trans.beats === 8 && keep[0].tails.bass === 4 && keep[0].tails.drums === 0 && keep[0].trans.style === "auto", "a saved entry style and tail come back");
  const bad2 = [scene("verse", 16), scene("drop", 8)];
  applyEdits(bad2, { [entryKey(1, bad2[1])]: { trans: { style: "zigzag" as never, beats: 3 } }, [cellKey(0, bad2[0], "bass")]: { tail: 5 } });
  check(bad2[1].trans.style === "auto" && bad2[0].tails.bass === 0, "an unknown style, a length that is not offered or a wrong tail is ignored");
  return fails;
}
