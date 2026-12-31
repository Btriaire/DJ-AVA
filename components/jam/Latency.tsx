"use client";
// How long a note takes from the key to the ear, and the choice between a fast answer and a safe one.
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { latencyAdvice, latencyMode, LOOKAHEAD, setLatencyMode } from "@/lib/audio/latency";
import { HwButton } from "../hw/HwButton";

export function Latency({ engine, tell }: { engine: DJEngine; tell?: (s: string) => void }) {
  const [ms, setMs] = useState(0);
  const [mode, setMode] = useState(latencyMode);
  useEffect(() => {
    const id = setInterval(() => setMs(Math.round(engine.latencyMs() + LOOKAHEAD * 1000)), 1000);
    return () => clearInterval(id);
  }, [engine]);
  return <HwButton label={`Retard ${ms ? `${ms} ms` : "…"} · ${mode === "short" ? "court" : "sûr"}`} title={latencyAdvice(ms)} on={mode === "short"} onClick={() => { const next = mode === "short" ? "safe" : "short"; setMode(next); setLatencyMode(next); if (engine.deckA.playing || engine.deckB.playing) tell?.("Le nouveau réglage sera pris au prochain lancement : je ne coupe pas la musique."); else { tell?.("Réglage du retard changé."); engine.onFatalSilence?.(); } }} />;
}
