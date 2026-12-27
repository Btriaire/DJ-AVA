// Collections that fill themselves: rules, not a list of songs. A song joins or leaves as soon as it fits or not.
import type { LibTrack } from "./library";
import { harmonicKeys, searchTracks } from "./trackSearch";

export interface SmartRules {
  text?: string; // words of the title, the theme, the group or the tags (same search as the library)
  stars?: number; // at least
  tag?: string;
  bpmMin?: number;
  bpmMax?: number;
  key?: string; // keys that mix with this one
  played?: "never" | "rest" | "often"; // never, not for 30 days, five times or more
  addedDays?: number;
  missing?: "analysis" | "stems" | "set"; // to analyse, without stems, in no set
}
export interface SmartCollection { id: string; name: string; rules: SmartRules }
export interface SmartContext { now: number; inSets: ReadonlySet<string>; stemReady: (id: string) => boolean }

const DAY = 86_400_000;
export const PLAYED_LABEL = { never: "Jamais joués", rest: "Pas joués depuis 30 jours", often: "Joués 5 fois ou plus" } as const;
export const MISSING_LABEL = { analysis: "Sans tempo ou tonalité", stems: "Sans stems", set: "Dans aucun set" } as const;

export const BUILT_IN: SmartCollection[] = [
  { id: "fav", name: "Favoris", rules: { stars: 4 } },
  { id: "new", name: "Nouveautés", rules: { addedDays: 14 } },
  { id: "never", name: "Jamais joués", rules: { played: "never" } },
  { id: "free", name: "Dans aucun set", rules: { missing: "set" } },
  { id: "todo", name: "À analyser", rules: { missing: "analysis" } },
  { id: "nostems", name: "Sans stems", rules: { missing: "stems" } },
];

export function collect(tracks: LibTrack[], r: SmartRules, ctx: SmartContext): LibTrack[] {
  const keys = r.key ? harmonicKeys(r.key) : null;
  const out = tracks.filter((t) => {
    if (r.stars && (t.stars ?? 0) < r.stars) return false;
    if (r.tag && !t.tags?.includes(r.tag)) return false;
    if ((r.bpmMin || r.bpmMax) && !(t.bpm && t.bpm >= (r.bpmMin ?? 0) && t.bpm <= (r.bpmMax ?? Infinity))) return false;
    if (keys && !keys.includes((t.camelot ?? "").toUpperCase())) return false;
    if (r.played === "never" && t.plays) return false;
    if (r.played === "rest" && (!t.lastPlayed || ctx.now - t.lastPlayed < 30 * DAY)) return false;
    if (r.played === "often" && (t.plays ?? 0) < 5) return false;
    if (r.addedDays && ctx.now - t.addedAt > r.addedDays * DAY) return false;
    if (r.missing === "analysis" && t.bpm && t.camelot) return false;
    if (r.missing === "stems" && ctx.stemReady(t.id)) return false;
    if (r.missing === "set" && ctx.inSets.has(t.id)) return false;
    return true;
  });
  return r.text ? searchTracks(out, r.text) : out;
}

const KEY = "djsynth.collections.v1";
export function loadCollections(): SmartCollection[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c): c is SmartCollection => !!c && typeof c.id === "string" && typeof c.name === "string" && !!c.rules && typeof c.rules === "object") : [];
  } catch {
    return [];
  }
}
export function saveCollections(list: SmartCollection[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full: the collections of this session stay on screen */ }
}

// "Warm-up, été  soirée" -> tags: lower case, no repeats, 12 at most
export const parseTags = (s: string): string[] => [...new Set(s.split(/[,;#]/).map((x) => x.trim().toLowerCase().slice(0, 24)).filter(Boolean))].slice(0, 12);

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`smartCollections: ${what}`); };
  const now = 100 * DAY;
  const T = (id: string, x: Partial<LibTrack>): LibTrack => ({ id, name: id, source: "youtube", deck: null, addedAt: 0, ...x });
  const all = [T("a", { stars: 5, bpm: 124, camelot: "8A", tags: ["été"], plays: 6, lastPlayed: 10 * DAY }), T("b", { bpm: 140, camelot: "3B", addedAt: 95 * DAY }), T("c", { stars: 2, bpm: 126, camelot: "9A", plays: 1, lastPlayed: 99 * DAY })];
  const ids = (r: SmartRules) => collect(all, r, { now, inSets: new Set(["a"]), stemReady: (id) => id === "a" }).map((t) => t.id).join("");
  must(ids({}) === "abc" && ids({ stars: 4 }) === "a" && ids({ tag: "été" }) === "a", "marks and tags");
  must(ids({ bpmMin: 120, bpmMax: 130 }) === "ac" && ids({ bpmMin: 130 }) === "b" && ids({ key: "8A" }) === "ac", "tempo and key");
  must(ids({ played: "never" }) === "b" && ids({ played: "rest" }) === "a" && ids({ played: "often" }) === "a", "plays");
  must(ids({ addedDays: 14 }) === "b" && ids({ missing: "set" }) === "bc" && ids({ missing: "stems" }) === "bc" && ids({ missing: "analysis" }) === "", "new and missing");
  must(parseTags(" Warm-up, été,été ,, #Soir").join("|") === "warm-up|été|soir", "tags");
}
