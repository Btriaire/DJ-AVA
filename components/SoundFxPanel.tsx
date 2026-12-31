"use client";
import { Glyph } from "./Icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { DJEngine } from "@/lib/audio/engine";
import { SFX_LIST, SfxId } from "@/lib/audio/SoundFX";
import { HwKnob as Knob } from "./hw/HwKnob";

interface Props {
  engine: DJEngine;
}

const VOL_KEY = "djsynth.soundfx.vol";
const GROUPS = ["Build", "Drop", "Tone", "Scratch"] as const;
const GROUP_LABEL: Record<(typeof GROUPS)[number], string> = {
  Build: "Build / Transition",
  Drop: "Drop / Impact",
  Tone: "Tonal",
  Scratch: "Scratch / Bass",
};

export function SoundFxPanel({ engine }: Props) {
  const sfx = engine.soundFx;
  const isClient = useIsClient();
  const [volOverride, setVol] = useState<number | null>(null);
  const storedVol = useMemo(() => {
    if (!isClient) return null;
    const raw = localStorage.getItem(VOL_KEY);
    if (raw == null) return null;
    const v = parseFloat(raw);
    return Number.isNaN(v) ? null : v;
  }, [isClient]);
  const vol = volOverride ?? storedVol ?? 0.9;
  const [flash, setFlash] = useState<SfxId | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // apply the stored volume to the engine once it is known (no state update here)
  useEffect(() => {
    if (storedVol != null) sfx.setVolume(storedVol);
  }, [storedVol, sfx]);

  const fire = (id: SfxId) => {
    sfx.trigger(id);
    setFlash(id);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 180);
  };

  return (
    <div className="hw-panel relative flex flex-col gap-3 p-3">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => sfx.stopAll()}
            className="hw-btn px-3"
            title="Couper tous les effets en cours"
          >
            <Glyph k="stop" /> Stop
          </button>
          <Knob
            size={34}
            label="Vol"
            value={vol}
            min={0}
            max={1.6}
            defaultValue={0.9}
            format={(v) => `${Math.round(v * 100)}`}
            onChange={(v) => { setVol(v); sfx.setVolume(v); localStorage.setItem(VOL_KEY, String(v)); }}
          />
        </div>
      </div>

      {GROUPS.map((grp) => (
        <div key={grp} className="flex flex-col gap-1.5">
          <span className="hw-cap">
            {GROUP_LABEL[grp]}
          </span>
          <div className="grid grid-cols-5 gap-2">
            {SFX_LIST.filter((s) => s.group === grp).map((s) => {
              const on = flash === s.id;
              return (
                <button
                  key={s.id}
                  onPointerDown={() => fire(s.id)}
                  className={`hw-pad flex h-12 items-center justify-center px-2 ${on ? "hw-pad-hit" : "hw-pad-loaded"}`}
                  style={{ ["--rgb" as string]: s.color }}
                  title={s.label}
                >
                  <span className="text-[12px] font-bold leading-none">
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
