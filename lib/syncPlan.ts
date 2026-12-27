// How a rendered layer stays on the song: when to leave it alone, when to nudge its speed, when to restart it.
// A restart is a splice (a click, heard as crackle when it happens all the time); a small speed nudge is not.
export interface SyncState { startAt: number; offset: number; rate: number } // context time the source started at, where in the layer, how fast
export type SyncAction = { kind: "keep" } | { kind: "rate"; rate: number } | { kind: "restart" };

export const RESTART_DRIFT = 0.15; // seconds: further off than this is a jump (a seek, a loop), not drift
export const DEAD_BAND = 0.006; // seconds: closer than this, the deck's own clock jitter is not worth chasing
export const MAX_NUDGE = 0.03; // the speed change used to catch up (3 % is a quarter tone: not heard on a layer a few ms off)

export function playedAt(s: SyncState, now: number): number {
  return s.offset + (now - s.startAt) * s.rate;
}

export function syncDecision(s: SyncState | null, now: number, want: number, deckRate: number): SyncAction {
  if (!s || !Number.isFinite(want) || !Number.isFinite(deckRate) || deckRate <= 0) return { kind: "restart" };
  const drift = want - playedAt(s, now); // > 0: the layer is behind the song
  if (Math.abs(drift) > RESTART_DRIFT) return { kind: "restart" };
  const nudge = Math.abs(drift) < DEAD_BAND ? 0 : Math.max(-MAX_NUDGE, Math.min(MAX_NUDGE, drift * 0.5));
  const target = deckRate * (1 + nudge);
  return Math.abs(target - s.rate) > 0.0005 ? { kind: "rate", rate: target } : { kind: "keep" };
}

// the state after the speed changes at `now` (the position played so far becomes the new anchor)
export function withRate(s: SyncState, now: number, rate: number): SyncState {
  return { startAt: now, offset: playedAt(s, now), rate };
}
