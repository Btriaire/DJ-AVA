import type { LibTrack } from "./library";
import type { MidiEntry } from "./midiPrep";

export interface Redo {
  entry: MidiEntry;
  track: LibTrack;
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 80);
}

export function toRedo(list: readonly MidiEntry[], tracks: readonly LibTrack[], rev: number): Redo[] {
  const byHash = new Map<string, LibTrack>();
  const byName = new Map<string, LibTrack[]>();
  for (const track of tracks) {
    const hash = track.stemHash;
    if (!hash) continue;
    if (!byHash.has(hash)) byHash.set(hash, track);
    const key = norm(track.name);
    const group = byName.get(key);
    if (group) group.push(track);
    else byName.set(key, [track]);
  }
  const seen = new Set<string>();
  const out: Redo[] = [];
  for (const entry of list) {
    if (entry.hash === null || entry.shift === undefined) continue;
    if (entry.rev === rev) continue;
    const same = byName.get(norm(entry.song)) ?? [];
    const target = same.find((t) => t.stemHash === entry.hash) ?? same[0] ?? byHash.get(entry.hash);
    if (!target || seen.has(target.id)) continue;
    seen.add(target.id);
    out.push({ entry, track: target });
  }
  return out;
}

export function selfTest(): void {
  const T = (id: string, name: string, stemHash?: string): LibTrack =>
    ({ id, name, stemHash } as unknown as LibTrack);
  const E = (song: string, hash: string | null, shift?: number, rev?: number): MidiEntry =>
    ({ song, hash, shift, rev } as unknown as MidiEntry);
  const ok = (cond: boolean, msg: string): void => {
    if (!cond) throw new Error("midiRedo selfTest: " + msg);
  };
  const tracks = [T("t1", "Chanson A", "hA"), T("t2", "Chanson B", "hB")];
  // rev plus ancienne : le nom l'emporte sur un hash appartenant à une autre piste
  const r1 = toRedo([E("Chanson B", "hA", 2, 1)], tracks, 3);
  ok(r1.length === 1 && r1[0].track.id === "t2", "nom prioritaire sur hash");
  // repli par hash quand le nom est inconnu
  const r2 = toRedo([E("Inconnu", "hA", 2, 1)], tracks, 3);
  ok(r2.length === 1 && r2[0].track.id === "t1", "repli par hash");
  // déjà à jour : exclu
  ok(toRedo([E("Chanson A", "hA", 2, 3)], tracks, 3).length === 0, "à jour exclu");
  // fichier importé (sans shift) ou hash nul : exclus
  ok(toRedo([E("Chanson A", "hA", undefined, 1)], tracks, 3).length === 0, "sans shift exclu");
  ok(toRedo([E("Chanson A", null, 2, 1)], tracks, 3).length === 0, "hash nul exclu");
  // rev absente traitée comme ancienne
  ok(toRedo([E("Chanson A", "hA", 2)], tracks, 3).length === 1, "rev absente gardée");
  // accents, barres, casse, coupe à 80 caractères
  const long = "A".repeat(80);
  const set2 = [T("t3", "Café / Thé", "hC"), T("t4", long + "x", "hL1"), T("t5", long + "y", "hL2")];
  const r3 = toRedo([E("CAFÉ - THÉ", "hX", 2, 1)], set2, 3);
  ok(r3.length === 1 && r3[0].track.id === "t3", "accents et barres");
  const r4 = toRedo([E("a".repeat(90), "hX", 2, 1)], set2, 3);
  ok(r4.length === 1 && r4[0].track.id === "t4", "coupe 80 et premier homonyme");
  // parmi plusieurs homonymes, celui dont le stemHash vaut entry.hash d'abord
  const dup = [T("t6", "Même Nom", "h6a"), T("t7", "meme-nom", "h7b")];
  const r5 = toRedo([E("Même nom", "h7b", 2, 1)], dup, 3);
  ok(r5.length === 1 && r5[0].track.id === "t7", "hash d'abord parmi homonymes");
  // une piste n'apparaît qu'une fois
  const r6 = toRedo([E("Chanson A", "hA", 2, 1), E("CHANSON-A", "hA", 2, 1)], tracks, 3);
  ok(r6.length === 1 && r6[0].track.id === "t1", "piste une seule fois");
}
