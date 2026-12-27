// What was typed or pasted in the one field of Radio-AVA: a list, an artist, or a style.
import { CALM_COLLECTIONS, COLLECTIONS, STYLES, ZEN_COLLECTIONS } from "./styles";

export const IDEAS: Record<"artists" | "style" | "collection" | "zen" | "calm", string[]> = {
  zen: ["musique zen", "ambient relaxant", "méditation", "musique pour dormir", "sons de la nature et piano"],
  calm: ["piano relaxant", "piano calme", "piano de film", "piano et pluie", "piano jazz doux"],
  style: ["jazz", "bossa nova", "rock années 80", "reggae", "lofi chill", "pop française", "électro chill", "hip-hop classique"],
  collection: ["tubes de l'été", "chansons d'amour", "rock années 70", "soul", "musique de film", "chanson française"],
  artists: ["jazz", "bossa nova", "rock années 80", "zen", "piano relaxant", "pop française", "électro chill", "reggae"],
};
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const KNOWN = new Set([...Object.values(IDEAS).flat(), ...[...STYLES, ...COLLECTIONS, ...ZEN_COLLECTIONS, ...CALM_COLLECTIONS].map((x) => x.label)].map(plain));
// said of a music, never alone enough to be a name: « Jazz Liberatorz » stays an artist, « jazz » or « jazz doux » do not
const GENRE = /^(musiques?|chansons?|tubes|hits|piano|jazz|rock|pop|techno|house|trance|disco|funk|soul|blues|reggae|dub|rap|hip[- ]?hop|electro|ambient|lofi|bossa|salsa|metal|folk|classique|zen|meditation|relaxation|minimal|acid|hardcore|jungle|drum and bass|dnb|edm|rnb|r&b)$/;
const SOFT = /^(annees?|\d{2,4}s?|et|de|du|des|la|le|les|pour|a|the|doux|douce|calme|relaxant|relax|chill|classique|francais|francaise|melodique|planante?|progressive|deep|hard|ete|amour|film|soiree|fete|dormir|travailler|vintage|old|school|live|best)$/;

// A style, a mood or a time, rather than somebody's name. The tag of the row corrects it in one click.
export function isTopic(text: string): boolean {
  const t = plain(text), words = t.split(" ");
  if (KNOWN.has(t) || GENRE.test(t)) return true;
  return words.some((w) => GENRE.test(w)) && words.every((w) => GENRE.test(w) || SOFT.test(w));
}
// « a, b ; c » or one name a line; « 3. Artist - Title » keeps the artist
export function splitNames(text: string): string[] {
  const seen = new Map<string, string>();
  for (const raw of text.split(/[\n;,]/)) { const n = raw.split(/\s+[-–—]\s+/)[0].replace(/^\s*\d+[.)]\s*/, "").replace(/\s+/g, " ").trim(); if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n); }
  return [...seen.values()].slice(0, 500);
}
export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`radioPick: ${what}`); };
  for (const n of ["Daft Punk", "Jeff Mills", "Indochine", "Massive Attack", "Jazz Liberatorz", "Acid Arab", "The Beatles", "Deep Purple", "Live", "Bach", "2Pac"]) must(!isTopic(n), `${n} is an artist`);
  for (const n of ["jazz", "Techno mélodique", "rock années 80", "piano pour dormir", "Bossa nova", "musique zen", "hip-hop"]) must(isTopic(n), `${n} is a style`);
  must(splitNames("1. Moby - Go\n2) Orbital — Halcyon\nmoby ; Jeff Mills, ").join("|") === "Moby|Orbital|Jeff Mills" && splitNames(" ,\n").length === 0, "pasted list");
}
