"use client";
import { useState } from "react";
import { HwKnob as Knob } from "../hw/HwKnob";
import { PAD_EQ_BANDS } from "@/lib/audio/padFx";

export function PadEqSection({ gains, color, onGain, onAuto, onReset }: { gains: number[]; color: string; onGain: (i: number, db: number) => void; onAuto: () => Promise<number[] | null>; onReset: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-1.5 rounded p-1.5 ring-1 ring-white/10">
      <div className="flex items-center gap-1.5">
        <span className="hw-cap">Mini-EQ</span>
        <button
          title="Écoute la rangée 1,5 s pendant qu'elle joue, puis corrige à moitié vers un son équilibré, avec ce que ce stem demande (voix devant, basse ronde, batterie qui claque…)"
          disabled={busy}
          style={{ ["--led" as string]: color }}
          className="hw-go px-2"
          onClick={async () => {
            setBusy(true);
            const g = await onAuto();
            setBusy(false);
            setNote(g ? `Corrigé : ${g.map((x) => (x > 0 ? "+" : "") + x).join(" / ")} dB` : "Lance un pad de cette rangée, puis Auto");
          }}
        >
          {busy ? "J'écoute…" : "Auto"}
        </button>
        <button
          title="Remet le mini-EQ à plat"
          onClick={onReset}
          className="hw-btn ml-auto px-2"
         
        >
          0
        </button>
      </div>
      <div className="flex justify-between">
        {PAD_EQ_BANDS.map((band, i) => (
          <Knob
            key={i}
            label={band.label}
            value={gains[i] ?? 0}
            min={-12}
            max={12}
            defaultValue={0}
            size={34}
            color={color}
            format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)} dB`}
            onChange={(v) => onGain(i, v)}
          />
        ))}
      </div>
      {note && <p className="text-[10px] leading-tight text-neutral-300" aria-live="polite">{note}</p>}
    </div>
  );
}
