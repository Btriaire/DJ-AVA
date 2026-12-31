// Rhythms from everywhere, for the acoustic kits of the drum machine: rock, folk, blues, jazz, funk, reggae, Brazil, Cuba, Africa, the East.
// Eight rows of sixteen: kick, snare, clap or tambourine, rim or bell, closed hat, open hat, tom, cymbal (each kit says what it puts there).
// A accent, x played, . soft, f two strokes, r a roll. Ternary rhythms are written in eighths and swung.
type Rows = readonly [string, string, string, string, string, string, string, string];
export type WorldKit = "rock" | "stade" | "garage" | "balais" | "folk" | "funk" | "reggae" | "samba" | "cuba" | "afro" | "orient" | "country";
export interface WorldBeat { label: string; style: string; bpm: number; kit: WorldKit; swing: number; rows: Rows }
const _ = "----------------", h8 = "x-x-x-x-x-x-x-x-", H8 = "A-x-A-x-A-x-A-x-", back = "----A-------A---", ride = "x---x-x-x---x-x-", crash = "A---------------", four = "A---A---A---A---";
const son = "x--x--x---x-x---", bossa = "x--x--x---x--x--", rumba = "x--x---x--x-x---";
const w = (label: string, style: string, bpm: number, kit: WorldKit, swing: number, ...rows: Rows): WorldBeat => ({ label, style, bpm, kit, swing, rows });
export const WORLD_BEATS = {
  rockstraight: w("Rock binaire", "Rock", 116, "rock", 0, "A-------A-x-----", back, _, _, H8, _, _, crash),
  rockdrive: w("Rock en croches", "Rock", 138, "rock", 0, "A-----x-A-------", back, _, _, "--x-x-x-x-x-x---", "--------------x-", _, "A---------------"),
  hardrock: w("Hard rock", "Rock", 104, "stade", 0, "A-----x-A-x-----", back, _, _, _, "x---x---x---x---", _, crash),
  punk: w("Punk", "Rock", 176, "garage", 0, "A---x-x-A---x-x-", "--A---A---A---A-", _, _, _, h8, _, crash),
  slowrock: w("Rock lent", "Rock", 72, "stade", 0, "A------xx-A-----", back, _, _, H8, _, "--------------xx", crash),
  grunge: w("Grunge", "Rock", 117, "garage", 0, "A--x---xA-x-----", "----A--.-.--A---", _, _, _, "x---x---x---x---", _, crash),
  britrock: w("Rock britannique", "Rock", 122, "rock", 0, "A-x-----x-A-----", back, "----x-------x---", _, h8, _, _, crash),
  surf: w("Surf", "Rock", 160, "garage", 0, "A---x---A---x---", "----A-A-----A---", _, _, _, _, "x-x-----x-x---x-", ride),
  rockabilly: w("Rockabilly", "Rock", 172, "garage", 0.5, "A-------A-------", "x.--A.--x.--A.--", _, "----x-------x---", _, _, _, ride),
  postpunk: w("Post-punk aux toms", "Rock", 132, "garage", 0, "A-----A-A-------", back, _, _, "--x---x---x---x-", _, "x-xx--xxx-xx--xx", _),
  newwave: w("New wave", "Rock", 140, "rock", 0, "A-------A-------", back, _, _, "xxxxxxxxxxxxxxxx", "------x-------x-", _, crash),
  halftime: w("Demi-temps", "Rock", 140, "stade", 0, "A-----x---x-----", "--------A-------", _, _, h8, _, "-------------xxx", crash),
  shuffle: w("Shuffle", "Blues", 124, "garage", 0.6, "A--xA---A--xA---", "-.--A.-.-.--A.-.", _, _, "x--xx--xx--xx--x", _, _, crash),
  slowblues: w("Blues lent", "Blues", 62, "balais", 0.6, "A------xA-x-----", back, _, _, "xxxxxxxxxxxxxxxx", _, _, crash),
  pop80: w("Pop années 80", "Pop", 118, "stade", 0, "A-----x-A-------", back, back, _, "xxxxxxxxxxxxxxxx", "--------------x-", "-------------x-x", crash),
  ballad: w("Ballade", "Pop", 74, "rock", 0, "A-------x-A-----", _, _, "----x-------x---", H8, _, _, _),
  folkbrush: w("Folk aux balais", "Folk", 96, "balais", 0, "A-------A--x----", "x.xxA.xxx.xxA.xx", _, _, "----x-------x---", _, _, _),
  stomp: w("Pieds et mains", "Folk", 104, "folk", 0, four, _, "----A-------A-x-", _, "--x---x---x---x-", _, "x-----x-x-----x-", _),
  bourree: w("Bourrée", "Folk", 126, "folk", 0, "A-----x-A-------", _, "A-xxA-x-A-xxA-x-", _, _, _, "x---x-x-x---x-x-", _),
  celtic: w("Reel celtique", "Folk", 112, "folk", 0, "A-------A-------", _, "--x---x---x---x-", _, _, _, "A-xxx-xxA-xxx-xx", _),
  train: w("Train", "Country", 116, "country", 0, "A---A---A---A---", ".xA..xA..xA..xA.", _, _, "--x---x---x---x-", _, _, _),
  twostep: w("Two-step", "Country", 132, "country", 0, "A-------A-------", _, _, "----A-------A---", h8, _, _, crash),
  jazzride: w("Swing", "Jazz", 144, "balais", 0.6, ".---.---.---.---", "-------.--.-----", _, _, "----x-------x---", _, _, "x---x--xx---x--x"),
  jazzbrush: w("Jazz aux balais", "Jazz", 92, "balais", 0.6, ".-------.-------", "x.x.A.x.x.x.A.x.", _, _, "----x-------x---", _, _, _),
  bossa: w("Bossa nova", "Brésil", 132, "samba", 0, "A--xA--xA--xA--x", _, _, bossa, "x.x.x.x.x.x.x.x.", _, _, _),
  samba: w("Samba", "Brésil", 104, "samba", 0, "x---A--xx---A--x", "A..xA..xA..xA..x", "A.xxA.xxA.xxA.xx", "x-x--x-xx-x-x--x", "AxxAAxxAAxxAAxxA", _, "x-x-xx-x-x-x-xx-", _),
  partido: w("Partido alto", "Brésil", 96, "samba", 0, "----A--x----A--x", _, "-x-A--x-x-A--A-x", _, "x.x.x.x.x.x.x.x.", _, "-x-x--x-x-x--x-x", _),
  sambareggae: w("Samba reggae", "Brésil", 92, "samba", 0, "A-------A-----x-", "A--A--A---A-A---", _, _, h8, _, "--x---x---x-x-x-", _),
  batucada: w("Batucada", "Brésil", 128, "samba", 0, "x---A---x---A---", "A.xxA.xxA.xxA.xx", "x-xxx-xxx-xxx-xx", "x-x-xx-xx-x-x-xx", "xxxxxxxxxxxxxxxx", _, "x-xxx-x-xx-x-xx-", _),
  baiao: w("Baião", "Brésil", 108, "samba", 0, "A--x----A--x----", "---A--A----A--A-", "x.xxx.xxx.xxx.xx", "x-xxx-xxx-xxx-xx", _, _, _, _),
  montuno: w("Son montuno", "Cuba", 104, "cuba", 0, "------xx------xx", "--A-------A-----", _, son, "x.x.x.x.x.x.x.x.", _, _, _),
  cascara: w("Salsa, cáscara", "Cuba", 98, "cuba", 0, "------xx------xx", "--A-------A-----", _, "x-x-xx-xx-xx-xx-", _, _, son, _),
  chacha: w("Cha-cha-chá", "Cuba", 118, "cuba", 0, "------------x-x-", "----A-------A---", _, "x---x---x---x---", "x-x.x-x.x-x.x-x.", _, _, _),
  mambo: w("Mambo", "Cuba", 184, "cuba", 0, "------x-------xx", "----A-------A---", _, "x-x-x-xxx-x-x-xx", _, _, "--x---x---x---x-", _),
  guaguanco: w("Rumba guaguancó", "Cuba", 106, "cuba", 0, "------x-----x---", "---A------A-----", _, rumba, "x---x---x---x---", _, "-xx--x-x-x-xx--x", _),
  reggaeton: w("Reggaeton", "Cuba", 94, "cuba", 0, four, "---x--x----x--x-", _, "---x--x----x--x-", h8, _, _, _),
  onedrop: w("One drop", "Reggae", 74, "reggae", 0.2, "--------A-------", _, _, "--------A-------", "x-x.x-x.x-x.x-x.", "------x---------", _, _),
  steppers: w("Steppers", "Reggae", 72, "reggae", 0.15, four, _, _, "--------A--x--x-", "--x---x---x---x-", _, "-------------xx-", _),
  ska: w("Ska", "Reggae", 148, "reggae", 0, "A-------A-------", back, _, _, "--A---A---A---A-", _, _, crash),
  funk: w("Funk syncopé", "Funk", 102, "funk", 0, "A-x----x--x--x--", "----A--.-.--A--.", _, _, h8, "--------------x-", _, crash),
  linear: w("Funk linéaire", "Funk", 96, "funk", 0, "A--x--A---x--x--", "----A----.--A--.", _, _, "-xx--x-xx--x--x-", _, _, _),
  motown: w("Soul", "Funk", 118, "funk", 0, "A--x--x-A--x--x-", "A---A---A---A---", "--x---x---x---x-", _, h8, _, _, crash),
  disco: w("Disco", "Disco", 120, "funk", 0, four, back, "----x-------x---", _, "xx-xxx-xxx-xxx-x", "--A---A---A---A-", _, crash),
  afrobeat: w("Afrobeat", "Afrique", 108, "afro", 0, "A-----x-x-A-----", "-------A--A----A", _, "x-x-xx-x-x-xx-x-", "x-xxx-xxx-xxx-xx", "--------------x-", _, _),
  highlife: w("Highlife", "Afrique", 122, "afro", 0, "A-----x-A-----x-", "----x-------x---", _, son, "x.x.x.x.x.x.x.x.", _, "--x--x----x-x---", _),
  kuku: w("Djembé, kuku", "Afrique", 124, "afro", 0, "A-----x---A-x---", _, _, "x-x-xx-xx-x-xx-x", _, _, "A--xx-A-A--xx-A-", _),
  maqsoum: w("Maqsoum", "Orient", 104, "orient", 0, "A-------A-------", "--A---A-----A---", _, _, "x-x-x-x-x-x-x-x-", _, "---.-.-.-.-.-.-.", _),
  saidi: w("Saïdi", "Orient", 108, "orient", 0, "A-----A-A-------", "--A---------A---", _, _, "x---x---x---x---", _, "---.-.-.---.-.-.", _),
  malfouf: w("Malfouf", "Orient", 116, "orient", 0, "A-------A-------", "---A--A----A--A-", _, _, h8, _, ".-.--.-..-.--.-.", _),
  baladi: w("Baladi", "Orient", 100, "orient", 0, "A-A-----A-------", "------A-----A---", _, _, h8, _, "---.-.-.-.-.-.-.", _),
} as const satisfies Record<string, WorldBeat>;
// what the eight voices are, when they are not a drum set
const SET = ["Grosse caisse", "Caisse claire", "Tambourin", "Cloche, rim", "Charleston", "Ch. ouvert", "Tom", "Cymbale"] as const;
export const WORLD_VOICES: Partial<Record<string, readonly string[]>> = {
  rock: SET, stade: SET, garage: SET, funk: SET, reggae: SET, country: SET, balais: SET, folk: ["Plancher", "Caisse claire", "Mains", "Bois", "Shaker", "Shaker long", "Cajón", "Cymbale"],
  samba: ["Surdo", "Caixa", "Pandeiro", "Agogô", "Ganzá", "Ganzá long", "Tamborim", "Cymbale"], cuba: ["Conga grave", "Conga claquée", "Guiro", "Clave, cloche", "Maracas", "Maracas long", "Timbales", "Cymbale"],
  afro: ["Dunun", "Sangban", "Mains", "Cloche", "Shekere", "Shekere long", "Djembé", "Gong"], orient: ["Doum", "Tek", "Riq", "Bois", "Sagattes", "Sagattes long", "Ka, bord", "Cymbale"],
};
export type WorldBeatId = keyof typeof WORLD_BEATS;
export const WORLD_STYLES: readonly string[] = [...new Set(Object.values(WORLD_BEATS).map((b) => b.style))];
export function selfTest(): void {
  const seen = new Set<string>();
  for (const [id, b] of Object.entries(WORLD_BEATS) as [string, WorldBeat][]) {
    if (b.rows.length !== 8 || b.rows.some((r) => !/^[Ax.fr-]{16}$/.test(r))) throw new Error(`worldBeats: ${id} is not eight rows of sixteen`);
    const all = b.rows.join(""); if (seen.has(all)) throw new Error(`worldBeats: ${id} is a copy`); seen.add(all); if (!/[Ax.]/.test(b.rows[0])) throw new Error(`worldBeats: ${id} has no low drum`);
  }
}
