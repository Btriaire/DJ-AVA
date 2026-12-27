// Créer (Atelier): what is asked from the music models, checked on both sides. Local engines run on this Mac.
export type GenEngine = "musicgen" | "ace" | "flash";
export interface GenPlan { engine: GenEngine; prompt: string; lyrics: string; language: string; bpm: number; key: string; seconds: number; seed: number; strength: number; studio?: StudioAsk }
// AVA Music Studio: what is asked about a song it keeps. from/to: the passage, length: the seconds of new music
export const OPS = ["new", "extend", "replace", "vary", "cover", "encode"] as const;
export type StudioOp = (typeof OPS)[number];
export interface StudioAsk { op: StudioOp; song: string; title: string; from: number; to: number; length: number; strength: number; count: number; score: boolean; wild: number; semitones: number }
export const REMAKE_MAX = 360; // seconds: from a sound, AVA Rapide works in pieces (scripts/acestep.py)
export const SONG_MAX = 360; // seconds: up to 6 minutes per song

// wait: seconds of work for a sound of s seconds, measured on an M2 with 8 GB
export const ENGINES: Record<GenEngine, { name: string; what: string; from: string; lengths: number[]; wait: (s: number) => number }> = {
  musicgen: { name: "AudioCraft", what: "MusicGen : idées, boucles et textures sans voix, en mono.", from: "Continuer le son ouvert", lengths: [5, 10, 15, 20], wait: (s) => 25 + 1.6 * s },
  ace: { name: "AVA Rapide", what: "Morceaux en stéréo, avec ou sans paroles chantées.", from: "Variation du son ouvert", lengths: [30, 60, 120, 180, 240, 300], wait: (s) => 22 + s / 2 },
  flash: { name: "AVA Studio", what: "Chansons et morceaux plus aboutis, avec ou sans paroles. Plus lent.", from: "", lengths: [60, 120, 180, 210, 240, 300, 360], wait: (s) => 43 + 3 * s },
};

// the work of the studio, in seconds. ponytail: one straight line per kind of work, measured on songs of 30 to 60 s
export function studioWait(a: Pick<StudioAsk, "op" | "length" | "count" | "score">, seconds: number): number {
  const one = a.op === "encode" ? 60 + 0.8 * seconds : a.op === "vary" ? 30 + 2.6 * seconds : a.op === "extend" || a.op === "replace" ? 80 + 2 * a.length + 1.4 * seconds : ENGINES.flash.wait(seconds) * (a.score || a.op === "cover" ? 1.35 : 1);
  return one * a.count;
}
export const remakeWait = (s: number) => Math.max(1, Math.ceil((s - 2) / 98)) * 22 + s / 2;
// the work of any plan, in seconds
export const planWait = (p: Omit<GenPlan, "seed">) => (p.studio ? studioWait(p.studio, p.studio.op === "extend" ? p.studio.from + p.studio.length : p.seconds) : p.engine === "ace" ? remakeWait(p.seconds) : ENGINES[p.engine].wait(p.seconds));
export const minutes = (w: number) => (w < 55 ? `${Math.ceil(w / 10) * 10} s` : `${Math.max(1, Math.round(w / 60))} min`);

// the models learned with English descriptions: the chips say it in French and send it in English
export const CHIPS: [string, [string, string][]][] = [
  ["Style", [["Techno", "techno"], ["House", "house"], ["Dub techno", "dub techno"], ["Trance", "trance"], ["Drum and bass", "drum and bass"], ["Disco", "disco funk"], ["Hip-hop", "hip hop"], ["Ambient", "ambient"]]],
  ["Son", [["Batterie seule", "drums only"], ["Percussions", "percussion loop"], ["Basse", "deep bassline"], ["Acid 303", "acid 303 bassline"], ["Nappe", "warm synth pads"], ["Mélodie", "synth lead melody"], ["Piano", "piano chords"], ["Voix", "vocals"]]],
  ["Humeur", [["Sombre", "dark"], ["Planant", "dreamy, atmospheric"], ["Énergique", "energetic"], ["Hypnotique", "hypnotic"], ["Chaud", "warm, soulful"], ["Brut", "raw, distorted"]]],
];

// "9A · A♯m" (a sound of the Atelier) -> "A# minor"
export function keyWords(key: string): string {
  const m = /(?:^|·\s*)([A-G])([♯#♭b]?)(m?)$/.exec(key.trim());
  return m ? `${m[1]}${m[2] === "♯" ? "#" : m[2] === "♭" ? "b" : m[2]} ${m[3] ? "minor" : "major"}` : "";
}

export function promptOf(words: string[], text: string): string {
  return [...words, text.trim()].filter(Boolean).join(", ").slice(0, 600);
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/<\|/g, "").slice(0, max) : ""); // "<|" opens a control token of the model

export const isSongId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);

function cleanStudio(raw: unknown): StudioAsk | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, op = OPS.find((o) => o === r.op);
  if (!op || (op !== "new" && !isSongId(r.song))) return null;
  const from = num(r.from, 0, 600, 0), to = Math.max(from, num(r.to, 0, 600, 0)), length = num(r.length, 0, SONG_MAX, 0);
  if ((op === "extend" || op === "replace") && (length < 1 || from < 1)) return null; // new music goes on from something
  return { op, song: op === "new" ? "" : (r.song as string), title: str(r.title, 80).trim() || "Chanson", from, to, length, strength: num(r.strength, 0.05, 1, 0.5), count: num(r.count, 1, 2, 1) >= 2 && op !== "encode" ? 2 : 1, score: r.score === true && op === "new", wild: num(r.wild, 0.5, 1.5, 1), semitones: Math.round(num(r.semitones, -12, 12, 0)) };
}

export function cleanPlan(raw: unknown): GenPlan | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (r.engine !== "musicgen" && r.engine !== "ace" && r.engine !== "flash") return null;
  const prompt = str(r.prompt, 600).trim();
  if (!prompt) return null;
  const l = ENGINES[r.engine].lengths, minLen = r.engine === "ace" ? 10 : r.engine === "flash" ? 30 : l[0], most = r.engine === "ace" ? REMAKE_MAX : r.engine === "flash" ? SONG_MAX : l[l.length - 1], studio = r.studio === undefined ? undefined : cleanStudio(r.studio);
  if (studio === null || (studio && r.engine !== "flash")) return null;
  return {
    engine: r.engine, prompt, lyrics: str(r.lyrics, 2000).trim(), language: /^[a-z]{2}$/.test(String(r.language)) ? String(r.language) : "unknown",
    bpm: Math.round(num(r.bpm, 0, 300, 0)), key: /^[A-G][#b]? (major|minor)$/.test(String(r.key)) ? String(r.key) : "",
    seconds: Math.round(num(r.seconds, minLen, most, l[1])), seed: Math.floor(num(r.seed, 0, 2 ** 31 - 1, 0)), strength: num(r.strength, 0, 1, 0.3), ...(studio && { studio }),
  };
}

// MusicGen has no field for the tempo nor the key: they go in the words
export const wordsFor = (p: GenPlan) => (p.engine !== "musicgen" ? p.prompt : [p.prompt, p.bpm ? `${p.bpm} bpm` : "", p.key].filter(Boolean).join(", "));

export const waitText = (e: GenEngine, s: number) => minutes(ENGINES[e].wait(s));

// how long the words take to sing, at about two words a second (the [Verse] lines are not sung): only a hint on screen
export const singSeconds = (lyrics: string) => Math.round(lyrics.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter(Boolean).length / 2);

export function lastPct(out: string): number | null {
  const all = out.match(/PCT (\d+)\n/g);
  return all ? Math.min(100, parseInt(all[all.length - 1].slice(4), 10)) : null;
}

export function selfTest(): void {
  const is = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`musicGenPlan ${what}: ${JSON.stringify(a)}`); };
  is(["9A · A♯m", "8B · C", "F♯m", "", "8A"].map(keyWords), ["A# minor", "C major", "F# minor", "", ""], "key");
  is(promptOf(["techno", "dark"], "  rolling "), "techno, dark, rolling", "prompt");
  is([cleanPlan(null), cleanPlan({ engine: "x", prompt: "a" }), cleanPlan({ engine: "ace", prompt: "  " })], [null, null, null], "refused");
  const p = cleanPlan({ engine: "musicgen", prompt: "a<|x", seconds: 9999, bpm: "120", seed: -4, strength: 7, key: "C major", language: "../" })!;
  is([p.prompt, p.seconds, p.bpm, p.seed, p.strength, p.language], ["ax", 20, 0, 0, 1, "unknown"], "limits");
  is([wordsFor({ ...p, bpm: 128 }), wordsFor({ ...p, engine: "ace" })], ["ax, 128 bpm, C major", "ax"], "words");
  is([waitText("ace", 10), waitText("ace", 120), waitText("musicgen", 20)], ["30 s", "1 min", "1 min"], "wait");
  is([cleanPlan({ engine: "flash", prompt: "a", seconds: 5 })!.seconds, cleanPlan({ engine: "flash", prompt: "a", seconds: 300 })!.seconds, cleanPlan({ engine: "flash", prompt: "a", seconds: 360 })!.seconds, wordsFor({ ...p, engine: "flash" })], [30, 300, 360, "ax"], "ava studio");
  const ask = (x: object) => cleanPlan({ engine: "flash", prompt: "a", studio: { song: "0123456789abcdef0123456789abcdef", ...x } })?.studio;
  is([ask({ op: "extend", from: 20 }), ask({ op: "replace", from: 0, to: 9, length: 9 }), ask({ op: "vary", song: "../x" }), ask({ op: "cut", from: 4, to: 9 }), ask({ op: "rm" })], [undefined, undefined, undefined, undefined, undefined], "studio refused");
  is([ask({ op: "extend", from: 20, length: 15 })?.length, ask({ op: "new", song: "zz", count: 9 })?.count, ask({ op: "new" })?.song], [15, 2, ""], "studio");
  is([singSeconds("[Verse]\nun deux trois\nquatre"), singSeconds("[Intro]")], [2, 0], "sing");
  is([lastPct("PCT 5\nx\nPCT 40\nPCT 9"), lastPct("")], [40, null], "progress");
}
