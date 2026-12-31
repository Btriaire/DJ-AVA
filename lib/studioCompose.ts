
import type { Layer, MidiNoteEvent } from "./studioVstRender";
import { presetsFor, type PatternPresetId, type VstKind } from "./vstPresets";

export type RoleId = "drums" | "bass" | "chords" | "pad" | "melody" | "arp" | "voice" | "guitar";

export const ROLES: readonly { id: RoleId; label: string; what: string }[] = [
  { id: "drums", label: "Batterie", what: "Pose le tempo et le groove du morceau." },
  { id: "bass", label: "Basse", what: "Fait tenir le morceau par le bas." },
  { id: "chords", label: "Accords", what: "Donne la couleur harmonique." },
  { id: "pad", label: "Nappe", what: "Épaissit l'atmosphère en arrière-plan." },
  { id: "melody", label: "Mélodie", what: "Porte la ligne principale chantable." },
  { id: "arp", label: "Arpège", what: "Fait tourner une figure rythmique." },
  { id: "voice", label: "Chœur", what: "Ajoute une texture vocale." },
  { id: "guitar", label: "Guitare", what: "Apporte un timbre organique et rythmique." },
];

export interface Pick {
  vst: VstKind;
  cat: RegExp;
  pattern?: PatternPresetId;
  play?: "note" | "chord" | "arp";
}

export interface Style {
  id: string;
  label: string;
  what: string;
  bpm: number;
  key: string;
  progs: number[][];
  drums: string | null;
  parts: Partial<Record<Exclude<RoleId, "drums">, Pick[]>>;
  start: RoleId[];
}

type Play = "note" | "chord" | "arp";
type NoDrumRole = Exclude<RoleId, "drums">;

const q = (vst: VstKind, cat: string, pattern: PatternPresetId, play?: Play): Pick => {
  const pick: Pick = { vst, cat: new RegExp(cat), pattern };
  if (play) pick.play = play;
  return pick;
};

const GAIN: Record<RoleId, number> = {
  drums: 0.9,
  bass: 0.8,
  chords: 0.5,
  pad: 0.42,
  melody: 0.6,
  arp: 0.42,
  voice: 0.45,
  guitar: 0.5,
};

const DEF_PAT: Record<NoDrumRole, PatternPresetId> = {
  bass: "offbeat",
  chords: "pad",
  pad: "pad4",
  melody: "pulse",
  arp: "trance",
  voice: "pad",
  guitar: "pulse",
};


const FALLBACK: Record<NoDrumRole, Pick> = {
  bass: q("moog", "Bass", "offbeat"),
  chords: q("juno", "Pad", "pad"),
  pad: q("juno", "Pad", "pad4"),
  melody: q("moog", "Lead", "pulse"),
  arp: q("sh101", "Arp", "trance"),
  voice: q("humana", "Choir", "pad"),
  guitar: q("gtrfolk", "Arp", "offbeat", "arp"),
};

const roleMix = (role: RoleId): number => {
  let h = 0;
  for (let i = 0; i < role.length; i += 1) h = (h + role.charCodeAt(i)) % 5;
  return h;
};

export const STYLES: readonly Style[] = [
  {
    id: "synthpop-sombre",
    label: "Synthpop sombre",
    what: "Synthés froids, basse obstinée et nappes mélancoliques.",
    bpm: 112,
    key: "A minor",
    progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4]],
    drums: "Électro",
    start: ["drums", "bass", "chords", "pad", "melody"],
    parts: {
      bass: [
        q("moog", "Bass|Sub", "dm_83"),
        q("sh101", "Bass", "dm_86"),
        q("basildon", "Bass|Seq", "dm_90b"),
        q("juno", "Bass", "dm_93"),
      ],
      chords: [
        q("juno", "Pad|Keys", "pad"),
        q("prophet", "Keys|Pad", "pad4"),
        q("gtrelec", "Chord", "pad"),
        q("stage73", "EP|Piano", "pad4"),
      ],
      pad: [
        q("juno", "Pad|Strings", "pad"),
        q("d50", "Pad|Strings", "pad4"),
        q("alchemy", "Pad|Texture", "pad"),
        q("violator", "Pad|Strings", "pad4"),
      ],
      melody: [
        q("moog", "Lead", "dm_97"),
        q("sh101", "Lead", "dm_05"),
        q("prophet", "Lead", "dm_23"),
        q("humana", "Lead", "dm_97"),
      ],
      arp: [
        q("sh101", "Arp", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("basildon", "Seq", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Lead|Pluck", "dm_97", "arp"),
        q("gtrelec", "Chord", "pad", "chord"),
        q("gtrfolk", "Arp", "trance", "arp"),
        q("gtrfolk", "Chord", "pad4", "chord"),
      ],
    },
  },
  {
    id: "house",
    label: "House",
    what: "Quatre temps dansant, basse ronde et accords ouverts.",
    bpm: 124,
    key: "F minor",
    progs: [[0, 3, 5, 4], [0, 5, 2, 6], [0, 6, 5, 4]],
    drums: "House",
    start: ["drums", "bass", "chords", "pad", "melody", "arp"],
    parts: {
      bass: [
        q("juno", "Bass", "offbeat"),
        q("moog", "Bass|Sub", "house"),
        q("sh101", "Bass", "rolling"),
        q("fm8", "Bass", "dm_83"),
      ],
      chords: [
        q("organ", "House|Gospel", "pad"),
        q("stage73", "EP|Funk", "pad4"),
        q("juno", "Keys|Pluck", "pad"),
        q("jd800", "Keys|Pad", "pad4"),
      ],
      pad: [
        q("juno", "Pad|Strings", "pad"),
        q("d50", "Pad", "pad4"),
        q("jp8000", "Pad", "pad"),
        q("solina", "Strings", "pad4"),
      ],
      melody: [
        q("jp8000", "Lead", "pulse"),
        q("serum", "Lead", "pulse"),
        q("organ", "House|Gospel", "pulse"),
        q("stage73", "Piano|EP", "pulse"),
      ],
      arp: [
        q("jupiter8", "Arp", "trance"),
        q("sh101", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("gtrfolk", "Arp", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Pluck|Chord", "offbeat", "chord"),
        q("gtrfolk", "Chord|Arp", "offbeat", "arp"),
        q("gtrelec", "Lead|Pluck", "pulse", "arp"),
      ],
    },
  },
  {
    id: "techno",
    label: "Techno",
    what: "Battement mécanique, basse acide et textures sombres.",
    bpm: 132,
    key: "A minor",
    progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4]],
    drums: "Techno",
    start: ["drums", "bass", "chords", "pad", "arp"],
    parts: {
      bass: [
        q("tb303", "Acid|Bass", "acid"),
        q("moog", "Bass|Acid", "rolling"),
        q("sh101", "Bass", "offbeat"),
        q("basildon", "Bass|Seq", "dm_83"),
      ],
      chords: [
        q("juno", "Pluck|Keys", "pad"),
        q("prophet", "Keys|Brass", "pad4"),
        q("jd800", "Keys|Pad", "pad"),
        q("jp8000", "Chord|Pad", "pad4"),
      ],
      pad: [
        q("alchemy", "Pad|Texture", "pad"),
        q("wavestation", "Pad|Seq", "pad4"),
        q("d50", "Pad|Strings", "pad"),
        q("cs80", "Pad|Brass", "pad4"),
      ],
      melody: [
        q("moog", "Lead", "pulse"),
        q("sh101", "Lead", "pulse"),
        q("serum", "Lead", "pulse"),
        q("basildon", "Lead", "pulse"),
      ],
      arp: [
        q("sh101", "Arp", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("ppgwave", "Seq|Arp", "trance"),
        q("basildon", "Seq", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Pluck", "pulse", "arp"),
        q("gtrelec", "Chord", "pad", "chord"),
        q("gtrfolk", "Arp", "trance", "arp"),
        q("gtrfolk", "Chord", "pad4", "chord"),
      ],
    },
  },
  {
    id: "deep-house",
    label: "Deep house",
    what: "House profonde, accords feutrés et basse chaude.",
    bpm: 122,
    key: "D minor",
    progs: [[0, 3, 5, 4], [0, 5, 2, 6], [0, 6, 5, 4]],
    drums: "House",
    start: ["drums", "bass", "chords", "pad", "melody", "voice"],
    parts: {
      bass: [
        q("juno", "Bass", "offbeat"),
        q("moog", "Bass|Sub", "house"),
        q("fm8", "Bass", "rolling"),
        q("sh101", "Bass", "dm_86"),
      ],
      chords: [
        q("stage73", "EP|Calm", "pad"),
        q("juno", "Keys|Pad", "pad4"),
        q("jd800", "Keys|Pad", "pad"),
        q("d50", "Pad|Bell", "pad4"),
      ],
      pad: [
        q("juno", "Pad|Strings", "pad"),
        q("d50", "Pad", "pad4"),
        q("alchemy", "Pad|Texture", "pad"),
        q("violator", "Pad|Strings", "pad4"),
      ],
      melody: [
        q("stage73", "EP|Calm", "pulse"),
        q("jp8000", "Lead", "pulse"),
        q("humana", "Lead", "pulse"),
        q("prophet", "Lead", "pulse"),
      ],
      arp: [
        q("sh101", "Arp", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("wavestation", "Seq", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Pluck|Chord", "offbeat", "chord"),
        q("gtrfolk", "Arp|Chord", "offbeat", "arp"),
        q("gtrelec", "Lead|Pluck", "pulse", "arp"),
        q("gtrfolk", "Chord", "pad", "chord"),
      ],
    },
  },
  {
    id: "trance",
    label: "Trance",
    what: "Montée arpégée, nappes larges et basse pulsée.",
    bpm: 138,
    key: "E minor",
    progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4]],
    drums: "Techno",
    start: ["drums", "bass", "chords", "pad", "arp", "melody"],
    parts: {
      bass: [
        q("tb303", "Acid|Bass", "rolling"),
        q("sh101", "Bass", "offbeat"),
        q("moog", "Bass|Sub", "pulse"),
        q("basildon", "Bass|Seq", "dm_90b"),
      ],
      chords: [
        q("jp8000", "Chord|Pad", "pad"),
        q("jupiter8", "Strings|Brass", "pad4"),
        q("juno", "Pad|Strings", "pad"),
        q("prophet", "Brass|Pad", "pad4"),
      ],
      pad: [
        q("jp8000", "Pad", "pad"),
        q("d50", "Pad|Strings", "pad4"),
        q("alchemy", "Pad|Texture", "pad"),
        q("violator", "Pad|Strings", "pad4"),
      ],
      melody: [
        q("jp8000", "Lead", "pulse"),
        q("serum", "Lead", "pulse"),
        q("moog", "Lead", "pulse"),
        q("prophet", "Lead", "pulse"),
      ],
      arp: [
        q("jupiter8", "Arp", "trance"),
        q("sh101", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("basildon", "Seq", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Pluck", "pulse", "arp"),
        q("gtrfolk", "Arp", "trance", "arp"),
        q("gtrelec", "Chord", "pad", "chord"),
        q("gtrfolk", "Chord", "pad4", "chord"),
      ],
    },
  },
  {
    id: "hiphop-lent",
    label: "Hip-hop lent",
    what: "Groove lent, basse grasse et accords épurés.",
    bpm: 86,
    key: "G minor",
    progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4]],
    drums: "Hip-hop",
    start: ["drums", "bass", "chords", "pad", "melody"],
    parts: {
      bass: [
        q("moog", "Bass|Sub", "dm_83"),
        q("fm8", "Bass", "dm_86"),
        q("juno", "Bass", "dm_93"),
        q("gtrbass", "Bass", "offbeat"),
      ],
      chords: [
        q("stage73", "EP|Piano", "pad"),
        q("organ", "Gospel|Dub", "pad4"),
        q("juno", "Keys|Pad", "pad"),
        q("prophet", "Keys|Pad", "pad4"),
      ],
      pad: [
        q("juno", "Pad|Strings", "pad"),
        q("d50", "Pad|Strings", "pad4"),
        q("mellotron", "Strings|Choir", "pad"),
        q("alchemy", "Pad|Texture", "pad4"),
      ],
      melody: [
        q("stage73", "Piano|EP", "pulse"),
        q("moog", "Lead", "pulse"),
        q("humana", "Lead", "pulse"),
        q("prophet", "Lead", "pulse"),
      ],
      arp: [
        q("sh101", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("gtrfolk", "Arp", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Pluck|Chord", "offbeat", "chord"),
        q("gtrfolk", "Arp|Chord", "offbeat", "arp"),
        q("gtrelec", "Lead|Pluck", "pulse", "arp"),
        q("gtrfolk", "Chord", "pad", "chord"),
      ],
    },
  },
  {
    id: "ballade-piano",
    label: "Ballade piano",
    what: "Piano central, nappes discrètes et mélodie sensible.",
    bpm: 72,
    key: "C major",
    progs: [[0, 3, 4, 5], [0, 5, 3, 4], [0, 4, 5, 3]],
    drums: "Dub",
    start: ["drums", "bass", "chords", "pad", "melody"],
    parts: {
      bass: [
        q("moog", "Bass|Sub", "offbeat"),
        q("juno", "Bass", "dm_83"),
        q("fm8", "Bass", "dm_86"),
        q("gtrbass", "Bass", "offbeat"),
      ],
      chords: [
        q("stage73", "Piano|EP", "pad"),
        q("stage73", "Calm|Piano", "pad4"),
        q("juno", "Keys|Strings", "pad"),
        q("prophet", "Keys|Pad", "pad4"),
      ],
      pad: [
        q("solina", "Strings", "pad"),
        q("juno", "Strings|Pad", "pad4"),
        q("d50", "Pad|Strings", "pad"),
        q("mellotron", "Strings", "pad4"),
      ],
      melody: [
        q("stage73", "Piano|EP", "pulse"),
        q("prophet", "Lead", "pulse"),
        q("moog", "Lead", "pulse"),
        q("humana", "Lead", "pulse"),
      ],
      arp: [
        q("gtrfolk", "Arp", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("sh101", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrfolk", "Arp|Chord", "offbeat", "arp"),
        q("gtrelec", "Pluck|Chord", "pulse", "chord"),
        q("gtrfolk", "Chord", "pad", "chord"),
        q("gtrelec", "Lead|Pluck", "pulse", "arp"),
      ],
    },
  },
  {
    id: "ambiance-calme",
    label: "Ambiance calme",
    what: "Nappes longues, textures douces et aucune percussion.",
    bpm: 60,
    key: "D major",
    progs: [[0, 3, 4, 5], [0, 5, 3, 4], [0, 4, 5, 3]],
    drums: null,
    start: ["bass", "chords", "pad", "melody", "arp"],
    parts: {
      bass: [
        q("moog", "Sub|Bass", "pad"),
        q("juno", "Bass", "pad4"),
        q("fm8", "Bass", "pad"),
        q("gtrbass", "Bass", "pad4"),
      ],
      chords: [
        q("stage73", "EP|Calm", "pad"),
        q("juno", "Pad|Keys", "pad4"),
        q("d50", "Pad|Bell", "pad"),
        q("prophet", "Pad|Keys", "pad4"),
      ],
      pad: [
        q("alchemy", "Pad|Texture", "pad"),
        q("wavestation", "Pad", "pad4"),
        q("solina", "Strings", "pad"),
        q("violator", "Pad|Strings", "pad4"),
      ],
      melody: [
        q("humana", "Lead", "pad"),
        q("stage73", "Calm|EP", "pulse"),
        q("moog", "Lead", "pad"),
        q("prophet", "Lead", "pulse"),
      ],
      arp: [
        q("jupiter8", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("sh101", "Arp", "trance"),
        q("gtrfolk", "Arp", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrfolk", "Arp|Chord", "pad", "arp"),
        q("gtrelec", "Pluck|Chord", "pad", "chord"),
        q("gtrfolk", "Chord", "pad4", "chord"),
        q("gtrelec", "Lead|Pluck", "pad", "arp"),
      ],
    },
  },
  {
    id: "funk-disco",
    label: "Funk disco",
    what: "Basse slappée, guitare rythmique et cuivres brillants.",
    bpm: 118,
    key: "E minor",
    progs: [[0, 3, 5, 4], [0, 5, 2, 6], [0, 6, 5, 4]],
    drums: "Breakbeat",
    start: ["drums", "bass", "chords", "guitar", "melody", "arp"],
    parts: {
      bass: [
        q("moog", "Bass|Sub", "offbeat"),
        q("sh101", "Bass", "house"),
        q("tb303", "Bass|Acid", "rolling"),
        q("gtrbass", "Bass", "offbeat"),
        q("fm8", "Bass", "dm_97"),
      ],
      chords: [
        q("prophet", "Brass|Keys", "pad"),
        q("obxa", "Brass", "pad4"),
        q("stage73", "Funk|EP", "pad"),
        q("juno", "Brass|Keys", "pad4"),
      ],
      pad: [
        q("juno", "Strings|Pad", "pad"),
        q("prophet", "Pad|Brass", "pad4"),
        q("solina", "Strings", "pad"),
        q("cs80", "Pad|Brass", "pad4"),
      ],
      melody: [
        q("jp8000", "Lead", "pulse"),
        q("serum", "Lead", "pulse"),
        q("moog", "Lead", "pulse"),
        q("stage73", "Funk|EP", "pulse"),
      ],
      arp: [
        q("sh101", "Arp", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
        q("gtrfolk", "Arp", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrelec", "Pluck|Chord", "offbeat", "chord"),
        q("gtrelec", "Lead|Pluck", "pulse", "arp"),
        q("gtrfolk", "Arp|Chord", "offbeat", "arp"),
        q("gtrfolk", "Chord", "pad", "chord"),
      ],
    },
  },
  {
    id: "folk-acoustique",
    label: "Folk acoustique",
    what: "Guitare folk, cordes douces et rythme léger.",
    bpm: 96,
    key: "G major",
    progs: [[0, 3, 4, 5], [0, 5, 3, 4], [0, 4, 5, 3]],
    drums: "Dub",
    start: ["drums", "bass", "chords", "pad", "melody", "guitar"],
    parts: {
      bass: [
        q("gtrbass", "Bass", "offbeat"),
        q("moog", "Bass|Sub", "offbeat"),
        q("juno", "Bass", "dm_83"),
        q("fm8", "Bass", "dm_86"),
      ],
      chords: [
        q("gtrfolk", "Chord|Arp", "pad"),
        q("gtrelec", "Chord|Pluck", "pad4"),
        q("stage73", "EP|Calm", "pad"),
        q("juno", "Keys|Strings", "pad4"),
      ],
      pad: [
        q("solina", "Strings", "pad"),
        q("mellotron", "Strings|Flute", "pad4"),
        q("juno", "Strings|Pad", "pad"),
        q("d50", "Strings|Pad", "pad4"),
      ],
      melody: [
        q("gtrelec", "Lead|Pluck", "pulse"),
        q("humana", "Lead", "pulse"),
        q("stage73", "Piano|EP", "pulse"),
        q("prophet", "Lead", "pulse"),
      ],
      arp: [
        q("gtrfolk", "Arp", "trance"),
        q("jupiter8", "Arp", "trance"),
        q("sh101", "Arp", "trance"),
        q("ppgwave", "Arp|Seq", "trance"),
      ],
      voice: [
        q("humana", "Choir", "pad"),
        q("vp330", "Choir", "pad4"),
        q("mellotron", "Choir", "pad"),
        q("violator", "Choir", "pad4"),
      ],
      guitar: [
        q("gtrfolk", "Chord|Arp", "offbeat", "arp"),
        q("gtrelec", "Pluck|Chord", "offbeat", "chord"),
        q("gtrfolk", "Chord", "pad", "chord"),
        q("gtrelec", "Lead|Pluck", "pulse", "arp"),
      ],
    },
  },
];

export interface Part {
  role: RoleId;
  name: string;
  gain: number;
  drums?: string;
  layer?: Layer;
}

export function partOf(style: Style, role: RoleId, idea: number, prog: number, hasNotes: boolean): Part {
  if (role === "drums") {
    const d = style.drums;
    return {
      role,
      name: (d ? `Batterie · ${d}` : "Batterie").slice(0, 48),
      gain: GAIN.drums,
      ...(d ? { drums: d } : {}),
    };
  }

  const base = style.parts[role];
  const picks: readonly Pick[] = base && base.length > 0 ? base : [FALLBACK[role]];
  const n = Math.max(0, Math.floor(idea));
  const pick = picks[n % picks.length] ?? picks[0] ?? FALLBACK[role];

  const all = presetsFor(pick.vst);
  const matched = all.filter(p => pick.cat.test(p.category));
  const pool = matched.length > 0 ? matched : all.slice(0, 1);
  const idx = (Math.floor(n / picks.length) + roleMix(role) + STYLES.findIndex((x) => x.id === style.id)) % (pool.length > 0 ? pool.length : 1);
  const preset = pool[idx] ?? all[0] ?? { id: pick.vst, name: pick.vst, category: "" };

  const roleLabel = ROLES.find(r => r.id === role)?.label ?? "Part";
  const presetName = preset.name.replace(/^(?:ACW|DM) · /, "");
  const name = `${roleLabel} · ${presetName}`.slice(0, 48);

  const from: Layer["from"] = hasNotes
    ? role === "bass"
      ? "bass"
      : role === "melody"
        ? "other"
        : role === "voice"
          ? "vocals"
          : "chords"
    : role === "bass" || role === "melody"
      ? "pattern"
      : "chords";

  const play: Play =
    role === "chords" || role === "pad"
      ? "chord"
      : role === "voice"
        ? hasNotes
          ? pick.play ?? "note"
          : "chord"
        : role === "arp"
          ? "arp"
          : role === "guitar"
            ? pick.play === "arp"
              ? "arp"
              : "chord"
            : role === "melody"
              ? pick.play ?? "note"
              : pick.play ?? "note";

  const progs = style.progs;
  const progIndex = progs.length > 0 ? ((Math.floor(prog) % progs.length) + progs.length) % progs.length : 0;
  const progChord = progs[progIndex] ?? [0];

  const layer: Layer = {
    vst: pick.vst,
    preset: preset.id,
    from,
    play,
    pattern: pick.pattern ?? DEF_PAT[role],
    octave: role === "arp" ? 1 : 0, // a shift: the notes are already written where the role plays
    ...(hasNotes ? {} : { prog: progChord }),
  };

  return { role, name, gain: GAIN[role], layer };
}

export function band(style: Style, idea: number, prog: number, hasNotes: boolean): Part[] {
  const out: Part[] = [];
  for (const role of style.start) {
    if (role === "drums" && !style.drums) continue;
    out.push(partOf(style, role, idea, prog, hasNotes));
  }
  return out;
}

// ---------- a tune written on the chords of the style
const SC_MAJOR_INTERVALS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];
const SC_MINOR_INTERVALS: readonly number[] = [0, 2, 3, 5, 7, 8, 10];
const SC_NOTE_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

interface ScKeyInfo { root: number; minor: boolean; intervals: readonly number[]; }
type ScRhythm = readonly (readonly [number, number])[];

const SC_LEAD_RHYTHMS: readonly ScRhythm[] = [
  [[0, 1], [1, 1], [2, 1.5], [3.5, 0.5], [4, 1], [5.5, 0.5], [6, 2]],
  [[0, 0.75], [0.75, 1.25], [2, 0.5], [2.5, 1.5], [4, 1], [5, 1], [6, 0.5], [6.5, 1.5]],
  [[0, 1.5], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5], [4, 2], [6, 0.5], [6.5, 1.5]],
  [[0, 1], [1.5, 0.5], [2, 1.5], [3.5, 0.5], [4.5, 0.5], [5, 1], [6, 2]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2.5, 0.5], [3, 1], [4, 1.5], [5.5, 0.5], [6, 2]],
  [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2], [4, 0.5], [4.5, 1.5], [6, 0.5], [6.5, 1.5]],
  [[0, 2], [2, 0.5], [2.5, 0.5], [3, 1], [4, 1.5], [5.5, 0.5], [6, 2]],
  [[0, 0.75], [1.25, 0.75], [2, 1], [3, 0.5], [3.5, 0.5], [4, 1], [5.25, 0.75], [6.25, 1.75]],
  [[0, 1], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1], [4, 2], [6, 0.5], [6.5, 1.5]],
  [[0, 0.5], [0.5, 1.5], [2, 0.5], [2.5, 0.5], [3, 1], [4, 0.5], [4.5, 0.5], [5, 1], [6, 2]]
];

const SC_BASS_RHYTHMS: readonly ScRhythm[] = [
  [[0, 1], [1.5, 0.5], [3, 0.5], [3.5, 0.5]],
  [[0, 1.5], [2, 1], [3.5, 0.5]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1], [3.5, 0.5]],
  [[0, 1], [1, 1], [2, 0.5], [3, 0.5], [3.5, 0.5]],
  [[0, 0.75], [0.75, 0.75], [2, 1], [3.5, 0.5]],
  [[0, 1], [1.5, 1], [2.5, 0.5], [3.5, 0.5]],
  [[0, 2], [2, 1], [3.5, 0.5]],
  [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3.5, 0.5]]
];

function scMod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

function scHashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function scCreateRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scParseKey(key: string): ScKeyInfo {
  const match = /^\s*([A-Ga-g])([#b]?)\s*(major|minor)\b/i.exec(key);
  if (match === null) return { root: 9, minor: true, intervals: SC_MINOR_INTERVALS };
  const letterRaw = match[1] ?? "A";
  const accidental = match[2] ?? "";
  const modeRaw = match[3] ?? "minor";
  const base = SC_NOTE_BASE[letterRaw.toUpperCase()] ?? 0;
  let root = base;
  if (accidental === "#") root += 1;
  else if (accidental === "b") root -= 1;
  root = scMod(root, 12);
  const isMinor = modeRaw.toLowerCase() === "minor";
  return { root, minor: isMinor, intervals: isMinor ? SC_MINOR_INTERVALS : SC_MAJOR_INTERVALS };
}

function scDegreePc(info: ScKeyInfo, degree: number): number {
  const idx = scMod(Math.floor(degree), 7);
  const interval = info.intervals[idx] ?? 0;
  return scMod(info.root + interval, 12);
}

function scInScale(midi: number, info: ScKeyInfo): boolean {
  const pc = scMod(midi, 12);
  for (const interval of info.intervals) {
    if (scMod(info.root + interval, 12) === pc) return true;
  }
  return false;
}

function scNearestScaleMidi(info: ScKeyInfo, target: number, min: number, max: number): number | null {
  let best: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let midi = min; midi <= max; midi++) {
    if (!scInScale(midi, info)) continue;
    const dist = Math.abs(midi - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = midi;
    }
  }
  return best;
}

function scChordToneMidi(info: ScKeyInfo, degree: number, min: number, max: number, rootOrFifthOnly: boolean): number[] {
  const offsets = rootOrFifthOnly ? [0, 4] : [0, 2, 4];
  const pcs: number[] = [];
  for (const offset of offsets) {
    const pc = scDegreePc(info, degree + offset);
    if (!pcs.includes(pc)) pcs.push(pc);
  }
  const result: number[] = [];
  for (let midi = min; midi <= max; midi++) {
    if (pcs.includes(scMod(midi, 12))) result.push(midi);
  }
  return result;
}

function scPickChordTone(info: ScKeyInfo, degree: number, target: number, prev: number | null, min: number, max: number, rootOrFifthOnly: boolean): number {
  const candidates = scChordToneMidi(info, degree, min, max, rootOrFifthOnly);
  let best: number | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (prev !== null && Math.abs(candidate - prev) > 7) continue;
    const score = Math.abs(candidate - target);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  if (best !== null) return best;
  if (candidates.length === 0) {
    const nearest = scNearestScaleMidi(info, target, min, max);
    return nearest ?? Math.min(max, Math.max(min, Math.round(target)));
  }
  let fallback = candidates[0] ?? min;
  let fallbackDist = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const dist = prev === null ? Math.abs(candidate - target) : Math.abs(candidate - prev);
    if (dist < fallbackDist) {
      fallbackDist = dist;
      fallback = candidate;
    }
  }
  return fallback;
}

function scStepFrom(info: ScKeyInfo, prev: number, direction: number, min: number, max: number): number | null {
  let best: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let midi = min; midi <= max; midi++) {
    if (!scInScale(midi, info)) continue;
    const delta = midi - prev;
    if (direction > 0) {
      if (delta > 0 && delta <= 2 && delta < bestDist) {
        bestDist = delta;
        best = midi;
      }
    } else if (delta < 0 && delta >= -2) {
      const dist = -delta;
      if (dist < bestDist) {
        bestDist = dist;
        best = midi;
      }
    }
  }
  return best;
}

function scRootMidiForDegree(info: ScKeyInfo, degree: number, min: number, max: number): number {
  const pc = scDegreePc(info, degree);
  const center = (min + max) / 2;
  let best: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let midi = min; midi <= max; midi++) {
    if (scMod(midi, 12) !== pc) continue;
    const dist = Math.abs(midi - center);
    if (dist < bestDist) {
      bestDist = dist;
      best = midi;
    }
  }
  if (best !== null) return best;
  const nearest = scNearestScaleMidi(info, center, min, max);
  return nearest ?? min;
}

function scBassWeakPitch(info: ScKeyInfo, degree: number, rootMidi: number, wantOctave: boolean, min: number, max: number): number {
  if (wantOctave) {
    const up = rootMidi + 12;
    if (up >= min && up <= max) return up;
    const down = rootMidi - 12;
    if (down >= min && down <= max) return down;
  }
  const fifthPc = scDegreePc(info, degree + 4);
  let best: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let midi = min; midi <= max; midi++) {
    if (scMod(midi, 12) !== fifthPc) continue;
    const dist = Math.abs(midi - rootMidi);
    if (dist > 0 && dist < bestDist) {
      bestDist = dist;
      best = midi;
    }
  }
  return best ?? rootMidi;
}

function scLeadingToneToDegree(info: ScKeyInfo, nextDegree: number, min: number, max: number): number {
  const nextRoot = scRootMidiForDegree(info, nextDegree, min, max);
  let below: number | null = null;
  let belowDist = Number.POSITIVE_INFINITY;
  let above: number | null = null;
  let aboveDist = Number.POSITIVE_INFINITY;
  for (let midi = min; midi <= max; midi++) {
    if (!scInScale(midi, info)) continue;
    const delta = midi - nextRoot;
    if (delta < 0 && delta >= -2) {
      const dist = -delta;
      if (dist < belowDist) {
        belowDist = dist;
        below = midi;
      }
    } else if (delta > 0 && delta <= 2) {
      const dist = delta;
      if (dist < aboveDist) {
        aboveDist = dist;
        above = midi;
      }
    }
  }
  if (below !== null) return below;
  if (above !== null) return above;
  return nextRoot;
}

function scComposeLead(style: Style, idea: number, info: ScKeyInfo, degrees: readonly number[]): MidiNoteEvent[] {
  const rng = scCreateRng(scHashString(`${style.id}|${idea}|lead`));
  const base = scHashString(`${style.id}|lead`);
  const aIdx = scMod(base + idea, SC_LEAD_RHYTHMS.length);
  const bIdx = scMod(aIdx + 3, SC_LEAD_RHYTHMS.length);
  const rhythmA = SC_LEAD_RHYTHMS[aIdx] ?? SC_LEAD_RHYTHMS[0] ?? [];
  const rhythmB = SC_LEAD_RHYTHMS[bIdx] ?? SC_LEAD_RHYTHMS[0] ?? [];
  const notes: MidiNoteEvent[] = [];
  let prev: number | null = null;
  for (let section = 0; section < 4; section++) {
    const sectionStart = section * 8;
    const isB = section === 2;
    const rhythm = isB ? rhythmB : rhythmA;
    for (let i = 0; i < rhythm.length; i++) {
      const ev = rhythm[i];
      if (ev === undefined) continue;
      const localStart = ev[0];
      const localDur = ev[1];
      const startBeat = sectionStart + localStart;
      const bar = Math.floor(startBeat / 4);
      const degree = degrees[bar] ?? 0;
      const beatInBar = scMod(localStart, 4);
      const strong = Math.abs(beatInBar) < 1e-9 || Math.abs(beatInBar - 2) < 1e-9;
      const isLast = section === 3 && i === rhythm.length - 1;
      let pitch: number;
      if (isLast) {
        const target = prev === null ? 76 : prev;
        pitch = scPickChordTone(info, degree, target, prev, 67, 86, true);
      } else if (strong) {
        const bias = section === 2 ? 3 : section === 3 ? -3 : (rng() < 0.5 ? -2 : 2);
        const target = prev === null ? (section === 2 ? 80 : 74) : prev + bias;
        pitch = scPickChordTone(info, degree, target, prev, 67, 86, false);
      } else {
        let direction = rng() < 0.5 ? 1 : -1;
        if (prev !== null) {
          if (prev >= 84) direction = -1;
          if (prev <= 69) direction = 1;
        }
        let candidate: number | null = null;
        if (prev !== null) {
          candidate = scStepFrom(info, prev, direction, 67, 86);
          if (candidate === null) candidate = scStepFrom(info, prev, -direction, 67, 86);
        }
        if (candidate === null) {
          candidate = scNearestScaleMidi(info, prev === null ? 74 : prev, 67, 86);
        }
        pitch = candidate ?? 74;
      }
      let dur = localDur;
      if (isLast) {
        const remaining = 8 - localStart;
        dur = Math.min(remaining, Math.max(localDur, 1.5));
      }
      const velocity = strong ? 0.82 + rng() * 0.1 : 0.64 + rng() * 0.12;
      notes.push({
        startBeat,
        durBeat: dur,
        midi: pitch,
        vel: Math.min(0.95, Math.max(0.6, velocity))
      });
      prev = pitch;
    }
  }
  notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
  return notes;
}

function scComposeBass(style: Style, idea: number, info: ScKeyInfo, degrees: readonly number[]): MidiNoteEvent[] {
  const rng = scCreateRng(scHashString(`${style.id}|${idea}|bass`));
  const base = scHashString(`${style.id}|bass`);
  const notes: MidiNoteEvent[] = [];
  for (let bar = 0; bar < 8; bar++) {
    const degree = degrees[bar] ?? 0;
    const nextDegree = degrees[(bar + 1) % degrees.length] ?? 0;
    const rhythmIdx = scMod(base + idea + bar * 5, SC_BASS_RHYTHMS.length);
    const rhythm = SC_BASS_RHYTHMS[rhythmIdx] ?? SC_BASS_RHYTHMS[0] ?? [];
    const rootMidi = scRootMidiForDegree(info, degree, 31, 50);
    for (let i = 0; i < rhythm.length; i++) {
      const ev = rhythm[i];
      if (ev === undefined) continue;
      const localStart = ev[0];
      const localDur = ev[1];
      const startBeat = bar * 4 + localStart;
      const isLastEighth = i === rhythm.length - 1 && Math.abs(localStart - 3.5) < 1e-9;
      const beatInBar = scMod(localStart, 4);
      const strong = Math.abs(beatInBar) < 1e-9 || Math.abs(beatInBar - 2) < 1e-9;
      let pitch: number;
      if (isLastEighth) {
        pitch = scLeadingToneToDegree(info, nextDegree, 31, 50);
      } else if (strong) {
        pitch = rootMidi;
      } else {
        pitch = scBassWeakPitch(info, degree, rootMidi, rng() < 0.5, 31, 50);
      }
      const velocity = strong ? 0.84 + rng() * 0.08 : 0.66 + rng() * 0.1;
      notes.push({
        startBeat,
        durBeat: Math.min(localDur, 4 - localStart),
        midi: pitch,
        vel: Math.min(0.95, Math.max(0.6, velocity))
      });
    }
  }
  notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
  return notes;
}

export function composeMelody(style: Style, idea: number, prog: number, kind: "lead" | "bass"): MidiNoteEvent[] {
  const info = scParseKey(style.key);
  const progs = style.progs;
  const pIndex = progs.length > 0 ? scMod(Math.floor(prog), progs.length) : 0;
  const progression = progs.length > 0 ? progs[pIndex] ?? [0, 0, 0, 0] : [0, 0, 0, 0];
  const degrees: number[] = [];
  for (let bar = 0; bar < 8; bar++) {
    const raw = progression[bar % progression.length];
    const value = raw === undefined ? 0 : raw;
    degrees.push(scMod(Math.floor(value), 7));
  }
  if (kind === "lead") return scComposeLead(style, idea, info, degrees);
  return scComposeBass(style, idea, info, degrees);
}

function scSameNotes(a: readonly MidiNoteEvent[], b: readonly MidiNoteEvent[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x === undefined || y === undefined) return false;
    if (x.startBeat !== y.startBeat || x.durBeat !== y.durBeat || x.midi !== y.midi || x.vel !== y.vel) return false;
  }
  return true;
}

export function selfTest(): string {
  for (const style of STYLES) {
    if (!Array.isArray(style.progs) || style.progs.length === 0) throw new Error("style progs missing");
    for (const p of style.progs) {
      if (!Array.isArray(p) || p.length !== 4) throw new Error("prog length must be 4");
      for (const d of p) {
        if (!Number.isInteger(d) || d < 0 || d > 6) throw new Error("prog degree out of range");
      }
    }
    for (const { id: role } of ROLES) {
      if (role === "drums") continue;
      const pairs: string[] = [];
      for (let i = 0; i < 3; i++) {
        const part = partOf(style, role, i, 0, false);
        if (part.layer === undefined) throw new Error("part layer missing");
        const vst = part.layer.vst;
        const preset = part.layer.preset;
        if (typeof vst !== "string" || typeof preset !== "string") throw new Error("part layer invalid");
        const presets = presetsFor(vst);
        if (!presets.some((x) => x.id === preset)) throw new Error("preset missing");
        const pair = vst + "\u0000" + preset;
        if (pairs.includes(pair)) throw new Error("part pairs not distinct");
        pairs.push(pair);
      }
    }
    const bandParts = band(style, 0, 0, false);
    if (!Array.isArray(bandParts) || bandParts.length === 0) throw new Error("band empty");
    const info = scParseKey(style.key);
    for (let idea = 0; idea <= 5; idea++) {
      for (const kind of ["lead", "bass"] as const) {
        const notes = composeMelody(style, idea, 0, kind);
        if (!Array.isArray(notes)) throw new Error("notes missing");
        const min = kind === "lead" ? 67 : 31;
        const max = kind === "lead" ? 86 : 50;
        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          if (n === undefined) throw new Error("note missing");
          if (!Number.isFinite(n.startBeat) || !Number.isFinite(n.durBeat) || !Number.isFinite(n.midi) || !Number.isFinite(n.vel)) {
            throw new Error("note has non finite value");
          }
          if (n.durBeat <= 0) throw new Error("note duration invalid");
          if (n.startBeat < 0 || n.startBeat + n.durBeat > 32 + 1e-9) throw new Error("note outside 0..32 beats");
          if (n.midi < min || n.midi > max) throw new Error("note outside range");
          if (!scInScale(n.midi, info)) throw new Error("note outside scale");
          const prev = notes[i - 1];
          if (prev !== undefined) {
            if (n.startBeat < prev.startBeat - 1e-9) throw new Error("notes not sorted");
            if (kind === "lead" && n.startBeat < prev.startBeat + prev.durBeat - 1e-9) throw new Error("lead notes overlap");
          }
        }
      }
    }
    for (const kind of ["lead", "bass"] as const) {
      const first = composeMelody(style, 0, 0, kind);
      const second = composeMelody(style, 1, 0, kind);
      if (scSameNotes(first, second)) throw new Error("ideas 0 and 1 identical");
    }
  }
  return "studioCompose ok";
}
