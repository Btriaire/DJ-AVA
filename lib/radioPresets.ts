import type { RadioPrefs } from "./radio";

export type RadioMode = RadioPrefs["mode"];

export interface RadioExpressPreset {
  id: string;
  label: string;
  subtitle: string;
  hue: number;
  mode: RadioMode;
  names: string[];
  durationMin: number;
  patch: Partial<RadioPrefs>;
}

export const RADIO_EXPRESS_PRESETS: readonly RadioExpressPreset[] = [
  { id: "house_club", label: "House Club", subtitle: "Groove dansant · 1 h", hue: 68, mode: "style", names: ["Daft Punk", "Disclosure", "Peggy Gou", "Purple Disco Machine"], durationMin: 60, patch: { mode: "style", arc: "rise", durationMin: 60, analysis: "full" } },
  { id: "techno_peak", label: "Techno Peak", subtitle: "Énergie club · 1 h", hue: 290, mode: "style", names: ["Charlotte de Witte", "Amelie Lens", "Adam Beyer", "Stephan Bodzin"], durationMin: 60, patch: { mode: "style", arc: "peak", durationMin: 60, analysis: "full" } },
  { id: "synth_80s", label: "80s & Synthwave", subtitle: "Classiques & néon · 1 h", hue: 335, mode: "artists", names: ["Depeche Mode", "New Order", "Kavinsky", "The Midnight"], durationMin: 60, patch: { mode: "artists", arc: "flow", durationMin: 60, analysis: "full" } },
  { id: "deep_zen", label: "Deep & Zen", subtitle: "Longs fondus doux · 1 h", hue: 195, mode: "zen", names: ["Ambient", "Deep Chill", "Meditation"], durationMin: 60, patch: { mode: "zen", arc: "flow", durationMin: 60, analysis: "none" } },
  { id: "hiphop_groove", label: "Hip-Hop & Funk", subtitle: "Groove & rythmes · 45 min", hue: 32, mode: "artists", names: ["Anderson .Paak", "Kaytranada", "J Dilla", "Nujabes"], durationMin: 45, patch: { mode: "artists", arc: "wave", durationMin: 45, analysis: "full" } },
  { id: "piano_calm", label: "Piano Calm", subtitle: "Détente acoustique · 45 min", hue: 155, mode: "calm", names: ["Ludovico Einaudi", "Nils Frahm", "Yann Tiersen"], durationMin: 45, patch: { mode: "calm", arc: "flow", durationMin: 45, analysis: "none" } },
];

export function pickTopLibraryArtists(artists: { name: string; count: number }[], max = 6): string[] {
  const seen = new Map<string, { name: string; count: number }>();
  for (const a of artists) {
    const key = a.name.trim().toLowerCase();
    if (!key) continue;
    const prev = seen.get(key);
    if (!prev || a.count > prev.count) seen.set(key, { name: a.name.trim(), count: a.count });
  }
  return [...seen.values()].sort((a, b) => b.count - a.count).slice(0, max).map(a => a.name);
}

export function selfTest(): void {
  const ids = new Set<string>();
  for (const p of RADIO_EXPRESS_PRESETS) {
    if (ids.has(p.id)) throw new Error("Duplicate id: " + p.id);
    ids.add(p.id);
    if (p.names.length === 0) throw new Error("Empty names: " + p.id);
    if (p.durationMin < 30) throw new Error("Invalid duration: " + p.id);
  }
  const test = pickTopLibraryArtists([{ name: "A", count: 1 }, { name: "a", count: 5 }, { name: "B", count: 3 }, { name: "", count: 9 }, { name: "C", count: 2 }], 2);
  if (test.length !== 2 || test[0] !== "a" || test[1] !== "B") throw new Error("pickTopLibraryArtists failed");
}
