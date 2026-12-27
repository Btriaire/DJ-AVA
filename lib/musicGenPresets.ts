// The words, the tempo and the key of a playlist, for a music model: read from what the library already knows of its songs
// (names of the sets, themes, groups, tags, known artists), never by listening to them.
import { camelotOf, keyName } from "@/lib/audio/key";
import { STYLES } from "@/lib/styles";
import type { LibTrack, Playlist } from "@/lib/library";

export interface GenPreset { id: string; name: string; words: string[]; bpm: number; camelot: string; key: string; count: number; guessed: boolean; art?: string }

const STYLE: [RegExp, string][] = [
  [/dub ?techno|deepchord|basic channel/, "dub techno"], [/drum ?(and|&|n|'n') ?bass|\bd'?n'?b\b|jungle/, "drum and bass"], [/deep ?house/, "deep house"], [/acid/, "acid techno"], [/minimal/, "minimal techno"],
  [/techno|detroit|berlin/, "techno"], [/\bhouse\b|garage/, "house"], [/trance/, "trance"], [/disco|funk/, "disco funk"], [/hip.?hop|\brap\b|boom.?bap/, "hip hop"], [/ambient|zen|relax|sommeil|calme|meditation/, "ambient"],
  [/reggae|\bdub\b/, "dub reggae"], [/jazz|swing/, "jazz"], [/\brock\b|metal|punk/, "rock"], [/latin|salsa|reggaeton/, "latin pop"], [/afro/, "afrobeats"], [/synth.?wave|80s|annees 80|new wave/, "80s synthwave"],
  [/soul|r ?(&|n) ?b\b/, "soul"], [/classique|classical|piano/, "piano, classical"], [/chill|lounge|downtempo/, "downtempo, chill"], [/\bpop\b/, "pop"], [/electro/, "electro"],
];
const MOOD: [RegExp, string][] = [
  [/warm.?up|ouverture|apero/, "warm, soulful"], [/peak|festival|dancefloor|fete|party/, "energetic"], [/after|closing|hypno/, "hypnotic"], [/dark|sombre|indus|tenebr/, "dark"], [/chill|calme|zen|relax|sunset|planant/, "dreamy, atmospheric"],
];
const BY_ARTIST: Record<string, string> = { house: "house", techno: "techno", deep: "downtempo, chill", "pop-fr": "french pop", "rap-fr": "hip hop", hiphop: "hip hop", rock: "rock", "disco-funk": "disco funk", pop: "pop", reggae: "dub reggae", latino: "latin pop", jazz: "jazz", "80s": "80s synthwave", afro: "afrobeats" };
const byTempo = (bpm: number) => (!bpm ? "electronic" : bpm < 100 ? "hip hop" : bpm < 118 ? "downtempo, chill" : bpm < 128 ? "house" : bpm < 140 ? "techno" : bpm < 158 ? "trance" : "drum and bass");

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const most = (all: Map<string, number>) => [...all].sort((a, b) => b[1] - a[1]);
const add = (all: Map<string, number>, k: string, n: number) => all.set(k, (all.get(k) ?? 0) + n);

export function keyOf(camelot: string): string {
  for (const mode of ["major", "minor"] as const) for (let pc = 0; pc < 12; pc++) if (camelotOf(pc, mode) === camelot) return `${keyName(pc, "major").replace("♯", "#").replace("♭", "b")} ${mode}`;
  return "";
}

export function presetOf(id: string, name: string, tracks: LibTrack[], art?: string): GenPreset {
  const styles = new Map<string, number>(), moods = new Map<string, number>(), keys = new Map<string, number>();
  const read = (text: string, weight: number) => {
    const t = plain(text), style = STYLE.find(([r]) => r.test(t)), mood = MOOD.find(([r]) => r.test(t));
    if (style) add(styles, style[1], weight);
    if (mood) add(moods, mood[1], weight);
  };
  read(name, 1 + tracks.length / 2); // what its owner calls it counts most
  for (const t of tracks) {
    for (const text of [t.theme, t.group, ...(t.tags ?? [])]) if (text) read(text, 1);
    const n = plain(t.name), known = STYLES.find((s) => s.artists.some((a) => n.includes(plain(a))));
    if (known) add(styles, BY_ARTIST[known.key] ?? known.label, 1);
    if (t.camelot && keyOf(t.camelot)) add(keys, t.camelot, 1);
  }
  const tempos = tracks.map((t) => t.bpm ?? 0).filter((b) => b >= 50 && b <= 220).sort((a, b) => a - b);
  const bpm = tempos.length ? Math.round(tempos[tempos.length >> 1]) : 0, camelot = most(keys)[0]?.[0] ?? "", found = most(styles).slice(0, 2).map(([s]) => s);
  return { id, name, words: [...(found.length ? found : [byTempo(bpm)]), ...most(moods).slice(0, 1).map(([m]) => m)], bpm, camelot, key: keyOf(camelot), count: tracks.length, guessed: !found.length, art };
}

export function presetsOf(playlists: Playlist[], tracks: LibTrack[]): GenPreset[] {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return playlists.map((p) => { const own = p.trackIds.flatMap((id) => byId.get(id) ?? []); return presetOf(p.id, p.name, own, own.find((t) => t.art)?.art); }).filter((p) => p.count > 0);
}

// from: where the extract of a deck starts: on the last bar already begun
export function barStart(at: number, bpm: number, grid: number): number {
  if (!bpm) return Math.max(0, at);
  const bar = 240 / bpm;
  return Math.max(0, grid + Math.floor((at - grid) / bar + 1e-6) * bar);
}

export function selfTest(): void {
  const is = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`musicGenPresets ${what}: ${JSON.stringify(a)}`); };
  const t = (id: string, x: Partial<LibTrack>): LibTrack => ({ id, name: "x", source: "local", deck: null, addedAt: 0, ...x });
  is([keyOf("8A"), keyOf("8B"), keyOf("3A"), keyOf("zz")], ["A minor", "C major", "A# minor", ""], "key");
  const tracks = [t("a", { bpm: 124, camelot: "8A", theme: "Warm-up" }), t("b", { bpm: 126, camelot: "8A", name: "Carl Cox - live" }), t("c", { bpm: 90, camelot: "1B", tags: ["house"] })];
  const [p, ...rest] = presetsOf([{ id: "1", name: "Soirée Techno", trackIds: ["a", "b", "c", "perdu"] }, { id: "2", name: "Vide", trackIds: ["perdu"] }] as Playlist[], tracks);
  is([p.words, p.bpm, p.key, p.count, p.guessed, rest.length], [["techno", "house", "warm, soulful"], 124, "A minor", 3, false, 0], "playlist");
  const q = presetOf("3", "Ma liste", [t("d", { bpm: 174 })]);
  is([q.words, q.guessed, q.key], [["drum and bass"], true, ""], "tempo only");
  is([barStart(9, 120, 0.5), barStart(0.2, 120, 0.5), barStart(3, 0, 0)], [8.5, 0, 3], "bar");
}
