// Breaks: two bars of sixteenths each. The patterns are those of dnb-pattern-library (Thomas Adair, MIT).
export type Extra = "ride" | "tom" | "rim";
export const LANES = [["kick", "Kick"], ["snare", "Caisse"], ["hat", "Charley"], ["extra", "Ride et percussions"]] as const;
export type Lane = (typeof LANES)[number][0];
export interface Break { id: string; style: string; name: string; extraVoice: Extra; rows: Record<Lane, string> } // x hit, g ghost
export const LEN = 32;
export const STYLES = [["two", "Two-step"], ["amen", "Amen"], ["roller", "Roller"], ["half", "Mi-temps"], ["hardcore", "Hardcore"], ["ragga", "Ragga jungle"], ["techstep", "Techstep"], ["liquid", "Liquid"], ["jumpup", "Jump-up"], ["neuro", "Neuro"], ["fill", "Fill"]] as const;
const RAW: [string, string, string, string, string, string, string, Extra][] = [
  ["two_step_basic", "two", "Classique", "x.........x.....x.........x.....", "....x.......x.......x.......x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["two_step_ghost_shuffle", "two", "Fantômes", "x.........x.....x.........x.....", "....x..g....x..g....x..g.g..x.g.", "..x...x...x...x...x...x...x...x.", "................................", "ride"],
  ["two_step_double_kick", "two", "Double kick", "x.x.......x.....x.x.......xx....", "....x.......x.......x.......x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["two_step_late_snare", "two", "Caisse en retard", "x.........x.....x.........x.....", "....x.........x.....x.......x...", "..x...x...x...x...x...x...x...x.", "................................", "ride"],
  ["amen_bars_1_2", "amen", "Amen", "x.x.......xx....x.x.......xx....", "....x..g.g..x..g....x..g.g..x..g", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["amen_bars_3_4", "amen", "Amen, suite", "x.x.......x.......xx......x.....", "....x..g.g....x..g..x..g.g....x.", "............................x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.......", "ride"],
  ["amen_two_step_edit", "amen", "Remonté", "x.........x.....x.........x.....", "....x..g.g..x..g.g..x..g.g..x.g.", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["amen_snare_stutter", "amen", "Bégayé", "x.x.......xx....x.x.......x.....", "....x..g.g..x..g....x..g.g..xxxx", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.....", "ride"],
  ["amen_kick_drop", "amen", "Sans kick", "x.x.......xx....................", "....x..g.g..x..g.g..x..g.g..x.gg", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["roller_16th_hats", "roller", "Charleys serrés", "x.........x.....x.........x.....", "....x.g.....x.g.....x.g..g..x.g.", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "................................", "ride"],
  ["roller_kick_skip", "roller", "Kick sauté", "x.........x.....x......x..x.....", "....x.....g.x.......x....g..x.g.", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["halftime_basic", "half", "Nu", "x.........x.....x.....x.........", "........x...............x.......", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["halftime_ghost_bounce", "half", "Rebond", "x.....x...x.....x.x.......x.....", "...g....x....g.......g..x....g.g", "x...x...x...x...x...x...x...x...", "................................", "ride"],
  ["halftime_amen", "half", "Amen étiré", "x...x...............x.x.........", "........x.....g...g.....x.....g.", "................................", "x...x...x...x...x...x...x...x...", "ride"],
  ["switch_halftime_to_full", "half", "Lent puis vite", "x.........x.....x.........x.....", "........x...........x.......x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["switch_full_to_halftime", "half", "Vite puis lent", "x.........x.....x...............", "....x.......x...........x.....gg", "x.x.x.x.x.x.x.x.x...x...x...x...", "................................", "ride"],
  ["hardcore_4x4_amen", "hardcore", "Amen sur 4 temps", "x...x...x...x...x...x...x...x...", "....x..g.g..x..g....x..g.g..x.g.", "..x...x...x...x...x...x...x...x.", "................................", "ride"],
  ["hardcore_4x4_skip_snare", "hardcore", "Caisse sautée", "x...x...x...x...x...x...x...x...", "....x.....g.x.......x..g...x..x.", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["hardcore_4x4_think", "hardcore", "Think sur 4 temps", "x..xx...xx..x...x..xx...xx..x...", "....x.g.....x.g.....x.g.....x.g.", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "................................", "ride"],
  ["hardcore_4x4_apache", "hardcore", "Bongos", "x...x...x...x...x...x...x...x...", "....x.....g.x.......x.....g.x...", "..x...x...x...x...x...x...x...x.", "x..x..x.x..x..x.x..x..x.x..x..x.", "tom"],
  ["ragga_amen_chop", "ragga", "Amen haché", "x.x......x......x.........x..x..", "....x..x.g.gx..g.g..x..g.gx.x.gg", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["ragga_snare_rush", "ragga", "Ruée", "x.........x.....x...............", "....x..g.g..x..g....x...xgxgxgxg", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.........", "ride"],
  ["ragga_bogle_bounce", "ragga", "Bogle", "x..x......x.....x..x......x.....", "....x..g....x.gg....x..g.g..x.g.", "................................", "..x...x...x...x...x...x...x...x.", "rim"],
  ["ragga_half_bar_repeat", "ragga", "Demi-mesure", "x.x.....x.x.....x.x.......x.....", "....x..g....x..g....x..g.g.gx.x.", "................................", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["techstep_dotted_kick", "techstep", "Kick pointé", "x.....x...x.....x.....x...x.....", "....x.......x.......x.......x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["techstep_rolling_kick", "techstep", "Kick roulant", "x..x......xx....x..x......x...x.", "....x.......x.......x.......x...", "..x...x...x...x...x...x...x...x.", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["liquid_shuffle", "liquid", "Shuffle", "x.........x.....x.........x.....", "...gx..g.g..x..g....x..g.g.gx.g.", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "................................", "ride"],
  ["liquid_ride", "liquid", "Ride", "x.........x.....x.........x.....", "....x..g....x.g.....x..g....x.g.", "..x...x...x...x...x...x...x...x.", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "ride"],
  ["liquid_skip_kick", "liquid", "Kick léger", "x.........x.....x.......x.x.....", "....x.g.....x..g....x..g.g..x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "...x...x...x...x...x...x...x...x", "ride"],
  ["jumpup_stop_gap", "jumpup", "Trou", "x.........x.....x...............", "....x.......x.......x...........", "..x...x...x...x...x...x.........", "................................", "ride"],
  ["jumpup_kick_pickup", "jumpup", "Élan", "x.........x....xx.........x....x", "....x.......x.......x.......x...", "..x...x...x...x...x...x...x...x.", "................................", "ride"],
  ["neuro_shifted_kick", "neuro", "Décalé", "x......x........x......x........", "....x.......x.......x.......x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["neuro_kick_stutter", "neuro", "Kick bégayé", "x......x..xx....x......x.x......", "....x.......x.......x.......x...", "..x...x...x...x...x...x...x...x.", "................................", "ride"],
  ["neuro_ghost_build", "neuro", "Montée", "x......x........x......x........", "..g.x.g...g.x.g...ggx.g...ggx.gg", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", "................................", "ride"],
  ["fill_snare_roll_16th", "fill", "Roulement", "x.........x.....x...............", "....x.......x...ggggggggxxxxxxxx", "x.x.x.x.x.x.x.x.................", "................................", "ride"],
  ["fill_snare_accelerate", "fill", "Accélération", "x.........x.....x...............", "....x.......x...x...x...x.x.xxxx", "x.x.x.x.x.x.x.x.................", "................................", "ride"],
  ["fill_threes", "fill", "Par trois", "x.........x.....x...............", "....x.......x...x..x..x..x..x..x", "x.x.x.x.x.x.x.x.................", "................................", "ride"],
  ["fill_stutter_fade", "fill", "Bégaiement", "x.........x.....x.........x.....", "....x.......x.......x...xxxxgggg", "x.x.x.x.x.x.x.x.x.x.x.x.........", "................................", "ride"],
  ["fill_kick_snare_turnaround", "fill", "Kick contre caisse", "x.........x.....x.........x.x.x.", "....x.......x.......x...x....x.x", "x.x.x.x.x.x.x.x.x.x.x.x.x.......", "................................", "ride"],
  ["fill_amen_ending", "fill", "Fin d'Amen", "x.........x.......xx......x.....", "....x..g....x..g.g..x..g.g....x.", "............................x...", "x.x.x.x.x.x.x.x.x.x.x.x.x.x.....", "ride"],
];
export const BREAKS: Break[] = RAW.map(([id, style, name, kick, snare, hat, extra, extraVoice]) => ({ id, style, name, extraVoice, rows: { kick, snare, hat, extra } }));
export const breakOf = (id: string): Break => BREAKS.find((b) => b.id === id) ?? BREAKS[0];
export const ofStyle = (style: string): Break[] => BREAKS.filter((b) => b.style === style);

// Cuts the two bars in slices of an eighth and plays them in another order, as a sampler would: which slice each slice becomes.
// The first slice of each bar stays, and so does the backbeat most of the time, or the break would lose its footing.
export function chop(amount: number, rand: () => number): number[] {
  return Array.from({ length: LEN / 2 }, (_, i) => {
    if (i % 8 === 0 || rand() > amount * (i % 4 === 2 ? 0.35 : 1)) return i;
    return rand() < 0.4 ? i - 1 : Math.floor(rand() * (LEN / 2));
  });
}
export const chopped = (map: number[] | null, step: number): number => (map ? map[step >> 1] * 2 + (step % 2) : step);

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`breakPatterns: ${what}`); };
  must(BREAKS.length === 40 && new Set(BREAKS.map((b) => b.id)).size === 40, "40 breaks");
  must(BREAKS.every((b) => LANES.every(([l]) => b.rows[l].length === LEN) && STYLES.some((s) => s[0] === b.style) && b.rows.kick.includes("x")), "each is two bars, with a style and a kick");
  must(STYLES.every(([s]) => ofStyle(s).length > 0), "no empty style");
  let x = 5; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647;
  must(chop(0, rand).every((v, i) => v === i), "no chop at zero");
  const c = chop(1, rand); must(c[0] === 0 && c[8] === 8 && c.every((v) => v >= 0 && v < 16) && c.some((v, i) => v !== i), "chop keeps the first beat of the bars");
  must(chopped(c, 1) === 1 && chopped(null, 9) === 9, "chopped step");
}
