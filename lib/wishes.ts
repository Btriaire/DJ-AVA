export type Art = "sun" | "ripple" | "disc" | "bars" | "wave" | "keys";

export interface Ambiance {
  id: string;
  name: string;
  line: string;
  asks: string[];
  hue: number;
  art: Art;
  soft?: boolean;
  word: RegExp;
}

export const AMBIANCES: Ambiance[] = [
  {
    id: "pop80",
    name: "Pop années 80",
    line: "Les tubes pop des années 80",
    asks: ["80s pop hits", "pop années 80"],
    hue: 35,
    art: "sun",
    word: /\b(?:80s?|annees? ?80|eighties|pop ?80)\b/,
  },
  {
    id: "zen",
    name: "Zen",
    line: "Respirer, se poser, lâcher prise",
    asks: [
      "enya deep forest new age",
      "marconi union weightless",
      "brian eno ambient songs",
      "peaceful ambient new age songs",
    ],
    hue: 160,
    art: "ripple",
    soft: true,
    word: /\b(?:zen|meditation|yoga|relax|spa|detente)\b/,
  },
  {
    id: "party",
    name: "Soirée dansante",
    line: "Danser jusqu'au bout de la nuit",
    asks: ["dance party hits"],
    hue: 330,
    art: "bars",
    word: /\b(?:soiree|fete|danse|party)\b/,
  },
  {
    id: "fr",
    name: "Chanson française",
    line: "La chanson française de toujours",
    asks: ["chanson française classiques"],
    hue: 255,
    art: "wave",
    word: /\b(?:francais(?:e)?|chanson francaise|french)\b/,
  },
  {
    id: "disco",
    name: "Disco et funk",
    line: "Boules à facettes et funk",
    asks: ["disco funk 70s"],
    hue: 300,
    art: "disc",
    word: /\b(?:disco|funk)\b/,
  },
  {
    id: "jazz",
    name: "Jazz",
    line: "Cuivres feutrés et nuit douce",
    asks: ["cool jazz classics", "jazz standards vocal"],
    hue: 70,
    art: "keys",
    soft: true,
    word: /\bjazz\b/,
  },
  {
    id: "rock",
    name: "Rock classique",
    line: "Guitares qui poussent le volume",
    asks: ["classic rock hits"],
    hue: 20,
    art: "bars",
    word: /\brock\b/,
  },
  {
    id: "pop90",
    name: "Années 90",
    line: "Les hits des années 90",
    asks: ["années 90 tubes"],
    hue: 205,
    art: "sun",
    word: /\b(?:90s?|annees? ?90|nineties|pop ?90)\b/,
  },
  {
    id: "dinner",
    name: "Dîner entre amis",
    line: "Un fond doux pour bien manger",
    asks: ["dinner party chill"],
    hue: 125,
    art: "wave",
    word: /\b(?:diner|repas|manger|entre amis|table|dinner)\b/,
  },
  {
    id: "piano",
    name: "Piano calme",
    line: "Des notes de piano apaisantes",
    asks: ["piano solo einaudi yiruma", "calm piano"],
    hue: 275,
    art: "keys",
    soft: true,
    word: /\bpiano\b/,
  },
  {
    id: "soul",
    name: "Soul et Motown",
    line: "La soul qui réchauffe les cœurs",
    asks: ["soul motown classics"],
    hue: 50,
    art: "disc",
    word: /\b(?:soul|motown)\b/,
  },
  {
    id: "bossa",
    name: "Bossa nova",
    line: "Sable chaud et guitare brésilienne",
    asks: [
      "bossa nova songs astrud gilberto",
      "joao gilberto jobim",
    ],
    hue: 190,
    art: "wave",
    soft: true,
    word: /\b(?:bossa|jobim|gilberto)\b/,
  },
  {
    id: "reggae",
    name: "Reggae",
    line: "Ondes cuivrées et soleil",
    asks: ["reggae classics"],
    hue: 140,
    art: "ripple",
    word: /\b(?:reggae|ragga)\b/,
  },
  {
    id: "lofi",
    name: "Lo-fi pour travailler",
    line: "Battements doux pour se concentrer",
    asks: ["lofi beats"],
    hue: 315,
    art: "bars",
    word: /\b(?:lo-?fi|travail|travailler|concentration|etudier|etude)\b/,
  },
];

export interface Wanted {
  text: string;
  minutes: number | null;
  name: string;
  asks: string[];
  more: string[];
  soft: boolean;
}

// Lower case, no accents, single spaces
function plain(s: string): string {
  return s
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "AE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Length with optional leading word
const LENGTH_RE =
  /\b(?:(?:pendant|durant|environ|pour|sur|des|de)\s+|d['’])?(?:(\d{1,4})\s*(?:heures?|hrs?|h)\s*(?:(\d{1,2})\s*(?:min(?:utes?)?)?)?|(\d{1,4})\s*(?:min(?:utes?)?|mn))\b/i;

function takeLength(input: string): { minutes: number | null; rest: string } {
  const m = LENGTH_RE.exec(input);
  if (m === null) return { minutes: null, rest: input };

  const g1 = m[1];
  const g2 = m[2];
  const g3 = m[3];
  const whole = m[0] ?? "";
  let total = 0;
  if (g1 !== undefined) {
    const h = parseInt(g1, 10);
    const extra = g2 !== undefined ? parseInt(g2, 10) : 0;
    total = h * 60 + extra;
  } else if (g3 !== undefined) {
    total = parseInt(g3, 10);
  }
  const minutes = Math.min(360, Math.max(15, Math.round(total)));
  const before = input.slice(0, m.index);
  const after = input.slice(m.index + whole.length);
  const rest = (before + " " + after).replace(/\s+/g, " ").trim();
  return { minutes, rest };
}

const FILLERS: string[] = [
  "je voudrais",
  "fais-moi",
  "fais moi",
  "je veux",
  "play-list",
  "playlist",
  "musique",
  "crée",
  "cree",
  "set",
  "une",
  "des",
  "d'",
  "d’",
  "du",
  "de",
  "un",
];

function isWordStart(ch: string): boolean {
  return /[A-Za-zÀ-ÖØ-öø-ÿŒœ0-9]/.test(ch);
}

function stripLeadingFillers(input: string): string {
  let text = input.trim().replace(/\s+/g, " ");
  let changed = true;
  while (changed && text.length > 0) {
    changed = false;
    const lower = text.toLowerCase();
    for (const f of FILLERS) {
      if (!lower.startsWith(f)) continue;
      const afterIdx = f.length;
      const endsApostrophe = f.endsWith("'") || f.endsWith("’");
      if (!endsApostrophe && afterIdx < text.length) {
        const next = text.charAt(afterIdx);
        if (isWordStart(next)) continue;
      }
      const rest = text.slice(afterIdx).trimStart();
      // Keep "musique" when it is the only remaining wish
      if (f === "musique" && rest.length === 0) continue;
      text = rest;
      changed = true;
      break;
    }
  }
  return text.trim();
}

function findAmbiance(p: string): Ambiance | null {
  const pop = AMBIANCES[0];
  const has80 = pop !== undefined && pop.word.test(p);
  const otherGenre = AMBIANCES.slice(1).some((a) => a.word.test(p));
  for (const a of AMBIANCES) {
    if (a.id === "pop80" && has80 && otherGenre) continue;
    if (a.word.test(p)) return a;
  }
  return null;
}

export function readWish(typed: string): Wanted | null {
  const start = typed.trim();
  if (start.length === 0) return null;

  const spaced = start.replace(/\s+/g, " ");
  const parsed = takeLength(spaced);
  if (parsed.rest.length === 0) return null;

  const cleaned = stripLeadingFillers(parsed.rest);
  if (cleaned.length === 0) return null;

  const p = plain(cleaned);
  if (!/[a-z0-9]/.test(p)) return null;

  const exact =
    AMBIANCES.find((a) => plain(a.name) === p) ?? null;
  const recognised = findAmbiance(p) ?? exact;
  const singleWord = !/\s/.test(p);

  let asks: string[];
  if (exact !== null) {
    asks = [...exact.asks];
  } else if (singleWord && recognised !== null) {
    asks = [...recognised.asks];
  } else {
    asks = [cleaned];
  }

  const more = recognised !== null ? [...recognised.asks] : [];
  const soft = recognised !== null ? Boolean(recognised.soft) : false;
  const name = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

  return {
    text: cleaned,
    minutes: parsed.minutes,
    name,
    asks,
    more,
    soft,
  };
}

const BAD_TITLE_RE =
  /\b(?:karaoke|full[ -]?album|album complet|compilations?|megamix|medleys?|backing[ -]?track|tinnitus|8d[ -]?audio|reactions?|tutorials?)\b/;

export function usable(s: { title: string; duration: number }): boolean {
  if (!(s.duration >= 120 && s.duration <= 660)) return false;
  return !BAD_TITLE_RE.test(plain(s.title));
}

export function lengthName(min: number): string {
  const total = Math.max(0, Math.round(min));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

export function selfTest(): void {
  const ids = [
    "pop80",
    "zen",
    "party",
    "fr",
    "disco",
    "jazz",
    "rock",
    "pop90",
    "dinner",
    "piano",
    "soul",
    "bossa",
    "reggae",
    "lofi",
  ];

  if (AMBIANCES.length !== 14) throw new Error("ambiance count");
  for (let i = 0; i < ids.length; i++) {
    const a = AMBIANCES[i];
    if (a === undefined) throw new Error("missing ambiance");
    if (a.id !== ids[i]) throw new Error("ambiance order: " + a.id);
    if (a.line.length > 34) throw new Error("line too long: " + a.id);
    if (a.asks.length === 0) throw new Error("no asks: " + a.id);
    if (a.hue < 0 || a.hue > 360) throw new Error("hue: " + a.id);
    if (!a.word.test(plain(a.name))) {
      throw new Error("word misses name: " + a.id);
    }
    if (i > 0) {
      const prev = AMBIANCES[i - 1];
      if (prev === undefined) throw new Error("missing previous");
      if (Math.abs(a.hue - prev.hue) < 30) {
        throw new Error("hues too close: " + a.id);
      }
    }
    const w = readWish(a.name);
    if (w === null) throw new Error("name wish: " + a.id);
    if (w.asks[0] !== a.asks[0]) throw new Error("name asks: " + a.id);
  }

  if (readWish("   ") !== null) throw new Error("empty wish");
  if (readWish("2h") !== null) throw new Error("length only");
  if (readWish("fais-moi une playlist") !== null) {
    throw new Error("filler only");
  }

  const c = readWish("pop des années 80 pendant 2h");
  if (
    c === null ||
    c.minutes !== 120 ||
    c.text !== "pop des années 80" ||
    c.name !== "Pop des années 80"
  ) {
    throw new Error("pop80 wish");
  }
  if (c.asks[0] !== "pop des années 80") throw new Error("pop80 asks");
  if (c.more[0] !== "80s pop hits") throw new Error("pop80 more");

  const d = readWish("1h30 de jazz");
  if (d === null || d.minutes !== 90 || d.text !== "jazz") {
    throw new Error("jazz wish");
  }
  if (d.asks[0] !== "cool jazz classics" || !d.soft) {
    throw new Error("jazz asks");
  }

  const e = readWish("rock années 80 pendant 2 heures");
  if (e === null || e.text !== "rock années 80" || e.minutes !== 120) {
    throw new Error("rock era");
  }
  if (e.more[0] !== "classic rock hits") throw new Error("rock era more");

  const f = readWish("fais-moi une playlist de 90 minutes de détente");
  if (f === null || f.minutes !== 90 || f.text !== "détente") {
    throw new Error("filler wish");
  }
  if (f.asks[0] !== "enya deep forest new age" || !f.soft) {
    throw new Error("zen asks");
  }

  const g = readWish("dessert");
  if (g === null || g.text !== "dessert") throw new Error("dessert");

  const h = readWish("80");
  if (
    h === null ||
    h.minutes !== null ||
    h.asks[0] !== "80s pop hits"
  ) {
    throw new Error("80 era");
  }

  const i = readWish("années 2000");
  if (i === null || i.minutes !== null || i.text !== "années 2000") {
    throw new Error("2000 not length");
  }

  const j = readWish("5 minutes de zen");
  if (j === null || j.minutes !== 15) throw new Error("clamp low");

  const k = readWish("10h de zen");
  if (k === null || k.minutes !== 360) throw new Error("clamp high");

  if (usable({ title: "Karaoké version", duration: 200 })) {
    throw new Error("karaoke");
  }
  if (!usable({ title: "80s pop hits", duration: 120 })) {
    throw new Error("usable low");
  }
  if (usable({ title: "Jazz", duration: 119 })) throw new Error("too short");
  if (usable({ title: "Jazz", duration: 661 })) throw new Error("too long");
  if (!usable({ title: "Jazz", duration: 660 })) throw new Error("max ok");
  if (usable({ title: "Full Album", duration: 300 })) {
    throw new Error("album");
  }
  if (usable({ title: "Best of Megamix", duration: 300 })) {
    throw new Error("megamix");
  }
  if (usable({ title: "8D Audio test", duration: 300 })) {
    throw new Error("8d");
  }

  if (lengthName(60) !== "1 h") throw new Error("len 60");
  if (lengthName(90) !== "1 h 30") throw new Error("len 90");
  if (lengthName(30) !== "30 min") throw new Error("len 30");
}
