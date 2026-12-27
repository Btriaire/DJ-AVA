export type MemoryLevel = "ok" | "warn" | "critical";
export interface BufferLike { length: number; numberOfChannels: number }
export interface DeckMem { stemsActive: boolean; stemsLoaded: boolean; reloadable: boolean; bytes: number }

export function bufferBytes(b: BufferLike | null | undefined): number {
  if (!b || !Number.isFinite(b.length) || !Number.isFinite(b.numberOfChannels) || b.length <= 0 || b.numberOfChannels <= 0) {
    return 0;
  }
  return b.length * b.numberOfChannels * 4;
}

export function toMB(bytes: number): number {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 0;
  }
  return Math.round(bytes / 1048576 * 10) / 10;
}

export function releasePlan(decks: DeckMem[], level: MemoryLevel): number[] {
  if (level === "ok") {
    return [];
  }
  return decks
    .map((deck, index) => ({ deck, index }))
    .filter(({ deck }) => !deck.stemsActive && deck.stemsLoaded && deck.reloadable && deck.bytes > 0)
    .sort((a, b) => b.deck.bytes - a.deck.bytes || a.index - b.index)
    .map(({ index }) => index);
}

// DJSynth's own level, raised by what macOS says of the whole machine (1 fine, 2 short, 4 critical): on a Mac filled by other
// programs DJSynth gives back what it can even when it is small itself.
export function withPressure(own: MemoryLevel, pressure: number): MemoryLevel {
  return own === "critical" || pressure >= 4 ? "critical" : own === "warn" || pressure >= 2 ? "warn" : "ok";
}
// how long between two releases: often when DJSynth is the one that is too big, rarely when the others are
export const freeEvery = (own: MemoryLevel): number => (own === "ok" ? 120_000 : 20_000);

export function audioMemoryLine(stemsMB: number): string {
  if (!Number.isFinite(stemsMB) || stemsMB <= 0) {
    return "";
  }
  if (stemsMB < 1024) {
    return `audio chargé ${Math.round(stemsMB)} Mo`;
  } else {
    return `audio chargé ${(stemsMB / 1024).toFixed(1).replace('.', ',')} Go`;
  }
}
