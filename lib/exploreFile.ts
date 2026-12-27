// The songs chosen in the Explorer go into the library, once each, and into a set when one is asked for.
import type { LibTrack, LibraryData } from "./library";
import type { Song } from "./explore";

// a video put online by someone ("Artist - Title", no album): its "artist" is only the channel
export const isUpload = (s: Song): boolean => !s.album && / [-–—] /.test(s.title);
export const songName = (s: Song): string => (s.artist && s.artist !== "YouTube Music" && !isUpload(s) ? `${s.title} — ${s.artist}` : s.title);
export function fileSongs(d: LibraryData, songs: Song[], o: { later: boolean; set?: { id: string } | { name: string }; facts?: Record<string, { bpm: number; camelot: string } | undefined>; uid: () => string; now: number }): { data: LibraryData; added: number; setId: string | null } {
  const byUrl = new Map(d.tracks.filter((t) => t.source === "youtube" && t.url).map((t) => [t.url!, t.id])), fresh: LibTrack[] = [], ids: string[] = [], again = new Set<string>();
  for (const s of songs) {
    let id = byUrl.get(s.id);
    if (id) again.add(id);
    else {
      id = o.uid(); byUrl.set(s.id, id);
      const f = o.facts?.[s.id];
      fresh.push({ id, name: songName(s), source: "youtube", url: s.id, deck: null, art: s.artwork ?? undefined, durationSec: s.duration || undefined, ...(f ? { bpm: f.bpm, bpmEstimated: true, camelot: f.camelot || undefined } : {}), ...(o.later ? { later: true } : {}), addedAt: o.now });
    }
    if (!ids.includes(id)) ids.push(id);
  }
  const tracks = [...fresh, ...(o.later ? d.tracks.map((t) => (again.has(t.id) && !t.later ? { ...t, later: true } : t)) : d.tracks)];
  if (!o.set) return { data: { ...d, tracks }, added: fresh.length, setId: null };
  if ("id" in o.set) { const to = o.set.id; return { data: { ...d, tracks, playlists: d.playlists.map((p) => (p.id === to ? { ...p, trackIds: [...p.trackIds, ...ids.filter((i) => !p.trackIds.includes(i))] } : p)) }, added: fresh.length, setId: to }; }
  const setId = o.uid();
  return { data: { ...d, tracks, playlists: [{ id: setId, name: o.set.name.trim() || "Exploration", trackIds: ids }, ...d.playlists] }, added: fresh.length, setId };
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`exploreFile: ${what}`); };
  let n = 0; const uid = () => `u${++n}`, S = (id: string): Song => ({ id, title: id, artist: "X", duration: 100, artwork: null });
  const d: LibraryData = { tracks: [{ id: "old", name: "a", source: "youtube", url: "a", deck: null, addedAt: 1 }], playlists: [{ id: "p", name: "P", trackIds: ["old"] }] };
  must(songName({ ...S("Equator - Night"), artist: "SomeChannel" }) === "Equator - Night" && songName({ ...S("Spastik - Remix"), artist: "Plastikman", album: "Artifakts" }) === "Spastik - Remix — Plastikman", "the name of a channel is not an artist");
  const r = fileSongs(d, [S("a"), S("b"), S("b")], { later: true, set: { id: "p" }, facts: { b: { bpm: 130, camelot: "8A" } }, uid, now: 5 });
  must(r.added === 1 && r.data.tracks.length === 2 && r.data.tracks[0].bpm === 130 && r.data.tracks.every((t) => t.later), "a song is filed once, and marked for later");
  must(r.data.playlists[0].trackIds.join() === "old,u1" && d.playlists[0].trackIds.length === 1, "added to the set once, the old library untouched");
  const m = fileSongs(d, [S("b"), S("a")], { later: false, set: { name: " " }, uid, now: 5 });
  must(m.data.playlists[0].name === "Exploration" && m.data.playlists[0].trackIds.length === 2 && m.data.playlists[0].trackIds[1] === "old" && m.data.playlists.length === 2, "a new set keeps the order");
}
