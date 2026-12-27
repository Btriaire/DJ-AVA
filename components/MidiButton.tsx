"use client";
import { useEffect, useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";

// Compact Web MIDI control: connect/disconnect a USB MIDI keyboard (Arturia
// MiniLab & co.), show the device name, and blink an LED on note activity.
// Clicking is what triggers the browser permission prompt, so this stays a
// user-gesture button rather than auto-connecting.
export function MidiButton({ engine }: { engine: DJEngine }) {
  const midi = engine.midi;
  const [, force] = useState(0);
  // defensive: an engine built before MIDI existed (stale hot-reload instance)
  // won't have `.midi` — render nothing rather than crash the synth panel.
  const ok = !!midi;
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!midi) return;
    const unsub = midi.subscribe(() => {
      force((n) => n + 1);
      // blink the LED whenever a note/pad just came in
      if (performance.now() - midi.lastNoteAt < 60) {
        setFlash(true);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = window.setTimeout(() => setFlash(false), 130);
      }
    });
    return () => {
      unsub();
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, [midi]);

  if (!ok) return null;
  if (!midi.state.supported) {
    return (
      <span
        className="px-1.5 text-[11px] text-soft"
        title="Web MIDI non supporté par ce navigateur (essaie Chrome/Edge)"
      >
        Sans MIDI
      </span>
    );
  }

  const on = midi.state.enabled;
  const dev = midi.state.devices[0];
  return (
    <button
      onClick={() => midi.toggle()}
      aria-pressed={on}
      className="hw-btn flex items-center gap-1.5 px-2.5"
      title={
        on
          ? `MIDI actif${dev ? ` — ${dev}` : ""}. Touches → synthé · pads → sampler · molette/encodeurs → réglages. Clique pour couper.`
          : "Connecter un clavier MIDI (Arturia MiniLab…). Nécessite localhost ou HTTPS."
      }
    >
      <i aria-hidden="true" className="hw-lamp" data-on={on || undefined} style={flash ? { ["--led" as string]: "var(--sk-ink)" } : undefined} />
      MIDI
    </button>
  );
}
