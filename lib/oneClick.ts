// "One click": a mood and a length, and the library gives a set that chains well, shown before it plays
import type { Song } from "@/lib/explore";
import { fileSongs, isUpload } from "@/lib/exploreFile";
import { loadLibrary, saveLibrary, uid, type LibTrack, type LibraryData } from "@/lib/library";
import { DEFAULT_DJ, planMix, tempoGap } from "@/lib/mixPlan";
import { buildSet, type SetArc } from "@/lib/setBuilder";
import { trackEnergy } from "@/lib/setEnergy";
import { splitTitle } from "@/lib/trackTitle";

export type MoodId = "flow" | "warm" | "peak" | "calm" | "rare";
export interface Mood { id: MoodId; name: string; line: string; arc: SetArc; hue: number }
export const MOODS: Mood[] = [
  { id: "flow", name: "Mix libre", line: "Un tempo régulier, au hasard de ta bibliothèque", arc: "flow", hue: 215 },
  { id: "warm", name: "Échauffement", line: "Commence doux et monte", arc: "rise", hue: 65 },
  { id: "peak", name: "Grosse soirée", line: "Tes titres les plus énergiques, avec un sommet", arc: "peak", hue: 20 },
  { id: "calm", name: "Calme", line: "Tes titres les plus doux", arc: "flow", hue: 165 },
  { id: "rare", name: "Redécouverte", line: "Ceux que tu joues le moins", arc: "flow", hue: 305 },
];
export const LENGTHS = ["30", "60", "120"] as const;
const seconds = (t: LibTrack) => t.durationSec || 240;

// one key per song whatever the order "artist - title" / "title by artist" and the filler words of video titles
const FILLER = new Set(["by", "feat", "ft", "featuring", "official", "video", "audio", "lyrics", "lyric", "with", "hd", "hq", "remastered", "remaster", "clip", "version"]);
function normalizeName(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[([][^)\]]*[)\]]/g, " ")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !FILLER.has(w));
  return [...new Set(words)].sort().join(" ");
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

function shuffler(seed: number) {
  let r = (Math.imul(seed + 1, 48271) >>> 0) % 2147483647 || 1;
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  return <T,>(l: T[]) => l.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}
const upTo = (l: LibTrack[], sec: number) => { let s = 0; return l.filter((t) => { if (s >= sec) return false; s += seconds(t); return true; }); };

// Songs of the whole catalogue for a set: real songs only (no two-hour mix, no jingle), once each, a third more than needed so that some may go
export function drawSongs(songs: Song[], minutes: number, seed: number): LibTrack[] {
  const names = new Set<string>(), ok = songs.filter((s) => { const n = normalizeName(`${s.title} ${s.artist}`); return s.duration >= 120 && s.duration <= 660 && !names.has(n) && !!names.add(n); });
  return upTo(shuffler(seed)(ok).map((s) => ({ id: s.id, name: isUpload(s) ? s.title : `${s.artist} - ${s.title}`, source: "youtube", url: s.id, deck: null, art: s.artwork ?? undefined, durationSec: s.duration, addedAt: 0 })), minutes * 60 * 1.3);
}

export function pickOneClick(tracks: LibTrack[], mood: MoodId, minutes: number, seed: number): string[] {
  const mix = shuffler(seed);
  const names = new Set<string>();
  const unique = tracks.filter((t) => { const n = normalizeName(t.name); return names.has(n) ? false : !!names.add(n); });
  const known = unique.filter((t) => (t.bpm ?? 0) > 0 && (!t.durationSec || (t.durationSec >= 90 && t.durationSec <= 900)));
  const wanted = minutes * 60;

  const { arc } = MOODS.find((m) => m.id === mood)!, energy = (t: LibTrack) => trackEnergy(t) ?? 0;
  let pool = mix(known);
  if (mood !== "flow") {
    const rank = mood === "rare" ? (t: LibTrack) => (t.plays ?? 0) * 1e13 + (t.lastPlayed ?? 0) : mood === "peak" ? (t: LibTrack) => -energy(t) : energy;
    pool.sort((a, b) => rank(a) - rank(b));
    pool = mix(pool.slice(0, Math.max(mood === "rare" ? 0 : Math.ceil(pool.length * 0.45), upTo(pool, wanted * 1.6).length)));
  }
  if (arc === "flow" && pool.length) { const p = pool[0]; pool.sort((a, b) => Math.abs(tempoGap(p.bpm!, a.bpm!).pct) - Math.abs(tempoGap(p.bpm!, b.bpm!).pct)); }
  pool = upTo(pool, wanted * 1.6);
  const ids = pool.length ? buildSet(pool.map((t) => ({ id: t.id, bpm: t.bpm!, camelot: t.camelot ?? "", durationSec: seconds(t), energy: trackEnergy(t), group: t.group || splitTitle(t.name).artist || undefined })), { arc, targetMin: minutes, seed, artists: "alternate", startId: arc === "flow" ? pool[0].id : undefined }) : [];
  // a library not analysed yet still plays: those songs come after the others
  const by = new Map(unique.map((t) => [t.id, t])), left = wanted - ids.reduce((s, id) => s + seconds(by.get(id)!), 0);
  return known.length === unique.length || left < 120 ? ids : [...ids, ...upTo(mix(unique.filter((t) => !t.bpm)), left).map((t) => t.id)];
}

// the next draw that really gives another set: with few songs, many draws end the same
export function nextDraw(tracks: LibTrack[], mood: MoodId, minutes: number, seed: number): number {
  const was = pickOneClick(tracks, mood, minutes, seed).join();
  for (let i = 1; i <= 20; i++) if (pickOneClick(tracks, mood, minutes, seed + i).join() !== was) return seed + i;
  return seed + 1;
}

// One set per mood, written again at each launch. As soon as the DJ has touched it (order, songs, name) it is theirs and a new one is made.
export function fileOneClick(lib: LibraryData, ids: string[], { name: label, arc }: Pick<Mood, "name" | "arc">, last: Record<string, string>, id: string): { lib: LibraryData; id: string; last: Record<string, string> } {
  const name = `One click · ${label}`, by = new Map(lib.tracks.map((t) => [t.id, t]));
  const mine = lib.playlists.find((p) => p.name === name && last[p.id] === p.trackIds.join());
  let free = name;
  if (!mine) for (let n = 2; lib.playlists.some((p) => p.name === free); n++) free = `${name} ${n}`;
  const set = { ...(mine ?? { id, name: free, transitionSec: 8, transitionType: "smooth" as const, preloadSec: 15 }), trackIds: ids, mixPlan: planMix(ids.flatMap((i) => by.get(i) ?? []), arc, DEFAULT_DJ), dj: DEFAULT_DJ };
  return { lib: { ...lib, playlists: mine ? lib.playlists.map((p) => (p === mine ? set : p)) : [...lib.playlists, set] }, id: set.id, last: { ...last, [set.id]: ids.join() } };
}
const LAST = "djsynth.oneclick.last";
// Saves the set and gives its id. `songs`: the set comes from the catalogue, its songs join the library first. `playing`: the song on air
// goes first, the set is blended into it.
export function saveOneClick(set: LibTrack[], mood: Pick<Mood, "name" | "arc">, o: { songs?: Song[]; playing?: string } = {}): string | null {
  if (set.length < 2) return null;
  let last: Record<string, string> = {};
  try { last = JSON.parse(localStorage.getItem(LAST) ?? "{}"); } catch { /* unknown: a new set is made */ }
  let lib = loadLibrary(), ids = set.map((t) => t.id);
  if (o.songs) {
    const song = new Map(o.songs.map((s) => [s.id, s])), facts = Object.fromEntries(set.map((t) => [t.id, t.bpm ? { bpm: t.bpm, camelot: t.camelot ?? "" } : undefined]));
    lib = fileSongs(lib, ids.flatMap((i) => song.get(i) ?? []), { later: false, facts, uid, now: Date.now() }).data;
    const byUrl = new Map(lib.tracks.filter((t) => t.source === "youtube").map((t) => [t.url, t.id]));
    ids = ids.flatMap((i) => byUrl.get(i) ?? []);
  }
  if (o.playing) ids = [o.playing, ...ids.filter((i) => i !== o.playing)];
  const r = fileOneClick(lib, ids, mood, last, uid());
  if (!saveLibrary(r.lib)) return null;
  try { localStorage.setItem(LAST, JSON.stringify(Object.fromEntries(Object.entries(r.last).filter(([k]) => r.lib.playlists.some((p) => p.id === k))))); } catch { /* the next launch makes a new set */ }
  return r.id;
}

export function selfTest(): void {
  assert(normalizeName("WE ARE FAMILY by Sister Sledge (With Lyrics)") === normalizeName("Sister Sledge - We Are Family"), "artist and title in any order");
  assert(normalizeName("Daft Punk - One More Time") === normalizeName("One More Time - Daft Punk (Official Audio)"), "filler words ignored");
  assert(normalizeName("Song (Live)") !== normalizeName("Song Live"), "a live take stays another song");
  const same: LibTrack[] = [
    { id: "1", name: "Song", bpm: 120, camelot: "8A", durationSec: 180, addedAt: 0, source: "local", deck: null },
    { id: "2", name: "Song (Official Video)", bpm: 122, camelot: "8A", durationSec: 200, addedAt: 1, source: "local", deck: null },
    { id: "3", name: "Track", bpm: 124, camelot: "9A", durationSec: 190, addedAt: 2, source: "local", deck: null },
    { id: "4", name: "Another", bpm: 126, camelot: "10A", durationSec: 210, addedAt: 3, source: "local", deck: null },
    { id: "5", name: "Melody", bpm: 128, camelot: "11A", durationSec: 220, addedAt: 4, source: "local", deck: null },
    { id: "6", name: "Beat", bpm: 130, camelot: "12A", durationSec: 230, addedAt: 5, source: "local", deck: null },
  ];
  assert(new Set(pickOneClick(same, "flow", 60, 1).map((i) => (i === "2" ? "1" : i))).size === 5 && pickOneClick(same, "flow", 60, 1).length === 5, "the same song once, and never more songs than there are");
  const many: LibTrack[] = Array.from({ length: 80 }, (_, i) => ({ id: `m${i}`, name: `Artist${i % 20} - Title${i}`, bpm: 100 + (i * 7) % 50, camelot: `${1 + (i % 12)}A`, durationSec: 240 + (i % 5) * 30, addedAt: i, source: "local", deck: null, plays: i % 4 }));
  const by = new Map(many.map((t) => [t.id, t])), get = (m: MoodId, min = 60, seed = 3) => pickOneClick(many, m, min, seed).map((i) => by.get(i)!), avg = (l: LibTrack[]) => l.reduce((s, t) => s + t.bpm!, 0) / l.length;
  for (const m of MOODS) for (const min of [30, 60, 120]) {
    const l = get(m.id, min), sec = l.reduce((s, t) => s + t.durationSec!, 0);
    assert(new Set(l).size === l.length && sec >= min * 60 - 240 && sec <= min * 60 + 400, `${m.id}: ${min} min asked, ${Math.round(sec / 60)} given`);
  }
  assert(avg(get("peak")) > avg(get("calm")) + 15, "a big night is faster than a calm set");
  const w = get("warm"); assert(avg(w.slice(-4)) > avg(w.slice(0, 4)), "a warm-up rises");
  assert(get("rare", 30).every((t) => t.plays === 0), "the least played first");
  const f = get("flow").map((t) => t.bpm!); assert(Math.max(...f) - Math.min(...f) < 30, "a free mix keeps its tempo");
  assert(get("flow").join() === get("flow").join() && pickOneClick(many, "flow", 60, 3).join() !== pickOneClick(many, "flow", 60, 4).join(), "the same draw is the same set, another draw another one");
  const few = many.slice(0, 12);
  for (const m of MOODS) for (let k = 0; k < 20; k++) assert(pickOneClick(few, m.id, 60, nextDraw(few, m.id, 60, k)).join() !== pickOneClick(few, m.id, 60, k).join(), `${m.id}: another set is another set, even with 12 songs`);
  assert(pickOneClick([], "peak", 60, 1).length === 0 && pickOneClick(many.map((t) => ({ ...t, bpm: undefined })), "peak", 30, 1).length > 3, "nothing, or nothing analysed");
  const calm = MOODS[3], one = fileOneClick({ tracks: many, playlists: [] }, ["m1", "m2"], calm, {}, "s1"), two = fileOneClick(one.lib, ["m3", "m4"], calm, one.last, "s2");
  assert(two.id === "s1" && two.lib.playlists.length === 1 && two.lib.playlists[0].trackIds.join() === "m3,m4", "the set of a mood is written again");
  const mineNow = { ...two.lib, playlists: [{ ...two.lib.playlists[0], trackIds: ["m4", "m3"] }] }, three = fileOneClick(mineNow, ["m5", "m6"], calm, two.last, "s3");
  assert(three.id === "s3" && three.lib.playlists[0].trackIds.join() === "m4,m3" && three.lib.playlists[1].name.endsWith("2"), "a set the DJ changed is never overwritten");
  const song = (i: number, duration: number): Song => ({ id: `s${i}`, title: `Title ${i % 30}`, artist: "X", duration, artwork: null }), pool = [...Array.from({ length: 40 }, (_, i) => song(i, 300)), song(50, 7200), song(51, 20)];
  const drawn = drawSongs(pool, 60, 1);
  assert(drawn.length === 16 && drawn.every((t) => t.durationSec === 300) && new Set(drawn.map((t) => t.name)).size === 16, "songs of the catalogue: a third more than needed, no mix, once each");
}
