// Previous / next song on a deck, from any player (the Console's decks, the Platine view…).
// The library of the Sets view registers the real stepper: it follows the set sent to that deck
// (or else the singles filed on it) and keeps the live and relay positions in step.
// Without it, the caller falls back to its own stepping through the filed singles.
type Stepper = (side: "A" | "B", dir: 1 | -1) => Promise<boolean>; // false: no song queued for that deck

let stepper: Stepper | null = null;

export function registerDeckStep(fn: Stepper): () => void {
  stepper = fn;
  return () => {
    if (stepper === fn) stepper = null;
  };
}

// A song of the library put on a deck from any page (Préparation): the library of the Sets view does it, with its settings, cover and prepared stems
type Loader = (id: string, side: "A" | "B") => Promise<boolean>; // false: the song is not in the library
let loader: Loader | null = null;
export function registerDeckLoad(fn: Loader): () => void {
  loader = fn;
  return () => {
    if (loader === fn) loader = null;
  };
}
export const deckLoad = (id: string, side: "A" | "B"): Promise<boolean> => loader?.(id, side) ?? Promise.resolve(false);

// null when no library is there to do it; otherwise whether a song was found
export function deckStep(side: "A" | "B", dir: 1 | -1): Promise<boolean> | null {
  return stepper ? stepper(side, dir) : null;
}
