// Radio-AVA Copilot & interactive French Style Discovery Guide.
import type { Genre } from "./djForce";
import type { RadioPrefs } from "./radio";
import type { SetArc } from "./setBuilder";

export type CopilotMoment = "party" | "chill" | "sport" | "dinner" | "focus" | "retro" | "library";

export interface StyleGuide {
  key: string;
  label: string;
  hue: number;
  bpmRange: string;
  bpmMid: number;
  energy: 1 | 2 | 3 | 4 | 5;
  moment: string;
  signature: string;
  djTip: string;
  mixWith: string[];
  artists: string[];
  mode: RadioPrefs["mode"];
  genre: Genre;
  arc: SetArc;
  keywords: string[];
}

export const STYLE_GUIDES: readonly StyleGuide[] = [
  {
    key: "house",
    label: "House",
    hue: 58,
    bpmRange: "120–128 BPM",
    bpmMid: 124,
    energy: 4,
    moment: "Apéro · Soirée · Club",
    signature: "Kick 4/4 rond, basse groovy, accords de piano chauds et voix soul fédératrices.",
    djTip: "Fondus progressifs de 12 à 16 s avec échange de basse sur les intros/outros de 8 mesures.",
    mixWith: ["deep", "disco-funk", "80s"],
    artists: ["Daft Punk", "Disclosure", "Peggy Gou", "Purple Disco Machine", "Calvin Harris"],
    mode: "style",
    genre: "club",
    arc: "rise",
    keywords: ["house", "groove", "solaire", "club", "fete", "soiree", "dansant", "french touch"],
  },
  {
    key: "techno",
    label: "Techno",
    hue: 285,
    bpmRange: "128–140 BPM",
    bpmMid: 134,
    energy: 5,
    moment: "Peak Club · Nuit · Sport",
    signature: "Kicks puissants, basses sombres et synthés hypnotiques en boucles tendues.",
    djTip: "Transitions longues au filtre passe-haut et coupure franche de la basse au drop.",
    mixWith: ["house", "deep", "80s"],
    artists: ["Charlotte de Witte", "Amelie Lens", "Adam Beyer", "Boris Brejcha", "Stephan Bodzin"],
    mode: "style",
    genre: "club",
    arc: "peak",
    keywords: ["techno", "sombre", "berlin", "hypnotique", "rave", "warehouse", "nuit", "fort"],
  },
  {
    key: "deep",
    label: "Deep & Chill",
    hue: 192,
    bpmRange: "112–122 BPM",
    bpmMid: 118,
    energy: 2,
    moment: "Apéro · Sunset · Lounge",
    signature: "Nappes aériennes, basses veloutées et percussions feutrées sans agressivité.",
    djTip: "Superpositions lentes de 16 à 20 s pour garder un tapis sonore continu.",
    mixWith: ["house", "jazz", "zen"],
    artists: ["Lane 8", "Bonobo", "Petit Biscuit", "Rüfüs Du Sol", "Odesza"],
    mode: "style",
    genre: "chill",
    arc: "flow",
    keywords: ["deep", "chill", "lounge", "sunset", "apero", "doux", "planant", "velours"],
  },
  {
    key: "disco-funk",
    label: "Disco & Funk",
    hue: 32,
    bpmRange: "110–122 BPM",
    bpmMid: 116,
    energy: 4,
    moment: "Soirée entre amis · Danse",
    signature: "Guitares rythmiques, basses slappées, cuivres lumineux et refrains joyeux.",
    djTip: "Enchaîner sur les breaks instrumentaux courts (8 s) pour garder le rebond funk.",
    mixWith: ["house", "80s", "pop-fr"],
    artists: ["Chic", "Earth, Wind & Fire", "Donna Summer", "Kool & The Gang", "Bruno Mars"],
    mode: "style",
    genre: "disco",
    arc: "peak",
    keywords: ["disco", "funk", "cuivres", "guitare", "joyeux", "amis", "groovy", "paillettes"],
  },
  {
    key: "80s",
    label: "Années 80 & Synthwave",
    hue: 332,
    bpmRange: "105–128 BPM",
    bpmMid: 118,
    energy: 3,
    moment: "Rétro · Route de nuit · Soirée",
    signature: "Synthétiseurs analogiques, boîtes à rythmes marquées et refrains cultes.",
    djTip: "Transitions de 8 à 12 s calées sur les intros de synthé avant l'entrée de la voix.",
    mixWith: ["disco-funk", "house", "rock"],
    artists: ["Depeche Mode", "New Order", "A-ha", "Duran Duran", "Kavinsky"],
    mode: "artists",
    genre: "pop",
    arc: "journey",
    keywords: ["80", "80s", "annees 80", "retro", "synthwave", "new wave", "synthe", "nostalgie"],
  },
  {
    key: "hiphop",
    label: "Hip-Hop & Groove",
    hue: 22,
    bpmRange: "85–102 BPM",
    bpmMid: 94,
    energy: 4,
    moment: "Sport · Soirée urbaine · Ride",
    signature: "Grooves syncopés, caisses claires claquantes, basses 808 et flows rythmés.",
    djTip: "Enchaînements rapides (4 à 8 s ou coupe nette) entre deux phrases pour ne pas chevaucher les voix.",
    mixWith: ["rap-fr", "afro", "disco-funk"],
    artists: ["Kendrick Lamar", "Anderson .Paak", "Kaytranada", "Drake", "J. Cole"],
    mode: "style",
    genre: "hiphop",
    arc: "wave",
    keywords: ["hip hop", "hiphop", "hip-hop", "rap", "us", "808", "urbain", "sport", "motivant"],
  },
  {
    key: "rap-fr",
    label: "Rap Français",
    hue: 12,
    bpmRange: "90–125 BPM",
    bpmMid: 108,
    energy: 4,
    moment: "Soirée · Sport · Voiture",
    signature: "Productions mélodiques ou trap, basses profondes et textes français rythmés.",
    djTip: "Éviter les longs fondus sur les couplets : préférer les intros instrumentales (4 à 6 s).",
    mixWith: ["hiphop", "afro", "pop-fr"],
    artists: ["Orelsan", "Nekfeu", "PNL", "Damso", "Booba"],
    mode: "style",
    genre: "hiphop",
    arc: "wave",
    keywords: ["rap francais", "rap fr", "francais", "fr", "trap"],
  },
  {
    key: "pop-fr",
    label: "Pop Française",
    hue: 215,
    bpmRange: "100–124 BPM",
    bpmMid: 114,
    energy: 3,
    moment: "Dîner · Route · Soirée conviviale",
    signature: "Mélodies accrocheuses, arrangements électro-pop modernes et voix françaises claires.",
    djTip: "Fondus doux de 8 à 10 s sur les fins de refrains pour préserver les paroles.",
    mixWith: ["disco-funk", "80s", "deep"],
    artists: ["Stromae", "Angèle", "Indochine", "Christine and the Queens", "Phoenix"],
    mode: "style",
    genre: "pop",
    arc: "flow",
    keywords: ["pop francaise", "chanson", "francaise", "pop", "variete", "convivial"],
  },
  {
    key: "rock",
    label: "Rock & Classic",
    hue: 5,
    bpmRange: "105–138 BPM",
    bpmMid: 122,
    energy: 5,
    moment: "Road trip · Sport · Fête",
    signature: "Guitares saturées, batterie acoustique énergique et riffs immédiatement reconnaissables.",
    djTip: "Transitions courtes (4 à 6 s) ou coupes nettes sur le premier temps pour garder l'impact.",
    mixWith: ["80s", "pop-fr", "disco-funk"],
    artists: ["Queen", "Muse", "Foo Fighters", "Red Hot Chili Peppers", "AC/DC"],
    mode: "style",
    genre: "pop",
    arc: "peak",
    keywords: ["rock", "guitare", "energie", "classic rock", "concert", "road trip"],
  },
  {
    key: "jazz",
    label: "Jazz & Soul",
    hue: 40,
    bpmRange: "75–115 BPM",
    bpmMid: 96,
    energy: 2,
    moment: "Dîner · Soirée calme · Lecture",
    signature: "Cuivres chaleureux, contrebasse boisée, piano expressif et swing organique.",
    djTip: "Fondus doux de 8 à 12 s sans effets DJ agressifs pour respecter la dynamique acoustique.",
    mixWith: ["calm", "deep", "disco-funk"],
    artists: ["Miles Davis", "Nina Simone", "Herbie Hancock", "Norah Jones", "Bill Evans"],
    mode: "style",
    genre: "chill",
    arc: "flow",
    keywords: ["jazz", "soul", "diner", "repas", "chaleureux", "saxophone", "swing", "cosy"],
  },
  {
    key: "afro",
    label: "Afrobeats & Latino",
    hue: 82,
    bpmRange: "96–116 BPM",
    bpmMid: 106,
    energy: 4,
    moment: "Été · Soleil · Soirée dansante",
    signature: "Percussions chaloupées, log-drum chaleureux et mélodies solaires très dansantes.",
    djTip: "Enchaînements de 8 à 12 s calés sur la boucle de percussions pour un groove ininterrompu.",
    mixWith: ["hiphop", "house", "disco-funk"],
    artists: ["Burna Boy", "Wizkid", "Tems", "Rema", "Bad Bunny"],
    mode: "style",
    genre: "latino",
    arc: "wave",
    keywords: ["afro", "afrobeats", "latino", "soleil", "ete", "reggaeton", "chaloupe", "tropical"],
  },
  {
    key: "zen",
    label: "Ambient & Zen",
    hue: 168,
    bpmRange: "60–90 BPM",
    bpmMid: 74,
    energy: 1,
    moment: "Méditation · Sommeil · Focus profond",
    signature: "Textures lentes sans batterie, nappes immersives et grands espaces sonores apaisants.",
    djTip: "Fondus très longs (20 s+), aucun effet percussif — démarrage instantané sans analyse BPM.",
    mixWith: ["calm", "deep"],
    artists: ["Ambient et méditation", "Électronique planante", "Sommeil profond"],
    mode: "zen",
    genre: "zen",
    arc: "flow",
    keywords: ["zen", "ambient", "meditation", "sommeil", "dormir", "calme", "focus", "travail", "sans paroles"],
  },
  {
    key: "calm",
    label: "Piano Calme",
    hue: 145,
    bpmRange: "65–95 BPM",
    bpmMid: 80,
    energy: 1,
    moment: "Travail · Lecture · Détente",
    signature: "Piano acoustique doux, harmonies cinématiques et cordes légères pour apaiser l'esprit.",
    djTip: "Fondus très doux avec réverbération subtile, démarrage instantané sans analyse BPM.",
    mixWith: ["zen", "jazz"],
    artists: ["Piano calme", "Piano de cinéma", "Piano et cordes"],
    mode: "calm",
    genre: "calm",
    arc: "flow",
    keywords: ["piano", "classique", "lecture", "concentration", "travailler", "detente", "cinema", "douceur"],
  },
];

export interface CopilotPlan {
  title: string;
  explanation: string;
  style: StyleGuide;
  blendStyle?: StyleGuide;
  soloArtist?: string;
  artists: string[];
  durationMin: number;
  djSummary: string;
  prefsPatch: Partial<RadioPrefs>;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const MOMENT_STYLES: Record<Exclude<CopilotMoment, "library">, string[]> = {
  party: ["house", "disco-funk", "afro"],
  chill: ["deep", "jazz", "zen"],
  sport: ["techno", "hiphop", "rock"],
  dinner: ["jazz", "pop-fr", "deep"],
  focus: ["calm", "zen", "deep"],
  retro: ["80s", "disco-funk", "rock"],
};

const hasWord = (haystack: string, needle: string): boolean => {
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`).test(haystack);
};

const STYLE_WORDS = new Set(
  STYLE_GUIDES.flatMap((g) => [norm(g.key), norm(g.label), ...g.keywords.map(norm)]),
);

export function findStyleGuide(key: string): StyleGuide {
  return STYLE_GUIDES.find((s) => s.key === key) ?? STYLE_GUIDES[0];
}

export function blendStyleGuides(a: StyleGuide, b: StyleGuide, durationMin = 60): CopilotPlan {
  const seen = new Set<string>();
  const artists = [...a.artists.slice(0, 3), ...b.artists.slice(0, 3)].filter((x) => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const calm = (a.mode === "zen" || a.mode === "calm") && (b.mode === "zen" || b.mode === "calm");
  const mode: RadioPrefs["mode"] = calm ? a.mode : "artists";
  return {
    title: `${a.label} × ${b.label}`,
    explanation: `Fusion fluide entre ${a.label} (${a.bpmRange}) et ${b.label} (${b.bpmRange}) : les deux univers partagent un groove compatible.`,
    style: a,
    blendStyle: b,
    artists,
    durationMin,
    djSummary: calm
      ? "Fondus très longs et doux · démarrage instantané"
      : `Enchaînements harmoniques entre ${a.label} et ${b.label} · ${durationMin} min`,
    prefsPatch: {
      mode,
      arc: calm ? "flow" : a.arc,
      durationMin,
      analysis: calm ? "none" : "full",
      mixArtists: "alternate",
      harmony: "balanced",
    },
  };
}

export function copilotRecommend(
  input: string,
  opts?: { moment?: CopilotMoment; energy?: 1 | 2 | 3; durationMin?: number; libraryArtists?: string[] },
): CopilotPlan {
  const nInput = norm(input.trim());
  let durationMin = opts?.durationMin ?? 60;
  const dMatch = nInput.match(/(\d+)\s*h(?:\s*(\d{1,2})(?:\s*min)?)?|(\d+)\s*min/);
  if (dMatch) {
    let mins = 0;
    if (dMatch[1]) mins = parseInt(dMatch[1], 10) * 60 + (dMatch[2] ? parseInt(dMatch[2], 10) : 0);
    else if (dMatch[3]) mins = parseInt(dMatch[3], 10);
    const snaps = [30, 45, 60, 90, 120];
    durationMin = snaps.reduce((p, c) => (Math.abs(c - mins) < Math.abs(p - mins) ? c : p), snaps[0]);
  }

  const bpmMatch = nInput.match(/(\d{2,3})\s*bpm/);
  let tempoMin: number | undefined;
  let tempoMax: number | undefined;
  let explicitBpm: number | undefined;
  if (bpmMatch) {
    const bpm = parseInt(bpmMatch[1], 10);
    if (bpm >= 55 && bpm <= 200) {
      explicitBpm = bpm;
      tempoMin = Math.max(50, bpm - 6);
      tempoMax = Math.min(210, bpm + 6);
    }
  }

  let namedArtist: string | undefined;
  let matchedArtistGuide: StyleGuide | undefined;
  const aMatch = input.match(/(?:comme|style|avec|fa[cç]on)\s+([A-Za-zÀ-ÖØ-öø-ÿ0-9.&'\-\s]{2,36})/i);
  if (aMatch) {
    const cleaned = aMatch[1]
      .replace(/\b(mais|en|pour|sur|pendant|vers|de|du|des|un|une|plus|tres|très|bien)\b.*$/i, "")
      .replace(/\d+\s*(h|min|bpm).*$/i, "")
      .trim();
    if (cleaned.length >= 2 && !STYLE_WORDS.has(norm(cleaned))) {
      namedArtist = cleaned;
    }
  }

  // Direct artist detection (e.g., user simply types "Depeche Mode", "Daft Punk", "Fred again" without "comme")
  if (!namedArtist && nInput.length >= 2) {
    const stripped = input
      .replace(/\d+\s*(h(?:\s*\d{1,2})?|min|bpm)/gi, "")
      .replace(/\b(radio|mix|set|soiree|soirée|musique|music|sans parole|instrumental|plus|club|doux)\b/gi, "")
      .trim();
    const nStripped = norm(stripped);
    // 1. Check known artists across all Style Guides
    for (const g of STYLE_GUIDES) {
      for (const a of g.artists) {
        const na = norm(a);
        if (nInput.includes(na) || (nStripped.length >= 3 && na.includes(nStripped))) {
          namedArtist = a;
          matchedArtistGuide = g;
          break;
        }
      }
      if (namedArtist) break;
    }
    // 2. Check user's library artists
    if (!namedArtist && opts?.libraryArtists?.length && nStripped.length >= 2) {
      const libHit = opts.libraryArtists.find((a) => {
        const na = norm(a);
        return nInput.includes(na) || na.includes(nStripped);
      });
      if (libHit) namedArtist = libHit;
    }
    // 3. Any other non-style query typed by the user IS treated directly as an artist name!
    if (!namedArtist && nStripped.length >= 2 && !STYLE_WORDS.has(nStripped)) {
      const hasAnyStyleKw = STYLE_GUIDES.some((g) => g.keywords.some((kw) => hasWord(nInput, norm(kw))) || hasWord(nInput, norm(g.label)));
      if (!hasAnyStyleKw) {
        namedArtist = stripped.replace(/\s+/g, " ").trim();
      }
    }
  }

  if (opts?.moment === "library" && opts.libraryArtists && opts.libraryArtists.length > 0) {
    const base = findStyleGuide("house");
    return {
      title: "Ma bibliothèque",
      explanation: `Radio sur mesure à partir des ${Math.min(6, opts.libraryArtists.length)} artistes les plus présents dans ta bibliothèque.`,
      style: base,
      artists: opts.libraryArtists.slice(0, 6),
      durationMin,
      djSummary: `Enchaînements harmoniques · alternance de tes artistes · ${durationMin} min`,
      prefsPatch: {
        mode: "artists",
        arc: "flow",
        durationMin,
        analysis: "full",
        mixArtists: "alternate",
        ...(tempoMin ? { tempoMin, tempoMax } : { tempoMin: 0, tempoMax: 0 }),
      },
    };
  }

  const wantsInstrumental = /sans parole|instrumental|travail|focus|concentration/.test(nInput);

  const scored = STYLE_GUIDES.map((g) => {
    let kwScore = 0;
    for (const kw of g.keywords) {
      const nk = norm(kw);
      if (hasWord(nInput, nk)) kwScore += nk.length >= 5 ? 3 : 2;
    }
    if (hasWord(nInput, norm(g.label))) kwScore += 4;
    let score = kwScore;
    if (opts?.moment && opts.moment !== "library") {
      const prefList = MOMENT_STYLES[opts.moment];
      const idx = prefList.indexOf(g.key);
      if (idx === 0) score += 4;
      else if (idx > 0) score += 2;
    }
    if (opts?.energy) {
      const target = opts.energy === 1 ? 1.5 : opts.energy === 2 ? 3 : 4.5;
      score += Math.max(0, 3 - Math.abs(g.energy - target));
    }
    if (explicitBpm !== undefined) {
      const dist = Math.abs(g.bpmMid - explicitBpm);
      if (dist <= 8) score += 4;
      else if (dist <= 16) score += 2;
    }
    return { guide: g, score, kwScore };
  }).sort((a, b) => b.score - a.score);

  const top1 = scored[0];
  const top2 = scored[1];

  if (top1.kwScore >= 3 && top2.kwScore >= 3 && !namedArtist) {
    const blended = blendStyleGuides(top1.guide, top2.guide, durationMin);
    if (tempoMin) blended.prefsPatch = { ...blended.prefsPatch, tempoMin, tempoMax };
    return blended;
  }

  const g = matchedArtistGuide ?? top1.guide;
  const isGentle = !namedArtist && (g.mode === "zen" || g.mode === "calm");
  const artists = namedArtist
    ? [namedArtist, ...g.artists.filter((a) => a.toLowerCase() !== namedArtist!.toLowerCase()).slice(0, 4)]
    : g.artists.slice(0, 5);

  return {
    title: namedArtist ? `Radio ${namedArtist}` : g.label,
    explanation: namedArtist
      ? `Radio centrée sur ${namedArtist}${matchedArtistGuide ? ` (${g.label} · ${g.bpmRange})` : ""}. Tu peux lancer 100 % ${namedArtist} ou avec artistes proches.`
      : `${g.label} (${g.bpmRange}) : ${g.signature}`,
    style: g,
    soloArtist: namedArtist,
    artists,
    durationMin,
    djSummary: isGentle
      ? `Fondus très longs sans coupure · démarrage instantané · ${durationMin} min`
      : `${g.djTip.split(".")[0]} · ${durationMin} min`,
    prefsPatch: {
      mode: namedArtist ? "artists" : g.mode,
      arc: isGentle ? "flow" : opts?.energy === 3 ? "peak" : opts?.energy === 1 ? "flow" : g.arc,
      durationMin,
      analysis: isGentle ? "none" : "full",
      content: wantsInstrumental && !isGentle ? "instrumental" : "studio",
      harmony: isGentle ? "free" : "balanced",
      mixArtists: "alternate",
      ...(tempoMin ? { tempoMin, tempoMax } : { tempoMin: 0, tempoMax: 0 }),
    },
  };
}

export function selfTest(): void {
  const assert = (ok: boolean, msg: string) => {
    if (!ok) throw new Error(`radioCopilot: ${msg}`);
  };
  const keys = new Set(STYLE_GUIDES.map((g) => g.key));
  assert(keys.size === STYLE_GUIDES.length && STYLE_GUIDES.length >= 12, "unique styles");
  for (const g of STYLE_GUIDES) {
    assert(g.artists.length >= 3, `artists for ${g.key}`);
    for (const m of g.mixWith) assert(keys.has(m), `mixWith ${m} in ${g.key}`);
  }

  const p1 = copilotRecommend("Soirée house solaire 1h30");
  assert(p1.style.key === "house" && p1.durationMin === 90, `house 1h30 got ${p1.style.key} ${p1.durationMin}`);

  const p2 = copilotRecommend("Techno sombre 132 bpm");
  assert(p2.style.key === "techno" && p2.prefsPatch.tempoMin === 126 && p2.prefsPatch.tempoMax === 138, "techno 132 bpm");

  const p3 = copilotRecommend("Comme Depeche Mode mais plus club");
  assert(p3.artists[0] === "Depeche Mode", `named artist got ${p3.artists[0]}`);

  const pDirect = copilotRecommend("Depeche Mode");
  assert(pDirect.artists[0] === "Depeche Mode" && pDirect.soloArtist === "Depeche Mode" && pDirect.style.key === "80s", `direct artist got ${pDirect.artists[0]} / ${pDirect.style.key}`);

  const pUnknown = copilotRecommend("Fred again");
  assert(pUnknown.artists[0] === "Fred again" && pUnknown.soloArtist === "Fred again", `unknown direct artist got ${pUnknown.artists[0]}`);

  const p4 = copilotRecommend("", { moment: "focus" });
  assert((p4.style.key === "calm" || p4.style.key === "zen") && p4.prefsPatch.analysis === "none", "focus calm/zen");

  const p5 = copilotRecommend("House et disco funk 45 min");
  assert(!!p5.blendStyle && p5.durationMin === 45, "blend house x disco");

  const b = blendStyleGuides(findStyleGuide("house"), findStyleGuide("deep"), 60);
  assert(b.artists.length >= 4 && new Set(b.artists.map((x) => x.toLowerCase())).size === b.artists.length, "blend unique");
}
