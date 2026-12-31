"use client";
import { Glyph } from "./Icons";
import { Deck } from "@/lib/audio/Deck";
import type { ReactNode } from "react";
import { PerfPad } from "./PerfPad";

export function DeckLoopPads({ deck, color, onChange, children }: { deck: Deck; color: string; onChange: () => void; children?: ReactNode }) {
  // read on the deck: a controller, a jump or ½ and ×2 change it too
  const now = deck.loopBeats, on = (b: number) => Math.abs(now - b) < 0.01;
  const beats = [1/8, 1/4, 1/2, 1, 2, 4, 8, 16];
  const labels = ["1/8", "1/4", "1/2", "1", "2", "4", "8", "16"];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="hw-cap">Boucle</div>
      <div className="grid grid-cols-8 gap-1.5">
        {beats.map((b, i) => (
          <PerfPad
            key={i}
            label={labels[i]}
            color={color}
            height={40}
            lit={on(b)}
            active={on(b)}
            disabled={!deck.name || !deck.bpm}
            title="Boucle de N temps (tape pour activer, retape pour sortir)"
            onDown={() => {
              if (on(b)) {
                deck.clearLoop();
              } else {
                deck.setBeatLoop(b);
              }
              onChange();
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
      <div role="group" aria-label="Modifier la boucle" className="flex gap-1">
        {([["½", "Diviser la boucle par deux", { times: 0.5 }], ["×2", "Doubler la boucle", { times: 2 }], ["left", "Reculer la boucle de sa longueur", { move: -now }], ["right", "Avancer la boucle de sa longueur", { move: now }]] as const).map(([label, title, how]) => (
          <button key={title} type="button" className="hw-btn w-9" disabled={!now} aria-label={title} title={title} onClick={() => { deck.changeLoop(how); onChange(); }}>{label === "left" || label === "right" ? <Glyph k={label} /> : label}</button>
        ))}
      </div>
      {children}
      </div>
    </div>
  );
}
