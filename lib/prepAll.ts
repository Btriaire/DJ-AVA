// One press prepares everything: tempo, quality, stems, then every reading of the stems and the markers, song after song.
// It lives outside the page: it goes on when another view is opened, and each result is written in the library as it comes.
import { useEffect, useState, useSyncExternalStore } from "react";
import { analyzeLibraryTrack } from "@/lib/analyzeTrack";
import { readSong } from "@/lib/audio/vstFeed";
import { hasPrep, loadPrep, prepareFromServer } from "@/lib/audio/remixPrepStore";
import { cuedNames, cuesFromStrips, loadCues, saveCues } from "@/lib/deckCues";
import { convertToMidi } from "@/lib/midiPrep";
import { heavy, hurry, type Lane } from "@/lib/heavyLane";
import { idbGetBlob, loadLibrary, patchTrack, type LibTrack } from "@/lib/library";
import { kbpsFromSize, qualityFromKbps } from "@/lib/quality";
import { prepQs, cancelPrep, enqueuePrep, getPrepModel, getPrepState, hashesByModel, hurryPrep, isServed, prepModelOf, subscribePrep } from "@/lib/stemPrep";
import { padReady, runPadNow } from "@/lib/stemsPadPrep";
import { stemListRead } from "@/lib/stemsShared";

export type StepId = "tempo" | "quality" | "stems" | "eq" | "drum" | "voice" | "remix" | "pads" | "vst" | "midi" | "cues";
type LaneId = "net" | "check" | "stems" | "server" | "page";
// soft: a song is ready without it (a quality YouTube does not tell, a song too short for markers)
export const STEPS: { id: StepId; label: string; lane: LaneId; soft?: boolean; help: string }[] = [
  { id: "tempo", label: "Tempo, clé", lane: "net", help: "Mesure le BPM et la tonalité : tout le reste s'appuie dessus" },
  { id: "quality", label: "Qualité", lane: "check", soft: true, help: "Lit la qualité audio et vidéo du titre (YouTube et fichiers)" },
  { id: "stems", label: "Stems", lane: "stems", help: "Sépare la voix, la batterie, la basse et le reste (6 pistes : guitare et piano aussi)" },
  { id: "eq", label: "15 bandes", lane: "server", help: "Mesure le spectre réel de chaque stem : l'égaliseur 15 bandes en tire ses recettes" },
  { id: "drum", label: "Batterie", lane: "server", help: "Classe chaque coup (kick, caisse, charley), mesure le groove et les fills : pour Jam Batterie" },
  { id: "voice", label: "Voix", lane: "server", help: "Repère les phrases, les syllabes, les sifflantes et les souffles : pour Voix du morceau" },
  { id: "remix", label: "Remix", lane: "page", help: "Lit les stems en profondeur : où la voix se tait, ce que fait chaque stem mesure par mesure" },
  { id: "pads", label: "Pads", lane: "server", help: "Cherche les boucles de 1, 2 et 4 mesures et les coups du titre : pour Stems Pad" },
  { id: "vst", label: "VST Prep", lane: "server", soft: true, help: "Lit chaque note des synthés, de la basse et de la voix : ses vrais sons peuvent nourrir n'importe quel VST" },
  { id: "midi", label: "MIDI", lane: "page", soft: true, help: "Écrit la partition de chaque stem en fichiers MIDI, calés sur les mesures, avec les accords : pour les VST, Logic ou FL Studio" },
  { id: "cues", label: "Repères", lane: "page", soft: true, help: "Pose Entrée, Drop, Pause et Sortie sur les platines, là où tu n'en as pas posé" },
];
const STEP = new Map(STEPS.map((s) => [s.id, s]));

// ---- what a song still lacks ---------------------------------------------------------------------------------------
export type Have = Partial<Record<StepId, boolean>>;
export function missingSteps(t: Pick<LibTrack, "bpm" | "camelot" | "quality" | "source" | "durationSec">, have: Have): StepId[] {
  const out: StepId[] = [];
  if (!((t.bpm ?? 0) > 0) || !t.camelot) out.push("tempo");
  if (!t.quality && (t.source === "youtube" || (t.source === "local" && !!t.durationSec))) out.push("quality");
  if (!have.stems) out.push("stems");
  for (const s of ["eq", "drum", "voice", "remix", "pads", "vst", "midi"] as const) if (!have.stems || !have[s]) out.push(s);
  if (!have.cues) out.push("cues");
  return out;
}
export const isReady = (missing: readonly StepId[]) => missing.every((s) => STEP.get(s)?.soft);

type Read = "eq" | "drum" | "voice" | "vst" | "pads" | "remix" | "midi";
export type PrepStatus = Record<Read, ReadonlySet<string>>;
const NONE: PrepStatus = { eq: new Set(), drum: new Set(), voice: new Set(), vst: new Set(), pads: new Set(), remix: new Set(), midi: new Set() };
const ROUTE = { eq: "fx", drum: "drums", voice: "voice", vst: "notes" } as const;

// which of these stems already have each reading; one request per reading and per model (4 and 6 tracks live apart)
export async function readPrepStatus(hashes: string[]): Promise<PrepStatus> {
  if (!hashes.length) return NONE;
  const ask = async (k: keyof typeof ROUTE) => new Set((await Promise.all(hashesByModel(hashes).map(async ([model, qs, list]) => {
    const r = await fetch(`/api/stems/${ROUTE[k]}?status=1&model=${model}${qs}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hashes: list }) });
    return ((await r.json()) as { ready?: string[] }).ready ?? [];
  }))).flat());
  const [eq, drum, voice, vst, pads, remix, midi] = await Promise.all([
    ask("eq"), ask("drum"), ask("voice"), ask("vst"), padReady(hashes),
    Promise.all(hashes.map(async (h) => ((await hasPrep(h)) ? h : ""))).then((l) => new Set(l.filter(Boolean))),
    fetch("/api/midi?status=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hashes }) }).then((r) => r.json()).then((a: { ready?: string[] }) => new Set(a.ready ?? []), () => new Set<string>()),
  ]);
  return { eq, drum, voice, vst, pads, remix, midi };
}
const hashOf = (t: LibTrack) => t.stemHash ?? getPrepState().ready.find((r) => r.trackId === t.id)?.hash;
export function haveOf(t: LibTrack, st: PrepStatus, cued: ReadonlySet<string>): Have {
  const h = hashOf(t) ?? "", stems = !!h && (isServed(h) || getPrepState().ready.some((r) => r.trackId === t.id)); // stems a deck made in another quality cannot be read here
  return { stems, cues: cued.has(t.name), eq: st.eq.has(h), drum: st.drum.has(h), voice: st.voice.has(h), vst: st.vst.has(h), pads: st.pads.has(h), remix: st.remix.has(h), midi: st.midi.has(h) };
}

// ---- the work under way ----------------------------------------------------------------------------------------------
export type StepState = "wait" | "run" | "ok" | "fail";
export interface PrepItem { id: string; name: string; min: number; steps: Partial<Record<StepId, StepState>>; why?: string }
export interface PrepRun { items: PrepItem[]; running: boolean; stopping: boolean; done: number } // done: steps finished since the start (the readers look again when it moves)
let run: PrepRun = { items: [], running: false, stopping: false, done: 0 };
const listeners = new Set<() => void>();
const set = (next: Partial<PrepRun>) => { run = { ...run, ...next }; listeners.forEach((l) => l()); };
export const getPrepRun = () => run;
export const subscribePrepRun = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const usePrepRun = () => useSyncExternalStore(subscribePrepRun, getPrepRun, getPrepRun);

const mark = (id: string, step: StepId, to: StepState | null, why?: string) => set({
  done: run.done + (to === "ok" || to === "fail" ? 1 : 0),
  items: run.items.map((it) => { if (it.id !== id) return it; const steps = { ...it.steps }; if (to) steps[step] = to; else delete steps[step]; return { ...it, steps, why: why ?? it.why }; }),
});

// How long each step takes per minute of music, learned on this Mac. No measure yet: no promise.
const SPEED_KEY = "djsynth.prep.speed.v1";
export type Speed = Record<string, number>;
const speedKey = (s: StepId) => (s === "stems" ? `stems.${getPrepModel()}` : s);
export function readSpeed(): Speed { try { return (JSON.parse(localStorage.getItem(SPEED_KEY) ?? "{}") as Speed) ?? {}; } catch { return {}; } }
function learn(step: StepId, ms: number, min: number): void {
  if (ms < 500) return; // the server had it already: that is not the time of the work
  const all = readSpeed(), k = speedKey(step), v = ms / 1000 / Math.max(0.5, min);
  all[k] = all[k] ? all[k] * 0.6 + v * 0.4 : v;
  try { localStorage.setItem(SPEED_KEY, JSON.stringify(all)); } catch { /* storage full: no estimate */ }
}
// The lanes work side by side: the longest one gives the time left. null while a step still to do was never timed.
export function etaSec(items: readonly PrepItem[], speed: Speed, keyOf: (s: StepId) => string = speedKey): number | null {
  const lanes = new Map<LaneId, number>();
  for (const it of items) for (const [id, st] of Object.entries(it.steps) as [StepId, StepState][]) {
    const def = STEP.get(id);
    if (!def || (st !== "wait" && st !== "run")) continue;
    const s = speed[keyOf(id)];
    if (s) lanes.set(def.lane, (lanes.get(def.lane) ?? 0) + s * Math.max(0.5, it.min) * (st === "run" ? 0.5 : 1));
    else if (!def.soft) return null;
  }
  return Math.max(0, ...lanes.values());
}

let ticket = 0; // a stop changes it: what was waiting gives up
let chains = 0;
const urgent = new Set<string>(), dropped = new Set<string>(); // songs asked before the others, songs taken out of the work
const lanes: Record<LaneId, Lane> = Object.fromEntries((["net", "check", "stems", "server", "page"] as const).map((k) => [k, { waiting: [], current: null }])) as unknown as Record<LaneId, Lane>;

// waits for the separation of one song in the common queue (lib/stemPrep.ts); gives the hash of its stems
function stemsOf(t: LibTrack, live: () => boolean, started: () => void): Promise<string> {
  return new Promise((ok, no) => {
    let off = () => {};
    const end = (fn: () => void) => { off(); fn(); };
    const look = () => {
      const s = getPrepState(), job = s.jobs.find((j) => j.trackId === t.id), ready = s.ready.find((r) => r.trackId === t.id);
      if (!live()) end(() => no(new Error("arrêté")));
      else if (job?.status === "error") end(() => no(new Error(job.error || "séparation impossible")));
      else if (job) { if (job.status === "running") started(); }
      else if (ready) end(() => ok(ready.hash));
      else end(() => no(new Error("retiré de la file")));
    };
    enqueuePrep([t]);
    off = subscribePrep(look);
    look();
  });
}

const read = (k: "eq" | "drum" | "voice") => async (t: LibTrack) => {
  const r = await fetch(`/api/stems/${ROUTE[k]}?hash=${t.stemHash}&model=${prepModelOf(t.stemHash)}${prepQs(t.stemHash)}&bpm=${t.bpm ?? 0}`);
  if (!((await r.json()) as Record<string, unknown>)[ROUTE[k]]) throw new Error("les stems n'ont pas pu être lus");
};
// what each step does; what it returns is written in the library
const WORK: Record<Exclude<StepId, "stems">, (t: LibTrack) => Promise<Partial<LibTrack> | void>> = {
  tempo: async (t) => {
    const r = await analyzeLibraryTrack(t);
    if (!r) throw new Error("tempo introuvable (le titre ne s'ouvre pas)");
    const camelot = t.camelot || r.camelot || undefined;
    return t.bpm ? { camelot } : { bpm: r.bpm, bpmEstimated: true, bpmConfidence: r.bpmConfidence, camelot }; // what is known is kept
  },
  quality: async (t) => {
    if (t.source === "local") {
      const blob = await idbGetBlob(t.id);
      if (!blob || !t.durationSec) throw new Error("fichier introuvable");
      const abr = kbpsFromSize(blob.size, t.durationSec);
      return { abr, quality: qualityFromKbps(abr) };
    }
    const q = (await (await fetch(`/api/youtube/quality?id=${encodeURIComponent(t.url ?? "")}`)).json()) as { abr?: number; quality?: LibTrack["quality"]; height?: number; meta?: LibTrack["meta"] };
    if (!q.quality) throw new Error("qualité inconnue");
    return { abr: q.abr ?? undefined, quality: q.quality, height: q.height ?? undefined, meta: q.meta && Object.keys(q.meta).length ? q.meta : undefined };
  },
  eq: read("eq"), drum: read("drum"), voice: read("voice"),
  vst: async (t) => { if (!(await readSong({ hash: t.stemHash!, model: prepModelOf(t.stemHash), qs: prepQs(t.stemHash) }))) throw new Error("les notes n'ont pas pu être lues"); },
  midi: async (t) => { await convertToMidi(t); },
  pads: async (t) => { if (!(await runPadNow(t))) throw new Error("les fichiers de stems ne sont plus sur le disque"); },
  remix: async (t) => { if (!(await prepareFromServer(t.stemHash!, prepModelOf(t.stemHash), prepQs(t.stemHash), t.bpm ?? 0))) throw new Error("lecture des stems impossible"); },
  cues: async (t) => {
    const p = await loadPrep(t.stemHash!);
    const found = p ? cuesFromStrips(p) : [], mine = loadCues(t.name);
    if (!found.some((c) => c !== null)) throw new Error("trop court pour des repères");
    saveCues(t.name, mine.map((c, i) => c ?? found[i]));
  },
};

async function chain(first: LibTrack, steps: readonly StepId[], my: number): Promise<void> {
  let t = first;
  const live = () => my === ticket && !dropped.has(first.id), min = (first.durationSec ?? 240) / 60;
  const step = async (id: StepId): Promise<boolean> => {
    if (!steps.includes(id)) return true;
    try {
      let at = performance.now(), patch: Partial<LibTrack> | void;
      if (id === "stems") {
        let on = false;
        patch = { stemHash: await stemsOf(t, live, () => { if (!on) { on = true; at = performance.now(); mark(t.id, id, "run"); } }) };
        if (!on) at = performance.now();
      } else {
        patch = await heavy(`${id} ${t.id}`, async () => {
          if (!live()) throw new Error("arrêté");
          at = performance.now();
          mark(t.id, id, "run");
          return WORK[id](t);
        }, urgent.has(t.id), lanes[STEP.get(id)!.lane]);
      }
      learn(id, performance.now() - at, min);
      if (patch) { t = { ...t, ...patch }; patchTrack(t.id, patch); }
      mark(t.id, id, "ok");
      return true;
    } catch (e) {
      const soft = STEP.get(id)!.soft;
      mark(t.id, id, live() ? "fail" : null, live() && !soft ? `${STEP.get(id)!.label} : ${e instanceof Error ? e.message : "échec"}` : undefined);
      return false;
    }
  };
  const all = async (...ids: StepId[]) => { for (const id of ids) await step(id); };
  await Promise.all([step("quality"), (async () => {
    const [, stems] = await Promise.all([step("tempo"), step("stems")]); // the drums and the pads need the tempo
    t = { ...t, stemHash: hashOf(t) };
    if (stems && t.stemHash && live()) await Promise.all([all("eq", "drum", "voice", "vst", "pads", "midi"), all("remix", "cues")]);
    else for (const s of ["eq", "drum", "voice", "remix", "pads", "vst", "midi", "cues"] as const) if (steps.includes(s)) mark(t.id, s, null);
  })()]);
}

// Prepares what these songs lack; with `only`, these steps alone (`again`: even when they are already done). Gives the number of songs started.
export async function prepareAll(tracks: LibTrack[], only?: readonly StepId[], again = false): Promise<number> {
  const hashes = tracks.map(hashOf).filter((h): h is string => !!h);
  const st = await readPrepStatus(hashes).catch(() => NONE), cued = cuedNames();
  const my = ticket;
  const todo = tracks.map((t) => {
    const have = haveOf(t, st, cued), lacks = missingSteps(t, have);
    let steps = !only ? lacks : again ? [...only] : lacks.filter((s) => only.includes(s));
    if (!have.stems && !steps.includes("stems")) steps = steps.filter((s) => s === "tempo" || s === "quality"); // nothing to read yet
    const busy = run.running ? run.items.find((it) => it.id === t.id)?.steps : undefined;
    return { t, steps: steps.filter((s) => busy?.[s] !== "wait" && busy?.[s] !== "run") };
  }).filter((x) => x.steps.length);
  if (!todo.length) return 0;
  const old = new Map((run.running ? run.items : []).map((it) => [it.id, it]));
  for (const { t, steps } of todo) old.set(t.id, { id: t.id, name: t.name, min: (t.durationSec ?? 240) / 60, steps: { ...old.get(t.id)?.steps, ...Object.fromEntries(steps.map((s) => [s, "wait"])) } });
  for (const { t } of todo) dropped.delete(t.id);
  if (!run.running) urgent.clear();
  set({ items: [...old.values()], running: true, stopping: false });
  for (const { t, steps } of todo) {
    chains++;
    void chain(again && steps.includes("tempo") ? { ...t, bpm: undefined, camelot: undefined } : t, steps, my).finally(() => { if (--chains === 0) set({ running: false, stopping: false }); });
  }
  return todo.length;
}

// This song before all the others that wait, at each of its steps.
export function prepareFirst(id: string): void {
  urgent.add(id);
  for (const l of Object.values(lanes)) hurry(l, (k) => k.endsWith(` ${id}`));
  hurryPrep(id);
  set({ items: [...run.items.filter((it) => it.id === id), ...run.items.filter((it) => it.id !== id)] });
}
// Takes one song out of the work; what is already done stays.
export function dropFromPrep(id: string): void {
  dropped.add(id);
  set({ items: run.items.filter((it) => it.id !== id) });
  cancelPrep(id);
}

// ---- the songs put aside prepare themselves, whatever view is open (each one once per launch; the very long ones wait for a hand)
export const LONG_TRACK_SEC = 1200, AUTO_KEY = "djsynth.prep.open.auto";
const tried = new Set<string>();
export async function autoPrepare(): Promise<number> {
  if (typeof localStorage === "undefined" || localStorage.getItem(AUTO_KEY) !== "1" || !stemListRead()) return 0;
  const fresh = loadLibrary().tracks.filter((t) => t.later && !tried.has(t.id) && (t.durationSec ?? 0) <= LONG_TRACK_SEC);
  if (!fresh.length) return 0;
  fresh.forEach((t) => tried.add(t.id));
  const st = await readPrepStatus(fresh.map(hashOf).filter((h): h is string => !!h)).catch(() => NONE), cued = cuedNames();
  const todo = fresh.filter((t) => !isReady(missingSteps(t, haveOf(t, st, cued))));
  return todo.length ? prepareAll(todo) : 0;
}

// Stops what waits. The step under way ends (a separation cannot be cut without losing its work).
export function stopPrepareAll(): void {
  ticket++;
  set({ stopping: run.running });
  for (const it of run.items) if (it.steps.stems === "wait") cancelPrep(it.id);
  cancelPrep(""); // tells the ones that wait for the separation under way
}

// the readings already made for these songs, looked at again when a step ends and every 15 s (a deck can make them too)
export function usePrepStatus(hashes: string[]): PrepStatus {
  const [st, setSt] = useState<PrepStatus>(NONE);
  const key = [...new Set(hashes)].join(","), { done } = usePrepRun();
  useEffect(() => {
    let live = true;
    const look = () => void readPrepStatus(key ? key.split(",") : []).then((r) => { if (live) setSt(r); }).catch(() => undefined);
    look();
    const id = setInterval(look, 15000);
    return () => { live = false; clearInterval(id); };
  }, [key, done]);
  return st;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`prepAll: ${what}`); };
  const song = { bpm: 120, camelot: "8A", quality: undefined, source: "youtube", durationSec: 200 } as const;
  must(missingSteps(song, {}).join() === "quality,stems,eq,drum,voice,remix,pads,vst,midi,cues", "a raw song lacks everything but its tempo");
  must(missingSteps(song, { eq: true, drum: true }).includes("eq"), "a reading without its stems does not count");
  const full: Have = { stems: true, eq: true, drum: true, voice: true, remix: true, pads: true, vst: true, midi: true, cues: true };
  must(missingSteps({ ...song, quality: "HQ" }, full).length === 0 && isReady(missingSteps(song, full)), "ready without its quality");
  must(!isReady(missingSteps({ ...song, camelot: undefined }, full)) && !isReady(missingSteps(song, { ...full, pads: false })), "not ready");
  must(!missingSteps({ ...song, source: "spotify" }, full).length, "no quality to read on Spotify");
  const items: PrepItem[] = [{ id: "a", name: "a", min: 4, steps: { stems: "wait", eq: "wait", tempo: "ok" } }, { id: "b", name: "b", min: 2, steps: { stems: "run", eq: "wait" } }];
  const k = (s: StepId) => s;
  must(etaSec(items, { stems: 30, eq: 5 }, k) === 150, `the longest lane: ${etaSec(items, { stems: 30, eq: 5 }, k)}`);
  must(etaSec(items, { eq: 5 }, k) === null, "never timed: no promise");
  must(etaSec([{ id: "a", name: "a", min: 4, steps: { stems: "ok", cues: "wait" } }], {}, k) === 0, "a soft step does not hold the estimate");
}
