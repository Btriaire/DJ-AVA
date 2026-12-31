"use client";
// Two buttons, everywhere a song of Préparation is shown: put it on deck A or on deck B, ready to play, with its prepared stems.
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { deckLoad } from "@/lib/deckStep";
import type { LibTrack } from "@/lib/library";

export function DeckSend({ engine, track, long }: { engine: DJEngine | null; track: LibTrack; long?: boolean }) {
  const [ask, setAsk] = useState<"A" | "B" | null>(null), [done, setDone] = useState<{ side: "A" | "B"; what: "busy" | "ok" | "no" } | null>(null), timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const later = (f: () => void, ms: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(f, ms); };
  const send = async (side: "A" | "B") => {
    const deck = side === "A" ? engine?.deckA : engine?.deckB;
    if (!deck) return;
    if (deck.playing && ask !== side) { setAsk(side); later(() => setAsk(null), 3500); return; } // the public is listening to it
    setAsk(null); setDone({ side, what: "busy" });
    const ok = await deckLoad(track.id, side).catch(() => false);
    setDone({ side, what: ok ? "ok" : "no" }); later(() => setDone(null), 3500);
  };
  return (
    <span className="inline-flex gap-1" role="group" aria-label={`Envoyer « ${track.name} » sur un deck`}>
      {(["A", "B"] as const).map((side) => {
        const now = done?.side === side ? done.what : null;
        return <button key={side} type="button" className={`hw-btn prep-tap px-2.5 ${now === "ok" ? "hw-btn-on" : ""}`} data-deck={side} disabled={!engine || now === "busy"} onClick={() => void send(side)} title={`Charge ce titre sur le deck ${side}, prêt à jouer, avec ses stems`}>
          {ask === side ? `Remplacer ${side} ?` : now === "busy" ? "Chargement" : now === "ok" ? `Sur ${side}` : now === "no" ? "Introuvable" : long ? `Deck ${side}` : side}
        </button>;
      })}
    </span>
  );
}
