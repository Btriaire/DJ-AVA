// The algorithms the DX7 module offers (the same table as public/dx7-worklet.js, checked equal by dx7EngineTest) and how to draw one.
export interface Dx7Algorithm { carriers: number[]; mods: Record<number, number[]>; fb: number }
export const DX7_ALGORITHMS: Record<number, Dx7Algorithm> = {
  1: { carriers: [1, 3], mods: { 1: [2], 3: [4], 4: [5], 5: [6] }, fb: 6 },
  2: { carriers: [1, 3], mods: { 1: [2], 3: [4], 4: [5], 5: [6] }, fb: 2 },
  5: { carriers: [1, 3, 5], mods: { 1: [2], 3: [4], 5: [6] }, fb: 6 },
  7: { carriers: [1, 3], mods: { 1: [2], 3: [4, 5], 5: [6] }, fb: 6 },
  8: { carriers: [1, 3], mods: { 1: [2], 3: [4, 5], 5: [6] }, fb: 4 },
  9: { carriers: [1, 3], mods: { 1: [2], 3: [4, 5], 5: [6] }, fb: 2 },
  16: { carriers: [1], mods: { 1: [2, 3, 5], 3: [4], 5: [6] }, fb: 6 },
  17: { carriers: [1], mods: { 1: [2, 3, 5], 3: [4], 5: [6] }, fb: 2 },
  22: { carriers: [1, 3, 4, 5], mods: { 1: [2], 3: [6], 4: [6], 5: [6] }, fb: 6 },
  31: { carriers: [1, 2, 3, 4, 5], mods: { 5: [6] }, fb: 6 },
  32: { carriers: [1, 2, 3, 4, 5, 6], mods: {}, fb: 6 },
};

export interface AlgoNode { op: number; row: number; col: number; carrier: boolean }
export interface AlgoLayout { nodes: AlgoNode[]; edges: { from: number; to: number }[]; rows: number; cols: number }

// Carriers on the bottom row, each modulator one row above the highest thing it feeds; columns in operator order within a row.
export function algorithmLayout(a: Dx7Algorithm): AlgoLayout {
  const feeds: Record<number, number[]> = {};
  for (const [t, ms] of Object.entries(a.mods)) for (const m of ms) (feeds[m] ??= []).push(Number(t));
  const depth = (op: number, seen: number[] = []): number => {
    if (a.carriers.includes(op) || seen.includes(op)) return 0;
    return 1 + Math.max(0, ...(feeds[op] ?? []).map((t) => depth(t, [...seen, op])));
  };
  const rowsOf = new Map<number, number[]>();
  for (let op = 1; op <= 6; op++) {
    const d = depth(op);
    rowsOf.set(d, [...(rowsOf.get(d) ?? []), op]);
  }
  const rows = Math.max(...rowsOf.keys()) + 1;
  const cols = Math.max(...[...rowsOf.values()].map((v) => v.length));
  const nodes: AlgoNode[] = [];
  for (const [d, ops] of rowsOf) {
    ops.sort((x, y) => x - y).forEach((op, i) => nodes.push({ op, row: rows - 1 - d, col: i + (cols - ops.length) / 2, carrier: a.carriers.includes(op) }));
  }
  const edges = Object.entries(a.mods).flatMap(([t, ms]) => ms.map((m) => ({ from: m, to: Number(t) })));
  return { nodes: nodes.sort((x, y) => x.op - y.op), edges, rows, cols };
}
