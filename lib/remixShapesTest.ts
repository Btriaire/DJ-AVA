// Fixed contract of the cell shapes: bounded, monotonic where they should be, whole cycles for the pulse
import { CELL_SHAPES, defaultShape, nextShape, sceneProgress, shapeFactor } from "./remixShapes";

export function remixShapesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
  check(near(shapeFactor("flat", 0.3), 1) && near(shapeFactor("rise", 0), 0.4) && near(shapeFactor("rise", 1), 1) && near(shapeFactor("fall", 0), 1) && near(shapeFactor("fall", 1), 0.4), "ends of the rise and the fall");
  let up = true, down = true; for (let p = 0.05; p <= 1.0001; p += 0.05) { if (!(shapeFactor("rise", p) > shapeFactor("rise", p - 0.05))) up = false; if (!(shapeFactor("fall", p) < shapeFactor("fall", p - 0.05))) down = false; }
  check(up && down, "rise rises, fall falls");
  check(near(shapeFactor("pulse", 0, 8, 2), 0.4) && near(shapeFactor("pulse", 1, 8, 2), 0.4) && near(shapeFactor("pulse", 0.125, 8, 2), 1), "pulse: low at both ends (whole cycles), full at a quarter of a cycle... half a cycle in");
  let mn = 9, mx = 0; for (let p = 0; p <= 1; p += 0.01) { const v = shapeFactor("pulse", p, 8, 2); mn = Math.min(mn, v); mx = Math.max(mx, v); }
  check(near(mn, 0.4, 0.02) && near(mx, 1, 0.02), "pulse stays between 40 % and 100 %");
  check(shapeFactor("pulse", 0.5, 2, 2) >= 0.4 && Number.isFinite(shapeFactor("pulse", 0.5, 0, 0)), "a very short scene still gets one cycle");
  check(CELL_SHAPES.every((s) => [0, 0.5, 1].every((p) => { const v = shapeFactor(s, p); return v >= 0.4 - 1e-9 && v <= 1 + 1e-9; })), "every shape stays in 0.4..1");
  check(near(shapeFactor("rise", -5), 0.4) && near(shapeFactor("rise", 9), 1) && near(shapeFactor("fall", Number.NaN), 1), "clamped, NaN counts as the start");
  check(nextShape("flat") === "rise" && nextShape("gate") === "flat" && CELL_SHAPES.every((s) => nextShape(s) !== s), "cycling through the shapes comes back to flat");
  check(defaultShape("build", "other") === "rise" && defaultShape("build", "drums") === "flat" && defaultShape("break", "other") === "pulse" && defaultShape("outro", "bass") === "fall" && defaultShape("drop", "other") === "flat", "what each role does by itself");
  check(near(sceneProgress(5, 0, 10), 0.5) && sceneProgress(-1, 0, 10) === 0 && sceneProgress(99, 0, 10) === 1 && sceneProgress(5, 10, 10) === 0 && sceneProgress(Number.NaN, 0, 10) === 0, "progress through a scene");
  return fails;
}
