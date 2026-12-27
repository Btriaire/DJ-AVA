// Applies a drawn transition (lib/drawnTransition.ts) to the two decks
import type { Deck } from "./Deck";
import type { DJEngine } from "./engine";
import { levels, type Drawing, type Levels } from "../drawnTransition";

export interface DrawnRun { at: (k: number) => void; end: () => void }
export function startDrawn(engine: DJEngine, d: Drawing, to: "A" | "B"): DrawnRun {
  const [out, inn] = to === "B" ? [engine.deckA, engine.deckB] : [engine.deckB, engine.deckA], trim = out.trimValue;
  const put = (deck: Deck, l: Levels) => {
    deck.setEQ("low", l.low); deck.setEQ("mid", l.mid); deck.setEQ("high", l.high);
    if (Math.abs(deck.filterPos - l.filter) > 0.004) deck.setFilter(l.filter);
    if (Math.abs(deck.getFxWet("echo") - l.echo) > 0.004) deck.setFxWet("echo", l.echo);
  };
  return {
    at(k) {
      const o = levels(d.out, k), i = levels(d.inn, k);
      put(out, o); put(inn, i);
      out.setTrim(trim * o.gain, 0.012); // before its effects: its echoes go on when the song is gone
      engine.blend(to === "B" ? [1, i.gain] : [i.gain, 1], to === "B" ? k : 1 - k);
    },
    end() {
      engine.setCrossfade(to === "B" ? 1 : 0);
      for (const deck of [out, inn]) { for (const b of ["low", "mid", "high"] as const) deck.setEQ(b, 0); deck.setFilter(0); deck.setFxWet("echo", 0); }
      setTimeout(() => out.setTrim(trim), 100); // once the crossfader has shut it
    },
  };
}

// hears a drawing now, from the deck in front to the other one; gives back how to stop it, or why it cannot
export function tryDrawn(engine: DJEngine, d: Drawing, seconds: number, progress: (k: number | null) => void, to: "A" | "B" = engine.getCrossfade() < 0.5 ? "B" : "A"): (() => void) | string {
  const [out, inn] = to === "B" ? [engine.deckA, engine.deckB] : [engine.deckB, engine.deckA];
  if (!out.name || !inn.name) return "Charge un morceau sur chaque deck pour l'essayer.";
  const run = startDrawn(engine, d, to);
  run.at(0);
  if (!out.playing) out.play();
  if (!inn.playing) inn.play();
  const t0 = engine.ctx.currentTime;
  const end = () => { clearInterval(id); run.end(); progress(null); };
  const id = setInterval(() => { const k = (engine.ctx.currentTime - t0) / seconds; if (k >= 1 || engine.ctx.state === "closed") return end(); run.at(k); progress(k); }, 25);
  return end;
}
