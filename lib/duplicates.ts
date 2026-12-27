// The same recording filed twice in the library, and how to keep one without losing its marks or its place in the sets.
import type { LibraryData, LibTrack } from "./library";
import { QUALITY_RANK } from "./quality";
import { normalizeText } from "./trackSearch";
import { splitTitle } from "./trackTitle";

const worth = (t: LibTrack) => (t.quality ? QUALITY_RANK[t.quality] * 4 : 0) + (t.stemHash ? 6 : 0) + (t.bpm ? 1 : 0) + (t.camelot ? 1 : 0) + (t.stars ?? 0) * 0.2 + (t.source === "local" ? 1 : 0);

// groups of the same song (same source link, or same artist, title and version within 3 s), the one to keep first
export function findDuplicates(tracks: LibTrack[]): LibTrack[][] {
  const groups: LibTrack[][] = [];
  const byKey = new Map<string, LibTrack[][]>();
  const same = (a: LibTrack, b: LibTrack) => (!!a.url && a.url === b.url && a.source === b.source) || (!!a.durationSec && !!b.durationSec && Math.abs(a.durationSec - b.durationSec) <= 3);
  for (const t of tracks) {
    const s = splitTitle(t.name);
    const key = `${normalizeText(s.artist)}|${normalizeText(`${s.title} ${s.extra}`)}`;
    const near = byKey.get(key) ?? [];
    byKey.set(key, near);
    const g = near.find((x) => same(x[0], t));
    if (g) g.push(t);
    else { const fresh = [t]; near.push(fresh); groups.push(fresh); }
  }
  return groups.filter((g) => g.length > 1).map((g) => [...g].sort((a, b) => worth(b) - worth(a) || a.addedAt - b.addedAt));
}

// keeps group[0]: it takes the best marks of the others and their places in the sets
export function mergeGroup(d: LibraryData, group: LibTrack[]): LibraryData {
  const [first, ...rest] = group.map((g) => d.tracks.find((t) => t.id === g.id)).filter((t): t is LibTrack => !!t);
  if (!first || rest.length === 0) return d;
  const gone = new Set(rest.map((t) => t.id));
  const all = [first, ...rest];
  const max = (f: (t: LibTrack) => number | undefined) => Math.max(0, ...all.map((t) => f(t) ?? 0)) || undefined;
  const tags = [...new Set(all.flatMap((t) => t.tags ?? []))];
  const kept: LibTrack = { ...first, stars: max((t) => t.stars), plays: all.reduce((s, t) => s + (t.plays ?? 0), 0) || undefined, lastPlayed: max((t) => t.lastPlayed), tags: tags.length ? tags : undefined, theme: all.find((t) => t.theme)?.theme, group: all.find((t) => t.group)?.group, art: all.find((t) => t.art)?.art };
  return {
    ...d,
    tracks: d.tracks.filter((t) => !gone.has(t.id)).map((t) => (t.id === kept.id ? kept : t)),
    playlists: d.playlists.map((p) => (p.trackIds.some((id) => gone.has(id)) ? { ...p, trackIds: [...new Set(p.trackIds.map((id) => (gone.has(id) ? kept.id : id)))] } : p)),
  };
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`duplicates: ${what}`); };
  const T = (id: string, name: string, x: Partial<LibTrack> = {}): LibTrack => ({ id, name, source: "youtube", deck: null, addedAt: 0, ...x });
  const tracks = [T("a", "Moby - Porcelain", { durationSec: 240, stars: 5 }), T("b", "Moby - Porcelain (Official Video)", { durationSec: 241, bpm: 95, stemHash: "h", tags: ["calme"] }), T("c", "Moby - Porcelain", { durationSec: 400 }), T("d", "Moby - Go", { durationSec: 240 }), T("e", "Moby - Porcelain (Live)", { durationSec: 240 })];
  const g = findDuplicates(tracks);
  must(g.length === 1 && g[0].map((t) => t.id).join() === "b,a", `groups: ${JSON.stringify(g.map((x) => x.map((t) => t.id)))}`);
  const m = mergeGroup({ tracks, playlists: [{ id: "p", name: "p", trackIds: ["a", "d", "b"] }] }, g[0]);
  must(m.tracks.length === 4 && m.playlists[0].trackIds.join() === "b,d" && m.tracks.find((t) => t.id === "b")?.stars === 5, "marks and sets are kept");
}
