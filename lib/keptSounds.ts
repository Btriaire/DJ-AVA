// The sounds the user made from a stem and wants to find again: not the sound itself (it is theirs, and heavy) but where it was cut, rebuilt when it is asked for.
import { bankOf, openCut, type BankKind, type Cut, type Sound, type SongRef } from "./audio/vstCuts";
import { openCell } from "./audio/cellSound";
import { buildMap, type KeyPart } from "./keyMap";
import { morph, type Morph } from "./audio/vstMorph";
import { openSample } from "./sampleStore";

export interface Recipe { ref: SongRef; bank?: BankKind; cut?: Cut; map?: KeyPart[]; cell?: string; file?: string; morphs: Morph[] } // map: several songs on the keys; cell: a cell of the sound bank; file: a sample retouched by hand (lib/sampleStore.ts)
export interface Kept extends Recipe { id: string; name: string }
const KEY = "djsynth.vst.kept";
export function loadKept(): Kept[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(l) ? l.filter((k) => k?.id && k.ref && (k.cell || k.file || (k.ref.hash && (k.bank || k.cut || k.map?.length)))) : []; } catch { return []; } }
const put = (l: Kept[]) => { localStorage.setItem(KEY, JSON.stringify(l)); };
export function keepSound(name: string, r: Recipe): Kept { const k = { ...r, id: `kept:${Date.now().toString(36)}`, name }; put([k, ...loadKept()].slice(0, 300)); return k; }
export const deleteKept = (id: string): void => put(loadKept().filter((k) => k.id !== id));
export async function rebuild(r: Recipe, name?: string): Promise<Sound | null> {
  let s = r.file ? await openSample(r.file) : r.cell ? await openCell(r.cell) : r.map ? await buildMap(r.map) : r.bank ? await bankOf(r.ref, r.bank) : r.cut ? await openCut(r.ref, r.cut) : null;
  for (const m of s ? r.morphs : []) s = await morph(s!, m, 120);
  return s && { ...s, recipe: r, ...(name && { name }) };
}
