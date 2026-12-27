import type { DJEngine } from "./engine";

interface Saveable { snapshot(): Record<string, unknown>; restore(o: Record<string, unknown> | undefined): void }

const SAVE_EVERY_MS = 2000;

// One module per engine, created on first use. With a storage key the module also gets its settings back from
// localStorage and saves them when they change (every two seconds); the timer stops when the engine is disposed,
// which the hand-written copies of this code never did.
export function perEngine<T extends object>(make: (engine: DJEngine) => T, storageKey?: string, afterRestore?: (m: T) => void): (engine: DJEngine) => T {
  const cache = new WeakMap<DJEngine, T>();
  return (engine) => {
    const hit = cache.get(engine);
    if (hit) return hit;
    const m = make(engine);
    cache.set(engine, m);
    if (storageKey) persist(m as unknown as Saveable, storageKey, engine.lifeSignal, afterRestore as ((m: Saveable) => void) | undefined);
    return m;
  };
}

// afterRestore: what the module must re-apply to its audio once the saved values are back (a level, an echo)
export function persist(m: Saveable, key: string, signal?: AbortSignal, afterRestore?: (m: Saveable) => void): void {
  const store = (): Storage | null => {
    try { return globalThis.localStorage ?? null; } catch { return null; }
  };
  try {
    const saved = store()?.getItem(key);
    if (saved) {
      m.restore(JSON.parse(saved));
      afterRestore?.(m);
    }
  } catch { /* first launch, storage blocked or a corrupt value: the defaults stay */ }
  let last = "";
  try { last = JSON.stringify(m.snapshot()); } catch { /* nothing to compare with yet */ }
  const id = setInterval(() => {
    try {
      const now = JSON.stringify(m.snapshot());
      if (now === last) return;
      last = now;
      store()?.setItem(key, now);
    } catch { /* storage blocked: the settings last the session */ }
  }, SAVE_EVERY_MS);
  signal?.addEventListener("abort", () => clearInterval(id), { once: true });
}

// A module's background timer, ended when the engine is disposed (a bare setInterval in a constructor runs forever).
export function tickEvery(engine: Pick<DJEngine, "lifeSignal">, ms: number, fn: () => void): void {
  const id = setInterval(fn, ms);
  engine.lifeSignal.addEventListener("abort", () => clearInterval(id), { once: true });
}
