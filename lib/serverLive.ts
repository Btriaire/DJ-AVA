// Magenta RealTime 2 on this Mac: one process, only while the music plays.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { LiveOrder } from "@/lib/liveMusic";
import { ROOT, STUDIO } from "@/lib/serverMusicGen";

const PYTHON = join(ROOT, "venv-magenta/bin/python"), MODEL = join(ROOT, "models/magenta-rt2");
export const liveInstalled = () => existsSync(PYTHON) && existsSync(join(MODEL, "models/mrt2_small/mrt2_small.mlxfn")) && existsSync(join(MODEL, "resources/musiccoca/text_encoder.tflite"));
const held = globalThis as { djsynthLive?: ChildProcess }; // each route may carry its own copy of this file

const line = (o: LiveOrder) => `${JSON.stringify({ ...o, styles: o.styles.map((s) => [s.song ? { song: join(STUDIO, s.song, "audio.f32") } : s.words, s.weight]) })}\n`;
export function tell(o: LiveOrder): boolean { held.djsynthLive?.stdin?.write(line(o)); return !!held.djsynthLive; }

export function play(o: LiveOrder, gone: AbortSignal): ReadableStream<Uint8Array> {
  held.djsynthLive?.kill("SIGKILL");
  const p = spawn(PYTHON, [join(process.cwd(), "scripts/magenta_live.py"), MODEL, join(ROOT, "styles")], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } }), end = () => { p.kill("SIGKILL"); };
  held.djsynthLive = p;
  let err = "";
  p.stderr.on("data", (d) => { err = (err + d).slice(-1500); });
  p.stdin.on("error", () => {});
  p.stdout.on("close", end);
  p.on("error", end);
  p.on("close", (code) => { process.off("exit", end); if (held.djsynthLive === p) held.djsynthLive = undefined; if (code) console.error(`[en direct] ${err}`); });
  process.once("exit", end);
  gone.addEventListener("abort", end);
  p.stdin.write(line(o));
  return Readable.toWeb(p.stdout) as ReadableStream<Uint8Array>;
}
