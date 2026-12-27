// Two songs together: where each one is in its phrase, how far they are from each other, and at what tempo they meet
export interface DuoDeck { bpm: number; effectiveBPM: number; beatGridOffset: number; position(): number }
export const PHRASE = 32; // beats: eight bars, the unit most dance music is written in
const mod = (x: number, n: number) => ((x % n) + n) % n;

export const beatOf = (d: DuoDeck, one = 0): number => (d.bpm > 0 ? ((d.position() - d.beatGridOffset) * d.bpm) / 60 - one : 0);
export const toNext = (beat: number, unit: number): number => unit - mod(beat + 1e-6, unit);
// half or double tempo also fits: 70 and 140 beats a minute go together
export function tempoRatio(lead: number, other: number): number { return [1, 2, 0.5].reduce((best, r) => (Math.abs(Math.log(other / (lead * r))) < Math.abs(Math.log(other / (lead * best))) - 1e-9 ? r : best), 1); }
export const syncPct = (leadEff: number, bpm: number): number => (leadEff > 0 && bpm > 0 ? ((leadEff * tempoRatio(leadEff, bpm)) / bpm - 1) * 100 : 0);
// beats of the lead by which the other song is ahead (+) or late (-), at most half a unit; unit 1: the beat, 4: the bar
export function gapOf(lead: DuoDeck, other: DuoDeck, unit: number): number {
  const r = tempoRatio(lead.effectiveBPM || 120, other.effectiveBPM || 120), g = mod(beatOf(other) / r - beatOf(lead), unit);
  return g > unit / 2 ? g - unit : g;
}

export const ROWS = [
  { id: "drums", name: "Batterie", stems: ["drums"] },
  { id: "bass", name: "Basse", stems: ["bass"] },
  { id: "music", name: "Musique", stems: ["other", "guitar", "piano"] },
  { id: "vocals", name: "Voix", stems: ["vocals"] },
] as const;
export type RowId = (typeof ROWS)[number]["id"];
export type Owners = Record<RowId, { A: boolean; B: boolean }>;
export const allTo = (side: "A" | "B"): Owners => Object.fromEntries(ROWS.map((r) => [r.id, { A: side === "A", B: side === "B" }])) as Owners;
// one piece after the other, the two basses never together
export const STEPS: RowId[] = ["drums", "music", "bass", "vocals"];

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`duoMath: ${what}`); };
  const D = (bpm: number, eff: number, off: number, pos: number): DuoDeck => ({ bpm, effectiveBPM: eff, beatGridOffset: off, position: () => pos });
  must(Math.abs(beatOf(D(120, 120, 0.1, 10.1)) - 20) < 1e-9 && Math.abs(toNext(20, 32) - 12) < 1e-3 && Math.abs(toNext(32, 32) - 32) < 1e-3, "place in the phrase");
  must(Math.abs(syncPct(126, 120) - 5) < 1e-9 && Math.abs(syncPct(140, 70)) < 1e-9 && Math.abs(syncPct(70, 140)) < 1e-9, "tempo, halves and doubles");
  must(Math.abs(gapOf(D(120, 120, 0, 10), D(120, 120, 0, 3.05), 1) - 0.1) < 1e-9, "ahead");
  must(Math.abs(gapOf(D(120, 120, 0, 10), D(120, 120, 0, 2.95), 1) + 0.1) < 1e-9, "late");
  must(Math.abs(gapOf(D(120, 120, 0, 10), D(120, 120, 0, 2.5), 4) - 1) < 1e-9, "one beat off in the bar");
  must(Math.abs(gapOf(D(70, 70, 0, 60 / 7), D(140, 140, 0, 60 / 7), 1)) < 1e-6, "half tempo is in time");
  must(STEPS.length === ROWS.length && ROWS.every((r) => STEPS.includes(r.id)), "every piece changes hands");
}
