export type PrepMissing = "tempo" | "tonalité" | "stems" | "remix";
export interface GapTrack { id: string; name: string; bpm?: number; camelot?: string }
export interface PrepGap { id: string; name: string; missing: PrepMissing[] }
export function prepGaps(tracks: GapTrack[], stemsDone: ReadonlySet<string>, remixDone: ReadonlySet<string>): PrepGap[] {
  const gaps: PrepGap[] = [];
  for (const t of tracks) {
    const missing: PrepMissing[] = [];
    if (typeof t.bpm !== "number" || !Number.isFinite(t.bpm) || t.bpm <= 0) {
      missing.push("tempo");
    }
    if (t.camelot === undefined || t.camelot === "") {
      missing.push("tonalité");
    }
    if (!stemsDone.has(t.id)) {
      missing.push("stems");
    }
    if (stemsDone.has(t.id) && !remixDone.has(t.id)) {
      missing.push("remix");
    }
    if (missing.length > 0) {
      gaps.push({ id: t.id, name: t.name, missing });
    }
  }
  return gaps;
}
