"use client";
import type { SetArc } from "@/lib/setBuilder";
import { ARC_HINT } from "@/lib/setWizard";
import { PER_ARTIST_CHOICES } from "@/lib/radio";
import { ArcPick } from "../prep/Blocks";

export interface ProgramPanelProps {
  arc: SetArc;
  perArtist: 3 | 5 | 8 | 12 | 20;
  soloSets: boolean;
  busy: boolean;
  onArc: (arc: SetArc) => void;
  onPerArtist: (n: 3 | 5 | 8 | 12 | 20) => void;
  onSolo: (on: boolean) => void;
}

export function ProgramPanel({
  arc,
  perArtist,
  soloSets,
  busy,
  onArc,
  onPerArtist,
  onSolo,
}: ProgramPanelProps) {

  return (
    <section className="hw-panel flex min-w-0 flex-col gap-4 p-4">
      <div>
        <h2 className="hw-cap">Programme</h2>
        <p className="text-[12px] text-neutral-200">Comment doit évoluer l&apos;énergie, et combien de titres prendre.</p>
      </div>

      <ArcPick value={arc} onPick={onArc} disabled={busy} />

      <p className="text-[12px] text-neutral-300">{ARC_HINT[arc]}</p>

      <div className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-1">
          <label className="hw-cap">
            Titres par artiste
          </label>
          <div className="prep-seg mt-1 flex max-w-full flex-wrap">
            {PER_ARTIST_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                className="flex-1"
                aria-pressed={perArtist === n}
                onClick={() => onPerArtist(n)}
                disabled={busy}
                title={`${n} titres par artiste (multiplié par la priorité : 1, 2 ou 3)`}
              >
                {n === 3 ? "Court · 3" : n === 5 ? "Normal · 5" : n === 8 ? "Large · 8" : n === 12 ? "Grand · 12" : "Énorme · 20"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button type="button" role="switch" aria-checked={soloSets} onClick={() => onSolo(!soloSets)} disabled={busy} className="hw-btn hw-switch self-start py-1.5">
        <span>Un set par artiste en plus<span className="block text-[12px] font-normal">En plus du mix, un set par artiste (3 titres analysés minimum).</span></span>
      </button>
    </section>
  );
}
