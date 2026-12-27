import { SEQ_LABELS, SEQ_PRESETS, SEQ_ROWS, type SeqPresetName, type SeqRow } from "./beatPresets";
import { drumKit } from "./drumKits";
import type { BassLine, SynthMode, ArpShape } from "./audio/jamModules";
import type { BassCharacter } from "./audio/jamVoices";
import type { HarmonyMode } from "./audio/jamHarmony";

export type SceneId = "A" | "B" | "C" | "D";
export interface JamScene { rows: SeqRow[]; bass: BassLine; synth: SynthMode; harmony: boolean }
export interface Jam { id: string; label: string; hint: string; bpm: number;
  beat: { preset: SeqPresetName; kit: string; swing: number };
  bass: { character: BassCharacter; line: BassLine; level: number; pump: boolean };
  synth: { mode: SynthMode; shape: ArpShape; voice: string; rate: 0.5 | 0.25 };
  vox: { harmonyMode: HarmonyMode };
  scenes: Record<SceneId, JamScene> }

export function makeScenes(groove: { bass: BassLine; synth: SynthMode; harmony: boolean }, pattern: Record<SeqRow, number[]>): Record<SceneId, JamScene> {
  const used: SeqRow[] = SEQ_ROWS.filter(r => pattern[r].length > 0);
  const aRows = (["kick", "hat"] as SeqRow[]).filter(r => used.includes(r));
  if (!aRows.includes("hat") && used.includes("perc")) aRows.push("perc");
  const dRows = (["hat", "open", "perc", "tom"] as SeqRow[]).filter(r => used.includes(r));
  if (dRows.length === 0) dRows.push("perc");
  return {
    A: { rows: aRows, bass: "off", synth: "pad", harmony: false },
    B: { rows: used, bass: groove.bass, synth: groove.synth, harmony: false },
    C: { rows: used, bass: groove.bass, synth: groove.synth === "off" ? "arp" : groove.synth, harmony: true },
    D: { rows: dRows, bass: "off", synth: "pad", harmony: true }
  };
}

export function patternFor(jam: Jam, scene: SceneId): Record<SeqRow, boolean[]> {
  const preset = SEQ_PRESETS[jam.beat.preset];
  const rows = jam.scenes[scene].rows;
  return SEQ_ROWS.reduce((acc, r) => {
    acc[r] = Array(16).fill(false).map((_, i) => rows.includes(r) && preset[r].includes(i));
    return acc;
  }, {} as Record<SeqRow, boolean[]>);
}

export function validateJam(j: Jam): string[] {
  const errors: string[] = [];
  if (!j.id) errors.push("id must not be empty");
  if (j.bpm < 60 || j.bpm > 180 || !Number.isInteger(j.bpm)) errors.push("bpm must be an integer between 60 and 180");
  if (!drumKit(j.beat.kit)) errors.push("kit must be a valid drum kit");
  if (j.beat.swing < 0 || j.beat.swing > 0.5) errors.push("swing must be between 0 and 0.5");
  if (!SEQ_PRESETS[j.beat.preset] || j.beat.preset === "clear") errors.push("preset must be a valid preset name and not 'clear'");
  if (j.bass.level < 0 || j.bass.level > 1) errors.push("bass level must be between 0 and 1");
  if (j.bass.line === "off" || j.bass.line === "follow") errors.push("bass line must not be 'off' or 'follow'");
  if (j.bass.line === "acid" && j.bass.character !== "acid") errors.push("acid line must have acid character");
  if (j.synth.mode === "off" || j.synth.mode === "replay") errors.push("synth mode must not be 'off' or 'replay'");
  if (!j.synth.voice.startsWith("synth:")) errors.push("synth voice must start with 'synth:'");
  const scenes = Object.keys(j.scenes) as SceneId[];
  if (scenes.length !== 4 || !scenes.every(s => ["A", "B", "C", "D"].includes(s))) errors.push("scenes must include A, B, C, D");
  const presetRows = Object.keys(SEQ_PRESETS[j.beat.preset]) as SeqRow[];
  if (!j.scenes.A.rows.every(r => presetRows.includes(r))) errors.push("scene A rows must be a subset of the preset rows");
  if (!j.scenes.B.rows.every(r => presetRows.includes(r))) errors.push("scene B rows must be a subset of the preset rows");
  if (!j.scenes.C.rows.every(r => presetRows.includes(r))) errors.push("scene C rows must be a subset of the preset rows");
  if (!j.scenes.D.rows.every(r => presetRows.includes(r))) errors.push("scene D rows must be a subset of the preset rows");
  if (j.scenes.B.bass === "off") errors.push("scene B bass must not be 'off'");
  if (j.scenes.A.bass !== "off") errors.push("scene A bass must be 'off'");
  if (j.scenes.D.bass !== "off") errors.push("scene D bass must be 'off'");
  if (j.scenes.C.harmony !== true) errors.push("scene C harmony must be true");
  if (j.scenes.B.harmony !== false) errors.push("scene B harmony must be false");
  return errors;
}

export const JAMS: Jam[] = [
  {
    id: "afrosunset",
    label: "Afro Sunset",
    hint: "arpege montant sur contretemps, percussions en 3-3-2",
    bpm: 122,
    beat: { preset: "afrohouse", kit: "world", swing: 0.1 },
    bass: { character: "funk", line: "offbeat", level: 0.8, pump: false },
    synth: { mode: "arp", shape: "up", voice: "synth:pluck", rate: 0.25 },
    vox: { harmonyMode: "third" },
    scenes: makeScenes({ bass: "offbeat", synth: "arp", harmony: false }, SEQ_PRESETS.afrohouse)
  },
  {
    id: "acidwarehouse",
    label: "Acid Warehouse",
    hint: "ligne de basse acidique avec des accords stabs",
    bpm: 132,
    beat: { preset: "techno", kit: "mfb512", swing: 0 },
    bass: { character: "acid", line: "acid", level: 0.85, pump: true },
    synth: { mode: "stab", shape: "up", voice: "synth:keys", rate: 0.25 },
    vox: { harmonyMode: "fifth" },
    scenes: makeScenes({ bass: "acid", synth: "stab", harmony: false }, SEQ_PRESETS.techno)
  },
  {
    id: "dubcave",
    label: "Dub Cave",
    hint: "basse 808 avec des accords comps",
    bpm: 76,
    beat: { preset: "onedrop", kit: "mr10", swing: 0.15 },
    bass: { character: "808", line: "root", level: 0.9, pump: false },
    synth: { mode: "comp", shape: "up", voice: "synth:organ", rate: 0.5 },
    vox: { harmonyMode: "low" },
    scenes: makeScenes({ bass: "root", synth: "comp", harmony: false }, SEQ_PRESETS.onedrop)
  },
  {
    id: "junglerinse",
    label: "Jungle Rinse",
    hint: "basse reese avec des accords pads",
    bpm: 170,
    beat: { preset: "jungle", kit: "acoustic_dry", swing: 0 },
    bass: { character: "reese", line: "gallop", level: 0.8, pump: false },
    synth: { mode: "pad", shape: "up", voice: "synth:supersaw", rate: 0.5 },
    vox: { harmonyMode: "unison" },
    scenes: makeScenes({ bass: "gallop", synth: "pad", harmony: false }, SEQ_PRESETS.jungle)
  },
  {
    id: "nightdrive",
    label: "Night Drive",
    hint: "basse moog avec des accords arpeges",
    bpm: 110,
    beat: { preset: "disco", kit: "lm2", swing: 0.05 },
    bass: { character: "moog", line: "octaves", level: 0.8, pump: false },
    synth: { mode: "arp", shape: "updown", voice: "synth:keys", rate: 0.25 },
    vox: { harmonyMode: "third" },
    scenes: makeScenes({ bass: "octaves", synth: "arp", harmony: false }, SEQ_PRESETS.disco)
  },
  {
    id: "boombapdust",
    label: "Boom Bap Dust",
    hint: "basse funk avec des accords stabs",
    bpm: 88,
    beat: { preset: "dilla", kit: "rz1", swing: 0.4 },
    bass: { character: "funk", line: "bounce", level: 0.8, pump: false },
    synth: { mode: "stab", shape: "up", voice: "synth:keys", rate: 0.5 },
    vox: { harmonyMode: "chord" },
    scenes: makeScenes({ bass: "bounce", synth: "stab", harmony: false }, SEQ_PRESETS.dilla)
  },
  {
    id: "drillnight",
    label: "Drill Night",
    hint: "basse 808 avec des accords pads",
    bpm: 142,
    beat: { preset: "drill", kit: "m808", swing: 0 },
    bass: { character: "808", line: "root", level: 0.9, pump: false },
    synth: { mode: "pad", shape: "up", voice: "synth:supersaw", rate: 0.5 },
    vox: { harmonyMode: "low" },
    scenes: makeScenes({ bass: "root", synth: "pad", harmony: false }, SEQ_PRESETS.drill)
  }
];

export interface SurpriseFamily { name: string; bpm: [number, number]; presets: SeqPresetName[]; kits: string[]; chars: BassCharacter[]; lines: BassLine[]; synths: SynthMode[]; voices: string[]; harmony: HarmonyMode[]; swing: [number, number] }

export const SURPRISE_FAMILIES: SurpriseFamily[] = [
  {
    name: "house",
    bpm: [120, 134],
    presets: ["four", "house", "techno", "trance", "afrohouse", "garage"],
    kits: ["mfb512", "cr8000", "world", "tr808"],
    chars: ["acid", "berlin", "funk", "donk"],
    lines: ["root", "offbeat", "acid", "octaves"],
    synths: ["arp", "stab", "pad"],
    voices: ["synth:supersaw", "synth:keys", "synth:pluck"],
    harmony: ["third", "fifth", "chord"],
    swing: [0, 0.1]
  },
  {
    name: "hiphop",
    bpm: [82, 96],
    presets: ["boombap", "dilla"],
    kits: ["rz1", "mr10", "tr808", "acoustic"],
    chars: ["funk", "808", "moog"],
    lines: ["root", "bounce", "offbeat"],
    synths: ["stab", "pad", "comp"],
    voices: ["synth:keys", "synth:organ"],
    harmony: ["chord", "third", "low"],
    swing: [0.15, 0.45]
  },
  {
    name: "trapdrill",
    bpm: [130, 145],
    presets: ["trap", "drill"],
    kits: ["m808", "tr808"],
    chars: ["808", "reese"],
    lines: ["root", "gallop"],
    synths: ["pad", "arp"],
    voices: ["synth:supersaw", "synth:pluck"],
    harmony: ["low", "unison"],
    swing: [0, 0.05]
  },
  {
    name: "jungle",
    bpm: [160, 172],
    presets: ["dnb", "jungle"],
    kits: ["acoustic_dry", "acoustic", "lm2"],
    chars: ["reese", "hoover", "donk"],
    lines: ["gallop", "octaves", "bounce"],
    synths: ["pad", "stab"],
    voices: ["synth:supersaw", "synth:brass"],
    harmony: ["unison", "fifth"],
    swing: [0, 0.05]
  },
  {
    name: "halftime",
    bpm: [140, 150],
    presets: ["halftime", "dubstep"],
    kits: ["m808", "mfb512"],
    chars: ["reese", "hoover", "fm"],
    lines: ["root", "gallop"],
    synths: ["pad", "stab"],
    voices: ["synth:supersaw", "synth:brass"],
    harmony: ["low", "fifth"],
    swing: [0, 0]
  },
  {
    name: "latin",
    bpm: [95, 112],
    presets: ["reggaeton", "bossa", "amapiano", "jersey"],
    kits: ["world", "tr808", "cr8000"],
    chars: ["funk", "808", "moog"],
    lines: ["offbeat", "bounce", "root"],
    synths: ["arp", "comp", "stab"],
    voices: ["synth:pluck", "synth:keys"],
    harmony: ["third", "chord"],
    swing: [0, 0.15]
  },
  {
    name: "funkdisco",
    bpm: [100, 125],
    presets: ["funk", "disco", "rock", "electro", "break"],
    kits: ["lm2", "drumtraks", "acoustic", "cr8000"],
    chars: ["funk", "moog", "fm"],
    lines: ["bounce", "octaves", "offbeat"],
    synths: ["arp", "stab", "comp"],
    voices: ["synth:keys", "synth:organ", "synth:brass"],
    harmony: ["third", "chord"],
    swing: [0, 0.1]
  },
  {
    name: "dub",
    bpm: [70, 82],
    presets: ["onedrop"],
    kits: ["mr10", "sk1", "acoustic_dry"],
    chars: ["808", "moog"],
    lines: ["root", "offbeat"],
    synths: ["comp", "pad"],
    voices: ["synth:organ", "synth:keys"],
    harmony: ["low", "third"],
    swing: [0.1, 0.2]
  }
];

const PRESET_LABELS: Record<SeqPresetName, string> = SEQ_LABELS; // one table of labels, in lib/beatPresets.ts

export function surpriseJam(rand: () => number): Jam {
  const family = SURPRISE_FAMILIES[Math.min(SURPRISE_FAMILIES.length - 1, Math.floor(rand() * SURPRISE_FAMILIES.length))];
  const preset = family.presets[Math.min(family.presets.length - 1, Math.floor(rand() * family.presets.length))];
  const kit = family.kits[Math.min(family.kits.length - 1, Math.floor(rand() * family.kits.length))];
  const character = family.chars[Math.min(family.chars.length - 1, Math.floor(rand() * family.chars.length))];
  const line = family.lines[Math.min(family.lines.length - 1, Math.floor(rand() * family.lines.length))];
  const mode = family.synths[Math.min(family.synths.length - 1, Math.floor(rand() * family.synths.length))];
  const voice = family.voices[Math.min(family.voices.length - 1, Math.floor(rand() * family.voices.length))];
  const harmonyMode = family.harmony[Math.min(family.harmony.length - 1, Math.floor(rand() * family.harmony.length))];
  const shape = (["up", "down", "updown", "gate"] as ArpShape[])[Math.min(3, Math.floor(rand() * 4))];
  const rate: 0.5 | 0.25 = rand() < 0.7 ? 0.25 : 0.5;
  const bpm = Math.round(family.bpm[0] + rand() * (family.bpm[1] - family.bpm[0]));
  const swing = Math.round((family.swing[0] + rand() * (family.swing[1] - family.swing[0])) * 100) / 100;
  const level = 0.8;
  const pump = rand() < 0.3;
  const bassLine = line === "acid" ? "acid" : line;
  const bassCharacter = line === "acid" ? "acid" : character;

  return {
    id: "surprise",
    label: `Surprise : ${PRESET_LABELS[preset]}`,
    hint: `Tirage au sort, genre ${family.name}, ${bpm} BPM`,
    bpm,
    beat: { preset, kit, swing },
    bass: { character: bassCharacter, line: bassLine, level, pump },
    synth: { mode, shape, voice, rate },
    vox: { harmonyMode },
    scenes: makeScenes({ bass: bassLine, synth: mode, harmony: false }, SEQ_PRESETS[preset])
  };
}
