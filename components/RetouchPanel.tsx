"use client";
import { useState, useSyncExternalStore } from "react";
import { HwKnob as Knob } from "./hw/HwKnob";
import { Retouch, RETOUCH_GROUPS, RETOUCH_PARAMS, RETOUCH_PRESETS } from "@/lib/audio/Retouch";
import { subscribeAutomation, getAutomationVersion } from "@/lib/audio/deckAutomation";

interface Props {
  retouch: Retouch;
  color: string;
}

export function RetouchPanel({ retouch, color }: Props) {
  useSyncExternalStore(subscribeAutomation, getAutomationVersion, getAutomationVersion); // redraw when a REC replay changes the deck
  const [, forceRender] = useState(0);
  const bypass = retouch.getBypass();
  const neutral = retouch.isNeutral();

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="hw-cap">Retouche</h2>
        <span className="flex items-center gap-1.5 text-[12px]"><i className="hw-lamp" data-on={!neutral || undefined} />{neutral ? "Neutre" : "Active"}</span>
        <button
          className="hw-btn px-2"
          title="Compare avec le son original (coupe toute la retouche)"
          onClick={() => { retouch.setBypass(!bypass); forceRender(Date.now()); }}
          aria-pressed={bypass}
        >
          A/B
        </button>
        <button
          className="hw-btn px-2"
          onClick={() => { retouch.reset(); forceRender(Date.now()); }}
        >
          RAZ
        </button>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-1.5">
        {RETOUCH_PRESETS.map((preset) => (
          <button
            key={preset.name}
            className="hw-btn px-2.5"
            title={preset.title}
            onClick={() => { retouch.applyPreset(preset.name); forceRender(Date.now()); }}
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* Groups */}
      {RETOUCH_GROUPS.map((group) => (
        <div key={group.id} className="hw-recess p-3">
          <div className="hw-cap mb-2">
            {group.label}
          </div>
          <div className={`flex flex-wrap items-end justify-around gap-3 ${bypass ? "opacity-80" : ""}`}>
            {RETOUCH_PARAMS.filter(p => p.group === group.id).map((param) => (
              param.toggle ? (
                <button
                  key={param.key}
                  className="hw-btn px-3"
                  onClick={() => { retouch.setParam(param.key, 1 - retouch.getParam(param.key)); forceRender(Date.now()); }}
                  aria-pressed={retouch.getParam(param.key) > 0.5}
                >
                  {param.label}
                </button>
              ) : (
                <Knob
                  key={param.key}
                  label={param.label}
                  value={retouch.getParam(param.key)}
                  min={param.min}
                  max={param.max}
                  defaultValue={param.def}
                  color={color}
                  size={48}
                  format={param.fmt}
                  onChange={(v) => { retouch.setParam(param.key, v); forceRender(Date.now()); }}
                />
              )
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
