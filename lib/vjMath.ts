// The VJ screen, the parts without a picture: when to change it, and which one comes next
// The mood of the pictures, from what is heard. It leaves a mood only when the music is clearly elsewhere: no coming and going at the edge
export type Family = "zen" | "groove" | "peak";
export function familyOf(m: { calm: number; energy: number; bpm: number; quiet: boolean }, was: Family): Family {
  if (m.quiet) return "zen";
  const slow = m.bpm > 0 && m.bpm < 96 ? 0.1 : 0; // a slow song is calm sooner
  if (m.calm + slow > (was === "zen" ? 0.5 : 0.66) && m.energy < 0.6) return "zen";
  if (m.energy > (was === "peak" ? 0.6 : 0.74)) return "peak";
  return "groove";
}
// not twice the same among the last ones, never one that was put aside
export function nextOf(all: string[], past: string[], never: string[], only: string[] | null, rnd = Math.random): string | null {
  const may = (only?.length ? only : all).filter((k) => all.includes(k) && !never.includes(k)), fresh = may.filter((k) => !past.slice(-Math.min(20, Math.floor(may.length / 2))).includes(k));
  const from = fresh.length ? fresh : may;
  return from.length ? from[Math.floor(rnd() * from.length)] : null;
}
export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`vjMath: ${what}`); };
  const m = (calm: number, energy: number, bpm = 124, quiet = false) => ({ calm, energy, bpm, quiet });
  must(familyOf(m(0.8, 0.3), "groove") === "zen" && familyOf(m(0.2, 0.9), "groove") === "peak" && familyOf(m(0.3, 0.5), "zen") === "groove" && familyOf(m(0, 1, 0, true), "peak") === "zen", "moods");
  must(familyOf(m(0.55, 0.4), "zen") === "zen" && familyOf(m(0.55, 0.4), "groove") === "groove" && familyOf(m(0.1, 0.66), "peak") === "peak" && familyOf(m(0.6, 0.4, 80), "groove") === "zen", "a mood is not left at the first doubt");
  const all = ["a", "b", "c", "d"];
  must(nextOf(all, ["d", "a"], ["c"], null, () => 0) === "b" && nextOf(all, ["a"], [], ["a"]) === "a" && nextOf(all, [], all, null) === null && nextOf(all, [], [], ["z"]) === null, "next picture");
}
