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
  try { return audioProbe?.() ?? 0; } catch { return 0; }
}
