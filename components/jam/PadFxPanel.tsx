"use client";
import { HwKnob as Knob } from "../hw/HwKnob";
import { PAD_FX, harmonyInterval, transSemis, type PadFxId } from "@/lib/audio/padFx";
import { PadEqSection } from "./PadEqSection";

export function PadFxPanel(props: { stems: { stem: string; label: string; color: string }[]; current: string; onCurrent: (stem: string) => void; fx: { on: Record<PadFxId, boolean>; amount: Record<PadFxId, number> } | null; mods: { reverse: boolean; half: boolean } | null; onFx: (id: PadFxId, on: boolean) => void; onAmount: (id: PadFxId, a: number) => void; onMod: (m: "reverse" | "half", on: boolean) => void; onReset: () => void; eq?: { gains: number[]; onGain: (i: number, db: number) => void; onAuto: () => Promise<number[] | null>; onEqReset: () => void } }) {
  const { fx, mods } = props;
  const color = props.stems.find((s) => s.stem === props.current)?.color ?? "#38bdf8";
  return (
    <aside className="flex w-full flex-col gap-3 rounded-lg p-3 ring-1 ring-white/10" aria-label="Effets des pads">
      <div className="flex items-center justify-between">
        <span className="hw-cap">Effets</span>
        <button onClick={props.onReset} title="Coupe tous les effets de cette rangée" className="hw-btn px-2">Aucun</button>
      </div>
      <div className="flex items-center gap-2">
        <span className="hw-cap">Rangée</span>
        {props.stems.map((s) => (
          <button
            key={s.stem}
            onClick={() => props.onCurrent(s.stem)}
            aria-pressed={s.stem === props.current}
            className={`hw-btn px-2 ${s.stem === props.current ? "hw-btn-on" : ""}`}
            style={{ ["--led" as string]: s.color }}
          >
            {s.label}
          </button>
        ))}
      </div>
      {fx === null || mods === null ? (
        <p className="text-[11px] text-neutral-400">Choisis une rangée.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {PAD_FX.map((f) => (
              <div key={f.id} className="flex flex-col items-center gap-1 rounded p-1.5" style={{ background: fx.on[f.id] ? "var(--sk-lane)" : "transparent" }}>
                <button
                  onClick={() => props.onFx(f.id, !fx.on[f.id])}
                  aria-pressed={fx.on[f.id]}
                  title={f.title}
                  className={`hw-btn w-full px-2 ${fx.on[f.id] ? "hw-btn-on" : ""}`}
                  style={{ ["--led" as string]: color }}
                >
                  {f.label}
                </button>
                <Knob
                  size={32}
                  min={0}
                  max={1}
                  defaultValue={f.def}
                  color={color}
                  label=""
                  value={fx.amount[f.id]}
                  format={(v: number) => {
                    if (f.id === "harmony") {
                      return ({ 3: "tierce", 5: "quarte", 7: "quinte" } as Record<number, string>)[harmonyInterval(v)];
                    } else if (f.id === "trans") {
                      return `${transSemis(v) > 0 ? "+" : ""}${transSemis(v)} dt`;
                    } else {
                      return `${Math.round(v * 100)} %`;
                    }
                  }}
                  onChange={(v: number) => props.onAmount(f.id, v)}
                />
              </div>
            ))}
          </div>
          {props.eq && (
            <PadEqSection gains={props.eq.gains} color={color} onGain={props.eq.onGain} onAuto={props.eq.onAuto} onReset={props.eq.onEqReset} />
          )}
          <div className="flex items-center gap-2">
            <span className="hw-cap">Lecture</span>
            <button
              onClick={() => props.onMod("reverse", !mods.reverse)}
              aria-pressed={mods.reverse}
              title="La boucle jouée à l'envers"
              className={`hw-btn px-2 ${mods.reverse ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: color }}
            >
              Inverse
            </button>
            <button
              onClick={() => props.onMod("half", !mods.half)}
              aria-pressed={mods.half}
              title="Deux fois plus lent, une octave plus grave"
              className={`hw-btn px-2 ${mods.half ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: color }}
            >
              Demi-vitesse
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
