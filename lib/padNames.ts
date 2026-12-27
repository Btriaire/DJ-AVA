// The names the DJ gives to the stems and the samples of the Stem Sample Pad, kept per song. A sample is known by its stem and its start time,
// so a name follows the sample when REFRESH moves it to another pad; an empty name puts the automatic one back.
export interface NameStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }
interface SongNames { stems: Record<string, string>; samples: Record<string, string> }

const KEY = "djsynth.padNames.v1";
const MAX_SONGS = 60;
export const MAX_NAME = 24;

export function cleanName(s: string): string {
  return s.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();
}

export function sampleId(stem: string, start: number): string {
  return `${stem}@${Number.isFinite(start) ? start.toFixed(2) : "0.00"}`;
}

export class PadNameBook {
  private all: Record<string, SongNames> = {};

  constructor(private store: NameStorage | null) {
    try {
      const v = JSON.parse(store?.getItem(KEY) ?? "{}");
      if (v && typeof v === "object") this.all = v;
    } catch { /* first launch or a corrupt value: no names yet */ }
  }

  private song(hash: string, create: boolean): SongNames | null {
    if (!hash) return null;
    if (!this.all[hash] && create) this.all[hash] = { stems: {}, samples: {} };
    return this.all[hash] ?? null;
  }

  private save(): void {
    const keys = Object.keys(this.all);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_SONGS))) delete this.all[k]; // the last 60 songs are enough
    try { this.store?.setItem(KEY, JSON.stringify(this.all)); } catch { /* full or blocked: the names last for this visit */ }
  }

  stemName(hash: string, stem: string, fallback: string): string {
    return this.song(hash, false)?.stems[stem] || fallback;
  }

  sampleName(hash: string, stem: string, start: number, fallback: string): string {
    return this.song(hash, false)?.samples[sampleId(stem, start)] || fallback;
  }

  renameStem(hash: string, stem: string, name: string): boolean {
    const s = this.song(hash, true);
    if (!s) return false;
    const n = cleanName(name);
    if (n) s.stems[stem] = n; else delete s.stems[stem];
    this.save();
    return true;
  }

  renameSample(hash: string, stem: string, start: number, name: string): boolean {
    const s = this.song(hash, true);
    if (!s) return false;
    const n = cleanName(name), id = sampleId(stem, start);
    if (n) s.samples[id] = n; else delete s.samples[id];
    this.save();
    return true;
  }
}
