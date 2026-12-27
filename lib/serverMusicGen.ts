// The music models of this Mac, one short-lived Python process per sound: nothing stays in memory between two sounds.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { isLocalRequest } from "@/lib/ramOptimizer";
import { heavy } from "@/lib/heavyLane";
import { lastPct, wordsFor, type GenEngine, type GenPlan } from "@/lib/musicGenPlan";

export const ROOT = process.env.MUSIC_GEN_DIR || "/Volumes/AI_STUDIO/heavy_caches/dj_app_music_gen";
export const STUDIO = process.env.MUSIC_STUDIO_DIR || (process.env.MUSIC_GEN_DIR ? join(ROOT, "studio") : "/Volumes/AI_STUDIO/ace_music_studio"); // the user's songs: not among the caches
const WHERE: Record<GenEngine, { python: string; script: string; model: string; needs: string }> = {
  musicgen: { python: "venv-musicgen/bin/python", script: "musicgen.py", model: "models/musicgen-small", needs: "model.safetensors" },
  ace: { python: "ACE-Music-V1-Flash/.venv/bin/python", script: "acestep.py", model: "models/ace-step", needs: "acestep-v15-turbo/model.safetensors" },
  flash: { python: "ACE-Music-V1-Flash/.venv/bin/python", script: "acemusic_flash.py", model: "models/ace-music", needs: "dit/weights.safetensors" },
};
const limitMs = (p: GenPlan) => 60_000 * Math.max(20, Math.ceil(p.seconds / 8)) * (p.studio ? p.studio.count + 1 : p.seconds > 120 ? 2 : 1); // scales safely up to 6-minute songs, twice

export interface GenJob { state: "wait" | "run" | "done" | "error"; pct: number; error?: string; wav?: Buffer; child?: ChildProcess; stop?: boolean }
const held = globalThis as { djsynthGen?: Map<string, GenJob> }; // each route may carry its own copy of this file
const jobs = (held.djsynthGen ??= new Map());

export const installed = (): Record<GenEngine, boolean> => {
  const ok = (e: GenEngine) => existsSync(join(ROOT, WHERE[e].python)) && existsSync(join(ROOT, WHERE[e].model, WHERE[e].needs));
  return { musicgen: ok("musicgen"), ace: ok("ace"), flash: ok("flash") };
};
export const canEncode = () => ["audio-encoder/ms2/ms2_latent_encoder.safetensors", "audio-encoder/tokenizer/flash-audiotok-lm-lora.safetensors", "lm/model.safetensors"].every((f) => existsSync(join(ROOT, WHERE.flash.model, f)));
// the engine and the processes it starts (ACE Music has one for each model)
const killAll = (p: ChildProcess) => { try { process.kill(-p.pid!, "SIGKILL"); } catch { /* already gone */ } };
export const jobOf = (id: string) => jobs.get(id);

export function cancel(id: string): void {
  const j = jobs.get(id);
  if (!j) return;
  j.stop = true;
  if (j.child) killAll(j.child);
  jobs.delete(id);
}

export function start(plan: GenPlan, source: Buffer | null): string {
  for (const id of [...jobs.keys()]) cancel(id); // one person, one sound at a time
  const id = randomUUID(), job: GenJob = { state: "wait", pct: 0 };
  jobs.set(id, job);
  void heavy(`gen:${id}`, () => make(plan, source, job), true).catch((e: unknown) => { job.state = "error"; job.error = e instanceof Error ? e.message : "La création a échoué."; });
  return id;
}

async function make(plan: GenPlan, source: Buffer | null, job: GenJob): Promise<void> {
  if (job.stop) return;
  job.state = "run";
  const w = WHERE[plan.engine], dir = await mkdtemp(join(tmpdir(), "djsynth-gen-")), out = join(dir, "out.wav"), src = join(dir, "in.wav");
  try {
    if (source) await writeFile(src, source);
    await new Promise<void>((resolve, reject) => {
      const p = spawn("/usr/bin/nice", ["-n", "10", join(ROOT, w.python), join(process.cwd(), "scripts", w.script)], {
        detached: true, // its own group, so that all of it stops together
        env: { ...process.env, HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1", TOKENIZERS_PARALLELISM: "false", PYTHONUNBUFFERED: "1", PYTHONDONTWRITEBYTECODE: "1" },
      });
      job.child = p;
      const timer = setTimeout(() => killAll(p), limitMs(plan)), bye = () => killAll(p);
      process.once("exit", bye);
      let log = "", err = "";
      p.stdout.on("data", (d) => { log = (log + d).slice(-400); job.pct = lastPct(log) ?? job.pct; });
      p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
      p.on("error", reject);
      p.on("close", (code) => {
        clearTimeout(timer);
        process.off("exit", bye);
        if (code === 0) return resolve();
        if (!job.stop) console.error(`[créer] ${w.script}: ${err}`);
        reject(new Error(code === null ? "La création a été arrêtée : trop longue, ou plus assez de mémoire. Essaie plus court." : "Le moteur a échoué. Essaie plus court, ou ferme d'autres applications."));
      });
      p.stdin.on("error", () => {});
      p.stdin.end(JSON.stringify({ ...plan, prompt: wordsFor(plan), bpm: plan.bpm || null, key: plan.key || null, model: join(ROOT, w.model), source: source ? src : null, out, songs: STUDIO }));
    });
    if (!plan.studio) job.wav = await readFile(out); // the studio keeps its songs itself
    job.state = "done";
  } finally {
    job.child = undefined;
    await rm(dir, { recursive: true, force: true });
  }
}

// only the app itself, on the user's Mac
export const fromApp = (req: NextRequest) => process.platform === "darwin" && process.env.STEMS_CACHE_DIR == null && isLocalRequest(req.headers.get("host"), req.headers.get("origin"), req.headers.get("x-djsynth-ram"));
