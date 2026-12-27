"use client";
import { useMemo } from "react";
import type { LibTrack } from "@/lib/library";
import { findDuplicates } from "@/lib/duplicates";
import { fmtDur } from "../prep/parts";

// The songs filed twice: which one is kept (best quality, stems ready, analysed) and one button to merge.
export function Duplicates({ tracks, onMerge }: { tracks: LibTrack[]; onMerge: (groups: LibTrack[][]) => void }) {
  const groups = useMemo(() => findDuplicates(tracks), [tracks]);
  if (!groups.length) return <p className="mt-2 text-[11px] text-neutral-300">Aucun titre en double.</p>;
  return (
    <section aria-label="Titres en double" className="mt-2 flex flex-col gap-1.5 rounded-lg bg-black/20 p-2 text-xs">
      <div className="flex items-center gap-2">
        <strong className="flex-1 text-neutral-100">{groups.length} titre(s) en double</strong>
        <button type="button" className="hw-go px-3" onClick={() => onMerge(groups)}>Tout fusionner</button>
      </div>
      <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
        {groups.map((g) => (
          <li key={g[0].id} className="flex items-center gap-2 px-1">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-neutral-100">{g[0].name}</span>
              <span className="block truncate text-[11px] text-neutral-400">{g.map((t, i) => `${i ? "" : "gardé : "}${t.source}${t.quality ? ` ${t.quality}` : ""} ${fmtDur(t.durationSec)}`).join(" · ")}</span>
            </span>
            <button type="button" className="hw-btn px-3" onClick={() => onMerge([g])}>Fusionner</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
