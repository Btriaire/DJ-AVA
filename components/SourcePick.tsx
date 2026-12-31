"use client";
// Where a search looks: YouTube, or the studio catalogue of YouTube Music through spotDL. Both give YouTube ids, so what
// plays or downloads a result does not change. The choice is remembered and shared by every search bar.
import { useSyncExternalStore } from "react";

export type SongSource = "youtube" | "spotdl";
const KEY = "djsynth.songsource.v1";
const listeners = new Set<() => void>();
const read = (): SongSource => (localStorage.getItem(KEY) === "youtube" ? "youtube" : "spotdl");

export function useSongSource(): SongSource {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, read, () => "spotdl");
}

export function SourcePick({ className = "hw-btn px-2" }: { className?: string }) {
  const source = useSongSource();
  const pick = (s: SongSource) => {
    localStorage.setItem(KEY, s);
    if (s === "spotdl") void fetch("/api/spotdl/search?warm=1").catch(() => {}); // it takes a few seconds to start
    listeners.forEach((fn) => fn());
  };
  return (
    <div role="group" aria-label="Où chercher" className="flex shrink-0 gap-1">
      {([["youtube", "YouTube", "Toutes les vidéos"], ["spotdl", "spotDL", "Les versions studio (catalogue YouTube Music, par spotDL)"]] as const).map(([id, label, title]) => (
        <button key={id} type="button" title={title} aria-pressed={source === id} onClick={() => pick(id)} className={className}>
          {label}
        </button>
      ))}
    </div>
  );
}
