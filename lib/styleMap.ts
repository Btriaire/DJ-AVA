export interface Spot { id: string; x: number; y: number }
// the styles of a new song, by the words the engine reads
export const SONG_SPOTS: readonly Spot[] = [
  { id: "jazz", x: 0.13, y: 0.3 },
  { id: "rock", x: 0.12, y: 0.86 },
  { id: "pop", x: 0.3, y: 0.66 },
  { id: "hip hop", x: 0.4, y: 0.42 },
  { id: "afrobeats", x: 0.33, y: 0.88 },
  { id: "disco funk", x: 0.52, y: 0.76 },
  { id: "80s synthwave", x: 0.52, y: 0.55 },
  { id: "downtempo, chill", x: 0.36, y: 0.17 },
  { id: "ambient", x: 0.62, y: 0.1 },
  { id: "dub techno", x: 0.88, y: 0.27 },
  { id: "deep house", x: 0.66, y: 0.36 },
  { id: "house", x: 0.7, y: 0.58 },
  { id: "techno", x: 0.88, y: 0.5 },
  { id: "acid techno", x: 0.88, y: 0.72 },
  { id: "trance", x: 0.7, y: 0.86 },
  { id: "drum and bass", x: 0.9, y: 0.91 },
];

export interface Blend { id: string; part: number }

export const SPOTS: readonly Spot[] = [
  { id: "folk", x: 0.13, y: 0.3 },
  { id: "piano", x: 0.36, y: 0.13 },
  { id: "strings", x: 0.14, y: 0.55 },
  { id: "jazz-trio", x: 0.38, y: 0.36 },
  { id: "pop-rock", x: 0.16, y: 0.83 },
  { id: "film-score", x: 0.4, y: 0.6 },
  { id: "calm", x: 0.63, y: 0.14 },
  { id: "trip-hop", x: 0.64, y: 0.38 },
  { id: "synthpop", x: 0.63, y: 0.62 },
  { id: "house", x: 0.55, y: 0.86 },
  { id: "techno", x: 0.86, y: 0.84 },
  { id: "dark-electro", x: 0.86, y: 0.55 },
];

export function blendAt(x: number, y: number, spots: readonly Spot[] = SPOTS): Blend[] {
  const ranked = spots
    .map(s => ({ s, d2: (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) }))
    .sort((a, b) => a.d2 - b.d2);
  if (ranked.length === 0) return [];
  const a = ranked[0];
  if (a.d2 < 0.0036 || ranked.length < 2) return [{ id: a.s.id, part: 1 }];
  const b = ranked[1];
  const wa = 1 / a.d2;
  const wb = 1 / b.d2;
  const total = wa + wb;
  const pa = wa / total;
  const pb = wb / total;
  if (pb < 0.22) return [{ id: a.s.id, part: 1 }];
  return pa >= pb
    ? [{ id: a.s.id, part: pa }, { id: b.s.id, part: pb }]
    : [{ id: b.s.id, part: pb }, { id: a.s.id, part: pa }];
}

export const place = (id: string): Spot | undefined => SPOTS.find(s => s.id === id);

export function blendText(b: readonly Blend[], textOf: (id: string) => string): string {
  if (b.length === 0) return "";
  const first = textOf(b[0].id);
  if (b.length === 1) return first;
  const pieces = textOf(b[1].id).split(",").slice(0, 3).map(p => p.trim());
  return first + ", blended with " + pieces.join(", ");
}

export function blendName(b: readonly Blend[], nameOf: (id: string) => string): string {
  if (b.length === 0) return "";
  const first = nameOf(b[0].id);
  return b.length === 1 ? first : first + " + " + nameOf(b[1].id);
}

export function energyWords(y: number): string {
  if (y < 0.3) return "slow, gentle, sparse arrangement";
  if (y > 0.72) return "energetic, driving, full arrangement";
  return "";
}

export function selfTest(): void {
  const fail = (m: string): never => { throw new Error("styleMap: " + m); };
  const n = SPOTS.length;
  if (n !== 12) fail("12 styles");
  if (new Set(SPOTS.map(s => s.id)).size !== n) fail("ids uniques");
  for (const s of SPOTS) if (s.x < 0.08 || s.x > 0.92 || s.y < 0.08 || s.y > 0.92) fail("hors bornes " + s.id);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.hypot(SPOTS[i].x - SPOTS[j].x, SPOTS[i].y - SPOTS[j].y);
    if (d < 0.17) fail("distance " + SPOTS[i].id + " " + SPOTS[j].id + " = " + d.toFixed(3));
  }
  if (!place("techno")) fail("place");
  const on = blendAt(SPOTS[0].x, SPOTS[0].y);
  if (on.length !== 1 || on[0].part !== 1 || on[0].id !== SPOTS[0].id) fail("sur un spot");
  const mid = blendAt(0.575, 0.48);
  if (mid.length !== 2) fail("milieu deux styles");
  if (Math.abs(mid[0].part + mid[1].part - 1) > 1e-9) fail("somme 1");
  if (mid[0].part < mid[1].part) fail("ordre");
  if (mid[0].part < 0.22 || mid[1].part < 0.22) fail("parts");
  const near = blendAt(0.55, 0.48);
  if (near.length !== 2 || near[0].part <= near[1].part) fail("deux parts ordre");
  const t = (id: string): string => id === "pop-rock" ? "guitar, bass, drums, vocals" : "synth, pads, drum machine, vocals";
  if (blendText([{ id: "pop-rock", part: 1 }], t) !== "guitar, bass, drums, vocals") fail("texte simple");
  if (blendText([{ id: "pop-rock", part: 0.75 }, { id: "synthpop", part: 0.25 }], t) !== "guitar, bass, drums, vocals, blended with synth, pads, drum machine") fail("texte mélange");
  const names = (id: string): string => id === "house" ? "House" : id === "techno" ? "Techno" : id;
  if (blendName([{ id: "house", part: 1 }], names) !== "House") fail("nom simple");
  if (blendName([{ id: "house", part: 0.6 }, { id: "techno", part: 0.4 }], names) !== "House + Techno") fail("nom mélange");
  if (energyWords(0.1) !== "slow, gentle, sparse arrangement") fail("énergie basse");
  if (energyWords(0.5) !== "") fail("énergie moyenne");
  if (energyWords(0.9) !== "energetic, driving, full arrangement") fail("énergie haute");
}
