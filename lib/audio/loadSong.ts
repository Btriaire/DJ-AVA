import type { Deck } from "./Deck";
// A song of an online catalogue on a deck, with its picture and where it comes from
export function loadSong(d: Deck, s: { url: string; name: string; seconds: number; link: string; art: string; origin: Deck["origin"] }): Promise<boolean> {
  const p = d.loadStreamingUrl(s.url, s.name, s.seconds); // it clears the link and the picture first
  d.sourceLink = s.link; d.coverArt = s.art; d.origin = s.origin;
  return p;
}
