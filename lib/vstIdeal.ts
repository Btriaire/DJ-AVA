// The ideal sound of a ready sequence. Each pattern has a role (a bass, a pad, bells...): the sounds of an instrument are marked for that role,
// for the song and the album it goes with, and for their envelope. Pure: the panel, the remix station and the checks use the same marks.
import { ALBUM_BPM, bare, DM_ALBUMS, DM_BEAT_YEAR, DM_STEP_YEAR, DM_STEPS, SONG_BPM, type Role } from "./vstDepeche";
import { patchFor } from "./vstModels";
import { dmOf, PATTERN_PRESETS, presetsFor, VST_PRESETS, type VstKind, type ArpRate, type VstParams, type VstPreset } from "./vstPresets";

export const ROLES: [Role, string][] = [["bass", "Basses"], ["seq", "Séquences"], ["arp", "Arpèges"], ["riff", "Riffs"], ["pad", "Nappes"], ["bell", "Cloches"], ["stab", "Accords"]];
// how well each sort of sound holds a role, out of ten; a sort left out never plays it
const FITS: Record<Role, Record<string, number>> = {
  bass: { Bass: 10, Seq: 5 }, seq: { Seq: 10, Arp: 7, Pluck: 5, Bass: 4 }, arp: { Arp: 10, Pluck: 8, Bell: 7, Seq: 6, Keys: 5 },
  riff: { Lead: 10, Keys: 7, Pluck: 7, Brass: 6, Bell: 4, Seq: 3 }, pad: { Pad: 10, Strings: 9, Choir: 9, Keys: 3, Brass: 3 }, bell: { Bell: 10, Pluck: 8, Keys: 6, Arp: 3 }, stab: { Stab: 10, Brass: 8, Keys: 7, Pluck: 4 },
};
// the patterns written before the roles existed, and the song some of them were written around
const LEGACY: Record<Role, string> = {
  bass: "dm_hansa dm_87 dm_enjoy dm_90b dm_97 dm82_marche dm83_atelier dm84_piston dm84_rail dm84_fouet dm86_cuir dm87_masse dm87_desert dm90_velours dm90_neon dm97_nuit dm97_brume dm97_grave dm97_route dm01_clic dm05_ange dm05_rouille dm05_sang dm05_scie dm09_hoquet dm09_erreur dm09_ressort dm13_delta dm13_boogie dm13_nain dm13_ame dm17_poing dm17_hanche dm17_course dm23_fantome dm23_cosmos",
  seq: "dm_jcge dm_83 dm_86 dm_05 dm81_robot dm81_vapeur dm83_poulie dm83_marteau dm83_monnaie dm84_levier dm87_volant dm87_prologue dm01_club dm05_dur dm09_univers dm09_satellite dm09_onde dm13_nerf dm13_haut dm17_recul dm23_robot dm23_danse dm23_fin dm23_maj",
  arp: "dm_23 dm81_saut dm81_bonbon dm82_pluie dm82_ronde dm82_manege dm86_cloitre dm87_dentelle dm90_veilleuse dm93_piece dm01_berceuse dm01_verre dm01_peau dm05_delicat dm05_verre dm09_paix dm09_lune dm17_aurore dm17_lumiere dm17_glace dm23_horloge dm23_cadeau",
  riff: "dm_93 dm86_essuie dm90_verite dm90_pas dm93_foi dm93_genou dm97_retour dm13_limon dm17_lascif", bell: "dm82_vitre dm84_chevet dm86_coton dm90_bleu dm01_murmure dm05_porcelaine dm13_lac",
  pad: "dm86_brume dm93_orgue dm93_priere dm09_ame dm13_ciel dm17_solitude dm23_survivre dm23_depart", stab: "",
};
const OLD = new Map(Object.entries(LEGACY).flatMap(([r, ids]) => ids.split(" ").filter(Boolean).map((id): [string, Role] => [id, r as Role])));
const SONG: Record<string, string> = {
  dm81_saut: "Just Can't Get Enough", dm82_pluie: "The Sun & the Rainfall", dm82_vitre: "Leave in Silence", dm82_marche: "Monument", dm83_monnaie: "Everything Counts", dm83_marteau: "Pipeline", dm83_atelier: "Work Hard", dm84_chevet: "Somebody", dm84_fouet: "Master and Servant",
  dm86_essuie: "Fly on the Windscreen", dm86_brume: "Stripped", dm86_cuir: "A Question of Time", dm86_coton: "World Full of Nothing", dm_87: "Behind the Wheel", dm87_volant: "Behind the Wheel", dm87_masse: "Never Let Me Down Again", dm87_dentelle: "Little 15",
  dm_enjoy: "Enjoy the Silence", dm90_velours: "World in My Eyes", dm90_verite: "Policy of Truth", dm90_veilleuse: "Waiting for the Night", dm90_bleu: "Blue Dress", dm90_neon: "Halo", dm93_piece: "In Your Room", dm93_foi: "I Feel You", dm93_genou: "Walking in My Shoes", dm93_orgue: "Condemnation", dm93_priere: "One Caress",
  dm97_grave: "It's No Good", dm97_nuit: "Barrel of a Gun", dm97_retour: "Home", dm01_club: "I Feel Loved", dm01_berceuse: "Goodnight Lovers", dm01_murmure: "Breathe", dm05_delicat: "Precious", dm05_porcelaine: "Precious", dm09_erreur: "Wrong", dm09_ame: "Little Soul", dm09_paix: "Peace",
  dm13_ame: "Soothe My Soul", dm13_haut: "Should Be Higher", dm13_ciel: "Heaven", dm17_recul: "Going Backwards", dm17_course: "So Much Love", dm17_lascif: "You Move", dm17_poing: "Where's the Revolution", dm23_fantome: "Ghosts Again", dm23_robot: "Wagging Tongue", dm23_cosmos: "My Cosmos Is Mine", dm23_fin: "In the End", dm23_survivre: "Survive", dm23_maj: "Life 2.0", dm23_cadeau: "Give Yourself to Me",
};
export const roleOf = (id: string): Role => DM_STEPS[id]?.[3] ?? OLD.get(id) ?? "seq";
const songOf = (s: VstPreset) => { const [a, b] = s.name.replace(/^(?:ACW|DM) · /, "").split(" · "); return b ? a : ""; };

const mono = new Map<string, boolean>();
function mark(id: string, s: VstPreset): number { // 0: this sound cannot play it
  const role = roleOf(id), sort = FITS[role][s.category] ?? 0; if (!sort) return 0;
  const p = s.params, steps = PATTERN_PRESETS[id].steps, year = dmOf(s), far = Math.abs(year - DM_STEP_YEAR[id]), one = mono.get(s.id) ?? patchFor(s.vst, p).mono; mono.set(s.id, one);
  let x = 20 + sort + (year ? 1 + (far === 0 ? 4 : far <= 4 ? 1.5 : 0) : 0) + (SONG[id] && bare(s.name).includes(bare(SONG[id])) ? 5 : 0);
  if (role === "pad") x += (p.attack >= 0.12 ? 1.5 : 0) - (p.sustain < 0.4 ? 5 : 0) - (one ? 7 : 0); // it holds whole chords
  else x -= (p.attack > 0.05 ? 7 : 0) + (role !== "riff" && role !== "bell" && p.release > 0.6 ? 2 : 0) + (role === "stab" && one ? 7 : 0); // a slow sound arrives after its note
  if (one && steps.some((c) => c.slide)) x += 1;
  if ((role === "bell" || role === "arp") && p.octave < 0) x -= 2;
  return Math.max(0.1, x);
}
// the sounds of this list for this pattern, the best first
export const idealsFor = (id: string, sounds: readonly VstPreset[]): VstPreset[] => sounds.map((s): [VstPreset, number] => [s, mark(id, s)]).filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]).map(([s]) => s);
// each pattern with its best sound; between two that fit as well, the one less used (2 marks at most: a bass never leaves for the sake of variety)
function deal(sounds: readonly VstPreset[]): Map<string, VstPreset> {
  const used = new Map<string, number>(), out = new Map<string, VstPreset>();
  for (const id of Object.keys(DM_STEP_YEAR).sort((a, b) => DM_STEP_YEAR[a] - DM_STEP_YEAR[b])) {
    let s: VstPreset | null = null, top = 0; for (const x of sounds) { const m = mark(id, x) - Math.min(2, (used.get(x.id) ?? 0) * 0.8); if (m > top && mark(id, x)) { top = m; s = x; } }
    if (s) { used.set(s.id, (used.get(s.id) ?? 0) + 1); out.set(id, s); }
  }
  return out;
}
let best: Map<string, VstPreset> | null = null;
export const bestOfAll = (id: string): VstPreset => (best ??= deal(VST_PRESETS)).get(id)!;

// how the pattern is played: a pad holds one chord a bar, a riff or bells take two bars, a bass goes down an octave when its sound does not
const SPEEDS: ArpRate[] = ["1/4", "1/8", "1/16"];
export const tempoOf = (id: string, song = SONG[id] ?? ""): number => SONG_BPM[song] ?? ALBUM_BPM[DM_STEP_YEAR[id]] ?? 113;
// bpm: the tempo it will be heard at. On a song much faster than its own tempo the steps slow down by half, on a much slower one they double
export function playOf(id: string, s: VstPreset, bpm = tempoOf(id), own = tempoOf(id)): Partial<VstParams> {
  const role = roleOf(id), p = s.params, chords = (role === "pad" || role === "stab") && !patchFor(s.vst, p).mono, slow = !!DM_STEPS[id]?.[3];
  return { arpMode: chords ? "chord" : "off", chordVoicing: "triad", arpRate: SPEEDS[Math.max(0, Math.min(2, (role === "pad" ? 0 : slow && (role === "riff" || role === "bell" || role === "stab") ? 1 : 2) - (bpm / own > 1.42 ? 1 : bpm / own < 0.71 ? -1 : 0)))], octave: role === "bass" ? Math.min(-1, p.octave) : role === "bell" || role === "arp" ? Math.max(0, p.octave) : p.octave };
}

export interface AcwSeq { pattern: string; preset: string; label: string; role: Role; song: string; year: number; sound: string; bpm: number }
const lists = new Map<VstKind, AcwSeq[]>();
export function sequencesOf(vst: VstKind): AcwSeq[] { // every pattern this instrument can play, each with its ideal sound
  const had = lists.get(vst); if (had) return had;
  const out = [...deal(presetsFor(vst))].map(([id, s]): AcwSeq => { const song = SONG[id] ?? (dmOf(s) === DM_STEP_YEAR[id] ? songOf(s) : ""); return { pattern: id, preset: s.id, label: DM_STEPS[id]?.[1] ?? PATTERN_PRESETS[id].label.slice(5), role: roleOf(id), song, bpm: tempoOf(id, song), year: DM_STEP_YEAR[id], sound: s.name.replace(/^(?:ACW|DM) · /, "").split(" · ").at(-1)! }; });
  lists.set(vst, out); return out;
}
// the rhythm of its album for the drum machine: always the same one for the same pattern
export function beatFor(id: string): string { const all = Object.keys(DM_BEAT_YEAR).filter((b) => DM_BEAT_YEAR[b] === DM_STEP_YEAR[id]); let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return all[h % all.length]; }
// the other way round: a sound of an album asks for one of its patterns, always the same one
export function patternFor(s: VstPreset): string | null {
  const year = dmOf(s); if (!year) return null; let h = 7; for (const c of s.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const all = Object.keys(DM_STEP_YEAR).filter((id) => DM_STEP_YEAR[id] === year).map((id): [string, number] => [id, mark(id, s)]).sort((a, b) => b[1] - a[1]), fit = all.filter(([, m]) => m > 0 && m >= all[0][1] - 1);
  return (fit.length ? fit[h % fit.length] : all[h % all.length])?.[0] ?? null;
}

export function selfTest(): string {
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`vstIdeal: ${m}`); };
  const ids = Object.keys(DM_STEP_YEAR); for (const id of ids) ok(!!DM_STEPS[id]?.[3] || OLD.has(id), `${id} has no role`); for (const id of [...OLD.keys(), ...Object.keys(SONG)]) ok(ids.includes(id), `${id} does not exist`);
  const by = (id: string) => VST_PRESETS.find((s) => s.id === id)!; let first = 0, total = 0, albums = 0;
  for (const id of ids) { const s = bestOfAll(id), r = roleOf(id); ok(FITS[r][s.category] >= 7 || (!!SONG[id] && bare(s.name).includes(bare(SONG[id]))), `${id}, ${r}: ${s.name} is a ${s.category}`); ok(r === "pad" ? !patchFor(s.vst, s.params).mono : s.params.attack <= 0.05, `${id}: ${s.name} does not suit ${r}`); if (dmOf(s) === DM_STEP_YEAR[id]) albums++; }
  ok(albums / ids.length > 0.9, `only ${albums} of ${ids.length} stay in their album`);
  for (const vst of new Set(VST_PRESETS.map((s) => s.vst))) {
    const q = sequencesOf(vst); ok(q.length >= 20, `${vst}: ${q.length} sequences`); ok(new Set(q.map((x) => x.preset)).size >= 4, `${vst}: always the same sounds`);
    for (const x of q) { const s = by(x.preset), o = playOf(x.pattern, s); total++; if ((FITS[x.role][s.category] ?? 0) >= 7) first++; ok(s.vst === vst && x.pattern in PATTERN_PRESETS, `${vst}: ${x.pattern}`); if (x.role === "bass") ok(o.octave! < 0, `${x.pattern} on ${s.name}: a bass too high`); if (x.role === "pad") ok(o.arpRate === "1/4", "a chord a bar"); }
  }
  for (const [id, song] of [["dm23_fantome", "Ghosts Again"], ["dm86_brume", "Stripped"], ["dm93_orgue", "Condemnation"]]) ok(bestOfAll(id).name.includes(song), `${id}: ${bestOfAll(id).name}`);
  for (const v of ["ppgwave", "moog", "solina", "violator"] as const) for (const q of sequencesOf(v)) { const all = idealsFor(q.pattern, presetsFor(v)); ok(mark(q.pattern, by(q.preset)) >= mark(q.pattern, all[0]) - 2.01, `${v}, ${q.pattern}: ${by(q.preset).name} is far from ${all[0].name}`); }
  const fast = by(bestOfAll("dm_enjoy").id); ok(tempoOf("dm_enjoy") === 113 && playOf("dm_enjoy", fast, 113).arpRate === "1/16" && playOf("dm_enjoy", fast, 174).arpRate === "1/8" && playOf("dm93_orgue", bestOfAll("dm93_orgue"), 90).arpRate === "1/4", "the speed follows the tempo of the song"); ok(playOf("dm93_orgue", bestOfAll("dm93_orgue"), 60).arpRate === "1/8", "a pad on a very slow song");
  ok(ids.every((id) => tempoOf(id) >= 60 && tempoOf(id) <= 190 && !!beatFor(id)), "a tempo and a rhythm for each"); for (const t of Object.keys(SONG_BPM)) ok(DM_ALBUMS.some((a) => a.songs.includes(t) || a.more?.includes(t)), `tempo of ${t}`);
  for (const s of VST_PRESETS) if (dmOf(s)) ok((patternFor(s) ?? "") in PATTERN_PRESETS, `${s.name}: no pattern`);
  return `ideal sounds: ${ids.length} patterns, ${total} sequences on the ${lists.size} instruments, ${Math.round((100 * first) / total)} % with a sound made for the role`;
}
