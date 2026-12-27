"use client";

import type { MicroStems } from "@/lib/audio/microStems";
import { AMBIENCE_STEMS } from "@/lib/audio/microStems";
import { STEM_COLOR, STEM_FR } from "@/lib/atelier/types";
import { HwKnob } from "../hw/HwKnob";
import { MicroPad } from "./MicroPad";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function MicroAmbiences({ m, bump }: { m: MicroStems; bump: () => void }) {
  return (
    <div className="grid gap-2 @3xl:grid-cols-3">
      {AMBIENCE_STEMS.map((st) => {
        const label = STEM_FR[st] ?? st;
        const color = STEM_COLOR[st];
        const loops = m.loopsOf(st);
        const active = m.loopIndex(st);
        return (
          <div
            key={st}
            className="hw-group flex flex-col gap-1.5 p-2"
          >
            <div className="hw-cap flex items-center gap-1.5">
              <i aria-hidden="true" className="hw-lamp" data-on style={{ ["--led" as string]: color }} />
              {label} · ambiance
            </div>
            {loops.length === 0 ? (
              <div className="text-[11px] text-neutral-400">pas de passage assez régulier</div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                {loops.map((lp, i) => (
                  <MicroPad
                    key={i}
                    label={`${label} ${i + 1}`}
                    info={`${lp.tex.bars} mes · ${Math.round(lp.tex.start)} s`}
                    title={`Boucle d'ambiance ${label} ${i + 1}`}
                    color={color}
                    on={active === i}
                    onPress={() => {
                      if (active === i) m.stopLoop(st);
                      else m.startLoop(st, i);
                      bump();
                    }}
                  />
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <HwKnob
                label="Niveau"
                value={m.levels[st]}
                min={0}
                max={1}
                defaultValue={0.7}
                onChange={(v) => {
                  m.setLevel(st, v);
                  bump();
                }}
                size={40}
                skin="cream"
                format={pct}
              />
              <HwKnob
                label="Réverb"
                value={m.fxValue(st, "reverb")}
                min={0}
                max={1}
                defaultValue={0}
                onChange={(v) => {
                  m.setFxKnob(st, "reverb", v);
                  bump();
                }}
                size={40}
                skin="black"
                format={pct}
              />
              <HwKnob
                label="Filtre"
                value={m.fxValue(st, "filter")}
                min={0}
                max={1}
                defaultValue={0}
                onChange={(v) => {
                  m.setFxKnob(st, "filter", v);
                  bump();
                }}
                size={40}
                skin="black"
                format={pct}
              />
              <HwKnob
                label="Écho"
                value={m.fxValue(st, "echo")}
                min={0}
                max={1}
                defaultValue={0}
                onChange={(v) => {
                  m.setFxKnob(st, "echo", v);
                  bump();
                }}
                size={40}
                skin="black"
                format={pct}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
