// AVA Music Studio: inspiration engine, harmonic Camelot tools, Suno-style prompt fusion & Personas.
import type { Song } from "./studioSong";
import { keyOf } from "./musicGenPresets";

export type InspireMode = "none" | "dna" | "audio_fresh" | "cover";
export type KeyMode = "same" | "neighbor" | "relative" | "free";

export const STYLES_FULL: readonly (readonly [en: string, fr: string, defaultBpm: number])[] = [
  ["techno", "Techno", 132],
  ["house", "House", 124],
  ["deep house", "Deep House", 122],
  ["acid techno", "Acid Techno", 134],
  ["dub techno", "Dub Techno", 124],
  ["drum and bass", "Drum & Bass", 174],
  ["trance", "Trance", 138],
  ["disco funk", "Disco Funk", 118],
  ["hip hop", "Hip-hop", 92],
  ["afrobeats", "Afrobeats", 106],
  ["80s synthwave", "Années 80", 108],
  ["downtempo, chill", "Chill", 96],
  ["ambient", "Ambient", 76],
  ["jazz", "Jazz", 112],
  ["rock", "Rock", 126],
  ["pop", "Pop", 120],
];

export const INSTRUMENTS: readonly (readonly [fr: string, en: string])[] = [
  ["Basse profonde", "deep rolling bass"],
  ["Acid 303", "acid 303 bassline"],
  ["Guitare", "electric guitar"],
  ["Piano", "piano chords"],
  ["Cuivres", "warm brass"],
  ["Cordes", "cinematic strings"],
  ["Nappes synthé", "warm synth pads"],
  ["Percussions", "organic percussion"],
  ["Breakbeat", "breakbeat drums"],
  ["Chœurs", "backing choir"],
];

export const ENERGIES: readonly (readonly [en: string, fr: string])[] = [
  ["intimate, soft, warm", "Doux"],
  ["groovy, club-ready, tight groove", "Groovy"],
  ["high energy, driving, festival peak", "Puissant"],
  ["raw, underground, gritty", "Brut"],
  ["cinematic, wide, epic", "Cinématique"],
];

export const AVOID_CHIPS: readonly (readonly [fr: string, en: string])[] = [
  ["Sans batterie", "no drums"],
  ["Sans guitare", "no guitar"],
  ["Sans distorsion", "no distortion"],
  ["Sans reverb lourde", "dry mix, minimal reverb"],
  ["Sans synthé agressif", "no harsh synths"],
];

export const LYRIC_TEMPLATES: readonly { id: string; label: string; text: string }[] = [
  {
    id: "club",
    label: "Club",
    text: "[Intro]\n\n[Verse]\nLa nuit s'allume sous nos pas\nLe rythme monte et ne s'arrête pas\n\n[Pre-Chorus]\nLaisse monter la tension\n\n[Chorus]\nOn reste debout jusqu'au matin\nSous les lumières et les refrains\n\n[Drop]\n\n[Outro]",
  },
  {
    id: "pop",
    label: "Pop / Chanson",
    text: "[Intro]\n\n[Verse]\nDans le silence d'une ville qui dort\nJe cherche encore ton écho dehors\n\n[Chorus]\nReviens danser sur cette mélodie\nTout recommence au milieu de la nuit\n\n[Bridge]\nLe temps s'efface entre deux accords\n\n[Chorus]\nReviens danser sur cette mélodie\n\n[Outro]",
  },
  {
    id: "rap",
    label: "Rap / Groove",
    text: "[Intro]\n\n[Verse]\nNouvelle page, nouvelle cadence, on pose le décor\nChaque mesure frappe juste, la basse résonne encore\n\n[Chorus]\nPas de retour en arrière, on écrit la suite\nLe groove nous emmène, le cœur prend le rythme\n\n[Verse]\nDes idées neuves sur le temps, l'énergie ne tombe pas\n\n[Outro]",
  },
  {
    id: "build",
    label: "Build & Drop",
    text: "[Intro]\n\n[Verse]\nRespire, le tempo s'installe doucement\n\n[Pre-Chorus]\nPlus haut, plus fort, jusqu'au basculement\n\n[Drop]\n\n[Bridge]\nSuspension dans l'espace\n\n[Drop]\n\n[Outro]",
  },
];

export interface StudioPersona {
  id: string;
  created: number;
  name: string;
  style: string;
  blendStyle: string;
  moods: string[];
  instruments: string[];
  energy: string;
  voice: string;
  avoid: string[];
  bpm: number;
  camelot: string;
  signature?: string;
  avoidText?: string;
  language?: string;
  sourceTitle?: string;
}

const CAMELOT_KEYS = Array.from({ length: 24 }, (_, i) => `${(i >> 1) + 1}${i % 2 ? "B" : "A"}`);
const CAMELOT_SET = new Set(CAMELOT_KEYS);
const KEY_TO_CAMELOT: Record<string, string> = {};
for (const c of CAMELOT_KEYS) {
  const name = keyOf(c);
  if (name) KEY_TO_CAMELOT[name.toLowerCase()] = c;
}

export function camelotOfKey(key: string): string {
  const clean = key.trim();
  if (!clean) return "";
  const up = clean.toUpperCase();
  if (CAMELOT_SET.has(up)) return up;
  const norm = clean.replace("♯", "#").replace("♭", "b").toLowerCase();
  return KEY_TO_CAMELOT[norm] ?? "";
}

export function harmonicKey(key: string, mode: KeyMode): string {
  if (mode === "free") return "";
  const cam = camelotOfKey(key);
  if (!cam) return mode === "same" ? key : "";
  const num = parseInt(cam.slice(0, -1), 10);
  const letter = cam.slice(-1);
  if (mode === "same") return keyOf(cam);
  if (mode === "neighbor") return keyOf(`${(num % 12) + 1}${letter}`);
  return keyOf(`${num}${letter === "A" ? "B" : "A"}`);
}

function guessStyleByBpm(bpm: number): string {
  if (!bpm) return "house";
  if (bpm < 85) return "ambient";
  if (bpm < 102) return "hip hop";
  if (bpm < 116) return "afrobeats";
  if (bpm < 128) return "house";
  if (bpm < 142) return "techno";
  if (bpm < 158) return "trance";
  return "drum and bass";
}

export function extractDna(song: Song): {
  style: string;
  bpm: number;
  key: string;
  camelot: string;
  language: string;
  hasLyrics: boolean;
} {
  const rawStyle = (song.style ?? "").trim().toLowerCase();
  const known = [...STYLES_FULL].sort((a, b) => b[0].length - a[0].length).find(([en]) => rawStyle.includes(en));
  return {
    style: known ? known[0] : guessStyleByBpm(song.bpm),
    bpm: song.bpm || 124,
    key: song.key || "",
    camelot: camelotOfKey(song.key || ""),
    language: /^[a-z]{2}$/.test(song.language || "") ? song.language : "fr",
    hasLyrics: !!(song.lyrics && song.lyrics.trim()),
  };
}

export function buildStudioPrompt(args: {
  style: string;
  blendStyle?: string;
  moods: string[];
  instruments: string[];
  energy?: string;
  voice?: string;
  text?: string;
  avoid?: string[];
  avoidText?: string;
  refSong?: Song | null;
  keepRefVibe?: boolean;
  inspireMode: InspireMode;
}): string {
  const raw: string[] = [];
  if (args.style) raw.push(args.style);
  if (args.blendStyle && args.blendStyle !== args.style) raw.push(`blended with ${args.blendStyle}`);
  if (args.inspireMode === "dna" && args.keepRefVibe && args.refSong?.style) {
    raw.push(...args.refSong.style.split(",").map((s) => s.trim()).filter(Boolean));
  }
  raw.push(...args.moods, ...args.instruments);
  if (args.energy) raw.push(args.energy);
  if (args.voice) raw.push(args.voice);
  if (args.text) raw.push(args.text);
  if (args.inspireMode === "dna") raw.push("original new composition, fresh melody");

  const seen = new Set<string>();
  const out: string[] = [];
  const push = (item: string) => {
    const clean = item.replace(/<\|/g, "").trim();
    const low = clean.toLowerCase();
    if (clean && !seen.has(low)) {
      seen.add(low);
      out.push(clean);
    }
  };
  for (const part of raw) push(part);
  for (const a of args.avoid ?? []) push(a);
  if (args.avoidText?.trim()) {
    for (const part of args.avoidText.split(",")) {
      const p = part.trim();
      if (p) push(/^no\s+/i.test(p) ? p : `no ${p}`);
    }
  }
  if (!out.length) out.push("electronic");
  let prompt = out.join(", ");
  if (prompt.length > 580) prompt = prompt.slice(0, 580).replace(/,\s*$/, "").trim();
  return prompt;
}

const PERSONAS_KEY = "djsynth.ava.personas.v1";

export function loadPersonas(): StudioPersona[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PERSONAS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as StudioPersona[]) : [];
  } catch {
    return [];
  }
}

export function savePersona(p: Omit<StudioPersona, "id" | "created"> & { id?: string }): StudioPersona[] {
  const all = loadPersonas();
  const existing = p.id ? all.find((x) => x.id === p.id) : undefined;
  const item: StudioPersona = {
    ...p,
    id: existing?.id ?? (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    created: existing?.created ?? Date.now(),
  };
  const next = existing ? all.map((x) => (x.id === item.id ? item : x)) : [item, ...all].slice(0, 24);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PERSONAS_KEY, JSON.stringify(next));
    } catch {
      /* storage full */
    }
  }
  return next;
}

export function deletePersona(id: string): StudioPersona[] {
  const next = loadPersonas().filter((x) => x.id !== id);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PERSONAS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }
  return next;
}

const SURPRISE_MOODS = ["dark", "dreamy, atmospheric", "energetic", "hypnotic", "warm, soulful", "raw, distorted"];
const SURPRISE_NAMES = ["Éclipse", "Mirage", "Horizon", "Néon", "Pulse", "Aurore", "Solaris", "Velours", "Nocturne", "Dérive"];

const VOICE_FR: Record<string, string> = {
  "female vocals": "Voix féminine",
  "male vocals": "Voix masculine",
  "male and female duet": "Duo vocal",
};

export function personaFromSong(song: Song): Omit<StudioPersona, "id" | "created"> {
  const dna = extractDna(song);
  const raw = (song.style ?? "").trim();
  const low = raw.toLowerCase();
  const moods = SURPRISE_MOODS.filter((m) => low.includes(m.split(",")[0].trim().toLowerCase()));
  const instruments = INSTRUMENTS.filter(([fr, en]) => low.includes(en.toLowerCase()) || low.includes(fr.toLowerCase())).map(([, en]) => en);
  const sig = raw.slice(0, 240);
  const signature = sig && sig.toLowerCase() !== dna.style.toLowerCase() ? sig : "";
  return {
    name: song.title || "Persona",
    style: dna.style,
    blendStyle: "",
    moods,
    instruments,
    energy: "",
    voice: dna.hasLyrics ? "female vocals" : "",
    avoid: [],
    avoidText: "",
    bpm: dna.bpm,
    camelot: dna.camelot,
    signature,
    language: dna.language,
    sourceTitle: song.title,
  };
}

export function describePersona(p: StudioPersona): string {
  const mainFr = STYLES_FULL.find(([en]) => en === p.style)?.[1] ?? p.style;
  const blendFr = p.blendStyle ? (STYLES_FULL.find(([en]) => en === p.blendStyle)?.[1] ?? p.blendStyle) : "";
  const parts: string[] = [blendFr ? `${mainFr} × ${blendFr}` : mainFr];
  if (p.bpm) parts.push(`${p.bpm} BPM`);
  if (p.camelot) parts.push(p.camelot);
  if (p.voice) parts.push(VOICE_FR[p.voice] ?? p.voice);
  if (p.signature) parts.push(p.signature);
  else if (p.moods.length) parts.push(p.moods.join(", "));
  const out = parts.filter(Boolean).join(" · ");
  return out.length > 130 ? `${out.slice(0, 127)}…` : out;
}

export function applyPersonaPatch(p: StudioPersona) {
  return {
    style: p.style || "house",
    blendStyle: p.blendStyle || "",
    moods: [...(p.moods ?? [])],
    instruments: [...(p.instruments ?? [])],
    energy: p.energy || "",
    voice: p.voice || "",
    avoid: [...(p.avoid ?? [])],
    avoidText: p.avoidText ?? "",
    text: p.signature ?? "",
    bpm: p.bpm || 124,
    camelot: p.camelot || "",
    language: p.language || "fr",
    inspireMode: "none" as InspireMode,
    tempoMode: "free" as const,
    keyMode: "free" as const,
  };
}

export function surpriseRecipe(seed?: number): {
  style: string;
  blendStyle: string;
  moods: string[];
  instruments: string[];
  energy: string;
  bpm: number;
  camelot: string;
  title: string;
} {
  let state = seed ?? Math.floor(Math.random() * 233280);
  const rand = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
  const main = pick(STYLES_FULL);
  let blend = pick(STYLES_FULL);
  if (blend[0] === main[0]) blend = STYLES_FULL[(STYLES_FULL.indexOf(main) + 3) % STYLES_FULL.length];
  const inst1 = pick(INSTRUMENTS)[1];
  const inst2 = pick(INSTRUMENTS)[1];
  return {
    style: main[0],
    blendStyle: rand() > 0.35 ? blend[0] : "",
    moods: [pick(SURPRISE_MOODS)],
    instruments: inst1 === inst2 ? [inst1] : [inst1, inst2],
    energy: pick(ENERGIES)[0],
    bpm: Math.max(70, Math.min(180, main[2] + Math.round((rand() - 0.5) * 8))),
    camelot: pick(CAMELOT_KEYS),
    title: `${pick(SURPRISE_NAMES)} ${main[1]}`,
  };
}

export function selfTest(): void {
  const is = (a: unknown, b: unknown, what: string) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`studioInspire ${what}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`);
  };
  is([camelotOfKey("A minor"), camelotOfKey("C major"), camelotOfKey("8A"), camelotOfKey("bad")], ["8A", "8B", "8A", ""], "camelot");
  is(harmonicKey("A minor", "same"), "A minor", "same");
  is(harmonicKey("A minor", "neighbor"), keyOf("9A"), "neighbor");
  is(harmonicKey("12A", "neighbor"), keyOf("1A"), "neighbor wrap");
  is(harmonicKey("A minor", "relative"), "C major", "relative");
  is(harmonicKey("A minor", "free"), "", "free");

  const ref: Song = {
    id: "0123456789abcdef0123456789abcdef",
    title: "Ref",
    op: "new",
    parent: null,
    style: "deep house, warm",
    lyrics: "[Verse]\nTest",
    language: "fr",
    bpm: 123,
    key: "A minor",
    seconds: 60,
    created: 0,
    liked: false,
    score: false,
    peaks: [],
    editable: true,
  };
  const dna = extractDna(ref);
  is([dna.style, dna.bpm, dna.camelot, dna.hasLyrics], ["deep house", 123, "8A", true], "dna");

  const p = buildStudioPrompt({
    style: "house",
    blendStyle: "jazz",
    moods: ["warm"],
    instruments: ["piano chords"],
    energy: "groovy",
    avoid: ["no guitar"],
    avoidText: "heavy drums",
    refSong: ref,
    keepRefVibe: true,
    inspireMode: "dna",
  });
  is(p.includes("blended with jazz") && p.includes("deep house") && p.includes("original new composition") && p.includes("no guitar") && p.includes("no heavy drums"), true, "dna prompt");

  const long = buildStudioPrompt({ style: "word ".repeat(200), moods: [], instruments: [], inspireMode: "none" });
  is(long.length <= 580, true, "limit 580");

  const r1 = surpriseRecipe(42);
  const r2 = surpriseRecipe(42);
  is(r1, r2, "surprise deterministic");

  const ps = personaFromSong(ref);
  is([ps.style, ps.bpm, ps.camelot, ps.signature, ps.voice], ["deep house", 123, "8A", "deep house, warm", "female vocals"], "personaFromSong");
  const fullP: StudioPersona = { ...ps, id: "p1", created: 1, blendStyle: "jazz" };
  is(describePersona(fullP).includes("Deep House × Jazz") && describePersona(fullP).includes("123 BPM"), true, "describePersona");
  const patch = applyPersonaPatch(fullP);
  is([patch.inspireMode, patch.tempoMode, patch.keyMode, patch.text, patch.bpm], ["none", "free", "free", "deep house, warm", 123], "applyPersonaPatch");
}
