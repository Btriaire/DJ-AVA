import type { LibTrack, Playlist } from "./library";
import { BUILT_IN, collect, type SmartCollection, type SmartContext } from "./smartCollections";
import { computeOrder } from "./setWizard";
import type { SetArc } from "./setBuilder";
import { trackEnergy } from "./setEnergy";

export type IdeaKind = "moment" | "auto" | "mine" | "theme" | "group" | "tag";
export interface Idea { id: string; kind: IdeaKind; name: string; hint: string; ids: string[]; sec: number; arc: SetArc }
export const KIND_LABEL: Record<IdeaKind, string> = { moment: "Moments de la soirée", auto: "Collections automatiques", mine: "Mes collections", theme: "Thèmes", group: "Artistes et groupes", tag: "Étiquettes" };

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const dur = (t: LibTrack) => t.durationSec ?? 240;
const secOf = (ids: string[], byId: Map<string, LibTrack>) => ids.reduce((s, id) => s + dur(byId.get(id)!), 0);

export function ideasOf(tracks: LibTrack[], mine: SmartCollection[], ctx: SmartContext): Idea[] {
  const byId = new Map(tracks.map(t => [t.id, t]));
  const out: Idea[] = [];
  const push = (id: string, kind: IdeaKind, name: string, hint: string, ids: string[], arc: SetArc) => { if (ids.length >= 2) out.push({ id, kind, name, hint, ids, sec: secOf(ids, byId), arc }); };

  const withBpm = tracks.filter(t => t.bpm != null);
  const warmup = withBpm.filter(t => (t.bpm! < 118) || (trackEnergy(t) != null && trackEnergy(t)! < 0.4)).map(t => t.id);
  const peak = withBpm.filter(t => (trackEnergy(t) != null && trackEnergy(t)! >= 0.65) || t.bpm! >= 126).map(t => t.id);
  const groove = withBpm.filter(t => t.bpm! >= 118 && t.bpm! <= 126).map(t => t.id);
  const close = withBpm.filter(t => (trackEnergy(t) != null && trackEnergy(t)! < 0.5) || t.bpm! < 112).map(t => t.id);
  const trip = withBpm.map(t => t.id);
  push("moment:warmup", "moment", "Échauffement", "Tempo doux, l'énergie monte", warmup, "rise");
  push("moment:peak", "moment", "Plein pic", "Les plus énergiques, un sommet aux deux tiers", peak, "peak");
  push("moment:groove", "moment", "Régulier", "Même tempo du début à la fin", groove, "flow");
  push("moment:close", "moment", "Fin de soirée", "On redescend en douceur", close, "fall");
  push("moment:trip", "moment", "Grand voyage", "Vagues et creux sur toute la bibliothèque", trip, "journey");

  for (const c of BUILT_IN) { if (c.id === "todo" || c.id === "nostems") continue; const ids = collect(tracks, c.rules, ctx).map((t) => t.id); push(`auto:${c.id}`, "auto", c.name, "", ids, "flow"); }
  for (const c of mine) { const ids = collect(tracks, c.rules, ctx).map((t) => t.id); push(`mine:${c.id}`, "mine", c.name, "", ids, "flow"); }

  // one idea for each value met, spelled the way it is most often
  const sorted = (kind: IdeaKind, of: (t: LibTrack) => readonly string[]) => {
    const by = new Map<string, { ids: string[]; names: Map<string, number> }>();
    for (const t of tracks) for (const v of new Set(of(t))) { if (!v) continue; const g: { ids: string[]; names: Map<string, number> } = by.get(norm(v)) ?? { ids: [], names: new Map() }; if (!g.ids.includes(t.id)) g.ids.push(t.id); g.names.set(v, (g.names.get(v) ?? 0) + 1); by.set(norm(v), g); }
    for (const [k, g] of by) push(`${kind}:${k}`, kind, [...g.names].sort((x, y) => y[1] - x[1])[0][0], "", g.ids, "flow");
  };
  sorted("theme", (t) => [t.theme ?? ""]); sorted("group", (t) => [t.group ?? ""]); sorted("tag", (t) => t.tags ?? []);

  const sortFn = (a: Idea, b: Idea) => b.ids.length - a.ids.length;
  const byKind: Record<IdeaKind, Idea[]> = { moment: [], auto: [], mine: [], theme: [], group: [], tag: [] };
  for (const i of out) byKind[i.kind].push(i);
  for (const k of Object.keys(byKind) as IdeaKind[]) { if (k !== "moment") byKind[k].sort(sortFn); // the evening keeps its order
    if (k === "theme" || k === "group" || k === "tag") byKind[k].length = Math.min(byKind[k].length, 24); }
  return [...byKind.moment, ...byKind.auto, ...byKind.mine, ...byKind.theme, ...byKind.group, ...byKind.tag];
}

export function setFrom(idea: Idea, tracks: LibTrack[], minutes: number, seed: number | null): string[] {
  const byId = new Map(tracks.map(t => [t.id, t]));
  const known = idea.ids.filter(id => byId.get(id)?.bpm != null);
  const unknown = idea.ids.filter(id => byId.get(id)?.bpm == null);
  if (known.length < 2) {
    const all = [...idea.ids];
    if (minutes <= 0) return all;
    let s = 0; const res: string[] = [];
    for (const id of all) { const d = dur(byId.get(id)!); if (res.length >= 2 && s + d > minutes * 60) break; res.push(id); s += d; }
    return res.length >= 2 ? res : all.slice(0, 2);
  }
  const ordered = computeOrder(known.map((id) => byId.get(id)!), idea.arc, minutes, "", seed);
  if (minutes <= 0) return [...ordered, ...unknown];
  return ordered.length > 1 ? ordered : known.slice(0, 2);
}

export function news(p: Playlist, ideas: readonly Idea[]): string[] {
  if (!p.from) return [];
  const idea = ideas.find(i => i.id === p.from);
  if (!idea) return [];
  const inSet = new Set(p.trackIds);
  const left = new Set(p.left ?? []);
  return idea.ids.filter(id => !inSet.has(id) && !left.has(id));
}

export type ShelfSort = "recent" | "name" | "long" | "energy";
export interface ShelfFilter { q: string; shelf: string | null; sort: ShelfSort }

export function shelvesOf(playlists: Playlist[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const p of playlists) { const s = p.shelf ?? ""; counts.set(s, (counts.get(s) ?? 0) + 1); }
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], "fr"));
}

export function shown(playlists: Playlist[], f: ShelfFilter, facts: (p: Playlist) => { sec: number; energy: number | null }): Playlist[] {
  const words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = playlists.filter(p => {
    if (f.shelf !== null && (p.shelf ?? "") !== f.shelf) return false;
    const hay = norm(`${p.name} ${p.shelf ?? ""}`);
    return words.every(w => hay.includes(norm(w)));
  });
  const by = (a: Playlist, b: Playlist) => { const x = facts(a), y = facts(b); return f.sort === "name" ? a.name.localeCompare(b.name, "fr") : f.sort === "long" ? y.sec - x.sec : f.sort === "energy" ? (y.energy ?? -1) - (x.energy ?? -1) : 0; };
  return filtered.reverse().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || by(a, b)); // the newest is the last one stored
}

export function facts(p: Playlist, byId: ReadonlyMap<string, LibTrack>): { songs: LibTrack[]; sec: number; energy: number | null; bpm: [number, number] | null; curve: number[] } {
  const songs = p.trackIds.map(id => byId.get(id)).filter((t): t is LibTrack => t != null);
  const sec = songs.reduce((s, t) => s + dur(t), 0);
  const energies = songs.map(trackEnergy).filter((e): e is number => e != null);
  const energy = energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null;
  const bpms = songs.map(t => t.bpm).filter((b): b is number => b != null);
  const bpm: [number, number] | null = bpms.length ? [Math.min(...bpms), Math.max(...bpms)] : null;
  let curve: number[] = [];
  if (energies.length > 32) {
    const step = energies.length / 32;
    for (let i = 0; i < 32; i++) {
      const start = Math.floor(i * step), end = Math.floor((i + 1) * step);
      const slice = energies.slice(start, end);
      curve.push(slice.reduce((a, b) => a + b, 0) / slice.length);
    }
  } else {
    curve = energies;
  }
  return { songs, sec, energy, bpm, curve };
}

export function selfTest(): void {
  const tracks: LibTrack[] = ([
    { id: "t1", name: "A", bpm: 100, durationSec: 100, group: "X", theme: "T1", tags: ["a"] },
    { id: "t2", name: "B", bpm: 120, durationSec: 100, group: "X", theme: "T1", tags: ["a"] },
    { id: "t3", name: "C", bpm: 130, durationSec: 100, group: "Y", theme: "T2", tags: ["b"] },
    { id: "t4", name: "D", bpm: 110, durationSec: 100, group: "Y", theme: "T2", tags: ["b"] },
    { id: "t5", name: "E", bpm: 125, durationSec: 100, group: "Z", theme: "T3", tags: ["c"] },
    { id: "t6", name: "F", bpm: 126, durationSec: 100, group: "Z", theme: "T3", tags: ["c"] },
    { id: "t7", name: "G", bpm: 118, durationSec: 100, group: "W", theme: "T4", tags: ["d"] },
    { id: "t8", name: "H", bpm: 119, durationSec: 100, group: "W", theme: "T4", tags: ["d"] },
    { id: "t9", name: "I", bpm: 121, durationSec: 100, group: "V", theme: "T5", tags: ["e"] },
    { id: "t10", name: "J", bpm: 122, durationSec: 100, group: "V", theme: "T5", tags: ["e"] },
    { id: "t11", name: "K", durationSec: 100, group: "U", theme: "T6", tags: ["f"] },
    { id: "t12", name: "L", durationSec: 100, group: "U", theme: "T6", tags: ["f"] },
  ] as Partial<LibTrack>[]).map((t) => ({ source: "youtube", deck: null, addedAt: 0, ...t }) as LibTrack);
  const byId = new Map(tracks.map(t => [t.id, t]));
  const ctx = { now: 0, inSets: new Set<string>(), stemReady: () => false };
  const mine: SmartCollection[] = [{ id: "m1", name: "My", rules: { bpmMin: 120, bpmMax: 125 } }];
  const ideas = ideasOf(tracks, mine, ctx);
  if (ideas.length < 5) throw new Error("setShelf: ideas too few");
  const warmup = ideas.find(i => i.id === "moment:warmup");
  if (!warmup || warmup.ids.length < 2) throw new Error("setShelf: warmup missing");
  const set = setFrom(warmup, tracks, 0, null);
  if (set.length < 2) throw new Error("setShelf: set too short");
  const set2 = setFrom(warmup, tracks, 1, null);
  if (set2.length < 2) throw new Error("setShelf: set2 too short");
  const p: Playlist = { id: "p1", name: "P", trackIds: ["t1"], from: "moment:warmup", left: ["t2"] };
  const n = news(p, ideas);
  if (n.includes("t1") || n.includes("t2")) throw new Error("setShelf: news wrong");
  const p2: Playlist = { id: "p2", name: "Q", trackIds: [], shelf: "S1" };
  const p3: Playlist = { id: "p3", name: "R", trackIds: [], shelf: "S2", pinned: true };
  const shelves = shelvesOf([p2, p3]);
  if (shelves.length !== 2) throw new Error("setShelf: shelves wrong");
  const f = (pl: Playlist) => facts(pl, byId);
  const seen = shown([p2, p3], { q: "", shelf: null, sort: "recent" }, f);
  if (seen.length !== 2 || seen[0].id !== "p3") throw new Error("setShelf: shown wrong");
  if (shown([{ ...p2, pinned: true }, { ...p3, pinned: false }], { q: "", shelf: null, sort: "recent" }, f)[0].id !== "p2") throw new Error("setShelf: a pinned set comes first");
  if (shown([{ ...p2, shelf: undefined }, { ...p3, shelf: "x" }], { q: "", shelf: "", sort: "recent" }, f).length !== 1) throw new Error("setShelf: the sets without a shelf");
  const facts1 = facts(p, byId);
  if (facts1.songs.length !== 1) throw new Error("setShelf: facts songs wrong");
  if (facts1.sec !== 100) throw new Error("setShelf: facts sec wrong");
  const facts2 = facts({ id: "p4", name: "S", trackIds: ["t1", "t2", "t3"] }, byId);
  if (facts2.bpm == null || facts2.bpm[0] !== 100 || facts2.bpm[1] !== 130) throw new Error("setShelf: facts bpm wrong");
  if (facts2.curve.length !== 3) throw new Error("setShelf: facts curve wrong");
  const shown2 = shown([p2, p3], { q: "s1", shelf: null, sort: "name" }, f);
  if (shown2.length !== 1 || shown2[0].id !== "p2") throw new Error("setShelf: shown filter wrong");
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`setShelf: ${m}`); };
  ok(ideas.find((i) => i.id === "mine:m1")!.ids.join() === "t2,t5,t9,t10" && ideas.find((i) => i.id === "group:x")!.name === "X" && ideas.find((i) => i.id === "tag:f")!.ids.length === 2, "collections, artists, tags");
  ok(n.join() === warmup.ids.filter((id) => id !== "t1" && id !== "t2").join() && !news({ ...p, from: "x" }, ideas).length, "what joined the collection since");
  ok(shown([p2, { ...p3, name: "Été" }], { q: "ete", shelf: null, sort: "name" }, f)[0]?.id === "p3" && shown([p2, p3], { q: "", shelf: "S1", sort: "recent" }, f).length === 1, "search and shelf");
}
