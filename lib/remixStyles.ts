// The remix styles: for each one, what every role (intro, verse, build, drop, break, outro) does to the four stems,
// the long form it unfolds into when the song is extended, and the jam whose sounds are added on top.
// Pure data, no audio here.
export type Role = "intro" | "verse" | "build" | "drop" | "break" | "outro";
export type RecipeId = "club" | "house" | "techno" | "trance" | "dnb" | "dub" | "hiphop" | "trap" | "lofi" | "ambient";

export interface Spec { d: number; b: number; o: number; v: number; wash: number; washStem: "vocals" | "other" | null; kit: string | null; choir: boolean }
export interface FormItem { role: Role; bars: number }
export interface Style {
  id: RecipeId;
  label: string;
  hint: string;
  gap: boolean; // one beat of silence before each drop
  barsPer: number; // block size on the song's grid
  jam: string | null; // id of the jam (lib/jamPresets.ts) whose sounds are added; null = none
  addBeat: boolean; // the Beat Lab may add its pattern where the drums are low
  sweepStem: "other" | "drums" | null; // the stem that rises through a filter in the builds
  holdStem: "drums" | null; // the stem muffled in the breaks
  intro: FormItem;
  cycle: FormItem[]; // repeated to extend the song
  outro: FormItem;
  specs: Record<Role, Spec>;
}

const s = (d: number, b: number, o: number, v: number, wash = 0, washStem: Spec["washStem"] = null, kit: string | null = null, choir = false): Spec => ({ d, b, o, v, wash, washStem, kit, choir });

const DANCE: { intro: FormItem; cycle: FormItem[]; outro: FormItem } = {
  intro: { role: "intro", bars: 8 },
  cycle: [{ role: "verse", bars: 16 }, { role: "build", bars: 8 }, { role: "drop", bars: 16 }, { role: "break", bars: 8 }],
  outro: { role: "outro", bars: 8 },
};
const GROOVE: { intro: FormItem; cycle: FormItem[]; outro: FormItem } = {
  intro: { role: "intro", bars: 8 },
  cycle: [{ role: "verse", bars: 16 }, { role: "break", bars: 8 }, { role: "drop", bars: 16 }, { role: "verse", bars: 8 }],
  outro: { role: "outro", bars: 8 },
};
const DRIFT: { intro: FormItem; cycle: FormItem[]; outro: FormItem } = {
  intro: { role: "intro", bars: 16 },
  cycle: [{ role: "verse", bars: 16 }, { role: "break", bars: 16 }, { role: "drop", bars: 16 }],
  outro: { role: "outro", bars: 16 },
};

export const STYLES: Style[] = [
  {
    id: "club", label: "Club", hint: "Batterie d'abord, voix au couplet, montée puis drop", gap: true, barsPer: 8,
    jam: "nightdrive", addBeat: true, sweepStem: "other", holdStem: "drums", ...DANCE,
    specs: {
      intro: s(1, 0.7, 0, 0), verse: s(1, 1, 0.7, 1), build: s(1, 0.4, 1, 0.5, 0.5, "vocals"),
      drop: s(1, 1, 1, 1), break: s(0.35, 0, 0.8, 1, 0.5, "vocals"), outro: s(1, 0.7, 0, 0),
    },
  },
  {
    id: "house", label: "House", hint: "Groove dansant, voix devant, drop généreux avec chœur d'accords", gap: true, barsPer: 8,
    jam: "afrosunset", addBeat: true, sweepStem: "other", holdStem: "drums", ...DANCE,
    specs: {
      intro: s(1, 0.5, 0, 0), verse: s(1, 1, 0.6, 1), build: s(1, 0.3, 1, 0.6, 0.4, "vocals"),
      drop: s(1, 1, 1, 0.8), break: s(0.3, 0.7, 0.9, 1, 0.5, "vocals"), outro: s(1, 0.6, 0, 0),
    },
  },
  {
    id: "techno", label: "Techno", hint: "Batterie et basse en avant, voix en retrait, montées de filtre", gap: true, barsPer: 8,
    jam: "acidwarehouse", addBeat: true, sweepStem: "drums", holdStem: "drums", ...DANCE,
    specs: {
      intro: s(1, 0.3, 0, 0), verse: s(1, 1, 0.4, 0.5), build: s(1, 0.6, 0.8, 0.3, 0.6, "other"),
      drop: s(1, 1, 0.7, 0.3), break: s(0.2, 0.5, 0.6, 0, 0.7, "other"), outro: s(1, 0.5, 0, 0),
    },
  },
  {
    id: "trance", label: "Trance", hint: "Longues montées, nappes et chœur, break aérien", gap: true, barsPer: 8,
    jam: "acidwarehouse", addBeat: true, sweepStem: "other", holdStem: "drums", ...DANCE,
    specs: {
      intro: s(0.6, 0.6, 0.7, 0), verse: s(1, 0.8, 0.8, 0.7), build: s(0.6, 0.4, 1, 0.5, 0.7, "other"),
      drop: s(1, 1, 1, 0.8, 0, null, null, true), break: s(0, 0.3, 1, 0.9, 0.8, "vocals", null, true), outro: s(0.8, 0.5, 0.6, 0),
    },
  },
  {
    id: "dnb", label: "Drum and bass", hint: "Basse et batterie nerveuses, voix lavée aux breaks", gap: true, barsPer: 8,
    jam: "junglerinse", addBeat: true, sweepStem: "other", holdStem: null, ...DANCE,
    specs: {
      intro: s(1, 0.6, 0.3, 0), verse: s(1, 1, 0.5, 0.9), build: s(1, 0.5, 0.9, 0.6, 0.5, "vocals"),
      drop: s(1, 1, 0.9, 0.8), break: s(0.4, 1, 0.4, 0.7, 0.6, "vocals"), outro: s(1, 0.8, 0.2, 0),
    },
  },
  {
    id: "dub", label: "Dub", hint: "Basse et batterie devant, voix en réverbération", gap: false, barsPer: 8,
    jam: "dubcave", addBeat: true, sweepStem: null, holdStem: null, ...GROOVE,
    specs: {
      intro: s(1, 1, 0, 0), verse: s(1, 1, 0.3, 0.5, 0.7, "vocals"), build: s(0.6, 1, 0.5, 0.3, 0.8, "vocals"),
      drop: s(1, 1, 0.8, 0.6, 0.5, "vocals"), break: s(0, 1, 0, 0.7, 0.9, "vocals"), outro: s(1, 1, 0, 0),
    },
  },
  {
    id: "hiphop", label: "Hip-hop", hint: "Batterie remplacée par une TR-808, voix seule aux breaks", gap: false, barsPer: 8,
    jam: "boombapdust", addBeat: false, sweepStem: "other", holdStem: null, ...GROOVE,
    specs: {
      intro: s(1, 1, 0.5, 0, 0, null, "tr808"), verse: s(1, 1, 0.6, 1, 0, null, "tr808"), build: s(1, 0.8, 0.8, 0.7, 0, null, "tr808"),
      drop: s(1, 1, 1, 1, 0, null, "tr808"), break: s(0, 0.6, 0, 1, 0.3, "vocals"), outro: s(1, 1, 0.4, 0, 0, null, "tr808"),
    },
  },
  {
    id: "trap", label: "Trap", hint: "808 lourde, hats nerveux, voix très présente, breaks presque nus", gap: false, barsPer: 8,
    jam: "drillnight", addBeat: false, sweepStem: "other", holdStem: null, ...GROOVE,
    specs: {
      intro: s(1, 1, 0.5, 0, 0, null, "tr808"), verse: s(1, 1, 0.5, 1, 0, null, "tr808"), build: s(1, 0.8, 0.8, 0.7, 0, null, "tr808"),
      drop: s(1, 1, 0.9, 1, 0, null, "tr808"), break: s(0, 0.7, 0, 1, 0.3, "vocals"), outro: s(1, 0.8, 0.3, 0, 0, null, "tr808"),
    },
  },
  {
    id: "lofi", label: "Lo-fi", hint: "Tout en douceur : batterie adoucie, voix et accords lavés", gap: false, barsPer: 8,
    jam: "boombapdust", addBeat: true, sweepStem: null, holdStem: null, ...GROOVE,
    specs: {
      intro: s(0.6, 0.8, 0.8, 0, 0.3, "other"), verse: s(0.7, 0.8, 0.7, 0.9, 0.3, "vocals"), build: s(0.7, 0.7, 0.8, 0.7, 0.3, "vocals"),
      drop: s(0.8, 0.9, 0.9, 0.9, 0.3, "vocals"), break: s(0, 0.5, 0.6, 0.8, 0.6, "vocals"), outro: s(0.5, 0.6, 0.6, 0, 0.4, "other"),
    },
  },
  {
    id: "ambient", label: "Ambient", hint: "Sans batterie : nappes, voix lavée et chœur", gap: false, barsPer: 16,
    jam: "dubcave", addBeat: false, sweepStem: null, holdStem: null, ...DRIFT,
    specs: {
      intro: s(0, 0.4, 1, 0, 0.7, "other"), verse: s(0, 0.5, 1, 0.8, 0.6, "vocals", null, true), build: s(0.3, 0.5, 1, 0.6, 0.8, "vocals"),
      drop: s(0.4, 0.6, 1, 0.9, 0.6, "vocals", null, true), break: s(0, 0, 0.6, 1, 0.9, "vocals", null, true), outro: s(0, 0.3, 0.8, 0, 0.7, "other"),
    },
  },
];

export function styleOf(id: RecipeId): Style {
  return STYLES.find((x) => x.id === id) ?? STYLES[0];
}
