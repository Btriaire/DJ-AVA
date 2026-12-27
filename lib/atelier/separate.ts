import type { Stem, StemModel } from './types';
import { encodeWav } from "@/lib/audio/engine";
import { sha1Hex16 } from "@/lib/audio/stemHash";

// onPhase reports the current step so the UI can say where the job is:
// Préparation → Envoi au serveur → Séparation sur le serveur → Téléchargement des pistes.
export async function separateStems(
  ctx: BaseAudioContext,
  buf: AudioBuffer,
  model: StemModel,
  signal: AbortSignal,
  onProgress: (pct: number | null) => void,
  onPhase?: (label: string) => void
): Promise<{ hash: string; stems: Stem[] }> {
  onPhase?.("Préparation");
  const bytes = await encodeWav(buf, 24).arrayBuffer();
  const local = await sha1Hex16(bytes);
  let over = false; // an answer that comes back after the end must not bring the progress back
  const timer = setInterval(async () => {
    try {
      const res = await fetch(`/api/stems/progress?hash=${local}&model=${model}&wav=1`);
      if (res.ok) {
        const data = await res.json() as { progress: number | null };
        if (!over) onProgress(data.progress ?? null);
      }
    } catch {}
  }, 1000);

  try {
    onPhase?.("Envoi au serveur");
    const res = await fetch(`/api/stems/separate?model=${model}&wav=1`, {
      method: "POST",
      body: bytes,
      signal
    });

    if (!res.ok) {
      const detail = await res.json().then((j: { error?: string }) => j.error).catch(() => undefined);
      throw new Error(detail || `Séparation impossible (${res.status})`);
    }

    onPhase?.("Téléchargement des pistes");
    const data = await res.json() as { hash?: string; stems: string[] };
    const hash = data.hash || local;
    return { hash, stems: await loadStemsByHash(ctx, hash, model, data.stems, signal) };
  } finally {
    over = true;
    clearInterval(timer);
  }
}

// Downloads and decodes stems already separated on the server (cache key = hash),
// e.g. to bring back stems that were released from memory.
export async function loadStemsByHash(ctx: BaseAudioContext, hash: string, model: StemModel, names: string[], signal?: AbortSignal, qs = "&wav=1"): Promise<Stem[]> {
  const stems: Stem[] = [];
  for (const name of names) {
    const r = await fetch(`/api/stems/${hash}/${name}?model=${model}${qs}`, { signal });
    if (!r.ok) {
      throw new Error(`Stem introuvable : ${name}`);
    }
    const buf = await ctx.decodeAudioData(await r.arrayBuffer());
    stems.push({ name, buf });
  }
  return stems;
}
