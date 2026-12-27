import type { LibTrack } from "./library";

export type PrepNext = "empty" | "bpm" | "stems" | "remix" | "done";

export interface PrepBoard {
  total: number;
  bpm: number;
  key: number;
  stems: number;
  remix: number;
  percent: number;
  next: PrepNext;
}

function clampCount(v: number, total: number): number {
  if (!Number.isFinite(v)) return 0;
  const rounded = Math.round(v);
  return Math.max(0, Math.min(rounded, total));
}

export function prepBoard(tracks: Pick<LibTrack, "bpm" | "camelot">[], stemsReady: number, remixReady: number): PrepBoard {
  const total = tracks.length;
  const bpm = tracks.filter(track => typeof track.bpm === "number" && Number.isFinite(track.bpm) && track.bpm > 0).length;
  const key = tracks.filter(track => typeof track.camelot === "string" && track.camelot.length > 0).length;
  const stems = clampCount(stemsReady, total);
  const remix = clampCount(remixReady, total);
  const percent = total === 0 ? 0 : Math.round(100 * (bpm + key + stems + remix) / (4 * total));

  let next: PrepNext;
  if (total === 0) {
    next = "empty";
  } else if (bpm < total) {
    next = "bpm";
  } else if (stems < total) {
    next = "stems";
  } else if (remix < total) {
    next = "remix";
  } else {
    next = "done";
  }

  return { total, bpm, key, stems, remix, percent, next };
}
