"use client";
import { useEffect, useReducer, useRef } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import type { VstInstance } from "@/lib/audio/vstCore";
import { midiPlay, type Front } from "@/lib/audio/midiPlay";

// An instrument on the screen is offered to the MIDI keyboard; the last one touched is played. Its keys light up as they are struck.
export function useMidiKeys(engine: DJEngine, v: VstInstance, does: Omit<Front, "v">, redo: () => void) {
  const now = useRef(does), front = useRef<Front | null>(null), draw = useRef(redo);
  useEffect(() => { now.current = does; draw.current = redo; });
  useEffect(() => {
    const m = midiPlay(engine), f: Front = { v, on: (n, vel) => now.current.on(n, vel), off: (n) => now.current.off(n), go: (d) => now.current.go?.(d) };
    front.current = f;
    const gone = m.show(f), still = m.keys.subscribe(() => draw.current());
    return () => { still(); gone(); front.current = null; };
  }, [engine, v]);
  return { v, touch: () => { if (front.current) midiPlay(engine).touch(front.current); } };
}

// lit: the MIDI keyboard plays this instrument. One press connects it and brings it here
export function MidiChip({ midi, engine }: { midi: ReturnType<typeof useMidiKeys>; engine: DJEngine }) {
  const m = midiPlay(engine), io = engine.midi, [, redo] = useReducer((n: number) => n + 1, 0);
  useEffect(() => io.subscribe(redo), [io]);
  const here = m.plays(midi.v), on = io.state.enabled && here, device = io.state.devices[0];
  const take = () => { midi.touch(); if (!io.state.enabled) void io.enable(); if (!m.plays(midi.v)) m.keys.setZone(0, { to: "auto" }); };
  return (
    <button type="button" className="hw-btn mk-chip" aria-pressed={on} disabled={!io.state.supported} onClick={take}
      title={!io.state.supported ? "Ce navigateur ne lit pas le MIDI" : on ? `Ton clavier MIDI joue cet instrument${device ? ` : ${device}` : " (branche-le, il sera reconnu)"}. Touche un autre instrument pour y passer. Zones, pads et potards : module « Clavier et contrôleur MIDI »` : "Jouer cet instrument avec ton clavier MIDI"}>
      <i className="hw-lamp" data-on={on || undefined} aria-hidden="true" />{on && device ? device : "Clavier MIDI"}
    </button>
  );
}
