// The options chosen when a classic mix is launched (the A to B to A automix, or a set): a preset, the DJ's options, and two things that the preparation makes possible:
// leave a song where its voice rests, and come into a song at its first useful bar. Pure; the relay of the media library reads them.
import { DEFAULT_DJ, type DjOptions } from "./mixPlan";
import { restAt, type Rest } from "./stemProfile";

export interface MixLaunch {
  enabled: boolean; // these options rule the mix (off: the set's own options, or the plain defaults, as before)
  preset: string; // the preset the options started from ("" = hand-made)
  dj: Partial<DjOptions>;
  smartOut: boolean; // start the blend on a bar where the voice of the song that leaves rests (needs Prépa Remix)
  smartIn: boolean; // the song that comes in starts at its first useful bar, not at its first second (needs Prépa Remix)
  fixed: string; // one blend for every change ("" = the DJ picks for each pair of songs)
}

export const MIX_PRESETS: { id: string; label: string; hint: string; dj: Partial<DjOptions> }[] = [
  { id: "club", label: "Club fluide", hint: "Enchaînements calés sur la mesure, échange des basses, stems vifs : le mix de club classique", dj: { auto: true, sync: true, phrase: true, bassSwap: true, loudness: true, tails: true, blend: "normal", stems: "punchy", force: 3, style: "club" } },
  { id: "energie", label: "Énergie", hint: "Enchaînements courts avec des effets : ça bouge à chaque changement", dj: { auto: true, sync: true, phrase: true, bassSwap: true, loudness: true, tails: true, blend: "short", stems: "punchy", force: 5, style: "club" } },
  { id: "radio", label: "Radio", hint: "Longs fondus doux, stems souples, volumes égalisés, annonce discrète", dj: { auto: true, sync: true, phrase: true, bassSwap: false, loudness: true, tails: false, blend: "long", stems: "smooth", force: 2, voice: "discret", style: "club" } },
  { id: "doux", label: "Très doux", hint: "Mélanges très longs, presque imperceptibles", dj: { auto: true, sync: true, phrase: true, bassSwap: true, loudness: true, tails: false, blend: "xlong", stems: "smooth", force: 1, style: "club" } },
  { id: "net", label: "Court et net", hint: "Fondus courts, sans effet ni stems : on change de titre proprement", dj: { auto: true, sync: true, phrase: true, bassSwap: false, loudness: true, tails: true, blend: "short", stems: "off", force: 1, style: "club" } },
  { id: "classique", label: "Classique", hint: "Musique classique ou acoustique : longs fondus, jamais calés sur un tempo", dj: { auto: true, sync: false, phrase: false, bassSwap: false, loudness: true, tails: false, blend: "long", stems: "off", force: 1, style: "classical" } },
];

export const DEFAULT_LAUNCH: MixLaunch = { enabled: false, preset: "", dj: {}, smartOut: true, smartIn: true, fixed: "" };

export function applyPreset(l: MixLaunch, id: string): MixLaunch {
  const p = MIX_PRESETS.find((x) => x.id === id);
  return p ? { ...l, enabled: true, preset: id, dj: { ...p.dj }, fixed: "" } : l;
}
// one setting changed by hand: the options are no longer the preset's own
export function setDj(l: MixLaunch, patch: Partial<DjOptions>): MixLaunch {
  return { ...l, enabled: true, preset: "", dj: { ...l.dj, ...patch } };
}

// the DJ options in force: the set's own, then what was chosen at launch on top (when the launch options rule)
export function effectiveDj(base: DjOptions | undefined, l: MixLaunch): DjOptions | undefined {
  if (!l.enabled) return base;
  return { ...DEFAULT_DJ, ...base, ...l.dj };
}

// A reading made without a beat grid may have its bars a few beats off: the point is always a bar line of the grid it was made with.
export interface MixPrep { rests: Rest[]; bpm: number; offset: number; duration: number; strips: Record<string, number[]> }

// Where the song that leaves should start its blend: the latest bar line in [from, to] (song seconds) at which its voice is resting, or about to (0.2 s); null when none.
export function smartOutPoint(p: MixPrep | null | undefined, from: number, to: number): number | null {
  if (!p || !(p.bpm > 0) || p.rests.length === 0 || !(to >= from)) return null;
  const bar = 240 / p.bpm;
  let k = Math.floor((to - p.offset) / bar);
  for (; p.offset + k * bar >= from; k--) {
    const t = p.offset + k * bar;
    const r = restAt(p.rests, t, 0.2);
    if (r.inRest || r.next) return t;
  }
  return null;
}

// Where the song that comes in should start: its first bar where the music is on (the mix over -20 dB of its loud level for two bars in a row), at most `max` seconds in; 0 when it starts at once or nothing is known.
export function entryPoint(p: MixPrep | null | undefined, max = 30): number {
  if (!p || !(p.bpm > 0)) return 0;
  const names = Object.keys(p.strips);
  const n = Math.max(0, ...names.map((k) => p.strips[k].length));
  if (n < 2) return 0;
  const lin = (db: number) => Math.pow(10, db / 20);
  const level = (b: number) => 20 * Math.log10(names.reduce((s, k) => s + lin(p.strips[k][b] ?? -60), 0) / Math.max(1, names.length) + 1e-6);
  const bar = 240 / p.bpm;
  for (let b = 0; b + 1 < n && b * bar <= max; b++) {
    if (level(b) > -20 && level(b + 1) > -20) return b === 0 ? 0 : Math.max(0, p.offset + b * bar);
  }
  return 0;
}

// the choice in one line of French, for the button and the panel
export function describeLaunch(l: MixLaunch): string {
  if (!l.enabled) return "Options du set ou du DJ";
  const p = MIX_PRESETS.find((x) => x.id === l.preset);
  const bits = [p ? p.label : "Réglages à la main"];
  if (l.smartOut) bits.push("sortie sur un repos de la voix");
  if (l.smartIn) bits.push("entrée au premier passage utile");
  return bits.join(" · ");
}
