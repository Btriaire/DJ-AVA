export const FREE_MEMORY_EVENT = "djsynth:free-memory";
export function requestFreeMemory(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(FREE_MEMORY_EVENT));
  }
}

// a cache that can be rebuilt gives its content back when the governor asks (and only then): the caller says how
export function onFreeMemory(release: () => void, signal?: AbortSignal): void {
  if (typeof window !== "undefined") window.addEventListener(FREE_MEMORY_EVENT, release, signal ? { signal } : undefined);
}

// the audio engine tells the gauge how much its stems hold (the governor reads it with every sample)
let audioProbe: (() => number) | null = null;
export function setAudioMemoryProbe(fn: (() => number) | null, only?: () => number): void {
  if (fn === null && only && audioProbe !== only) return; // a newer engine already took over
  audioProbe = fn;
}
export function audioMemoryMB(): number {
  try { return (audioProbe?.() ?? 0) + memoryHolds().reduce((t, [, mb]) => t + mb, 0); } catch { return 0; }
}

// the other big holders of sound (the studio…) say how much they keep, in MB
const holders = new Map<string, () => number>();
export function holdMemory(name: string, mb: () => number): () => void { holders.set(name, mb); return () => { if (holders.get(name) === mb) holders.delete(name); }; }
export const memoryHolds = (): [string, number][] => [...holders].map(([n, f]) => [n, Math.max(0, f())]);
