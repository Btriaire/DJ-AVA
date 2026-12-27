// Which pattern of the Beat Lab is closest to the song's own drums (pure): each row group is compared step by step, the kick and the backbeat count most.
import { SEQ_NAMES, SEQ_PRESETS, type SeqPresetName, type SeqRow } from "./beatPresets";
import type { Rows } from "./microRhythm";

// A stem finds only some of the hits and its classes are the least sure part (the same off-beat sound reads as a hat in one bar and a snare in the next), so the score has three parts:
// the kick (0.4), where anything but a kick lands (0.4, whatever it was named), and the classes (0.2: the backbeat snare/clap, the hats).
const CLASS_GROUPS: SeqRow[][] = [["snare", "clap"], ["hat", "open"]];
const NON_KICK: SeqRow[] = ["snare", "clap", "hat", "open", "tom", "perc"];

function stepsOf(rows: Partial<Record<SeqRow, number[] | boolean[]>>, group: SeqRow[]): Set<number> {
  const out = new Set<number>();
  for (const r of group) {
    const row = rows[r];
    if (!row) continue;
    if (row.length === 16 && typeof row[0] === "boolean") (row as boolean[]).forEach((v, i) => { if (v) out.add(i); });
    else for (const i of row as number[]) out.add(i);
  }
  return out;
}

const jaccard = (a: Set<number>, b: Set<number>): number => {
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 1 : [...a].filter((i) => b.has(i)).length / union;
};

// 0..1: the share of steps the two have in common (Jaccard), part by part; two empty parts agree
export function similarity(song: Rows, preset: Record<SeqRow, number[]>): number {
  const kick = jaccard(stepsOf(song, ["kick"]), stepsOf(preset, ["kick"]));
  const where = jaccard(stepsOf(song, NON_KICK), stepsOf(preset, NON_KICK));
  const classes = CLASS_GROUPS.reduce((t, g) => t + jaccard(stepsOf(song, g), stepsOf(preset, g)), 0) / CLASS_GROUPS.length;
  return 0.4 * kick + 0.4 * where + 0.2 * classes;
}

export interface Match { name: SeqPresetName; score: number }
export function rankPresets(song: Rows, top = 6): Match[] {
  return SEQ_NAMES.map((name) => ({ name, score: similarity(song, SEQ_PRESETS[name]) }))
    .sort((a, b) => b.score - a.score || SEQ_NAMES.indexOf(a.name) - SEQ_NAMES.indexOf(b.name))
    .slice(0, top);
}
