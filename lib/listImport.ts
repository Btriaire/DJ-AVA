// A list of songs pasted or opened as a file (text, tracklist with times, M3U, CSV of a streaming service) -> the songs it
// names, and the ones the library already has.
import type { LibTrack } from "./library";
import { normalizeText, searchTracks } from "./trackSearch";
import { splitTitle } from "./trackTitle";

// bpm, camelot, seconds and cues: only when the list comes from DJ software (lib/djLibraryFile.ts)
export interface Wanted { artist: string; title: string; bpm?: number; camelot?: string; seconds?: number; cues?: (number | null)[] }
export const MAX_LINES = 200;
export const wantedName = (w: Wanted): string => (w.artist ? `${w.artist} - ${w.title}` : w.title);

function csvRow(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted; }
    else if (ch === sep && !quoted) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  return [...out, cur.trim()];
}

const cut = (s: string): Wanted | null => {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(s.trim());
  const w = m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: "", title: s.trim() };
  return normalizeText(w.title) ? w : null;
};

export function parseList(text: string, max = MAX_LINES): Wanted[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let found: (Wanted | null)[];
  const sep = [",", ";", "\t"].find((s) => lines[0] && csvRow(lines[0], s).length > 1);
  const head = sep ? csvRow(lines[0], sep).map(normalizeText) : [];
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const ti = col("title", "titre", "track title", "track name", "track", "name", "nom", "song", "chanson", "morceau");
  if (sep && ti >= 0) {
    const ai = col("artist", "artiste", "artist name s", "artist name", "artists", "artistes");
    found = lines.slice(1).map((l) => { const c = csvRow(l, sep); const artist = ai >= 0 ? (c[ai] ?? "") : ""; return artist ? { artist, title: c[ti] ?? "" } : cut(c[ti] ?? ""); });
  } else if (lines.some((l) => /^#EXTINF/i.test(l))) {
    found = lines.filter((l) => /^#EXTINF/i.test(l)).map((l) => cut(l.replace(/^#EXTINF:[^,]*,/i, "")));
  } else {
    found = lines.filter((l) => !l.startsWith("#") && !/^https?:/i.test(l)).map((l) =>
      cut(
        l
          .replace(/^.*[\\/](?=[^\\/]+\.(?:mp3|wav|flac|m4a|aiff?|ogg)$)/i, "") // a path: the file name
          .replace(/\.(?:mp3|wav|flac|m4a|aiff?|ogg)$/i, "")
          .replace(/^[[(]?\d{1,2}(?::\d{2}){1,2}[\])]?\s*[-–—|]?\s*/, "") // 00:12:30
          .replace(/^\d{1,3}\s*[.)]\s*|^\d{1,2}\s+[-–—]\s+/, "") // 1.  2)  03 -
          .replace(/^[-*•]\s+/, "")
          .replace(/\s+[[(]?\d{1,2}:\d{2}[\])]?$/, "") // 3:45 at the end
      )
    );
  }
  const seen = new Set<string>();
  return found.filter((w): w is Wanted => { if (!w || !w.title) return false; const k = normalizeText(wantedName(w)); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
}

// the song of the library that is this one: all the words in its name, or the very same title when the library has no artist
export function inLibrary(w: Wanted, tracks: LibTrack[]): LibTrack | null {
  const words = normalizeText(wantedName(w)).split(" ").map((x) => `"${x}"`).join(" ");
  const hit = searchTracks(tracks, words)[0];
  if (hit) return hit;
  const title = normalizeText(w.title);
  return tracks.find((t) => { const s = splitTitle(t.name); return !s.artist && normalizeText(s.title) === title; }) ?? null;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`listImport: ${what}`); };
  const show = (s: string) => parseList(s).map(wantedName).join(" | ");
  must(show("1. Daft Punk - One More Time 5:20\n[00:12:30] Stardust – Music Sounds Better With You\n\n03 - Moby - Porcelain\n• Porcelain") === "Daft Punk - One More Time | Stardust - Music Sounds Better With You | Moby - Porcelain | Porcelain", `text: ${show("03 - Moby - Porcelain")}`);
  must(show("99 Luftballons\n1999") === "99 Luftballons | 1999", "a number that belongs to the title stays");
  must(show('#EXTM3U\n#EXTINF:320,Daft Punk - One More Time\n/Music/a.mp3') === "Daft Punk - One More Time", "m3u");
  must(show('"Track Name","Artist Name(s)"\n"Hey, Boy","Blackpink"\n"Levels","Avicii"') === "Blackpink - Hey, Boy | Avicii - Levels", "csv");
  must(show("/Users/x/Music/Avicii - Levels.mp3") === "Avicii - Levels" && show("A - B\na - b") === "A - B", "paths and repeats");
  const lib = [{ id: "1", name: "Daft Punk - One More Time (Official Video)" }, { id: "2", name: "Porcelain" }].map((t) => ({ ...t, source: "youtube" as const, deck: null, addedAt: 0 }));
  must(inLibrary({ artist: "Daft Punk", title: "One More Time" }, lib)?.id === "1" && inLibrary({ artist: "Moby", title: "Porcelain" }, lib)?.id === "2" && inLibrary({ artist: "Moby", title: "Go" }, lib) === null, "found in the library");
}
