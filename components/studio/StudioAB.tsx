"use client";
// After a remix: the song as it was and as it is now, heard one after the other at the same place, then kept, given back or tried again.
import type { StudioAct } from "./StudioInspector";

interface Sound { buf: AudioBuffer; mute: boolean }
export interface AB { made: string; name: string; hear: "new" | "old"; was: { id: string; old: Sound; now: Sound }[]; again?: StudioAct }

export function StudioAB({ ab, playing, busy, onHear, onKeep, onBack, onAgain, onLayer }: { ab: AB; playing: boolean; busy: boolean; onHear: (h: "new" | "old") => void; onKeep: () => void; onBack: () => void; onAgain: (() => void) | null; onLayer: () => void }) {
  return (
    <div className="lg-ab" role="group" aria-label="Comparer le remix et l'original">
      <div><b>{ab.name}</b><small>{playing ? "Passe de l'un à l'autre pendant la lecture." : "Lance la lecture, puis passe de l'un à l'autre."}</small></div>
      <div className="prep-seg" role="group" aria-label="Ce qu'on entend"><button type="button" aria-pressed={ab.hear === "old"} onClick={() => onHear("old")}>Original</button><button type="button" aria-pressed={ab.hear === "new"} onClick={() => onHear("new")}>Remix</button></div>
      <button type="button" className="hw-go lg-key" onClick={() => { if (ab.hear === "old") onHear("new"); onKeep(); }}>Garder le remix</button>
      {onAgain && <button type="button" className="hw-btn lg-key" disabled={busy} title="Le même remix, joué autrement. Celui-ci reste sur sa piste, coupé." onClick={onAgain}>Autre essai</button>}
      <button type="button" className="hw-btn lg-key" onClick={onLayer}>Ajouter un VST</button>
      <button type="button" className="hw-btn lg-key" onClick={onBack}>Revenir à l&apos;original</button>
    </div>
  );
}
