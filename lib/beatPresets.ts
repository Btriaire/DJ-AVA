// The 16-step drum patterns of the Beat Lab: one table, pure data (no audio), checked by beatPresetsTest.
// Each pattern lists the steps (0..15, sixteenths of one bar) that play on each row.
export type SeqRow = "kick" | "snare" | "clap" | "hat" | "open" | "tom" | "perc";
export const SEQ_ROWS: SeqRow[] = ["kick", "snare", "clap", "hat", "open", "tom", "perc"];
export const SEQ_NAMES = ["four", "house", "break", "trap", "techno", "disco", "funk", "boombap", "garage", "dnb", "reggaeton", "dubstep", "electro", "rock", "bossa", "afrohouse", "amapiano", "drill", "jersey", "jungle", "onedrop", "dilla", "trance", "halftime", "synthpop", "motown", "motorik", "twostep", "tamborzao", "moombahton", "rnb", "rumba", "afrobeat", "crunk", "lofi", "phonk", "footwork", "minimal", "newjack", "halfhouse"] as const;
export type SeqPresetName = (typeof SEQ_NAMES)[number] | "clear";
export const SEQ_PRESETS: Record<SeqPresetName | "clear", Record<SeqRow, number[]>> = {
  four: { kick: [0, 4, 8, 12], snare: [], clap: [], hat: [], open: [], tom: [], perc: [2, 6, 10, 14] },
  house: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: [0, 4, 8, 12], open: [2, 6, 10, 14], tom: [], perc: [3, 7, 11, 15] },
  break: { kick: [0, 7, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [15], tom: [14, 15], perc: [] },
  trap: { kick: [0, 11], snare: [], clap: [8], hat: [0, 2, 4, 5, 6, 8, 10, 12, 13, 14, 15], open: [], tom: [], perc: [6, 14] },
  techno: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], open: [2, 6, 10, 14], tom: [], perc: [7, 15] },
  disco: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [], hat: [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], open: [2, 6, 10, 14], tom: [], perc: [] },
  funk: { kick: [0, 3, 7, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [15], tom: [], perc: [] },
  boombap: { kick: [0, 3, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [14] },
  garage: { kick: [0, 9], snare: [4, 12], clap: [], hat: [2, 6, 10, 14], open: [], tom: [], perc: [3, 11] },
  dnb: { kick: [0, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [] },
  reggaeton: { kick: [0, 4, 8, 12], snare: [3, 6, 11, 14], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [] },
  dubstep: { kick: [0, 7], snare: [8], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [14, 15], perc: [] },
  electro: { kick: [0, 6, 10], snare: [], clap: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [2, 7, 10, 15] },
  rock: { kick: [0, 8, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [14, 15], perc: [] },
  bossa: { kick: [0, 3, 8, 11], snare: [], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [0, 3, 6, 10, 12] },
  afrohouse: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: [2, 6, 10, 14], open: [2, 10], tom: [], perc: [3, 6, 11, 14] },
  amapiano: { kick: [0, 10], snare: [], clap: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], open: [], tom: [], perc: [3, 6, 11, 14] },
  drill: { kick: [0, 7, 11], snare: [8], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 13, 14, 15], open: [], tom: [], perc: [5, 15] },
  jersey: { kick: [0, 3, 6, 8, 11, 14], snare: [], clap: [4, 12], hat: [2, 6, 10, 14], open: [], tom: [], perc: [] },
  jungle: { kick: [0, 2, 10], snare: [4, 7, 9, 12, 15], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [] },
  onedrop: { kick: [8], snare: [], clap: [], hat: [2, 6, 10, 14], open: [], tom: [], perc: [8] },
  dilla: { kick: [0, 5, 10, 13], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [7] },
  trance: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: [3, 7, 11, 15], open: [2, 6, 10, 14], tom: [], perc: [] },
  halftime: { kick: [0, 6, 10], snare: [8], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [14], tom: [], perc: [] },
  synthpop: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [], hat: [2, 6, 10, 14], open: [], tom: [], perc: [] },
  motown: { kick: [0, 7, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [2, 6, 10, 14] },
  motorik: { kick: [0, 8], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [] },
  twostep: { kick: [0, 6, 10], snare: [4, 12], clap: [], hat: [0, 3, 6, 8, 11, 14], open: [], tom: [], perc: [] },
  tamborzao: { kick: [0, 3, 6, 10], snare: [4, 12], clap: [2, 6, 11, 14], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [3, 7, 11, 15] },
  moombahton: { kick: [0, 4, 8, 12], snare: [3, 7, 11, 15], clap: [], hat: [2, 6, 10, 14], open: [], tom: [], perc: [] },
  rnb: { kick: [0, 7, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14, 15], open: [], tom: [], perc: [11] },
  rumba: { kick: [0, 8], snare: [], clap: [], hat: [0, 4, 8, 12], open: [], tom: [4, 14], perc: [0, 3, 7, 10, 12] },
  afrobeat: { kick: [0, 5, 10], snare: [4, 12], clap: [], hat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], open: [], tom: [], perc: [3, 7, 15] },
  crunk: { kick: [0, 8, 10], snare: [], clap: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [6], tom: [], perc: [] },
  lofi: { kick: [0, 7, 10], snare: [4, 12], clap: [], hat: [0, 4, 8, 12], open: [15], tom: [], perc: [11] },
  phonk: { kick: [0, 3, 8, 11], snare: [], clap: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [2, 6, 10, 14] },
  footwork: { kick: [0, 3, 6, 10, 13], snare: [], clap: [4, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [8] },
  minimal: { kick: [0, 4, 8, 12], snare: [], clap: [], hat: [2, 6, 10, 14], open: [], tom: [], perc: [5, 13] },
  newjack: { kick: [0, 3, 6, 10], snare: [4, 12], clap: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14, 15], open: [], tom: [], perc: [] },
  halfhouse: { kick: [0, 3, 10], snare: [8], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [], tom: [], perc: [] },
  clear: { kick: [], snare: [], clap: [], hat: [], open: [], tom: [], perc: [] },
};

// the names the chips show, in the order of SEQ_NAMES
export const SEQ_LABELS: Record<SeqPresetName, string> = {
  four: "4/4", house: "House", techno: "Techno", disco: "Disco", funk: "Funk", break: "Break", boombap: "Boom bap", trap: "Trap", garage: "Garage", dnb: "Drum & bass", reggaeton: "Reggaeton", dubstep: "Dubstep", electro: "Électro", rock: "Rock", bossa: "Bossa", afrohouse: "Afro house", amapiano: "Amapiano", drill: "UK drill", jersey: "Jersey club", jungle: "Jungle", onedrop: "One-drop", dilla: "Dilla", trance: "Trance", halftime: "Demi-tempo",
  synthpop: "Synthpop", motown: "Motown", motorik: "Motorik", twostep: "2-step", tamborzao: "Tamborzão", moombahton: "Moombahton", rnb: "R&B", rumba: "Rumba", afrobeat: "Afrobeat", crunk: "Crunk", lofi: "Lo-fi", phonk: "Phonk", footwork: "Footwork", minimal: "Minimal", newjack: "New jack", halfhouse: "House lent", clear: "Effacer",
};
