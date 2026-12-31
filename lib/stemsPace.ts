// How fast stems may be computed while someone listens. The page says every few seconds that a deck plays and how the memory is;
// the server writes a number that scripts/separate_gently.py reads before each piece of a song. Nothing said for 20 s: full speed.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MemLevel } from "./memoryGovernor";

export const PACE_FILE = join(tmpdir(), "djsynth", "stems-pace");

export const paceFor = (playing: boolean, level: MemLevel): number => (!playing ? 1 : level === "critical" ? 0 : level === "warn" ? 0.35 : 0.6);

export function writePace(n: number, file = PACE_FILE): void {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, String(n));
  if (file === PACE_FILE) (globalThis as { djsynthPace?: { pace: number; at: number } }).djsynthPace = { pace: n, at: Date.now() }; // for lib/heavyLane.ts
}

export function selfTest(): void {
  const l = [paceFor(false, "critical"), paceFor(true, "ok"), paceFor(true, "warn"), paceFor(true, "critical")];
  if (l[0] !== 1 || !(l[1] < 1 && l[1] > l[2] && l[2] > l[3]) || l[3] !== 0) throw new Error("stemsPace: the more the Mac is loaded, the slower");
}
