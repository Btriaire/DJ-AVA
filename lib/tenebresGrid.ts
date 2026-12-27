// Pure timing-grid mechanics for the Tenebreux module.
// No audio, no DOM, deterministic math only.

export const BAR_BEATS = 4;

const MIN_BEATS = 0.25;
const MAX_BEATS = 16;
const EPS = 1e-9;

// Seconds for `beats` beats at bpm * rate. Returns 0 on invalid bpm/rate.
export function gridPeriod(bpm: number, rate: number, beats: number): number {
  if (!Number.isFinite(bpm) || bpm <= 0) return 0;
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  const safeBeats = Number.isFinite(beats)
    ? Math.min(MAX_BEATS, Math.max(MIN_BEATS, beats))
    : MIN_BEATS;
  return (60 / (bpm * rate)) * safeBeats;
}

// Smallest t >= now with t = origin + k * period for an integer k.
export function nextAligned(now: number, origin: number, period: number): number {
  if (!Number.isFinite(period) || period <= 0) return now;
  if (!Number.isFinite(now) || !Number.isFinite(origin)) return now;
  const k = Math.ceil((now - origin) / period - EPS);
  return origin + k * period;
}

// Heart pulse interval: calm half-note when tension < 0.5, doubled otherwise.
export function heartPeriod(tension: number, beat: number): number {
  if (!Number.isFinite(beat) || beat <= 0) return 0;
  const safeTension = Number.isFinite(tension)
    ? Math.min(1, Math.max(0, tension))
    : 0;
  return safeTension < 0.5 ? beat : beat / 2;
}

// True when the deck tempo and the playback rate can drive the grid.
export function followsTempo(deckBpm: number, rate: number): boolean {
  return (
    Number.isFinite(deckBpm) &&
    deckBpm > 0 &&
    Number.isFinite(rate) &&
    rate > 0
  );
}
