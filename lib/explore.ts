// The Explorer: what the catalogue answers, how a link is read, and where the artists stand on the map.
export type ExploreOp = "suggest" | "find" | "versions" | "artist" | "map" | "album" | "playlist" | "radio" | "spotify" | "spotfind" | "videos";
export interface Song { id: string; title: string; artist: string; artistId?: string | null; album?: string | null; albumId?: string | null; duration: number; artwork: string | null; near?: number; kind?: Kind; from?: "spotify" | "youtube" | "both" }
export interface ArtistCard { id: string; name: string; art: string | null; fans?: string | null }
export interface ListCard { id: string; kind: "album" | "playlist"; title: string; by: string; year?: string | null; type?: string | null; art: string | null }
export interface Found { tracks: Song[]; artists: ArtistCard[]; albums: ListCard[]; playlists: ListCard[]; videos?: Song[] }
export interface ArtistPage extends ArtistCard { about: string; tracks: Song[]; albums: ListCard[]; related: ArtistCard[] }
export interface ListPage { id: string; title: string; by: string; year?: string | null; art: string | null; tracks: Song[]; missing?: string[] }
export interface MapData { near: string[]; nodes: ArtistCard[]; links: [string, string][] }

const SHAPE: Record<ExploreOp, RegExp> = {
  suggest: /^[\s\S]{2,200}$/, find: /^[\s\S]{1,200}$/, versions: /^[\s\S]{1,200}$/, spotfind: /^[\s\S]{1,200}$/, videos: /^[\s\S]{1,200}$/, artist: /^[\w-]{10,60}$/, map: /^[\w-]{10,60}$/, album: /^[\w-]{10,80}$/, playlist: /^[\w-]{6,80}$/, radio: /^[\w-]{11}$/, spotify: /^(track|album|playlist)\/[A-Za-z0-9]{22}$/,
};
export function validAsk(op: string | null, q: string | null): { op: ExploreOp; q: string } | null {
  const text = q?.trim() ?? "";
  return op && Object.hasOwn(SHAPE, op) && SHAPE[op as ExploreOp].test(text) ? { op: op as ExploreOp, q: text } : null;
}

// a pasted address goes straight to its songs
export function readLink(text: string): { op: "spotify" | "playlist" | "radio" | "artist"; q: string } | null {
  const t = text.trim(), sp = t.match(/(?:open\.spotify\.com\/(?:intl-\w+\/)?|spotify:)(track|album|playlist)[/:]([A-Za-z0-9]{22})/);
  if (sp) return { op: "spotify", q: `${sp[1]}/${sp[2]}` };
  let u: URL; try { u = new URL(t); } catch { return null; }
  if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)) return null;
  const list = u.searchParams.get("list"), v = u.searchParams.get("v") ?? (u.hostname.endsWith("youtu.be") ? u.pathname.slice(1) : ""), ch = u.pathname.match(/^\/channel\/([\w-]{10,60})/);
  if (list && /^[\w-]{6,80}$/.test(list) && !list.startsWith("RD")) return { op: "playlist", q: list };
  if (/^[\w-]{11}$/.test(v)) return { op: "radio", q: v };
  return ch ? { op: "artist", q: ch[1] } : null;
}

export const STYLES: { name: string; q: string; hue: number }[] = [
  ["Techno de Détroit", "detroit techno", 250], ["Acid", "acid techno", 125], ["Dub techno", "dub techno", 190], ["Hard techno", "hard techno", 25], ["Industrielle", "industrial techno", 50], ["Minimale", "minimal techno", 220],
  ["Hardgroove", "hardgroove techno", 75], ["Techno mélodique", "melodic techno", 300], ["Berlin", "berlin techno berghain", 270], ["Trance", "trance classics", 330], ["Jungle", "jungle breakbeat 90s", 145], ["Drum and bass", "drum and bass", 100],
  ["House de Chicago", "chicago house classics", 60], ["Deep house", "deep house", 210], ["French touch", "french touch house", 350], ["Electro", "electro 808 drexciya", 175], ["EBM", "ebm electronic body music", 10], ["Ambient", "ambient techno", 230],
].map(([name, q, hue]) => ({ name, q, hue }) as { name: string; q: string; hue: number });

export const CLIP_SEC = 90;
export const clipStart = (sec: number): number => (sec > CLIP_SEC * 1.5 ? Math.round(Math.min(sec * 0.35, sec - CLIP_SEC - 5)) : 0); // past the intro

// ---- the map ----
export interface Spot { id: string; x: number; y: number; ring: 0 | 1 | 2; ties: number }
export const MAP_FAR = 16;
// The artist in the middle, the close ones around, and further out those who are close to them, near the ones they are tied to.
// x and y go from -1 to 1. The most tied of the far ones are kept, and spread so that none covers another.
export function placeArtists(center: string, m: MapData): Spot[] {
  const near = m.near.slice(0, 8), ties = new Map<string, Set<string>>();
  for (const [a, b] of m.links) for (const [x, y] of [[a, b], [b, a]]) ties.set(x, (ties.get(x) ?? new Set()).add(y));
  const at = new Map(near.map((id, i) => [id, (i / near.length) * 2 * Math.PI - Math.PI / 2]));
  const far = m.nodes.filter((n) => n.id !== center && !at.has(n.id)).map((n) => {
    const by = [...(ties.get(n.id) ?? [])].filter((x) => at.has(x));
    return { id: n.id, ties: by.length, angle: Math.atan2(by.reduce((s, x) => s + Math.sin(at.get(x)!), 0), by.reduce((s, x) => s + Math.cos(at.get(x)!), 0)) };
  }).sort((a, b) => b.ties - a.ties).slice(0, MAP_FAR).sort((a, b) => a.angle - b.angle);
  // even places, turned as a whole to stay as close as possible to where each one is pulled
  const step = (2 * Math.PI) / Math.max(1, far.length), pull = far.reduce((s, f, i) => { const d = f.angle - i * step; return { x: s.x + Math.cos(d), y: s.y + Math.sin(d) }; }, { x: 0, y: 0 }), turn = Math.atan2(pull.y, pull.x);
  const put = (id: string, angle: number, r: number, ring: 1 | 2): Spot => ({ id, x: Math.cos(angle) * r, y: Math.sin(angle) * r, ring, ties: ties.get(id)?.size ?? 0 });
  return [{ id: center, x: 0, y: 0, ring: 0, ties: near.length }, ...near.map((id) => put(id, at.get(id)!, 0.52, 1)), ...far.map((f, i) => put(f.id, turn + i * step, 0.92, 2))];
}

// ---- finds: what comes back most often around several songs ----
const flat = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[([].*?[)\]]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const firstArtist = (s: string) => flat(s.split(/,| & | feat/i)[0]);
// Each list is what goes with one song. A song in several lists comes first; one version of each, three by the same artist at most.
export function blend(lists: Song[][], skip: ReadonlySet<string>, max = 60): Song[] {
  const all = new Map<string, { song: Song; score: number; near: number }>();
  for (const l of lists) {
    const here = new Set<string>();
    l.forEach((song, i) => {
      const key = `${flat(song.title)}|${firstArtist(song.artist)}`;
      if (skip.has(song.id) || here.has(key)) return;
      here.add(key);
      const x = all.get(key) ?? { song, score: 0, near: 0 };
      x.score += 1 + 1 / (i + 4); x.near++; all.set(key, x);
    });
  }
  const by = new Map<string, number>();
  return [...all.values()].sort((a, b) => b.score - a.score).filter(({ song }) => { const a = firstArtist(song.artist), n = (by.get(a) ?? 0) + 1; by.set(a, n); return n <= 3; }).slice(0, max).map(({ song, near }) => ({ ...song, near }));
}
// The songs of the library that speak best for its owner: marked, played, recent; one by artist, another draw each time.
export function pickSeeds(tracks: { source: string; url?: string; name: string; stars?: number; plays?: number; addedAt: number }[], n: number, draw: number): string[] {
  const own = tracks.filter((t) => t.source === "youtube" && /^[\w-]{11}$/.test(t.url ?? "")), last = Math.max(0, ...own.map((t) => t.addedAt));
  let x = (Math.floor(Math.abs(draw)) % 2147483646) + 1;
  const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) rnd();
  const seen = new Set<string>(), out: string[] = [];
  for (const t of own.map((t) => ({ t, k: Math.pow(rnd(), 1 / (1 + (t.stars ?? 0) + Math.min(5, t.plays ?? 0) + (last - t.addedAt < 14 * 86_400_000 ? 2 : 0))) })).sort((a, b) => b.k - a.k).map((o) => o.t)) {
    const a = flat(t.name.split(/ [-–—] /).at(t.name.includes(" — ") ? -1 : 0)!); // « title — artist » when it comes from here, « artist - title » elsewhere
    if (seen.has(a)) continue;
    seen.add(a); out.push(t.url!);
    if (out.length === n) break;
  }
  return out;
}

// ---- tempo and key at a glance ----
export interface TempoSpot { id: string; x: number; row: number; lane: 0 | 1; bpm: number }
export interface TempoChart { spots: TempoSpot[]; from: number; to: number; rows: number[]; zone: { left: number; right: number } | null }
// Slow to fast from left to right, one line per number of the Camelot wheel. What plays is on the middle line, so what goes with it surrounds it.
export function tempoChart(songs: { id: string; bpm: number; camelot: string }[], playing: { bpm: number; camelot: string } | null): TempoChart {
  const num = (k: string) => { const n = parseInt(k, 10); return n >= 1 && n <= 12 ? n : 0; }, mid = num(playing?.camelot ?? "") || 7;
  const rows = Array.from({ length: 12 }, (_, i) => ((mid - 7 + i + 12) % 12) + 1);
  const near = (b: number) => (playing ? [b / 2, b, b * 2].reduce((p, c) => (Math.abs(c / playing.bpm - 1) < Math.abs(p / playing.bpm - 1) ? c : p)) : b); // 70 is 140 for who mixes
  const l = songs.filter((s) => s.bpm > 0 && num(s.camelot)).map((s) => ({ id: s.id, bpm: near(s.bpm), row: rows.indexOf(num(s.camelot)) })).sort((a, b) => a.bpm - b.bpm), all = [...l.map((s) => s.bpm), ...(playing ? [playing.bpm * 0.92, playing.bpm * 1.08] : [])];
  let from = all.length ? Math.floor(Math.min(...all)) - 2 : 110, to = all.length ? Math.ceil(Math.max(...all)) + 2 : 140;
  if (to - from < 16) { const c = (from + to) / 2; from = Math.floor(c - 8); to = Math.ceil(c + 8); }
  const at = (b: number) => (b - from) / (to - from), last = new Map<string, number>(), GAP = 0.04;
  const spots = l.map((s) => { // two lanes a line, then a step aside: covers never hide one another
    const free = ([0, 1] as const).map((lane) => Math.max(at(s.bpm), (last.get(`${s.row}.${lane}`) ?? -1) + GAP)), lane = free[1] < free[0] ? 1 : 0;
    last.set(`${s.row}.${lane}`, free[lane]);
    return { id: s.id, x: Math.min(1, free[lane]), row: s.row, lane: lane as 0 | 1, bpm: s.bpm };
  });
  return { spots, from, to, rows, zone: playing ? { left: at(playing.bpm / 1.06), right: at(playing.bpm / 0.94) } : null };
}
// How fast an excerpt must run to be heard at the tempo of the deck; 1 when it is too far for that.
export function matchRate(deck: number, song: number): number {
  if (!(deck > 0 && song > 0)) return 1;
  const r = [0.5, 1, 2].map((k) => (deck * k) / song).reduce((a, b) => (Math.abs(b - 1) < Math.abs(a - 1) ? b : a));
  return Math.abs(r - 1) <= 0.16 ? r : 1;
}
// ---- the other versions ----
export type Kind = "remix" | "long" | "live" | "acoustic" | "instrumental" | "voice" | "cover" | "slow";
export const KINDS: [Kind, string][] = [["remix", "Remix"], ["long", "Version longue"], ["live", "Live / concert"], ["acoustic", "Acoustique"], ["instrumental", "Instrumental"], ["voice", "Voix seule"], ["cover", "Reprise"], ["slow", "Ralenti / accéléré"]];
// the first that fits wins: an acoustic session played live is looked for as acoustic
const SAYS: [Kind, RegExp][] = [
  ["voice", /\b(a ?cap+el+a|vocals? only|voix seule)\b/], ["instrumental", /\b(instrumentale?|karaoke)\b/], ["slow", /\b(slowed|sped ?up|speed up|nightcore|daycore)\b/],
  ["acoustic", /\b(acoustic|acoustique|unplugged|stripped|piano version|version piano)\b/], ["cover", /\b(cover(ed)?|reprise|tribute|in the style of|originally performed)\b/],
  ["live", /\b(live (at|in|from|on|a|au|session|version|set|performance|concert|20\d\d|19\d\d)|(en|full|in) (live|concert|direct)|concert|boiler room|tiny desk|live)\b/],
  ["remix", /\b(remix(es|ed)?|rmx|rework(ed)?|bootleg|mashup|re ?edit|(?<!(radio|single|album|clean|video) )edit|vip|flip|dub mix|dub|remake)\b/], ["long", /\b(extended|12 inch|club mix|original mix|full length|long version|version longue)\b/],
];
const words = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// « artist, tab, title » for a song; a plain text (an artist, a few words) stands for itself
export const versionsAsk = (s: Pick<Song, "title" | "artist">): string => {
  const bare = s.title.replace(/[([].*?[)\]]/g, " ").replace(/\s+/g, " ").trim() || s.title, cut = bare.match(/^(.+?) [-–—] (.+)$/);
  return (cut && !SAYS.some(([, r]) => r.test(words(cut[2]))) ? `${cut[1]}\t${cut[2]}` : `${s.artist === "YouTube Music" ? "" : s.artist.split(",")[0]}\t${cut ? cut[1] : bare}`).slice(0, 180);
};
// What a found song is for what was asked, or null when it is another song or the plain version.
export function kindOf(ask: string, s: Pick<Song, "title" | "artist" | "album">): Kind | null {
  const [by, name] = ask.includes("\t") ? ask.split("\t").map(words) : ["", ""], title = words(s.title), who = `${words(s.artist)} ${title}`, has = (text: string, of: string) => of.split(" ").every((w) => ` ${text} `.includes(` ${w} `));
  if (name ? !has(title, name) : !has(`${who} ${words(s.album ?? "")}`, words(ask))) return null;
  // « Live Forever » is not a concert: the words asked do not count, and without a song a lone « live » must be set apart
  const rest = name ? ` ${title} `.replace(` ${name} `, " | ") : title, apart = words((s.title.match(/[([].*?[)\]]|\s[-–—|]\s.*$/g) ?? []).join(" ")), album = words(s.album ?? "");
  const said = (text: string, alone: boolean) => SAYS.find(([k, r]) => r.test(text) && (alone || !(k === "live" || k === "remix") || /\b(live (at|from|session|version|performance)|(en|full) (live|concert)|concert|remix)\b/.test(text)))?.[0] ?? null;
  const kind = said(apart, true) ?? said(rest, !!name) ?? (/\b(live|remix(es|ed)?|unplugged|acoustic|instrumentals?)\b/.test(album) && album !== name ? said(album, true) : null);
  if (name && by && !by.split(" ").some((w) => w.length > 1 && ` ${who} `.includes(` ${w} `))) return kind === "cover" ? kind : null; // the same title by somebody else is nearly always another song
  return kind;
}
// one of each, those of the artist asked first
export const sortVersions = (ask: string, l: Song[]): Song[] => { const seen = new Set<string>(), by = words(ask.split("\t")[0]), own = (s: Song) => (by && ` ${words(s.artist)} `.includes(` ${by} `) ? 0 : 1); return l.flatMap((s) => { const kind = kindOf(ask, s), key = `${words(s.title)}|${words(s.artist)}`; if (!kind || seen.has(key)) return []; seen.add(key); return [{ ...s, kind }]; }).sort((a, b) => own(a) - own(b)); };

// how far two tempos are for a mix, in percent, half and double time included
export function tempoGap(a: number, b: number): number { return a > 0 && b > 0 ? Math.min(...[0.5, 1, 2].map((k) => Math.abs((a * k) / b - 1))) * 100 : Infinity; }

// The answers of spotDL and of Spotify in one list, one of each in turn: a song given by both comes once and says so
export function mergeSongs(studio: readonly Song[], spotify: readonly Song[]): Song[] {
  const key = (s: Song) => `${words(s.title.replace(/[([](feat|with).*?[)\]]/gi, ""))}|${words(s.artist.split(",")[0])}`, out = new Map<string, Song>(), ids = new Map<string, string>();
  const add = (s: Song | undefined, from?: "spotify") => { if (!s) return; const k = ids.get(s.id) ?? key(s), had = out.get(k); if (!had) { out.set(k, from ? { ...s, from } : s); ids.set(s.id, k); } else if ((had.from === "spotify") !== (from === "spotify") && had.from !== "both") out.set(k, { ...had, from: "both" }); };
  for (let i = 0; i < Math.max(studio.length, spotify.length); i++) { add(studio[i]); add(spotify[i], "spotify"); }
  return [...out.values()];
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`explore: ${what}`); };
  const id = "4uLU6hMCjMI75M1A2tKUQC";
  must(readLink(`https://open.spotify.com/intl-fr/track/${id}?si=x`)?.q === `track/${id}` && readLink(`spotify:album:${id}`)?.q === `album/${id}`, "Spotify links");
  must(readLink("https://music.youtube.com/playlist?list=PLCA6C76DAD5812529")?.op === "playlist" && readLink("https://youtu.be/S-BlgAQ7uRQ")?.q === "S-BlgAQ7uRQ" && readLink("https://www.youtube.com/watch?v=S-BlgAQ7uRQ&list=RDAMVM")?.op === "radio", "YouTube links");
  must(readLink("jeff mills") === null && readLink("https://example.com/watch?v=S-BlgAQ7uRQ") === null && readLink("https://notyoutube.com/watch?v=S-BlgAQ7uRQ") === null, "other text is a search");
  must(validAsk("constructor", "abc") === null && validAsk("radio", "../../etc") === null && validAsk("spotify", `track/${id}`) !== null && validAsk("find", "  ") === null, "asked things are checked");
  must(clipStart(300) === 105 && clipStart(100) === 0 && clipStart(140) + CLIP_SEC < 140 && clipStart(0) === 0, "clip inside the song");
  must(tempoGap(140, 70) === 0 && Math.round(tempoGap(126, 120)) === 5 && tempoGap(0, 120) === Infinity, "tempo gap");
  const near = Array.from({ length: 10 }, (_, i) => `n${i}`), card = (i: string) => ({ id: i, name: i, art: null }), links: [string, string][] = near.map((n) => ["c", n]);
  const far = Array.from({ length: 30 }, (_, i) => `f${i}`); far.forEach((f, i) => { links.push([near[i % 10], f]); if (i < 5) links.push([near[(i + 1) % 10], f]); });
  const spots = placeArtists("c", { near, nodes: [...near, ...far].map(card), links });
  must(spots.length === 1 + 8 + MAP_FAR && [0, 1, 2, 3, 4].every((i) => spots.some((s) => s.id === `f${i}`)), "the most tied are on the map");
  let min = 9; spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => { min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y)); }));
  must(min > 0.28 && spots.every((s) => Math.hypot(s.x, s.y) <= 1), `nobody covers anybody (${min.toFixed(2)})`);
  const song = (id: string, title: string, artist: string): Song => ({ id, title, artist, duration: 300, artwork: null });
  const both = mergeSongs([song("a", "One", "X"), song("b", "Two", "X")], [song("c", "Three", "X"), song("b9", "Two (feat. Y)", "X, Y"), song("a", "One", "X")]);
  must(both.map((s) => s.id).join() === "a,c,b" && both[0].from === "both" && both[1].from === "spotify" && both[2].from === "both", `spotDL and Spotify in one list (${both.map((s) => s.id + s.from)})`);
  const mix = blend([[song("a", "Go", "Moby"), song("b", "Levels", "Avicii"), song("own", "Mine", "Me")], [song("c", "Strings", "Rhythim"), song("b2", "Levels (Extended)", "Avicii, X"), song("b3", "Levels [Live]", "Avicii")], ["1", "2", "3", "4"].map((i) => song("z" + i, "T" + i, "Zed"))], new Set(["own"]));
  must(mix[0].id === "b" && mix[0].near === 2 && mix.filter((s) => s.artist.startsWith("Avicii")).length === 1 && !mix.some((s) => s.id === "own") && mix.filter((s) => s.artist === "Zed").length === 3, "finds: shared first, one version, no more than three each, none already owned");
  const own = Array.from({ length: 40 }, (_, i) => ({ source: "youtube", url: `video${String(i).padStart(6, "0")}`, name: `T${i} — Artist ${i % 20}`, addedAt: 1, stars: i === 7 ? 5 : 0, plays: i === 7 ? 9 : 0 }));
  const draws = Array.from({ length: 60 }, (_, i) => pickSeeds(own, 5, i * 7919 + 3)), liked = draws.filter((d) => d.includes(own[7].url)).length;
  must(draws.every((d) => d.length === 5 && new Set(d.map((u) => Number(u.slice(5)) % 20)).size === 5) && liked > 15 && new Set(draws.map(String)).size > 40, `seeds: five artists, the liked song twice as often as another, 7.5 in 60 (${liked}), never the same draw`);
  must(pickSeeds([{ source: "local", name: "x", addedAt: 1 }], 5, 1).length === 0 && blend([], new Set()).length === 0, "nothing to start from");
  const chart = tempoChart([{ id: "h", bpm: 70, camelot: "8A" }, ...Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, bpm: 138, camelot: "9B" })), { id: "no", bpm: 0, camelot: "" }], { bpm: 140, camelot: "8A" });
  const half = chart.spots.find((s) => s.id === "h")!;
  must(half.bpm === 140 && half.row === 6 && chart.rows[6] === 8 && new Set(chart.rows).size === 12 && half.x > chart.zone!.left && half.x < chart.zone!.right && chart.spots.length === 7, "chart: half tempo, deck in the middle");
  must(chart.spots.every((a, i) => chart.spots.slice(i + 1).every((b) => a.row !== b.row || a.lane !== b.lane || Math.abs(a.x - b.x) > 0.039)), "chart: nothing hidden");
  must(tempoChart([], null).spots.length === 0 && tempoChart([{ id: "a", bpm: 128, camelot: "1A" }], null).zone === null, "chart: empty, no deck");
  must(Math.abs(matchRate(130, 125) - 1.04) < 1e-9 && matchRate(140, 70) === 1 && matchRate(128, 100) === 1 && matchRate(0, 120) === 1, "tempo of the deck");
  must(versionsAsk({ title: "Levels (Radio Edit)", artist: "Avicii, Y" }) === "Avicii\tLevels" && versionsAsk({ title: "Jeff Mills - DNA", artist: "Uploader" }) === "Jeff Mills\tDNA" && versionsAsk({ title: "Go - Live", artist: "Moby" }) === "Moby\tGo", "what a song asks for");
  const is = (ask: string, title: string, artist: string, want: Kind | null, album?: string) => must(kindOf(ask, { title, artist, album }) === want, `${title} is ${want}, not ${kindOf(ask, { title, artist, album })}`);
  is("Avicii\tLevels", "Levels (Skrillex Remix)", "Avicii", "remix"); is("Avicii\tLevels", "Avicii - Levels Live at Tomorrowland", "Fan", "live"); is("Avicii\tLevels", "Levels", "Avicii", null); is("Avicii\tLevels", "Levels (Piano Cover)", "Someone", "cover"); is("Avicii\tLevels", "Wake Me Up (Acoustic)", "Avicii", null);
  is("Avicii\tLevels", "Levels (Radio Edit)", "Avicii", null); is("Avicii\tLevels", "Levels", "Nick Jonas", null);
  is("Moby\tGo", "Let It Go (Remix)", "Idina", null); is("Oasis\tLive Forever", "Live Forever", "Oasis", null); is("Oasis\tLive Forever", "Live Forever (Live at Knebworth)", "Oasis", "live"); is("Oasis", "Live Forever", "Oasis", null); is("Oasis", "Wonderwall (Live)", "Oasis", "live");
  is("Daft Punk", "Around the World / Harder Better", "Daft Punk", "live", "Alive 2007 (Live)"); is("Nirvana", "Polly", "Nirvana", "acoustic", "MTV Unplugged In New York"); is("Daft Punk\tOne More Time", "One More Time (Extended Mix)", "Daft Punk", "long"); is("Adele\tHello", "Hello (Slowed + Reverb)", "Adele", "slow"); is("Adele\tHello", "Hello (Acapella)", "Adele", "voice"); is("Adele\tHello", "Hello (Instrumental)", "Adele", "instrumental");
  must(placeArtists("c", { near: [], nodes: [], links: [] }).length === 1, "an artist alone");
}
