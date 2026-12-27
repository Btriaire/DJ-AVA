// How often each song of the library is really played: 30 seconds on a deck count as one play.
import { loadLibrary, saveLibrary } from "./library";

interface Side { origin: { id: string } | null; playing: boolean }
const NEED = 30, STEP = 5; // seconds

export function countStep(state: { id: string; sec: number }, deck: Side): boolean {
  const id = deck.origin?.id ?? "";
  if (id !== state.id) { state.id = id; state.sec = 0; }
  if (!id || !deck.playing || state.sec >= NEED) return false;
  state.sec += STEP;
  return state.sec >= NEED;
}

export function startPlayCount(decks: () => Side[]): () => void {
  const states = [0, 1].map(() => ({ id: "", sec: 0 }));
  const timer = window.setInterval(() => {
    decks().forEach((deck, i) => {
      if (!countStep(states[i], deck)) return;
      const lib = loadLibrary();
      if (!lib.tracks.some((t) => t.id === states[i].id)) return;
      saveLibrary({ ...lib, tracks: lib.tracks.map((t) => (t.id === states[i].id ? { ...t, plays: (t.plays ?? 0) + 1, lastPlayed: Date.now() } : t)) });
    });
  }, STEP * 1000);
  return () => window.clearInterval(timer);
}

export function selfTest(): void {
  const s = { id: "", sec: 0 };
  const on = { origin: { id: "a" }, playing: true };
  const hits = Array.from({ length: 20 }, () => countStep(s, on)).filter(Boolean).length;
  if (hits !== 1 || countStep(s, { origin: { id: "b" }, playing: false }) || s.sec !== 0) throw new Error("playCount");
}
