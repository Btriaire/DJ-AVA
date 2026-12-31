// The user's own instruments, seen from the page: what is in the folder, one bank, one sound, an import (app/api/instruments).
import { useEffect, useState } from "react";
import type { OwnBank, OwnInstrument, OwnList } from "./serverInstruments";
export type { OwnBank, OwnInstrument, OwnList };

const URL_ = "/api/instruments", HEADERS = { "x-djsynth-ram": "1" }; // the header only this app can send (isLocalRequest)
async function ask<T>(query: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${URL_}${query}`, { ...init, headers: HEADERS }), body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.error ?? "Le dossier des instruments ne répond pas.");
  return body as T;
}
// the id carries its name, so an instrument saved in a module is named even before the folder is read (see instrument() in sampleFont.ts)
export const ownId = (i: OwnInstrument) => `own:${i.id}|${i.label}`;
const fileOf = (id: string) => id.slice(4, id.lastIndexOf("|"));
export const readBank = (id: string) => ask<OwnBank>(`?id=${encodeURIComponent(fileOf(id))}`);
export async function fetchSample(sample: string): Promise<ArrayBuffer> {
  const r = await fetch(`${URL_}?s=${encodeURIComponent(sample)}`, { headers: HEADERS });
  if (!r.ok) throw new Error("sample");
  return r.arrayBuffer();
}
export const listDrums = async () => (await ask<{ paths: string[] }>("?drums=1")).paths; // recorded drum machines, see lib/drumBanks.ts
export const openFolder = () => ask<object>("", { method: "POST" });
export const openKontra = () => ask<object>("?app=1", { method: "POST" });

let known: OwnList | null = null, asking: Promise<void> | null = null;
const listeners = new Set<() => void>();
export function refreshOwn(): Promise<void> {
  return (asking ??= ask<OwnList>("").then((l) => { known = l; }).finally(() => { asking = null; listeners.forEach((f) => f()); }));
}
// the list, read the first time something on screen needs it
export function useOwnInstruments(): OwnList | null {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); if (!known) refreshOwn().catch(() => { /* not on the Mac: there is simply nothing to show */ }); return () => { listeners.delete(f); }; }, []);
  return known;
}

const USEFUL = /\.(sfz|sfzh|txt|inc|xml|dspreset|sf2|zip|dslibrary|h2drumkit|wav|flac|ogg|mp3|aiff?|m4a)$/i;
// one after the other: a bank is thousands of small files, or one of several hundred megabytes
export async function importFiles(files: { path: string; file: File }[], progress: (done: number, total: number) => void): Promise<string> {
  const todo = files.filter((f) => USEFUL.test(f.path) && !f.path.split("/").some((p) => p.startsWith("."))), before = known?.list.length ?? 0;
  if (!todo.length) return "Rien à ajouter : il faut un fichier SFZ, SF2, DecentSampler ou Hydrogen, ou le dossier qui le contient.";
  let done = 0, kept = 0, error = "";
  const queue = [...todo], worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      try { if ((await ask<{ result: string }>(`?name=${encodeURIComponent(f.path)}`, { method: "POST", body: f.file })).result === "kept") kept++; } catch (e) { error = `${f.path.split("/").pop()} : ${(e as Error).message}`; }
      progress(++done, todo.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await refreshOwn();
  const n = (known?.list.length ?? 0) - before;
  return error || (n > 0 ? `${n} instrument${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""}.` : kept === todo.length ? "Déjà dans ton dossier." : "Les fichiers sont copiés, mais aucun instrument n'y a été trouvé. Ajoute le dossier entier.");
}
// what was dropped on the module, folders opened
export async function droppedFiles(data: DataTransfer): Promise<{ path: string; file: File }[]> {
  const out: { path: string; file: File }[] = [], entries = [...data.items].map((i) => i.webkitGetAsEntry()).filter((e) => e !== null);
  const open = async (e: FileSystemEntry, dir: string): Promise<void> => {
    if (e.isFile) { out.push({ path: dir + e.name, file: await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)) }); return; }
    const reader = (e as FileSystemDirectoryEntry).createReader();
    for (;;) { const some = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no)); if (!some.length) return; for (const x of some) await open(x, `${dir}${e.name}/`); }
  };
  for (const e of entries) await open(e, "");
  return out;
}
