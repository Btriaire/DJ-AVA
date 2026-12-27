// Fixed contract of the audio memory plan: size of buffers, which decks give their stems back, the gauge line (no audio here)
import { audioMemoryLine, bufferBytes, freeEvery, releasePlan, toMB, withPressure, type DeckMem } from "./memoryPlan";

export function memoryPlanTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  // a 4-minute stereo stem at 44.1 kHz: about 85 MB (the figure of the Deck comment)
  const song = { length: 240 * 44100, numberOfChannels: 2 };
  check(bufferBytes(song) === 240 * 44100 * 2 * 4, `float32 stereo: ${bufferBytes(song)}`);
  check(bufferBytes({ length: 1000, numberOfChannels: 1 }) === 4000, "mono");
  check(bufferBytes(null) === 0 && bufferBytes(undefined) === 0, "no buffer: 0");
  check(bufferBytes({ length: -5, numberOfChannels: 2 }) === 0 && bufferBytes({ length: Number.NaN, numberOfChannels: 2 }) === 0, "invalid sizes: 0");
  check(toMB(1024 * 1024) === 1 && toMB(0) === 0 && toMB(1.5 * 1024 * 1024) === 1.5 && toMB(-3) === 0, "bytes to MB, one decimal, never negative");
  check(Math.abs(toMB(bufferBytes(song)) - 80.8) < 0.1, `a 4 min stem: ${toMB(bufferBytes(song))} MB`);

  const deck = (o: Partial<DeckMem> = {}): DeckMem => ({ stemsActive: false, stemsLoaded: true, reloadable: true, bytes: 100, ...o });
  check(releasePlan([deck(), deck()], "ok").length === 0, "memory ok: nothing is released");
  check(releasePlan([deck(), deck()], "warn").join() === "0,1", "warn: both idle decks");
  check(releasePlan([deck({ stemsActive: true }), deck()], "warn").join() === "1", "a deck whose stems play keeps them");
  check(releasePlan([deck({ stemsLoaded: false }), deck()], "critical").join() === "1", "nothing loaded, nothing to release");
  check(releasePlan([deck({ reloadable: false }), deck()], "critical").join() === "1", "stems that cannot come back from the disk stay");
  check(releasePlan([deck({ bytes: 0 }), deck()], "warn").join() === "1", "an empty deck is skipped");
  check(releasePlan([deck({ bytes: 50 }), deck({ bytes: 300 }), deck({ bytes: 120 })], "critical").join() === "1,2,0", "largest first");
  check(releasePlan([deck({ bytes: 80 }), deck({ bytes: 80 })], "warn").join() === "0,1", "ties keep the deck order");
  check(releasePlan([], "critical").length === 0, "no deck");

  // the gauge line
  check(audioMemoryLine(0) === "", "nothing loaded: no line");
  check(audioMemoryLine(412.4) === "audio chargé 412 Mo", `MB: ${audioMemoryLine(412.4)}`);
  check(audioMemoryLine(1536) === "audio chargé 1,5 Go", `GB with a decimal comma: ${audioMemoryLine(1536)}`);
  check(audioMemoryLine(Number.NaN) === "" && audioMemoryLine(-1) === "", "invalid: no line");

  // the pressure of the whole Mac raises the level, never lowers it
  check(withPressure("ok", 1) === "ok" && withPressure("ok", 2) === "warn" && withPressure("ok", 4) === "critical", "pressure raises");
  check(withPressure("warn", 1) === "warn" && withPressure("critical", 2) === "critical", "pressure never lowers");
  check(freeEvery("ok") > freeEvery("warn"), "others filling the Mac: released less often");
  return fails;
}
