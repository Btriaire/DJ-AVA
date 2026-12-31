"use client";
// The effects of both decks side by side: the same desk as in each deck (DeckFx.tsx).
import { useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import type { Lane } from "@/lib/audio/vstFxRack";
import { HwFrame, HwTop } from "../hw/HwFrame";
import { DeckFx } from "./DeckFx";

export function VstFxPanel({ engine }: { engine: DJEngine }) {
  const [a, setA] = useState<Lane | null>("song"), [b, setB] = useState<Lane | null>("song");
  return <HwFrame label="Effets VST sur les stems"><HwTop title="Effets VST"><span className="vx-hint">Les mêmes effets sont dans chaque platine, sous l&apos;égaliseur.</span></HwTop><div className="grid gap-2.5 lg:grid-cols-2"><div><b className="hw-cap">Platine A</b><DeckFx engine={engine} side="A" lane={a} setLane={setA} /></div><div><b className="hw-cap">Platine B</b><DeckFx engine={engine} side="B" lane={b} setLane={setB} /></div></div></HwFrame>;
}
