// The patch matrix of the Rhythm Links: the sources in rows, every target in a column, one lamp per crossing.
// 16 columns in four families. Some link kinds are one column (duck and stemduck are both POMPAGE) so that none of the 20 kinds is out of reach.
import type { RhythmRoute, RhythmSource, RouteKind } from "./audio/rhythmBus";

export interface MatrixColumn { id: string; label: string; kind: RouteKind; family: number; hue: number; melodic: boolean; rhythmic: boolean; hint: string }
export const FAMILIES = ["Le morceau", "Notes", "Rythme", "Effets"] as const;

const C = (id: string, label: string, kind: RouteKind, family: number, hue: number, melodic: boolean, rhythmic: boolean, hint: string): MatrixColumn => ({ id, label, kind, family, hue, melodic, rhythmic, hint });
export const MATRIX_COLUMNS: MatrixColumn[] = [
  C("pompage", "Pompage", "stemduck", 0, 25, false, true, "Fait pomper un stem du morceau à chaque coup"),
  C("filtre", "Filtre", "stemfilter", 0, 265, false, false, "Ouvre et ferme un filtre sur un stem"),
  C("envoi", "Envoi", "stemsend", 0, 195, false, false, "Envoie un stem dans la réverbération ou l'écho"),
  C("effet", "Effet", "stemfx", 0, 345, false, true, "Déclenche un effet de stem (retour, gel...)"),
  C("synthe", "Synthé", "synth", 1, 205, true, false, "Joue les notes détectées sur le synthé du DJ"),
  C("synthe2", "Synthé 2", "synth2", 1, 225, true, false, "Joue les notes détectées sur la seconde nappe"),
  C("sampler", "Sampler", "sampler", 1, 320, true, true, "Déclenche le sampleur"),
  C("voix", "Voix", "voices", 1, 300, true, true, "Fait chanter les voix du module Voix"),
  C("seq", "Séq.", "seqrec", 2, 100, true, true, "Écrit dans le séquenceur"),
  C("boite", "Boîte", "drum", 2, 75, false, true, "Déclenche une voix de la boîte à rythmes"),
  C("pads", "Pads", "pad", 2, 55, false, true, "Joue un pad"),
  C("clavier", "Clavier", "keypad", 2, 350, false, true, "Joue une touche du clavier DJ"),
  C("rack", "Rack", "rackpreset", 3, 110, false, false, "Change de réglage d'un module du rack"),
  C("plugin", "Plugin", "plugin", 3, 175, true, false, "Joue un instrument externe avec les notes détectées"),
  C("dj", "DJ", "djknob", 3, 240, false, false, "Fait bouger un bouton de la console DJ"),
  C("sfx", "Sfx", "sfx", 3, 155, false, true, "Déclenche un effet sonore"),
];

// kinds that share a column with another kind
const SHARED: Partial<Record<RouteKind, RouteKind>> = { duck: "stemduck", filter: "stemfilter", keyfx: "keypad", rack: "rackpreset" };

export function columnOf(kind: RouteKind): number {
  const k = SHARED[kind] ?? kind;
  return MATRIX_COLUMNS.findIndex((c) => c.kind === k);
}

// the link on this crossing, or undefined (muted ones count: they keep their place)
export function cellRoute(routes: RhythmRoute[], source: RhythmSource, col: number): RhythmRoute | undefined {
  return routes.find((r) => r.source === source && columnOf(r.kind) === col);
}

// roving focus: where an arrow key takes the focus, clamped to the grid
export function moveCell(row: number, col: number, key: string, rows: number, cols: number): [number, number] {
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  if (key === "ArrowUp") return [clamp(row - 1, rows), col];
  if (key === "ArrowDown") return [clamp(row + 1, rows), col];
  if (key === "ArrowLeft") return [row, clamp(col - 1, cols)];
  if (key === "ArrowRight") return [row, clamp(col + 1, cols)];
  if (key === "Home") return [row, 0];
  if (key === "End") return [row, cols - 1];
  return [row, col];
}

// the phrase a screen reader says for a crossing
export function cellLabel(source: string, column: string, r: Pick<RhythmRoute, "amount" | "on"> | undefined): string {
  if (!r) return `${source} vers ${column}, vide`;
  return `${source} vers ${column}, ${r.on === false ? "coupé" : "actif"}, ${Math.round(r.amount * 100)} pour cent`;
}
