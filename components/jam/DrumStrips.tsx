"use client";

import type { MicroStems } from "@/lib/audio/microStems";
import { HIT_KINDS, type HitKind } from "@/lib/microStems";
import { HwKnob } from "../hw/HwKnob";
import { KIND_COLOR } from "./DrumDeck";
import { MicroPad } from "./MicroPad";

const KIND_LABEL: Record<HitKind, string> = {
  kick: "Grosse caisse",
  snare: "Caisse claire",
  hat: "Charley",
  open: "Charley ouvert",
  perc: "Percussion",
};

type MixKey = "punch" | "comp" | "drive" | "crush" | "room" | "sub" | "swing" | "human";

const pct = (v: number) => `${Math.round(v * 100)} %`;

const tuneFormat = (v: number) => `${v > 0 ? "+" : ""}${v} dt`;

const filterFormat = (v: number) =>
  v < -0.02 ? `Grave ${Math.round(-v * 100)}` : v > 0.02 ? `Aigu ${Math.round(v * 100)}` : "Neutre";

export function DrumStrips({ m, bump }: { m: MicroStems; bump: () => void }) {
  const mixKnob = (id: MixKey, label: string) => (
    <HwKnob
      label={label}
      value={m.drums.mix[id]}
      min={0}
      max={1}
      defaultValue={0}
      onChange={(v) => {
        m.drums.setMix({ ...m.drums.mix, [id]: v });
        bump();
      }}
      size={52}
      skin="chrome"
      format={pct}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-5">
        {HIT_KINDS.map((kind) => {
          const color = KIND_COLOR[kind];
          const label = KIND_LABEL[kind];
          const ch = m.drums.channels[kind];
          const hits = m.hits[kind];
          return (
            <div
              key={kind}
              className="hw-group flex min-w-0 flex-col gap-1.5 p-2"
              style={{ borderTop: `3px solid ${color}` }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="min-w-0 text-[11px] font-bold">
                  {label}
                </span>
                <button
                  type="button"
                  aria-pressed={ch.mute}
                  onClick={() => {
                    m.drums.setChannel(kind, { ...ch, mute: !ch.mute });
                    bump();
                  }}
                  className={`hw-btn px-1.5 ${ch.mute ? "hw-btn-on" : ""}`}
                  style={{ ["--led" as string]: color }}
                >
                  Muet
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <HwKnob
                  label="Niveau"
                  value={ch.level}
                  min={0}
                  max={1.5}
                  defaultValue={1}
                  onChange={(v) => {
                    m.drums.setChannel(kind, { ...ch, level: v });
                    bump();
                  }}
                  size={40}
                  skin="cream"
                  format={pct}
                />
                <HwKnob
                  label="Accord"
                  value={ch.tune}
                  min={-12}
                  max={12}
                  defaultValue={0}
                  onChange={(v) => {
                    m.drums.setChannel(kind, { ...ch, tune: Math.round(v) });
                    bump();
                  }}
                  size={40}
                  skin="black"
                  format={tuneFormat}
                />
                <HwKnob
                  label="Longueur"
                  value={ch.decay}
                  min={0.05}
                  max={1}
                  defaultValue={1}
                  onChange={(v) => {
                    m.drums.setChannel(kind, { ...ch, decay: v });
                    bump();
                  }}
                  size={40}
                  skin="black"
                  format={pct}
                />
              </div>
              {hits.length === 0 ? (
                <div className="text-[11px] text-neutral-400">aucun coup</div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {hits.map((h, i) => (
                    <MicroPad
                      key={i}
                      label={String(i + 1)}
                      info={`${h.hit.start.toFixed(1)} s`}
                      title={`Écouter ${label} ${i + 1}`}
                      color={color}
                      onPress={() => {
                        m.audition(kind, i);
                        bump();
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="hw-group p-2">
        <div className="hw-cap mb-2">
          Effets batterie
        </div>
        <div className="flex flex-wrap gap-3">
          {mixKnob("punch", "Punch")}
          {mixKnob("comp", "Compression")}
          {mixKnob("drive", "Saturation")}
          <HwKnob
            label="Filtre"
            value={m.drums.mix.filter}
            min={-1}
            max={1}
            defaultValue={0}
            onChange={(v) => {
              m.drums.setMix({ ...m.drums.mix, filter: v });
              bump();
            }}
            size={52}
            skin="red"
            format={filterFormat}
          />
          {mixKnob("crush", "Lo-fi")}
          {mixKnob("room", "Pièce")}
          <div title="Boom sous la grosse caisse">{mixKnob("sub", "Sub")}</div>
          {mixKnob("swing", "Swing")}
          {mixKnob("human", "Humaniser")}
        </div>
        <div className="mt-2">
          <button
            type="button"
            onClick={() => {
              m.drums.reset();
              bump();
            }}
            className="hw-btn px-2"
           
          >
            Réinitialiser
          </button>
        </div>
      </div>
    </div>
  );
}
