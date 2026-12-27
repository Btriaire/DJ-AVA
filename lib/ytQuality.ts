import { QualityLevel } from "@/lib/quality";
import { VideoMeta } from "@/lib/videoMeta";

export type ProbeResult = {
  abr?: number;
  quality?: QualityLevel;
  height?: number;
  meta?: VideoMeta;
};

const CACHE_KEY = "djsynth.ytquality.v3";
const activeProbes = new Set<string>();

const getCache = (): Record<string, ProbeResult> => {
  try {
    const data = localStorage.getItem(CACHE_KEY);
    return data ? JSON.parse(data) : {};
  } catch {
    return {};
  }
};

const setCache = (cache: Record<string, ProbeResult>) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {}
};

export function getCachedQuality(id: string): ProbeResult | undefined {
  const cache = getCache();
  return cache[id];
}

export async function probeQualities(
  ids: string[],
  onEach: (id: string, result: ProbeResult | null) => void,
  concurrency = 3
): Promise<void> {
  const cache = getCache();
  ids.forEach((id) => { if (cache[id]) onEach(id, cache[id]); });
  const queue = ids.filter((id) => !cache[id] && !activeProbes.has(id));

  const work = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      activeProbes.add(id);
      let result: ProbeResult | null = null;
      try {
        const res = await fetch(`/api/youtube/quality?id=${encodeURIComponent(id)}`);
        if (!res.ok) throw new Error("HTTP error");
        const data: { abr?: number | null; quality?: QualityLevel | null; height?: number | null; meta?: VideoMeta | null } = await res.json();
        result = {
          abr: data.abr ?? undefined,
          quality: data.quality ?? undefined,
          height: data.height ?? undefined,
          meta: data.meta && Object.keys(data.meta).length > 0 ? data.meta : undefined,
        };
        setCache({ ...getCache(), [id]: result }); // read again: another search may have added its own
      } catch { /* unknown quality */ }
      activeProbes.delete(id);
      onEach(id, result);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, work));
}

export async function selfTest(): Promise<void> {
  const g = globalThis as unknown as { fetch: typeof fetch; localStorage?: Storage }, before = [g.fetch, g.localStorage] as const, store = new Map<string, string>();
  let busy = 0, most = 0;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } as unknown as Storage;
  g.fetch = (async (u: string) => { most = Math.max(most, ++busy); await new Promise((r) => setTimeout(r, 5)); busy--; if (u.endsWith("bad")) throw new Error("offline"); return { ok: true, json: async () => ({ height: 720 }) }; }) as unknown as typeof fetch;
  try {
    setCache({ old: { height: 480 } });
    const got: string[] = [];
    await probeQualities(["a", "old", "bad", "b", "c"], (id, r) => got.push(`${id}:${r?.height ?? "?"}`), 2);
    if (got[0] !== "old:480" || got.sort().join() !== "a:720,b:720,bad:?,c:720,old:480" || most !== 2 || !getCachedQuality("c")) throw new Error(`ytQuality: ${got} / ${most} at once`);
  } finally { g.fetch = before[0]; g.localStorage = before[1]; }
}
