import { prepBoard } from "./prepBoard";

export function prepBoardTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  const b = prepBoard;

  // Test 1
  const t1 = b([], 0, 0);
  check(t1.total === 0, "Test 1: total devrait être 0");
  check(t1.percent === 0, "Test 1: percent devrait être 0");
  check(t1.next === "empty", "Test 1: next devrait être 'empty'");

  // Test 2
  const t2 = b([{ bpm: 120, camelot: "8A" }, { bpm: 120, camelot: "8A" }, { bpm: 120, camelot: "8A" }, { bpm: 120, camelot: "8A" }], 4, 4);
  check(t2.percent === 100, "Test 2: percent devrait être 100");
  check(t2.next === "done", "Test 2: next devrait être 'done'");
  check(t2.bpm === 4, "Test 2: bpm devrait être 4");
  check(t2.key === 4, "Test 2: key devrait être 4");
  check(t2.stems === 4, "Test 2: stems devrait être 4");
  check(t2.remix === 4, "Test 2: remix devrait être 4");

  // Test 3
  const t3 = b([{}, {}, {}, {}], 0, 0);
  check(t3.percent === 0, "Test 3: percent devrait être 0");
  check(t3.next === "bpm", "Test 3: next devrait être 'bpm'");

  // Test 4
  const t4 = b([{ bpm: 100, camelot: "1A" }, { bpm: 100, camelot: "1A" }, { bpm: 100, camelot: "1A" }, { bpm: 100, camelot: "1A" }], 0, 0);
  check(t4.percent === 50, "Test 4: percent devrait être 50");
  check(t4.next === "stems", "Test 4: next devrait être 'stems'");

  // Test 5
  const t5 = b([{ bpm: 100, camelot: "1A" }, { bpm: 100, camelot: "1A" }, { bpm: 100, camelot: "1A" }, { bpm: 100, camelot: "1A" }], 4, 2);
  check(t5.next === "remix", "Test 5: next devrait être 'remix'");
  check(t5.percent === 88, "Test 5: percent devrait être 88");

  // Test 6
  const t6 = b([{ bpm: 0, camelot: "1A" }, { bpm: Number.POSITIVE_INFINITY, camelot: "" }], 0, 0);
  check(t6.bpm === 0, "Test 6: bpm devrait être 0");
  check(t6.key === 1, "Test 6: key devrait être 1");

  // Test 7
  const t7 = b([{ bpm: 90, camelot: "2B" }], 5, -3);
  check(t7.stems === 1, "Test 7: stems devrait être 1");
  check(t7.remix === 0, "Test 7: remix devrait être 0");

  const t8 = b([{ bpm: 90, camelot: "2B" }], Number.NaN, Number.POSITIVE_INFINITY);
  check(t8.stems === 0, "Test 8: stems devrait être 0");
  check(t8.remix === 0, "Test 8: remix devrait être 0");

  return fails;
}
