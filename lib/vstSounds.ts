// Every sound of the synthesizers in one index: the presets, the sounds of the videos, the song each one belongs to. Favourites are shared by all of them.
import type { Kept } from "./keptSounds";
import { VST_PRESETS, dmOf, type VstKind, type VstPreset } from "./vstPresets";
import { DM_ALBUMS, bare, dmYear } from "./vstDepeche";
import { VIDEO_SOUNDS, type VideoSound } from "./vstVideoSounds";

export type Family = "pad"|"voice"|"bass"|"lead"|"keys"|"bell"|"seq"|"hit";
export const FAMILIES: [Family, string][] = [
  ["pad", "Nappes"], ["voice", "Voix et chœurs"], ["bass", "Basses"], ["lead", "Mélodies"],
  ["keys", "Claviers et accords"], ["bell", "Cloches"], ["seq", "Séquences"], ["hit", "Percussions et effets"],
];
export interface Found { id: string; from: "synth"|"video"|"mine"|"bank"|"kept"; name: string; song: string; year: number; fam: Family; acw: boolean; tag: string; hay: string; preset?: VstPreset; video?: VideoSound; bank?: string; kept?: Kept }
const GUESS: [RegExp, Family][] = [[/bass|contrebasse/i, "bass"], [/drum|kit|perc|snare|kick|timpani/i, "hit"], [/bell|vibra|glock|marimba|chime|celesta|xylo/i, "bell"], [/pad|string|choir|ensemble|violin|cello|nappe|voice|vox|aah|ooh/i, "pad"], [/lead|solo|flute|sax|trumpet|oboe|clarinet|violon/i, "lead"], [/seq|arp/i, "seq"]];
export const guessFamily = (name: string): Family => GUESS.find(([r]) => r.test(name))?.[1] ?? "keys"; // a sound of a bank says what it is by its name only

// the names people say, short enough for a label
export const SHORT: Record<VstKind, string> = { sh101: "SH-101", sys100: "System-100M", vp330: "VP-330", d50: "D-50", jd800: "JD-800", jp8000: "JP-8000", gtrelec: "Guitare électrique", gtrfolk: "Guitare acoustique", gtrbass: "Basse", strings: "Cordes d'orchestre", serum: "Serum", juno: "Juno-106", moog: "Minimoog", alchemy: "Alchemy", tb303: "TB-303", fm8: "DX7", organ: "Hammond B-3", pluck: "Fairlight", prophet: "Prophet-5", obxa: "OB-Xa", cs80: "CS-80", solina: "Solina", arp2600: "ARP 2600", stage73: "Rhodes", ms20: "MS-20", buchla: "Buchla", jupiter8: "Jupiter-8", synclavier: "Synclavier", emulator: "Emulator II", mellotron: "Mellotron", pigments: "Pigments", wavestation: "Wavestation", ppgwave: "PPG Wave", basildon: "Basildon", hansa: "Hansa", violator: "Violator", subtractor: "Subtractor", malstrom: "Malström", thor: "Thor", nnxt: "NN-XT", europa: "Europa", grain: "Grain", humana: "Humana" };
const ACW = "DM · ";
const FAM_MAP: Record<string, Family> = {
  pad: "pad", strings: "pad", swell: "pad", drone: "pad", texture: "pad", calm: "pad", dub: "pad",
  choir: "voice", gospel: "voice", bass: "bass", acid: "bass", sub: "bass",
  lead: "lead", brass: "lead", flute: "lead", ethnic: "lead",
  keys: "keys", organ: "keys", ep: "keys", piano: "keys", stab: "keys", chord: "keys", pluck: "keys", harp: "keys", guitar: "keys", jazz: "keys", soul: "keys", lofi: "keys", funk: "keys",
  bell: "bell", mallet: "bell", gong: "bell", perc: "hit", hit: "hit", fx: "hit",
};
export function familyOf(category: string): Family { return FAM_MAP[category.trim().toLowerCase()] ?? "seq"; }

// Flatten DM songs once, longest bare title first.
const COMMON = new Set(["home","clean","shame","fools","breathe","precious","insight"]);
const key = (s: string) => bare(s).replace(/ (?:the|a|and|in)(?= )/g, ""); // « Enjoy Silence » is « Enjoy the Silence »
const SONGS: { b: string; t: string; y: number; c: boolean }[] = [];
for (const a of DM_ALBUMS) for (const t of [...a.songs, ...(a.more ?? [])]) { const b = key(t); SONGS.push({ b, t, y: a.year, c: COMMON.has(b.trim()) }); }
SONGS.sort((x, y) => y.b.length - x.b.length);
const ALBUM_TITLE = new Map<number, string>(); for (const a of DM_ALBUMS) ALBUM_TITLE.set(a.year, a.title);

export function songIn(name: string): { song: string; year: number } {
  const bName = key(name), bStripped = key(name.startsWith(ACW) ? name.slice(ACW.length) : name);
  for (const e of SONGS) if (e.c ? bStripped.startsWith(e.b) : bName.includes(e.b)) return { song: e.t, year: e.y };
  return { song: "", year: dmYear(name) || (DM_ALBUMS.find((a) => bName.includes(key(a.title)))?.year ?? 0) };
}

const hayOf = (name: string, tag: string, song: string, album: string, year: number, fam: Family) => bare(`${name} ${tag} ${song} ${album} ${year > 0 ? year : ""} ${FAMILIES.find(([f]) => f === fam)![1]}`);
export function fromPreset(s: VstPreset, from: "synth"|"mine" = "synth"): Found {
  const acw = dmOf(s) > 0, si = acw ? songIn(s.name) : { song: "", year: 0 };
  const song = si.song, year = acw ? (si.year || dmOf(s)) : 0;
  const tag = SHORT[s.vst], fam = familyOf(s.category);
  let name = s.name.startsWith(ACW) ? s.name.slice(ACW.length) : s.name;
  if (song && name.includes(" · ")) name = name.slice(name.lastIndexOf(" · ") + 3);
  const album = year ? (ALBUM_TITLE.get(year) ?? "") : "";
  return { id: s.id, from, name, song, year, fam, acw, tag, hay: hayOf(s.name, tag, song, album, year, fam), preset: s };
}

export const BANKS = -1;
export const ALL: Found[] = [
  ...VST_PRESETS.map(s => fromPreset(s)),
  ...VIDEO_SOUNDS.map((v): Found => {
    let si = songIn(v.name); const tag = "Vrai son"; if (!si.year) si = { song: v.name.split(", ")[0], year: BANKS }; // a bank of one of his machines: its own shelf
    let name = si.song && v.name.includes(", ") ? v.name.slice(v.name.indexOf(", ") + 2) : v.name;
    if (name) name = name.charAt(0).toUpperCase() + name.slice(1);
    const fam: Family = v.k === "pad" || v.k === "held" ? "pad" : v.k === "note" ? "lead" : v.k === "bass" ? "bass" : "hit";
    const album = si.year ? (ALBUM_TITLE.get(si.year) ?? "") : "";
    return { id: v.id, from: "video", name, song: si.song, year: si.year, fam, acw: true, tag, hay: hayOf(v.name, tag, si.song, album, si.year, fam), video: v };
  }),
];

export function find(list: readonly Found[], words: string): Found[] {
  const q = bare(words).trim(); if (!q) return [...list];
  const terms = q.split(/\s+/);
  return list.filter(f => terms.every(t => f.hay.includes(t)));
}

export function songsOf(list: readonly Found[]): { year: number; title: string; color: string; songs: { song: string; n: number }[] }[] {
  const byYear = new Map<number, Map<string, number>>();
  for (const f of list) if (f.year) {
    let m = byYear.get(f.year); if (!m) { m = new Map(); byYear.set(f.year, m); }
    m.set(f.song, (m.get(f.song) ?? 0) + 1);
  }
  const out: { year: number; title: string; color: string; songs: { song: string; n: number }[] }[] = [];
  for (const a of DM_ALBUMS) {
    const m = byYear.get(a.year); if (!m) continue;
    const songs: { song: string; n: number }[] = [];
    for (const s of [...a.songs, ...(a.more ?? [])]) { const n = m.get(s) ?? 0; if (n > 0) songs.push({ song: s, n }); }
    const empty = m.get("") ?? 0; if (empty > 0) songs.push({ song: "", n: empty });
    if (songs.length) out.push({ year: a.year, title: a.title, color: a.color, songs });
  }
  const m = byYear.get(BANKS); if (m) out.push({ year: BANKS, title: "Emax, Emulator et disques DM", color: "oklch(0.8 0.11 80)", songs: [...m].map(([song, n]) => ({ song, n })) });
  return out;
}

// a sound cut from a stem of the user's songs, kept or not: the same shelf, song by song
export const plainSong = (s: string): string => s.replace(/\.\w{2,4}$/, "").trim();
const CUT_FAM: Record<string, Family> = { bass: "bass", held: "pad", pad: "pad", voice: "voice", vocals: "voice", hit: "hit", fx: "hit", drums: "hit", riff: "seq", note: "lead" };
export function fromStem(k: Kept, stem = "", loop = false): Found {
  const kind = k.bank ?? k.cut?.kind ?? (stem === "drums" || stem === "vocals" || stem === "bass" ? stem : loop ? "riff" : "note"), fam = CUT_FAM[kind] ?? "lead", song = plainSong(k.ref.name), tag = k.cell ? "Cellule" : "Vrai son";
  const name = k.name.startsWith(`${song} · `) ? k.name.slice(song.length + 3) : k.name;
  return { id: k.id, from: "kept", name, song, year: 0, fam, acw: false, tag, hay: hayOf(k.name, tag, song, "", 0, fam), kept: k };
}

// Shared marks store, localStorage guarded.
type Marks = { fav: string[]; recent: string[] };
const MARKS_KEY = "djsynth.vst.marks.v1";
const listeners = new Set<() => void>();
let marksCache: Marks | null = null;
function readRaw(): string | null { try { return typeof localStorage !== "undefined" ? localStorage.getItem(MARKS_KEY) : null; } catch { return null; } }
function strArr(v: unknown): string[] { return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; }
function loadMarks(): Marks {
  const raw = readRaw(); if (!raw) return { fav: [], recent: [] };
  try {
    const p: unknown = JSON.parse(raw);
    const o: Record<string, unknown> = p && typeof p === "object" ? p as Record<string, unknown> : {};
    return { fav: strArr(o.fav).filter((x, i, a) => a.indexOf(x) === i), recent: strArr(o.recent).filter((x, i, a) => a.indexOf(x) === i).slice(0, 30) };
  } catch { return { fav: [], recent: [] }; }
}
function commit(next: Marks): void {
  marksCache = next;
  try { if (typeof localStorage !== "undefined") localStorage.setItem(MARKS_KEY, JSON.stringify(next)); } catch {}
  for (const fn of listeners) fn();
}
export function marks(): Marks { if (!marksCache) marksCache = loadMarks(); return marksCache; }
export function onMarks(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function toggleFav(id: string): void {
  const cur = marks();
  commit({ fav: cur.fav.includes(id) ? cur.fav.filter(x => x !== id) : [...cur.fav, id], recent: cur.recent });
}
export function seen(id: string): void {
  const cur = marks(); if (cur.recent[0] === id) return;
  commit({ fav: cur.fav, recent: [id, ...cur.recent.filter(x => x !== id)].slice(0, 30) });
}

export function selfTest(): string {
  const ok = (cond: boolean, msg: string): void => { if (!cond) throw new Error(msg); };
  const ids = new Set<string>();
  for (const f of ALL) { ok(!ids.has(f.id), `id dupliqué: ${f.id}`); ids.add(f.id); }
  ok(songIn("DM · Enjoy Silence · Nappe").song === "Enjoy the Silence", "songIn Enjoy Silence");
  ok(songIn("Vince Clarke 1981 · Home organ").song !== "Home", "Home au milieu");
  ok(find(ALL, "").length === ALL.length, "find vide");
  const es = find(ALL, "enjoy silence");
  ok(es.length > 0, "find enjoy silence vide");
  ok(es.filter(f => f.song === "Enjoy the Silence").length > 10, "find enjoy silence hors chanson");
  const dm = ALL.filter(f => f.acw && f.year); ok(songsOf(dm).flatMap(a => a.songs).reduce((n, x) => n + x.n, 0) === dm.length, "un album oublie des sons");
  return `OK · ${ALL.length} sons · ${SONGS.length} chansons`;
  const cut = fromStem({ id: "kept:1", name: "Titre.mp3 · Basse", ref: { id: "", name: "Titre.mp3", hash: "h", model: "", qs: "" }, bank: "bass", morphs: [] });
  ok(cut.song === "Titre" && cut.fam === "bass" && find([cut], "titre basse").length === 1, "a stem sound sits under its song");
}
