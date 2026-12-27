// Fixed contract of the patch matrix: 16 columns, every link kind reaches a column, keyboard moves stay in the grid
import type { RhythmRoute, RouteKind } from "./audio/rhythmBus";
import { FAMILIES, MATRIX_COLUMNS, cellLabel, cellRoute, columnOf, moveCell } from "./patchMatrix";

const ALL_KINDS: RouteKind[] = ["synth", "drum", "rack", "synth2", "sampler", "pad", "seqrec", "filter", "duck", "sfx", "djknob", "keypad", "keyfx", "plugin", "voices", "rackpreset", "stemduck", "stemfilter", "stemsend", "stemfx"];

export function patchMatrixTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  check(MATRIX_COLUMNS.length === 16 && new Set(MATRIX_COLUMNS.map((c) => c.id)).size === 16 && new Set(MATRIX_COLUMNS.map((c) => c.kind)).size === 16, "16 columns, each with its own id and kind");
  check(FAMILIES.length === 4 && FAMILIES.every((_, f) => MATRIX_COLUMNS.filter((c) => c.family === f).length === 4), "four families of four columns");
  check(MATRIX_COLUMNS.every((c) => c.label.length > 0 && c.hint.length > 0), "every column has a label and a hint");
  check(ALL_KINDS.every((k) => columnOf(k) >= 0), "none of the 20 link kinds is out of reach");
  check(columnOf("duck") === columnOf("stemduck") && columnOf("filter") === columnOf("stemfilter") && columnOf("keyfx") === columnOf("keypad") && columnOf("rack") === columnOf("rackpreset"), "the four shared kinds sit in their twin's column");
  const r = (source: RhythmRoute["source"], kind: RouteKind, on = true): RhythmRoute => ({ id: `${source}-${kind}`, source, kind, amount: 0.5, on });
  const routes = [r("bass", "synth"), r("kick", "duck", false)];
  check(cellRoute(routes, "bass", columnOf("synth"))?.id === "bass-synth", "a link is found on its crossing");
  check(cellRoute(routes, "kick", columnOf("stemduck"))?.on === false, "a muted link keeps its crossing");
  check(cellRoute(routes, "bass", columnOf("drum")) === undefined && cellRoute(routes, "snare", columnOf("synth")) === undefined, "an empty crossing is empty");
  const same = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];
  check(same(moveCell(0, 0, "ArrowUp", 9, 16), [0, 0]) && same(moveCell(0, 0, "ArrowLeft", 9, 16), [0, 0]), "the focus stops at the top and left edges");
  check(same(moveCell(8, 15, "ArrowDown", 9, 16), [8, 15]) && same(moveCell(8, 15, "ArrowRight", 9, 16), [8, 15]), "the focus stops at the bottom and right edges");
  check(same(moveCell(3, 4, "ArrowRight", 9, 16), [3, 5]) && same(moveCell(3, 4, "ArrowDown", 9, 16), [4, 4]) && same(moveCell(3, 4, "Home", 9, 16), [3, 0]) && same(moveCell(3, 4, "End", 9, 16), [3, 15]) && same(moveCell(3, 4, "x", 9, 16), [3, 4]), "arrows, Home and End move the focus, other keys do not");
  check(cellLabel("Basse", "Filtre", undefined) === "Basse vers Filtre, vide" && cellLabel("Basse", "Filtre", { amount: 0.35, on: true }) === "Basse vers Filtre, actif, 35 pour cent" && cellLabel("Basse", "Filtre", { amount: 0.5, on: false }).includes("coupé"), "the spoken label says empty, active with its intensity, or muted");
  return fails;
}
