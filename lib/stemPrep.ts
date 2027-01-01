import { getMemLevel } from "@/lib/memoryGovernor";
import { requestFreeMemory } from "@/lib/memory";
import { idbGetBlob, idbPutBlob, loadLibrary, saveLibrary, uid, extractCover, type LibTrack, type TrackSource } from "@/lib/library";

// The prepared stems: 4 tracks fast (htdemucs), 4 tracks HD ensemble (htdemucs_ft), 4 tracks by Stem Fission, or 6 (htdemucs_6s: + guitar and piano).
export type PrepModel = "htdemucs" | "htdemucs_ft" | "htdemucs_6s" | "fission";
export const PREP_MODEL: PrepModel = "htdemucs"; // the model of entries prepared before the choice existed
export const PREP_SHIFTS = 2;
export const PREP_STEMS_BY_MODEL: Record<PrepModel, readonly string[]> = {
  htdemucs: ["drums", "bass", "other", "vocals"],
  htdemucs_ft: ["drums", "bass", "other", "vocals"],
  fission: ["drums", "bass", "other", "vocals"],
  htdemucs_6s: ["drums", "bass", "other", "vocals", "guitar", "piano"],
};
const MODEL_KEY = "djsynth.stemprep.model.v1";
let prepModel: PrepModel | null = null;
export function getPrepModel(): PrepModel {
  if (prepModel) return prepModel;
  try {
    const v = localStorage.getItem(MODEL_KEY);
    prepModel = v === "htdemucs" || v === "htdemucs_ft" || v === "htdemucs_6s" || v === "fission" ? v : "htdemucs_6s";
  } catch {
    prepModel = "htdemucs_6s";
  }
  return prepModel;
}
export function setPrepModel(m: PrepModel): void {
  prepModel = m;
  try {
    localStorage.setItem(MODEL_KEY, m);
  } catch {
    // private window: the choice holds for this visit
  }
  subscribers.forEach((cb) => cb());
}
// what the server holds in the quality of the Préparation, whoever asked for it (lib/stemsShared.ts fills it)
let served: Record<string, PrepModel> = {};
export function setServed(m: Record<string, PrepModel>): void { served = m; }
// The stems were removed from the disk (a cleaned cache): those songs are to be prepared again. `asked`: when the server was asked, a song
// finished since then is not in its answer.
export const stillThere = (ready: PrepReady[], hashes: ReadonlySet<string>, asked: number): PrepReady[] => ready.filter((r) => hashes.has(r.hash) || r.preparedAt >= asked);
export function forgetGone(hashes: ReadonlySet<string>, asked: number): void {
  const ready = stillThere(state.ready, hashes, asked);
  if (ready.length !== state.ready.length) saveState({ ...state, ready });
}
export const isServed = (hash: string): boolean => hash in served;
// the model a prepared song was made with (by its stems hash): 4-track entries from before keep working
export function prepModelOf(hash: string | undefined): PrepModel {
  const m = hash ? state.ready.find((x) => x.hash === hash)?.model ?? served[hash] : undefined;
  return m === "htdemucs_6s" || m === "htdemucs_ft" || m === "fission" ? m : "htdemucs";
}
// How the next stems are kept on the disk: "light" = MP3 256 kbit/s, 5.5 times smaller than "full" = WAV. Each song remembers its own
// (cache folder <hash>/<model>_ultra[_wav]): everything that reads prepared stems asks with prepQs(hash).
export type PrepStore = "light" | "full";

const STORE_KEY = "djsynth.stemprep.store";
let prepStore: PrepStore = "light";
let prepStoreLoaded = false;

export function getPrepStore(): PrepStore {
  if (prepStoreLoaded) return prepStore;
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(STORE_KEY) : null;
    if (v === "light" || v === "full") prepStore = v;
  } catch { /* private window: the choice holds for this visit */ }
  prepStoreLoaded = true;
  return prepStore;
}

export function setPrepStore(v: PrepStore): void {
  prepStore = v;
  prepStoreLoaded = true;
  try { localStorage.setItem(STORE_KEY, v); } catch { /* private window: the choice holds for this visit */ }
  subscribers.forEach((cb) => cb());
}

export const qsOf = (lossless: boolean): string =>
  lossless ? "&ultra=1&wav=1" : "&ultra=1";

let servedLight: ReadonlySet<string> = new Set();

export function setServedLight(l: readonly string[]): void {
  servedLight = new Set(l);
}

export function prepLossless(hash: string | undefined): boolean {
  if (hash !== undefined) {
    const hit = state.ready.find((r) => r.hash === hash);
    if (hit) return hit.lossless ?? true;
    if (servedLight.has(hash)) return false;
  }
  return true;
}

export const prepQs = (hash: string | undefined): string =>
  qsOf(prepLossless(hash));

export function hashesByModel(hashes: string[]): [PrepModel, string, string[]][] {
  const groups = new Map<string, [PrepModel, string, string[]]>();
  for (const h of hashes) {
    const model = prepModelOf(h);
    const qs = prepQs(h);
    const key = `${model}\u0000${qs}`;
    let g = groups.get(key);
    if (!g) {
      g = [model, qs, []];
      groups.set(key, g);
    }
    g[2].push(h);
  }
  return [...groups.values()];
}

export type PrepStatus = "queued" | "running" | "done" | "error";

export interface PrepJob {
  trackId: string;
  name: string;
  source: TrackSource;
  url?: string;
  status: PrepStatus;
  progress: number;
  phase?: "download" | "separate";
  error?: string;
  addedAt: number;
  hash?: string;
  model?: PrepModel; // missing on jobs queued before the 4/6 choice = htdemucs
  lossless?: boolean; // missing on jobs queued before the light choice = true
}

export interface PrepReady {
  trackId: string;
  name: string;
  source: TrackSource;
  url?: string;
  hash: string;
  model: string;
  ultra?: boolean; // quality the stems were made with; always true now
  lossless?: boolean; // missing on old entries = true
  preparedAt: number;
  durationSec?: number;
}

export interface PrepState {
  jobs: PrepJob[];
  ready: PrepReady[];
}

const STORAGE_KEY = "djsynth.stemprep.v1";
let state: PrepState = loadState();
const subscribers = new Set<() => void>();
let worker: Promise<void> | null = null;

// Why the queue is not moving right now (shown next to the stems so a wait is never a mystery)
export type PrepWait = "memory" | null;
let waitReason: PrepWait = null;
export const getPrepWait = (): PrepWait => waitReason;
function setWait(w: PrepWait) {
  if (w === waitReason) return;
  waitReason = w;
  subscribers.forEach((cb) => cb());
}



function loadState(): PrepState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as PrepState;
      // Reset running jobs to queued on load, but keep hash for resuming
      return {
        jobs: parsed.jobs.map(j =>
          j.status === "running"
            ? { ...j, status: j.hash ? "running" : "queued", progress: 0, phase: j.hash ? j.phase : undefined }
            : j
        ),
        ready: parsed.ready,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { jobs: [], ready: [] };
}

function saveState(newState: PrepState): void {
  state = newState;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
  subscribers.forEach(cb => cb());
}

function ensureWorker(): void {
  if (!worker) {
    worker = processQueue().finally(() => {
      worker = null;
    });
  }
}

async function processQueue(): Promise<void> {
  while (true) {
    const job = state.jobs.find(j => j.status === "queued" || (j.status === "running" && j.hash));
    if (!job) break;
    // A separation runs even while a deck plays (the songs to come are prepared during the set); it only gives memory
    // a chance to come back (free what can be freed, wait up to 30 s), then goes: a silent wait is worse.
    let waited = 0;
    while (getMemLevel() === "critical" && waited < 30_000) {
      setWait("memory");
      if (waited === 0) requestFreeMemory();
      await new Promise(r => setTimeout(r, 2000));
      waited += 2000;
    }
    setWait(null);

    if (job.hash) {
      // Resume existing job
      saveState({
        ...state,
        jobs: state.jobs.map(j =>
          j.trackId === job.trackId
            ? { ...j, status: "running", progress: 0, phase: "separate" }
            : j
        ),
      });
      try {
        await monitorSeparation(job.trackId, job.hash, job.model ?? PREP_MODEL, job.lossless ?? true);
      } catch (error) {
        saveState({
          ...state,
          jobs: state.jobs.map(j =>
            j.trackId === job.trackId
              ? {
                  ...j,
                  status: "error",
                  error: error instanceof Error ? error.message.substring(0, 200) : "unknown error",
                  hash: undefined,
                  phase: undefined,
                }
              : j
          ),
        });
      }
    } else {
      // New job
      saveState({
        ...state,
        jobs: state.jobs.map(j =>
          j.trackId === job.trackId
            ? { ...j, status: "running", progress: 0, phase: "download" }
            : j
        ),
      });

      try {
        const bytes = await fetchTrackBytes(job);
        saveState({
          ...state,
          jobs: state.jobs.map(j =>
            j.trackId === job.trackId
              ? { ...j, phase: "separate", progress: 0 }
              : j
          ),
        });
        const { hash } = await startSeparation(bytes, job.model ?? PREP_MODEL, job.lossless ?? true);
        saveState({
          ...state,
          jobs: state.jobs.map(j =>
            j.trackId === job.trackId
              ? { ...j, hash, phase: "separate", progress: 0 }
              : j
          ),
        });
        await monitorSeparation(job.trackId, hash, job.model ?? PREP_MODEL, job.lossless ?? true);
      } catch (error) {
        saveState({
          ...state,
          jobs: state.jobs.map(j =>
            j.trackId === job.trackId
              ? {
                  ...j,
                  status: "error",
                  error: error instanceof Error ? error.message.substring(0, 200) : "unknown error",
                  hash: undefined,
                  phase: undefined,
                }
              : j
          ),
        });
      }
    }
  }
}

async function fetchTrackBytes(job: PrepJob): Promise<ArrayBuffer> {
  if (job.source === "local") {
    const blob = await idbGetBlob(job.trackId);
    if (!blob) throw new Error("fichier introuvable");
    return await blob.arrayBuffer();
  } else {
    const res = await fetch(`/api/${job.source}/stream?id=${encodeURIComponent(job.url ?? "")}`);
    if (!res.ok) throw new Error(`erreur ${res.status}`);
    return await res.arrayBuffer();
  }
}

async function startSeparation(bytes: ArrayBuffer, model: PrepModel, lossless: boolean): Promise<{ hash: string }> {
  const res = await fetch(
    `/api/stems/separate?prefetch=1&model=${model}&shifts=${PREP_SHIFTS}${qsOf(lossless)}`,
    { method: "POST", body: bytes }
  );
  if (!res.ok) {
    // the server explains why (e.g. a too-heavy GPU job): show that text, not just the status
    const detail = await res.json().then((j: { error?: string }) => j.error).catch(() => undefined);
    throw new Error(detail || `erreur ${res.status}`);
  }
  return await res.json() as { hash: string };
}

async function monitorSeparation(trackId: string, hash: string, model: PrepModel, lossless: boolean): Promise<void> {
  let idlePolls = 0; // consecutive polls with nothing running on the server
  while (true) {
    const job = state.jobs.find(j => j.trackId === trackId);
    if (!job) return; // Job was canceled

    const s = await (await fetch(
      `/api/stems/status?hash=${hash}&model=${model}${qsOf(lossless)}`
    )).json() as { cached?: boolean; progress?: number | null; error?: string | null };

    if (s.cached) {
      const lib = loadLibrary();
      const track = lib.tracks.find(t => t.id === trackId);
      saveState({
        jobs: state.jobs.filter(j => j.trackId !== trackId),
        ready: [
          ...state.ready.filter((r) => r.trackId !== trackId), // prepared again (in 6 tracks): the new stems replace the old
          {
            trackId,
            name: job.name,
            source: job.source,
            url: job.url,
            hash,
            model,
            ultra: true,
            lossless,
            preparedAt: Date.now(),
            durationSec: track?.durationSec,
          },
        ],
      });
      // the analyses made once on the server from the new stems: notes, voice, effects, human voices, Stems Pad samples
      void fetch(`/api/stems/map?hash=${hash}&model=${model}${qsOf(lossless)}`).catch(() => undefined);
      return;
    }

    if (s.error) throw new Error(s.error);

    idlePolls = s.progress == null ? idlePolls + 1 : 0;
    if (idlePolls >= 20) throw new Error("le serveur n'a plus de progression pour ce morceau (redémarrage de l'appli ?) : relance avec Stems");

    saveState({
      ...state,
      jobs: state.jobs.map(j =>
        j.trackId === trackId ? { ...j, progress: s.progress ?? j.progress } : j
      ),
    });

    await new Promise(r => setTimeout(r, 3000));
  }
}

export function getPrepState(): PrepState {
  return state;
}

// the prepared stems of a library track (what the deck should load instead of separating again)
export function getPreparedStems(trackId: string): PrepReady | undefined {
  return state.ready.find(r => r.trackId === trackId);
}

export function subscribePrep(cb: () => void): () => void {
  subscribers.add(cb);
  return () => subscribers.delete(cb);
}

export function enqueuePrep(tracks: LibTrack[]): number {
  // a job that failed is not "in progress": it can be queued again (its old error is replaced)
  // a song already prepared with the chosen model is skipped; prepared in 4 tracks while 6 are asked, it is done again
  const model = getPrepModel();
  const existingIds = new Set([
    ...state.jobs.filter(j => j.status !== "error").map(j => j.trackId),
    ...state.ready.filter(r => r.model === model).map(r => r.trackId),
  ]);

  const newJobs = tracks
    .filter(t => !existingIds.has(t.id))
    .map(t => ({
      trackId: t.id,
      name: t.name,
      source: t.source,
      url: t.url,
      status: "queued" as const,
      progress: 0,
      addedAt: Date.now(),
      model,
      lossless: getPrepStore() === "full",
    }));

  if (newJobs.length > 0) {
    const requeued = new Set(newJobs.map(j => j.trackId));
    saveState({
      ...state,
      jobs: [...state.jobs.filter(j => !requeued.has(j.trackId)), ...newJobs],
    });
    ensureWorker();
  }

  return newJobs.length;
}

export function hurryPrep(trackId: string): void { // its separation is the next one
  const first = state.jobs.filter((j) => j.trackId === trackId && j.status === "queued");
  if (first.length) saveState({ ...state, jobs: [...state.jobs.filter((j) => j.status !== "queued"), ...first, ...state.jobs.filter((j) => j.status === "queued" && j.trackId !== trackId)] });
}

export function cancelPrep(trackId: string): void {
  saveState({
    ...state,
    jobs: state.jobs.filter(j => j.trackId !== trackId || j.status === "running"),
  });
}

// stems made lighter or erased on the disk (components/prep/StemSpace.tsx)
export function afterStems(what: "light" | "erase", hashes: string[]): void {
  const hit = new Set(hashes);
  if (what === "light") servedLight = new Set([...servedLight, ...hashes]);
  else served = Object.fromEntries(Object.entries(served).filter(([h]) => !hit.has(h)));
  saveState({ ...state, ready: what === "light" ? state.ready.map((r) => (hit.has(r.hash) ? { ...r, lossless: false } : r)) : state.ready.filter((r) => !hit.has(r.hash)) });
}

export function forgetPrep(trackId: string): void {
  saveState({
    ...state,
    ready: state.ready.filter(r => r.trackId !== trackId),
  });
}

export async function saveFileToLibrary(file: File): Promise<LibTrack> {
  const lib = loadLibrary();
  const name = file.name.replace(/\.[^/.]+$/, "");
  const existing = lib.tracks.find(t =>
    t.source === "local" && t.name === name
  );

  if (existing) return existing;

  const id = uid();
  await idbPutBlob(id, file);
  const art = (await extractCover(file)) ?? undefined;

  const track: LibTrack = {
    id,
    name,
    source: "local",
    deck: null,
    art,
    addedAt: Date.now(),
  };

  if (!await saveLibrary({ ...lib, tracks: [track, ...lib.tracks] })) {
    throw new Error("stockage du navigateur plein");
  }

  return track;
}

// Resume queued jobs after app reload
if (typeof window !== "undefined") {
  // Check if there are queued jobs or jobs to resume on load
  if (state.jobs.some(j => j.status === "queued" || (j.status === "running" && j.hash))) {
    // Schedule worker restart after small delay to ensure UI is ready
    setTimeout(() => ensureWorker(), 3000);
  }
}
