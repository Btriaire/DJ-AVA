// The drum sounds of the drum machine, computed once and kept: a struck body, noise, struck metal, and the room around them. Pure.
export type DrumKitId = "808" | "909" | "linn" | "dmx" | "house" | "industrial" | "speak81" | "hansa84" | "violator90" | "devotion93" | "frame82" | "build83" | "black86" | "mass87" | "ultra97" | "excite01" | "angel05" | "universe09" | "delta13" | "spirit17" | "memento23" | "cr78" | "kr55" | "arpkr" | "dr55" | "tr606" | "sdsv" | "drumulator" | "linn9000" | "tr707" | "tr727" | "sp12" | "r8" | "rock" | "stade" | "garage" | "balais" | "folk" | "funk" | "reggae" | "samba" | "cuba" | "afro" | "orient" | "country";
// dm: one kit in the manner of each album. acw: a machine they are known to have used, on the first records, on stage or on Construction Time Again
export const DRUM_KITS: readonly { id: DrumKitId; label: string; era: string; dm?: boolean; acw?: boolean; hint: string; world?: boolean }[] = [
  { id: "808", label: "TR-808", era: "1980", hint: "Grosse caisse longue et ronde, clochette, charleston métallique" },
  { id: "909", label: "TR-909", era: "1983", hint: "Grosse caisse qui claque, caisse claire nerveuse : la techno" },
  { id: "linn", label: "LinnDrum", era: "1982", hint: "Vraie batterie en 8 bits, courte et sèche" },
  { id: "dmx", label: "DMX", era: "1981", hint: "Plus sale que la Linn, caisse claire épaisse" },
  { id: "house", label: "French House", era: "1996", hint: "909 écrasée et filtrée" },
  { id: "industrial", label: "Entrepôt", era: "1997", hint: "Saturé, court, agressif" },
  { id: "cr78", label: "CR-78", era: "1978", hint: "La toute première que l'on programme : tic-tac de salon, tambourin et guiro" },
  { id: "kr55", label: "KR-55", era: "1979", acw: true, hint: "Boîte à presets : sa caisse claire et son charleston sont ceux du tout premier album" },
  { id: "arpkr", label: "ARP + KR-55", era: "1981", acw: true, hint: "La grosse caisse vient d'un ARP 2600, le reste de la KR-55 : le montage du premier album" },
  { id: "dr55", label: "DR-55", era: "1980", acw: true, hint: "Quatre sons, seize pas : la petite boîte grise de leurs premiers concerts" },
  { id: "tr606", label: "TR-606", era: "1981", hint: "Fine et argentée, la compagne de la 303 : charleston qui grésille" },
  { id: "sdsv", label: "SDS-V", era: "1981", hint: "Les pads hexagonaux : toms qui plongent, caisse claire de science-fiction" },
  { id: "drumulator", label: "Drumulator", era: "1983", acw: true, hint: "La boîte DM pour Everything Counts : batterie échantillonnée, courte et granuleuse" },
  { id: "linn9000", label: "Linn 9000", era: "1984", hint: "La grande sœur de la LinnDrum : grosse caisse ronde, clap large" },
  { id: "tr707", label: "TR-707", era: "1985", hint: "Vrais échantillons, secs et brillants : la house et la new beat" },
  { id: "tr727", label: "TR-727", era: "1985", hint: "Tout en percussions latines : bongos, congas, agogô, maracas, carillon" },
  { id: "sp12", label: "SP-1200", era: "1987", hint: "Douze bits et un grain épais : le hip-hop de New York" },
  { id: "r8", label: "R-8", era: "1989", hint: "Des frappes presque humaines, propres et profondes : le début des années 90" },
  { id: "rock", label: "Batterie rock", era: "1975", world: true, hint: "Érable et cymbales, prise de studio : la batterie qui va partout" },
  { id: "stade", label: "Batterie de stade", era: "1986", world: true, hint: "Grande salle, caisse claire énorme, toms qui roulent" },
  { id: "garage", label: "Garage", era: "1977", world: true, hint: "Petite pièce, peaux tendues, tout déborde" },
  { id: "balais", label: "Jazz aux balais", era: "1959", world: true, hint: "Caisse claire frottée, ride qui chante, grosse caisse ouverte" },
  { id: "folk", label: "Pieds et mains", era: "2010", world: true, hint: "Plancher, claquements, tambourin et cajón" },
  { id: "funk", label: "Funk sec", era: "1973", world: true, hint: "Peaux étouffées au torchon, charleston serré" },
  { id: "reggae", label: "Kingston", era: "1976", world: true, hint: "Grosse caisse sourde, rimshot qui claque, timbale" },
  { id: "samba", label: "Bateria samba", era: "Rio", world: true, hint: "Surdo, caixa, pandeiro, agogô, ganzá et tamborim" },
  { id: "cuba", label: "Percussions cubaines", era: "La Havane", world: true, hint: "Congas, clave, cloche, maracas et timbales" },
  { id: "afro", label: "Afrique de l'Ouest", era: "Conakry", world: true, hint: "Dunun, djembé, cloche et calebasse" },
  { id: "orient", label: "Percussions orientales", era: "Le Caire", world: true, hint: "Doum et tek de la darbouka, riq et sagattes" },
  { id: "country", label: "Nashville", era: "1968", world: true, hint: "Balais sur caisse claire, grosse caisse feutrée, tambourin" },
  { id: "speak81", label: "Basildon 81", era: "1981", dm: true, hint: "Percussions de synthé : zaps, bips et souffle, dans l'esprit des tout débuts" },
  { id: "frame82", label: "Cadre 82", era: "1982", dm: true, hint: "Boîte à rythmes de table : petite, sèche, un peu d'écho de studio" },
  { id: "build83", label: "Chantier 83", era: "1983", dm: true, hint: "Brique, planche, tôle et verre ramassés dehors, passés en 8 bits" },
  { id: "hansa84", label: "Hansa 84", era: "1984", dm: true, hint: "Enclume, bidon, tuyau et chaînes, avec la grande salle coupée net" },
  { id: "black86", label: "Noir 86", era: "1986", dm: true, hint: "Portière, étincelle, pneu et grande nef : lourd et lointain" },
  { id: "mass87", label: "Foule 87", era: "1987", dm: true, hint: "Batterie de stade, caisse claire énorme, métal brossé" },
  { id: "violator90", label: "Violator 90", era: "1990", dm: true, hint: "Grosse caisse sèche et profonde, claquements serrés, petits bois" },
  { id: "devotion93", label: "Dévotion 93", era: "1993", dm: true, hint: "Batterie jouée dans une grande pièce, peaux qui résonnent" },
  { id: "ultra97", label: "Ultra 97", era: "1997", dm: true, hint: "Boucle poussiéreuse, grain de vinyle, grosse caisse molle" },
  { id: "excite01", label: "Exciter 01", era: "2001", dm: true, hint: "Minuscule : clics, peau, souffle et basse ronde" },
  { id: "angel05", label: "Ange 05", era: "2005", dm: true, hint: "Analogique saturé, bruit blanc taillé au couteau" },
  { id: "universe09", label: "Univers 09", era: "2009", dm: true, hint: "Vieilles boîtes à rythmes et tambours électriques en caoutchouc" },
  { id: "delta13", label: "Delta 13", era: "2013", dm: true, hint: "Tout au synthé modulaire : coups secs, bruit et basse" },
  { id: "spirit17", label: "Esprit 17", era: "2017", dm: true, hint: "Pas sur le sol, claquements de main, caisse militaire" },
  { id: "memento23", label: "Memento 23", era: "2023", dm: true, hint: "Motorique : grosse caisse feutrée, ressorts et machines qui grincent" },
];
export const DM_KIT: Record<number, DrumKitId> = Object.fromEntries(DRUM_KITS.filter((k) => k.dm).map((k) => [+k.era, k.id])); // one for each album
// frequencies in Hz, times in seconds, levels 0..1
interface Voice {
  body?: [hz: number, start: number, sweep: number, decay: number, level: number, shape?: 0 | 1 | 2][]; // sine, triangle, square; it starts at hz × start and falls
  noise?: [low: number, high: number, decay: number, level: number, sweepTo?: number][];
  metal?: [hz: number, ratios: readonly number[], decay: number, level: number][]; // each partial shorter than the one below
  claps?: number; // hands that do not fall together
  room?: [sec: number, level: number, gated: boolean, low: number, high: number];
  bits?: number; hold?: number; drive?: number; grain?: number;
}
const SKIN = [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5], BAR = [1, 2.76, 5.4, 8.93, 13.3], PIPE = [1, 1.47, 2.09, 2.56, 3.39, 4.12], HAT = [1, 1.342, 1.523, 1.957, 2.631, 3.297, 4.1, 5.03], SHEET = Array.from({ length: 26 }, (_, i) => 1 + i * 0.71 + ((i * 37) % 11) * 0.083);
// kick, snare, clap, rim or bell, closed hat, open hat, tom, cymbal
const KITS: Record<DrumKitId, Voice[]> = {
  "808": [{ body: [[48, 2.7, 0.016, 0.62, 1]], noise: [[900, 3500, 0.008, 0.12]] }, { body: [[178, 1.12, 0.03, 0.13, 0.7], [331, 1.1, 0.02, 0.07, 0.45]], noise: [[1500, 9000, 0.17, 0.5]] }, { noise: [[850, 1900, 0.2, 1]], claps: 4 }, { metal: [[540, [1, 1.482, 2.96, 4.45], 0.16, 0.8]], drive: 0.35 }, { metal: [[3150, HAT, 0.05, 0.5]], noise: [[8000, 16000, 0.045, 0.3]] }, { metal: [[3150, HAT, 0.34, 0.5]], noise: [[8000, 16000, 0.3, 0.3]] }, { body: [[112, 1.45, 0.05, 0.38, 1]], noise: [[300, 1100, 0.05, 0.08]] }, { metal: [[2300, HAT, 1.1, 0.5]], noise: [[4500, 14000, 0.9, 0.3]] }],
  "909": [{ body: [[51, 4.6, 0.024, 0.34, 1]], noise: [[1800, 7000, 0.006, 0.3]], drive: 0.35 }, { body: [[186, 1.7, 0.022, 0.12, 0.7, 1]], noise: [[1100, 8500, 0.19, 0.6], [4500, 14000, 0.08, 0.3]], drive: 0.15 }, { noise: [[950, 2600, 0.19, 1], [3000, 9000, 0.09, 0.3]], claps: 4 }, { metal: [[485, [1, 2.09, 3.3], 0.03, 1]], noise: [[2500, 9000, 0.01, 0.5]], drive: 0.5 }, { metal: [[3700, HAT, 0.045, 0.45]], noise: [[8500, 17000, 0.05, 0.45]], bits: 6 }, { metal: [[3700, HAT, 0.3, 0.45]], noise: [[8000, 17000, 0.32, 0.45]], bits: 6 }, { body: [[126, 1.8, 0.04, 0.32, 1, 1]], noise: [[500, 3500, 0.03, 0.2]], drive: 0.15 }, { metal: [[2900, SHEET, 1.2, 0.45]], noise: [[5000, 16000, 1, 0.4]], bits: 6 }],
  linn: [{ body: [[61, 1.9, 0.02, 0.17, 1]], noise: [[1200, 4200, 0.008, 0.42]], bits: 8, hold: 2 }, { body: [[204, 1.25, 0.02, 0.1, 0.8, 1]], noise: [[1500, 6200, 0.16, 0.75]], bits: 8, hold: 2 }, { noise: [[1100, 3400, 0.13, 1]], claps: 5, bits: 8, hold: 2 }, { metal: [[820, [1, 1.504, 2.7], 0.14, 0.9]], bits: 8, hold: 2 }, { noise: [[6500, 13500, 0.04, 0.8]], metal: [[4100, HAT, 0.03, 0.25]], bits: 8, hold: 2 }, { noise: [[6000, 13500, 0.3, 0.8]], metal: [[4100, HAT, 0.26, 0.25]], bits: 8, hold: 2 }, { body: [[158, 1.35, 0.05, 0.3, 1]], noise: [[700, 3000, 0.02, 0.2]], bits: 8, hold: 2 }, { noise: [[4200, 13000, 0.9, 0.7]], metal: [[2500, SHEET, 0.9, 0.35]], bits: 8, hold: 2 }],
  dmx: [{ body: [[55, 2.4, 0.026, 0.23, 1, 1]], noise: [[700, 3200, 0.012, 0.35]], drive: 0.4, bits: 8, hold: 2 }, { body: [[176, 1.4, 0.03, 0.14, 0.85, 1]], noise: [[900, 5600, 0.21, 0.8]], drive: 0.35, bits: 8, hold: 2 }, { noise: [[900, 2800, 0.17, 1]], claps: 4, drive: 0.3, bits: 8, hold: 2 }, { metal: [[1650, [1, 1.31, 2.2], 0.05, 1]], bits: 8, hold: 2 }, { noise: [[5500, 12500, 0.055, 1]], bits: 8, hold: 3 }, { noise: [[5200, 12500, 0.34, 1]], bits: 8, hold: 3 }, { body: [[138, 1.6, 0.07, 0.34, 1, 1]], noise: [[400, 2400, 0.05, 0.25]], drive: 0.3, bits: 8, hold: 2 }, { noise: [[3600, 12000, 1, 0.8]], metal: [[2100, SHEET, 0.9, 0.3]], bits: 8, hold: 3 }],
  house: [{ body: [[53, 3.6, 0.028, 0.27, 1]], noise: [[1500, 5200, 0.007, 0.3]], drive: 0.8 }, { body: [[192, 1.5, 0.02, 0.09, 0.6, 1]], noise: [[1300, 6500, 0.16, 0.8]], drive: 0.6 }, { noise: [[1000, 2900, 0.21, 1]], claps: 5, drive: 0.7, room: [0.16, 0.25, false, 700, 4500] }, { metal: [[640, [1, 1.482, 2.4], 0.09, 1]], drive: 0.5 }, { noise: [[7200, 12500, 0.05, 1]], drive: 0.4 }, { noise: [[6200, 12500, 0.28, 1]], drive: 0.4 }, { body: [[146, 1.7, 0.04, 0.24, 1, 1]], drive: 0.6 }, { noise: [[3800, 11500, 1.1, 1]], metal: [[2700, SHEET, 0.8, 0.3]], drive: 0.4 }],
  industrial: [{ body: [[49, 5.2, 0.03, 0.3, 1, 1]], noise: [[600, 6000, 0.02, 0.5]], drive: 1.6 }, { body: [[168, 2, 0.02, 0.1, 0.7, 2]], noise: [[700, 7500, 0.22, 0.9]], metal: [[410, BAR, 0.16, 0.4]], drive: 1.4 }, { noise: [[700, 4200, 0.14, 1]], claps: 3, drive: 1.5, bits: 6 }, { metal: [[730, PIPE, 0.12, 1]], drive: 1.2 }, { noise: [[5000, 15000, 0.05, 1]], metal: [[2600, HAT, 0.05, 0.6]], drive: 1.2, bits: 5 }, { noise: [[4200, 15000, 0.26, 1]], metal: [[2600, HAT, 0.24, 0.6]], drive: 1.2, bits: 5 }, { body: [[94, 2.6, 0.05, 0.36, 1, 1]], metal: [[188, SKIN, 0.2, 0.3]], drive: 1.3 }, { metal: [[620, SHEET, 1, 1]], noise: [[2500, 14000, 0.7, 0.5]], drive: 1 }],
  // tubes and transistors of a living room: small, woody, in the middle
  cr78: [{ body: [[62, 1.5, 0.018, 0.16, 1]], noise: [[500, 1400, 0.005, 0.1]] }, { body: [[238, 1.08, 0.02, 0.06, 0.7]], noise: [[2600, 9000, 0.11, 0.7]] }, { metal: [[5400, HAT, 0.09, 0.5]], noise: [[7000, 15000, 0.12, 0.6]], grain: 90 }, { body: [[1780, 1, 0.01, 0.03, 1], [2530, 1, 0.01, 0.022, 0.5]] }, { metal: [[4600, HAT, 0.03, 0.7]], noise: [[9000, 16000, 0.03, 0.3]] }, { noise: [[3200, 8200, 0.24, 1]], grain: 34 }, { body: [[212, 1.12, 0.03, 0.19, 1]] }, { metal: [[3900, HAT, 0.7, 0.8]], noise: [[6500, 14000, 0.5, 0.25]] }],
  kr55: [{ body: [[70, 1.35, 0.014, 0.13, 1]], noise: [[700, 1800, 0.004, 0.08]] }, { body: [[195, 1.15, 0.015, 0.05, 0.4]], noise: [[2300, 12000, 0.13, 1]] }, { noise: [[1900, 6500, 0.075, 1]], claps: 2 }, { body: [[2100, 1, 0.01, 0.028, 1]], metal: [[1050, [1, 2.4], 0.03, 0.4]] }, { noise: [[9000, 17000, 0.026, 1]], metal: [[6100, HAT, 0.02, 0.35]] }, { noise: [[7600, 17000, 0.17, 1]], metal: [[6100, HAT, 0.14, 0.35]] }, { body: [[178, 1.2, 0.04, 0.24, 1]] }, { noise: [[5200, 15000, 0.85, 1]], metal: [[4700, HAT, 0.6, 0.35]] }],
  arpkr: [{ body: [[52, 5.6, 0.03, 0.21, 1, 1]], noise: [[250, 1200, 0.01, 0.15]], drive: 0.3 }, { body: [[205, 1.2, 0.015, 0.05, 0.3]], noise: [[1900, 10500, 0.17, 1]], room: [0.14, 0.2, false, 700, 6000] }, { noise: [[1200, 9000, 0.1, 1, 500]] }, { body: [[640, 3.2, 0.012, 0.05, 1, 1]] }, { noise: [[8600, 16000, 0.038, 1]] }, { noise: [[7000, 16000, 0.22, 1, 11000]] }, { body: [[94, 6.5, 0.1, 0.34, 1]] }, { noise: [[1500, 13000, 0.95, 1, 500]] }],
  dr55: [{ body: [[78, 1.6, 0.012, 0.1, 1]] }, { noise: [[1500, 8800, 0.09, 1]], body: [[260, 1.1, 0.01, 0.035, 0.35]] }, { noise: [[2400, 7000, 0.055, 1]] }, { body: [[1420, 1, 0.01, 0.022, 1, 1]] }, { noise: [[10500, 18000, 0.02, 1]] }, { noise: [[9200, 18000, 0.12, 1]] }, { body: [[190, 1.5, 0.03, 0.13, 1, 1]] }, { noise: [[6200, 18000, 0.5, 1]] }],
  tr606: [{ body: [[60, 2, 0.02, 0.17, 1], [118, 1.6, 0.012, 0.05, 0.4]], noise: [[1000, 2600, 0.004, 0.15]] }, { body: [[196, 1.35, 0.02, 0.07, 0.8]], noise: [[2800, 11500, 0.12, 0.6]] }, { noise: [[1300, 3300, 0.13, 1]], claps: 3 }, { metal: [[1900, [1, 1.61], 0.028, 1]] }, { metal: [[4950, HAT, 0.04, 1]], noise: [[9500, 17000, 0.035, 0.18]] }, { metal: [[4950, HAT, 0.24, 1]], noise: [[9500, 17000, 0.2, 0.18]] }, { body: [[142, 1.5, 0.045, 0.24, 1]], noise: [[600, 1600, 0.03, 0.06]] }, { metal: [[3350, HAT, 0.8, 1]], noise: [[7000, 15000, 0.4, 0.2]] }],
  sdsv: [{ body: [[54, 3.4, 0.045, 0.24, 1, 1]], noise: [[300, 2600, 0.02, 0.35]] }, { body: [[175, 2.7, 0.07, 0.2, 0.8, 1]], noise: [[900, 7000, 0.22, 0.85]], drive: 0.25 }, { noise: [[700, 6000, 0.17, 1, 900]], body: [[320, 2.2, 0.05, 0.08, 0.3, 1]] }, { body: [[540, 2.5, 0.025, 0.08, 1, 1]] }, { metal: [[5600, HAT, 0.05, 0.8]], noise: [[7500, 15000, 0.045, 0.6]] }, { metal: [[5600, HAT, 0.33, 0.8]], noise: [[6800, 15000, 0.3, 0.6]] }, { body: [[98, 3.1, 0.16, 0.55, 1, 1]], noise: [[400, 2200, 0.08, 0.22]] }, { noise: [[2000, 14000, 1.2, 1, 3500]], metal: [[2800, HAT, 0.8, 0.4]] }],
  drumulator: [{ body: [[66, 2.1, 0.022, 0.19, 1, 1]], noise: [[900, 3600, 0.014, 0.5]], bits: 8, hold: 3, drive: 0.2 }, { body: [[190, 1.35, 0.022, 0.11, 0.7, 1]], metal: [[334, SKIN, 0.07, 0.3]], noise: [[1200, 6800, 0.19, 0.95]], bits: 8, hold: 2 }, { noise: [[1000, 3000, 0.15, 1]], claps: 4, room: [0.18, 0.3, false, 800, 4500], bits: 8, hold: 2 }, { metal: [[1130, SKIN, 0.045, 1]], noise: [[2000, 6000, 0.006, 0.5]], bits: 8, hold: 2 }, { noise: [[5800, 11500, 0.05, 1]], metal: [[3500, HAT, 0.04, 0.35]], bits: 8, hold: 2 }, { noise: [[5000, 11500, 0.36, 1]], metal: [[3500, HAT, 0.3, 0.35]], bits: 8, hold: 2 }, { body: [[124, 1.5, 0.06, 0.34, 1]], metal: [[124, SKIN, 0.16, 0.25]], noise: [[500, 2600, 0.03, 0.3]], bits: 8, hold: 2 }, { noise: [[3300, 11500, 1.1, 0.9]], metal: [[1700, SHEET, 0.9, 0.4]], bits: 8, hold: 2 }],
  linn9000: [{ body: [[57, 1.7, 0.028, 0.26, 1]], noise: [[1500, 5200, 0.01, 0.5]], bits: 9 }, { body: [[176, 1.3, 0.025, 0.13, 0.75, 1]], noise: [[1300, 8200, 0.21, 0.9]], room: [0.2, 0.25, false, 500, 6500], bits: 9 }, { noise: [[900, 4200, 0.2, 1]], claps: 7, bits: 9 }, { metal: [[930, [1, 1.52, 2.9], 0.07, 1]], noise: [[1800, 6000, 0.006, 0.4]], bits: 9 }, { noise: [[7000, 15000, 0.045, 0.9]], metal: [[3850, HAT, 0.04, 0.35]], bits: 9 }, { noise: [[6400, 15000, 0.42, 0.9]], metal: [[3850, HAT, 0.36, 0.35]], bits: 9 }, { body: [[110, 1.45, 0.07, 0.44, 1]], noise: [[600, 3300, 0.03, 0.3]], bits: 9 }, { noise: [[4200, 15000, 1.6, 0.8]], metal: [[2250, SHEET, 1.4, 0.45]], bits: 9 }],
  tr707: [{ body: [[63, 2.6, 0.016, 0.16, 1, 1]], noise: [[2500, 9000, 0.007, 0.55]], bits: 8 }, { body: [[215, 1.5, 0.016, 0.09, 0.85, 1]], noise: [[2200, 11500, 0.14, 0.75]], bits: 8 }, { noise: [[1300, 5200, 0.12, 1]], claps: 4, bits: 8 }, { metal: [[1480, [1, 1.7, 2.6], 0.04, 1]], noise: [[3000, 9000, 0.005, 0.4]], bits: 8 }, { noise: [[8200, 15500, 0.04, 0.8]], metal: [[4300, HAT, 0.045, 0.6]], bits: 6 }, { noise: [[7600, 15500, 0.28, 0.8]], metal: [[4300, HAT, 0.3, 0.6]], bits: 6 }, { body: [[134, 1.7, 0.05, 0.27, 1, 1]], noise: [[900, 4200, 0.02, 0.3]], bits: 8 }, { noise: [[4800, 15500, 1, 0.7]], metal: [[3000, SHEET, 1.1, 0.6]], bits: 6 }],
  tr727: [{ body: [[182, 1.25, 0.02, 0.3, 1]], metal: [[182, SKIN, 0.12, 0.25]], noise: [[800, 3000, 0.01, 0.3]], bits: 8 }, { body: [[398, 1.3, 0.012, 0.13, 1]], metal: [[398, SKIN, 0.07, 0.4]], noise: [[1800, 7000, 0.008, 0.5]], bits: 8 }, { metal: [[560, [1, 1.59, 2.3, 3.4], 0.26, 1]], noise: [[2500, 9000, 0.012, 0.5]], bits: 8 }, { metal: [[905, [1, 2.71, 4.3], 0.17, 1]], noise: [[3000, 9000, 0.004, 0.4]], bits: 8 }, { noise: [[6200, 14500, 0.035, 1]], bits: 8 }, { noise: [[5200, 14500, 0.2, 1]], grain: 55, bits: 8 }, { body: [[255, 1.35, 0.02, 0.18, 1]], metal: [[255, SKIN, 0.1, 0.35]], noise: [[1000, 4000, 0.01, 0.35]], bits: 8 }, { metal: [[2650, [1, 1.13, 1.29, 1.47, 1.66, 1.9, 2.15, 2.4], 1.5, 1]] }],
  sp12: [{ body: [[52, 2.4, 0.03, 0.31, 1, 1]], noise: [[500, 3200, 0.018, 0.5]], drive: 0.7, bits: 7, hold: 2 }, { body: [[168, 1.4, 0.025, 0.12, 0.8, 1]], metal: [[205, SKIN, 0.09, 0.3]], noise: [[900, 7500, 0.18, 1]], drive: 0.6, bits: 7, hold: 2 }, { noise: [[800, 4600, 0.16, 1]], claps: 5, drive: 0.5, bits: 7, hold: 2 }, { metal: [[705, SKIN, 0.05, 1]], noise: [[1500, 7000, 0.008, 0.7]], drive: 0.5, bits: 7, hold: 2 }, { noise: [[4700, 12000, 0.045, 1]], drive: 0.4, bits: 7, hold: 2 }, { noise: [[4000, 12000, 0.27, 1]], metal: [[3100, HAT, 0.2, 0.25]], drive: 0.4, bits: 7, hold: 2 }, { body: [[102, 1.7, 0.06, 0.32, 1, 1]], noise: [[400, 2600, 0.04, 0.35]], drive: 0.6, bits: 7, hold: 2 }, { noise: [[3000, 12000, 0.9, 1]], metal: [[2050, SHEET, 0.8, 0.35]], drive: 0.4, bits: 7, hold: 2 }],
  r8: [{ body: [[50, 2.9, 0.026, 0.33, 1]], metal: [[92, SKIN, 0.09, 0.2]], noise: [[2600, 8500, 0.006, 0.45]], room: [0.24, 0.14, false, 80, 3000] }, { metal: [[186, SKIN, 0.13, 0.6]], body: [[186, 1.3, 0.02, 0.1, 0.5]], noise: [[2000, 13500, 0.17, 0.85]], room: [0.3, 0.3, false, 500, 9000] }, { noise: [[1400, 6800, 0.14, 1]], claps: 6, room: [0.26, 0.35, false, 800, 8500] }, { metal: [[1680, BAR, 0.06, 1]], noise: [[3500, 11000, 0.005, 0.5]], room: [0.2, 0.15, false, 900, 8000] }, { noise: [[8400, 18000, 0.045, 0.8]], metal: [[3300, HAT, 0.05, 0.5]] }, { noise: [[7000, 18000, 0.45, 0.8]], metal: [[3300, HAT, 0.42, 0.5]] }, { metal: [[108, SKIN, 0.42, 0.7]], body: [[108, 1.35, 0.06, 0.4, 0.8]], noise: [[700, 4200, 0.015, 0.4]], room: [0.36, 0.2, false, 90, 4200] }, { noise: [[4600, 18000, 2, 0.7]], metal: [[2450, SHEET, 2, 0.55]], room: [0.5, 0.12, false, 1500, 11000] }],
  // small synthesizers playing the drums: zaps, blips, breath
  speak81: [{ body: [[64, 7, 0.02, 0.15, 1, 1]], noise: [[400, 1800, 0.01, 0.2]] }, { noise: [[1000, 7500, 0.14, 0.9]], body: [[238, 1.9, 0.03, 0.05, 0.35]] }, { noise: [[1700, 2900, 0.1, 1]], claps: 3 }, { body: [[1180, 1.35, 0.012, 0.045, 1, 2]] }, { noise: [[8200, 17000, 0.03, 1]] }, { noise: [[6800, 17000, 0.2, 1]] }, { body: [[118, 5.4, 0.075, 0.3, 1]], noise: [[900, 3000, 0.02, 0.12]] }, { noise: [[2600, 9500, 0.75, 1, 700]] }],
  // a flight case kicked, an anvil, a pipe, a chain, a steam valve, an oil drum, a sheet of metal; the big room of Hansa cut short
  hansa84: [{ body: [[56, 2.6, 0.03, 0.24, 1]], metal: [[143, SKIN, 0.13, 0.28]], noise: [[300, 2600, 0.022, 0.5]], room: [0.2, 0.32, true, 120, 2600] }, { body: [[172, 1.3, 0.03, 0.12, 0.5, 1]], noise: [[900, 7800, 0.13, 0.7]], metal: [[523, BAR, 0.2, 0.32]], room: [0.29, 0.62, true, 350, 7500] }, { metal: [[688, BAR, 0.5, 0.9], [702, [1, 2.71, 5.2], 0.42, 0.5]], noise: [[2500, 9500, 0.012, 0.7]], room: [0.24, 0.3, true, 700, 8000] }, { metal: [[846, PIPE, 0.42, 1]], noise: [[1800, 7000, 0.008, 0.5]], room: [0.2, 0.2, true, 600, 6000] }, { noise: [[4300, 12500, 0.085, 0.9]], metal: [[3300, PIPE, 0.06, 0.4]], grain: 190 }, { noise: [[2400, 11500, 0.42, 1, 6500]], metal: [[2700, PIPE, 0.12, 0.2]] }, { metal: [[91, SKIN, 0.5, 1], [214, PIPE, 0.3, 0.35]], noise: [[250, 3000, 0.025, 0.5]], room: [0.32, 0.36, true, 90, 3200] }, { metal: [[312, SHEET, 1.7, 1]], noise: [[1500, 9000, 0.12, 0.5]], room: [0.5, 0.25, false, 500, 8000] }],
  violator90: [{ body: [[53, 3.9, 0.02, 0.27, 1]], noise: [[2300, 6800, 0.005, 0.42]], drive: 0.45 }, { body: [[187, 1.5, 0.018, 0.09, 0.7, 1]], noise: [[1600, 10500, 0.14, 0.8]], room: [0.1, 0.42, true, 900, 9500], drive: 0.2, bits: 12 }, { noise: [[1250, 4200, 0.12, 1], [5000, 12000, 0.05, 0.3]], claps: 6, room: [0.12, 0.3, true, 900, 7000], bits: 12 }, { metal: [[1260, [1, 1.93, 3.11], 0.045, 1]], noise: [[2000, 7000, 0.006, 0.4]] }, { noise: [[8800, 17000, 0.032, 0.9]], metal: [[4700, HAT, 0.03, 0.3]], bits: 12 }, { noise: [[7600, 17000, 0.21, 0.9]], metal: [[4700, HAT, 0.19, 0.3]], bits: 12 }, { body: [[121, 2.3, 0.085, 0.36, 1]], noise: [[700, 5200, 0.09, 0.3]], room: [0.14, 0.2, true, 200, 4000] }, { metal: [[3400, SHEET, 1.5, 0.5]], noise: [[6000, 16000, 1.1, 0.5]], bits: 12 }],
  devotion93: [{ body: [[59, 1.8, 0.022, 0.24, 1]], metal: [[84, SKIN, 0.16, 0.22]], noise: [[1500, 5200, 0.009, 0.4]], room: [0.42, 0.3, false, 60, 3200], drive: 0.25 }, { metal: [[198, SKIN, 0.17, 0.65]], noise: [[1300, 9500, 0.2, 0.8]], room: [0.55, 0.36, false, 250, 6500], drive: 0.2 }, { metal: [[4200, HAT, 0.11, 0.5]], noise: [[5200, 14000, 0.1, 0.6]], grain: 120, room: [0.3, 0.12, false, 2000, 9000] }, { metal: [[412, [1, 1.7, 2.9, 4.4], 0.07, 1]], noise: [[1500, 6000, 0.01, 0.6]], room: [0.4, 0.2, false, 400, 5000] }, { noise: [[5200, 14500, 0.07, 0.9]], metal: [[2950, HAT, 0.06, 0.4]] }, { noise: [[4300, 14500, 0.55, 0.9]], metal: [[2950, HAT, 0.5, 0.4]] }, { metal: [[83, SKIN, 0.6, 1]], body: [[83, 1.25, 0.05, 0.5, 0.6]], noise: [[400, 2600, 0.02, 0.4]], room: [0.6, 0.28, false, 70, 2600] }, { metal: [[1900, SHEET, 2.2, 0.7]], noise: [[3200, 15000, 1.7, 0.6]], room: [0.7, 0.2, false, 1500, 9000] }],
  frame82: [{ body: [[58, 2.2, 0.02, 0.16, 1]], noise: [[900, 2600, 0.006, 0.2]] }, { body: [[210, 1.3, 0.02, 0.08, 0.6]], noise: [[1800, 8000, 0.12, 0.8]] }, { noise: [[1400, 3600, 0.11, 1]], claps: 3, room: [0.16, 0.2, false, 800, 5000] }, { metal: [[1720, [1, 1.5], 0.03, 1]] }, { noise: [[7800, 15000, 0.04, 1]] }, { noise: [[6600, 15000, 0.24, 1]] }, { body: [[150, 1.9, 0.06, 0.22, 1]] }, { noise: [[4200, 13000, 0.9, 1]], metal: [[3100, HAT, 0.5, 0.3]] }],
  build83: [{ body: [[62, 2, 0.03, 0.2, 1]], metal: [[118, SKIN, 0.1, 0.35]], noise: [[250, 2200, 0.03, 0.5]], bits: 8, hold: 2 }, { metal: [[340, SKIN, 0.1, 0.6]], noise: [[800, 5600, 0.15, 0.9]], room: [0.2, 0.45, true, 400, 5200], bits: 8, hold: 2 }, { metal: [[910, SHEET, 0.3, 0.8]], noise: [[1500, 7000, 0.03, 0.6]], bits: 8, hold: 2 }, { metal: [[1340, BAR, 0.16, 1]], noise: [[2500, 7000, 0.006, 0.5]], bits: 8, hold: 2 }, { noise: [[4800, 11000, 0.05, 1]], metal: [[3900, PIPE, 0.05, 0.5]], bits: 8, hold: 2 }, { noise: [[3600, 11000, 0.3, 1]], grain: 140, bits: 8, hold: 2 }, { metal: [[128, PIPE, 0.4, 1]], noise: [[300, 1800, 0.03, 0.5]], bits: 8, hold: 2 }, { metal: [[2300, SHEET, 1.1, 0.8]], noise: [[4000, 11000, 0.4, 0.5]], grain: 60, bits: 8, hold: 2 }],
  black86: [{ body: [[50, 2.4, 0.035, 0.34, 1]], metal: [[96, SKIN, 0.18, 0.3]], noise: [[200, 1700, 0.03, 0.5]], room: [0.5, 0.26, false, 60, 1800] }, { body: [[164, 1.4, 0.03, 0.12, 0.6, 1]], noise: [[700, 6500, 0.2, 0.9]], room: [0.6, 0.5, false, 300, 5200] }, { noise: [[2600, 9500, 0.09, 1, 1200]], metal: [[1500, SHEET, 0.14, 0.4]], room: [0.5, 0.35, false, 600, 7000] }, { metal: [[610, PIPE, 0.24, 1]], room: [0.5, 0.25, false, 400, 5000] }, { noise: [[5600, 12500, 0.05, 1]], bits: 12 }, { noise: [[3200, 12500, 0.4, 1, 5000]], bits: 12 }, { metal: [[74, SKIN, 0.7, 1]], body: [[74, 1.4, 0.06, 0.5, 0.6]], room: [0.8, 0.3, false, 60, 2200] }, { metal: [[240, SHEET, 2.2, 1]], noise: [[1200, 9000, 0.3, 0.4]], room: [0.9, 0.24, false, 200, 5200] }],
  mass87: [{ body: [[55, 3, 0.024, 0.3, 1]], noise: [[1600, 5600, 0.008, 0.45]], room: [0.22, 0.2, true, 80, 3200], drive: 0.3 }, { body: [[181, 1.5, 0.024, 0.14, 0.8, 1]], noise: [[1100, 9500, 0.24, 1]], room: [0.34, 0.75, true, 400, 8500], drive: 0.2 }, { noise: [[1100, 5200, 0.16, 1]], claps: 5, room: [0.3, 0.5, true, 700, 7000] }, { metal: [[980, BAR, 0.14, 1]], room: [0.2, 0.2, true, 600, 6000] }, { noise: [[7000, 15000, 0.045, 1]], metal: [[3600, HAT, 0.04, 0.4]] }, { noise: [[5600, 15000, 0.32, 1]], metal: [[3600, HAT, 0.28, 0.4]] }, { body: [[104, 1.9, 0.07, 0.42, 1]], noise: [[500, 3600, 0.04, 0.3]], room: [0.34, 0.5, true, 100, 3200] }, { metal: [[2600, SHEET, 2, 0.7]], noise: [[3600, 15000, 1.5, 0.7]] }],
  ultra97: [{ body: [[56, 1.7, 0.03, 0.26, 1]], noise: [[700, 3200, 0.014, 0.35]], drive: 0.9, bits: 10, hold: 2 }, { metal: [[212, SKIN, 0.12, 0.6]], noise: [[1000, 7000, 0.18, 0.9]], room: [0.24, 0.3, false, 300, 5000], drive: 0.8, bits: 10, hold: 2 }, { noise: [[900, 4200, 0.18, 1]], claps: 3, drive: 0.9, bits: 9 }, { metal: [[520, SKIN, 0.05, 1]], noise: [[1500, 5000, 0.01, 0.6]], drive: 0.7, bits: 10 }, { noise: [[4200, 10500, 0.055, 1]], drive: 0.6, bits: 9, hold: 2 }, { noise: [[3400, 10500, 0.4, 1]], drive: 0.6, bits: 9, hold: 2 }, { body: [[92, 1.6, 0.06, 0.34, 1]], noise: [[300, 2000, 0.05, 0.4]], drive: 0.9 }, { noise: [[2800, 10500, 1.4, 1]], metal: [[1800, SHEET, 1.2, 0.4]], drive: 0.6, bits: 9 }],
  excite01: [{ body: [[47, 1.8, 0.02, 0.24, 1]] }, { noise: [[2400, 11000, 0.045, 1]], metal: [[430, SKIN, 0.03, 0.3]] }, { noise: [[1700, 5200, 0.06, 1]], claps: 2 }, { metal: [[2400, [1, 1.7], 0.012, 1]] }, { noise: [[9500, 18000, 0.012, 1]] }, { noise: [[8000, 18000, 0.1, 1]] }, { body: [[132, 1.3, 0.03, 0.13, 1]], noise: [[700, 2600, 0.01, 0.3]] }, { noise: [[6000, 17000, 0.7, 1, 2400]] }],
  angel05: [{ body: [[50, 4.4, 0.024, 0.26, 1, 1]], noise: [[900, 5200, 0.012, 0.4]], drive: 1.2 }, { body: [[196, 1.8, 0.02, 0.09, 0.6, 2]], noise: [[1200, 13000, 0.17, 1]], drive: 1 }, { noise: [[2200, 9000, 0.1, 1]], drive: 1.1, room: [0.12, 0.4, true, 900, 9000] }, { body: [[860, 2.2, 0.01, 0.06, 1, 2]], drive: 0.8 }, { noise: [[8600, 16000, 0.035, 1]], drive: 0.8 }, { noise: [[6400, 16000, 0.26, 1]], drive: 0.8 }, { body: [[112, 3.4, 0.06, 0.28, 1, 1]], drive: 1 }, { noise: [[1800, 16000, 1.2, 1, 900]], drive: 0.8 }],
  universe09: [{ body: [[60, 1.7, 0.05, 0.24, 1]], noise: [[500, 1800, 0.008, 0.25]] }, { body: [[230, 1.7, 0.05, 0.16, 1, 1]], noise: [[2000, 7500, 0.09, 0.5]] }, { noise: [[1000, 2400, 0.15, 1]], claps: 4 }, { body: [[1500, 1, 0.01, 0.035, 1, 2], [2240, 1, 0.01, 0.03, 0.6, 2]] }, { metal: [[5200, HAT, 0.045, 1]] }, { metal: [[5200, HAT, 0.3, 1]] }, { body: [[165, 2.6, 0.1, 0.34, 1]], noise: [[600, 2600, 0.02, 0.25]] }, { metal: [[4100, HAT, 1.1, 0.8]], noise: [[5000, 12000, 0.7, 0.4]] }],
  delta13: [{ body: [[46, 6, 0.018, 0.22, 1]], noise: [[400, 3000, 0.01, 0.3]], drive: 0.7 }, { body: [[250, 3, 0.012, 0.07, 0.9, 1]], noise: [[1400, 12000, 0.1, 0.9]], drive: 0.5 }, { noise: [[3000, 12000, 0.08, 1, 600]], drive: 0.5 }, { body: [[620, 3, 0.008, 0.04, 1]] }, { noise: [[6200, 14000, 0.022, 1]] }, { noise: [[5000, 14000, 0.16, 1, 9000]] }, { body: [[84, 4.5, 0.09, 0.3, 1]], drive: 0.5 }, { noise: [[900, 14000, 0.9, 1, 300]], drive: 0.4 }],
  spirit17: [{ body: [[52, 2.1, 0.03, 0.28, 1]], metal: [[70, SKIN, 0.2, 0.4]], noise: [[300, 2400, 0.03, 0.5]], room: [0.3, 0.26, false, 70, 2600] }, { metal: [[236, SKIN, 0.09, 0.6]], noise: [[1700, 9500, 0.22, 1]], grain: 320, room: [0.3, 0.3, false, 400, 7000] }, { noise: [[900, 3400, 0.12, 1]], claps: 8, room: [0.4, 0.4, false, 500, 5000] }, { metal: [[760, SKIN, 0.05, 1]], noise: [[1800, 5000, 0.008, 0.6]] }, { noise: [[6000, 13500, 0.05, 1]] }, { noise: [[4600, 13500, 0.36, 1]] }, { metal: [[96, SKIN, 0.4, 1]], noise: [[250, 1800, 0.05, 0.6]], room: [0.4, 0.3, false, 80, 2400] }, { metal: [[1500, SHEET, 1.8, 0.7]], noise: [[2600, 13500, 1.2, 0.6]] }],
  memento23: [{ body: [[49, 2.4, 0.03, 0.25, 1]], noise: [[200, 1400, 0.02, 0.3]], drive: 0.4 }, { body: [[172, 1.5, 0.03, 0.1, 0.7, 1]], noise: [[900, 5200, 0.14, 0.9]], drive: 0.6, bits: 12 }, { metal: [[1180, [1, 1.08, 2.3, 2.41, 3.9], 0.26, 0.8]], noise: [[1500, 6000, 0.05, 0.6]], room: [0.4, 0.3, false, 500, 5000] }, { metal: [[388, [1, 1.05, 1.98, 3.1], 0.3, 1]], drive: 0.7 }, { noise: [[5000, 11000, 0.04, 1]], drive: 0.4, bits: 11 }, { noise: [[3800, 11000, 0.3, 1]], drive: 0.4, bits: 11 }, { body: [[78, 1.6, 0.08, 0.4, 1]], metal: [[156, SKIN, 0.2, 0.3]], room: [0.5, 0.26, false, 60, 2200] }, { metal: [[420, SHEET, 2, 0.8]], noise: [[1500, 10000, 0.9, 0.5]], drive: 0.4 }],
  // skins, wood and brass: the acoustic kits of lib/worldBeats.ts
  rock: [
    { body: [[54, 2.2, 0.028, 0.26, 1]], metal: [[68, SKIN, 0.18, 0.38]], noise: [[320, 2600, 0.028, 0.48]], room: [0.32, 0.25, false, 70, 2600] },
    { body: [[185, 1.2, 0.04, 0.12, 0.35]], metal: [[238, SKIN, 0.09, 0.62]], noise: [[1650, 9600, 0.23, 1]], room: [0.32, 0.3, false, 400, 7200] },
    { claps: 4, noise: [[1200, 7500, 0.1, 0.85]], body: [[420, 1, 0.02, 0.04, 0.15]], room: [0.3, 0.3, false, 300, 7000] },
    { metal: [[420, PIPE, 0.035, 0.7]], noise: [[1800, 7000, 0.025, 0.5]], body: [[680, 1.2, 0.01, 0.03, 0.2]], room: [0.25, 0.22, false, 400, 6000] },
    { metal: [[5200, HAT, 0.045, 1]], noise: [[6000, 15000, 0.03, 0.18]], room: [0.22, 0.18, false, 1000, 9000] },
    { metal: [[4800, HAT, 0.28, 0.9]], noise: [[6000, 15000, 0.22, 0.25]], room: [0.4, 0.22, false, 800, 9000] },
    { body: [[112, 1.8, 0.06, 0.32, 0.9]], metal: [[110, SKIN, 0.16, 0.42]], noise: [[240, 1800, 0.035, 0.36]], room: [0.45, 0.28, false, 80, 3500] },
    { metal: [[430, SHEET, 1.55, 1]], noise: [[4200, 15000, 0.85, 0.35]], room: [0.6, 0.26, false, 200, 9000] }
  ],
  stade: [
    { body: [[48, 2.4, 0.035, 0.32, 1]], metal: [[62, SKIN, 0.22, 0.45]], noise: [[260, 2200, 0.03, 0.55]], room: [1.5, 0.42, false, 40, 5000] },
    { body: [[190, 1.15, 0.04, 0.1, 0.3]], metal: [[242, SKIN, 0.1, 0.65]], noise: [[1550, 9200, 0.2, 1]], room: [1.2, 0.4, false, 300, 7000] },
    { claps: 6, noise: [[1000, 7000, 0.11, 0.9]], room: [1.1, 0.38, false, 250, 7000] },
    { metal: [[560, BAR, 0.06, 0.7]], noise: [[1800, 6500, 0.03, 0.35]], room: [1, 0.34, false, 400, 6000] },
    { metal: [[5000, HAT, 0.05, 1]], noise: [[6200, 15000, 0.035, 0.2]], room: [0.9, 0.3, false, 1000, 9000] },
    { metal: [[4550, HAT, 0.32, 0.9]], noise: [[6200, 15000, 0.26, 0.28]], room: [1, 0.32, false, 800, 9000] },
    { body: [[98, 1.9, 0.07, 0.36, 0.9]], metal: [[96, SKIN, 0.18, 0.45]], noise: [[220, 1600, 0.04, 0.4]], room: [1.3, 0.38, false, 60, 4000] },
    { metal: [[380, SHEET, 1.8, 1]], noise: [[3800, 15000, 1.2, 0.4]], room: [1.8, 0.42, false, 150, 10000] }
  ],
  garage: [
    { body: [[60, 2, 0.025, 0.22, 1]], metal: [[78, SKIN, 0.14, 0.35]], noise: [[380, 2800, 0.025, 0.45]], room: [0.2, 0.22, false, 90, 3200] },
    { body: [[205, 1.18, 0.035, 0.11, 0.3]], metal: [[255, SKIN, 0.085, 0.58]], noise: [[1800, 10000, 0.18, 0.95]], room: [0.22, 0.24, false, 450, 7000] },
    { metal: [[6400, HAT, 0.09, 0.8]], noise: [[5000, 14000, 0.08, 0.45]], room: [0.24, 0.22, false, 500, 8000] },
    { metal: [[520, PIPE, 0.03, 0.72]], noise: [[2000, 8000, 0.02, 0.55]], body: [[760, 1.1, 0.01, 0.025, 0.22]], room: [0.16, 0.18, false, 600, 6000] },
    { metal: [[5600, HAT, 0.04, 0.95]], noise: [[6500, 15000, 0.025, 0.16]], room: [0.14, 0.16, false, 1200, 9000] },
    { metal: [[5100, HAT, 0.24, 0.88]], noise: [[6500, 15000, 0.2, 0.22]], room: [0.26, 0.18, false, 900, 9000] },
    { body: [[125, 1.7, 0.05, 0.28, 0.88]], metal: [[122, SKIN, 0.14, 0.4]], noise: [[260, 1900, 0.03, 0.32]], room: [0.28, 0.22, false, 90, 3600] },
    { metal: [[500, SHEET, 1.2, 0.95]], noise: [[5000, 15000, 0.65, 0.32]], room: [0.4, 0.22, false, 250, 9000] }
  ],
  balais: [
    { body: [[58, 1.9, 0.03, 0.2, 0.8]], metal: [[72, SKIN, 0.12, 0.25]], noise: [[300, 2000, 0.025, 0.3]], room: [0.38, 0.22, false, 80, 4500] },
    { body: [[175, 1.2, 0.03, 0.08, 0.2]], metal: [[230, SKIN, 0.07, 0.35]], noise: [[1400, 8000, 0.13, 0.65]], grain: 22, room: [0.4, 0.24, false, 300, 6000] },
    { metal: [[6200, HAT, 0.07, 0.55]], noise: [[4500, 13000, 0.09, 0.35]], grain: 32, room: [0.36, 0.22, false, 450, 7000] },
    { metal: [[460, PIPE, 0.025, 0.6]], noise: [[1600, 6000, 0.018, 0.4]], body: [[700, 1.1, 0.008, 0.02, 0.18]], room: [0.3, 0.2, false, 500, 5000] },
    { metal: [[4300, HAT, 0.05, 0.65]], noise: [[6000, 15000, 0.045, 0.25]], grain: 30, room: [0.35, 0.2, false, 900, 8000] },
    { metal: [[4100, HAT, 0.3, 0.65]], noise: [[6000, 15000, 0.25, 0.25]], room: [0.45, 0.22, false, 700, 8000] },
    { body: [[130, 1.65, 0.055, 0.26, 0.75]], metal: [[126, SKIN, 0.13, 0.32]], noise: [[250, 1700, 0.03, 0.25]], room: [0.42, 0.24, false, 90, 3800] },
    { metal: [[520, SHEET, 1.1, 0.75]], noise: [[4500, 14000, 0.55, 0.22]], room: [0.6, 0.24, false, 300, 9000] }
  ],
  folk: [
    { body: [[64, 1.8, 0.03, 0.2, 0.85]], metal: [[80, SKIN, 0.12, 0.3]], noise: [[350, 2200, 0.025, 0.38]], room: [0.16, 0.18, false, 90, 2800] },
    { body: [[195, 1.15, 0.04, 0.09, 0.25]], metal: [[248, SKIN, 0.075, 0.5]], noise: [[1500, 8000, 0.15, 0.8]], room: [0.18, 0.2, false, 350, 5500] },
    { metal: [[6000, HAT, 0.08, 0.7]], noise: [[4800, 13000, 0.07, 0.4]], room: [0.2, 0.2, false, 420, 7500] },
    { metal: [[500, PIPE, 0.028, 0.62]], noise: [[1900, 6500, 0.02, 0.42]], body: [[740, 1.1, 0.008, 0.022, 0.16]], room: [0.14, 0.16, false, 500, 4500] },
    { metal: [[4700, HAT, 0.04, 0.8]], noise: [[6000, 15000, 0.03, 0.16]], room: [0.13, 0.15, false, 1100, 8000] },
    { metal: [[4500, HAT, 0.22, 0.72]], noise: [[6000, 15000, 0.18, 0.2]], room: [0.2, 0.17, false, 800, 8000] },
    { body: [[135, 1.6, 0.05, 0.25, 0.8]], metal: [[130, SKIN, 0.12, 0.34]], noise: [[260, 1600, 0.03, 0.28]], room: [0.22, 0.2, false, 100, 3200] },
    { metal: [[480, SHEET, 1.05, 0.8]], noise: [[4200, 14000, 0.5, 0.22]], room: [0.32, 0.2, false, 250, 8000] }
  ],
  funk: [
    { body: [[70, 1.8, 0.02, 0.16, 1]], metal: [[92, SKIN, 0.1, 0.28]], noise: [[500, 3000, 0.018, 0.42]], room: [0.1, 0.16, false, 120, 3500] },
    { body: [[210, 1.12, 0.03, 0.08, 0.28]], metal: [[265, SKIN, 0.07, 0.68]], noise: [[1900, 11000, 0.14, 1]], room: [0.11, 0.18, false, 500, 8000] },
    { claps: 5, noise: [[1300, 8200, 0.075, 0.95]], body: [[400, 1, 0.015, 0.03, 0.12]], room: [0.1, 0.18, false, 350, 7500] },
    { metal: [[480, PIPE, 0.022, 0.78]], noise: [[2100, 8500, 0.016, 0.5]], body: [[700, 1.1, 0.008, 0.02, 0.18]], room: [0.09, 0.15, false, 650, 6500] },
    { metal: [[5800, HAT, 0.032, 1]], noise: [[6800, 15000, 0.022, 0.15]], room: [0.08, 0.14, false, 1300, 9500] },
    { metal: [[5300, HAT, 0.18, 0.9]], noise: [[6800, 15000, 0.15, 0.18]], room: [0.15, 0.16, false, 1000, 9500] },
    { body: [[148, 1.55, 0.04, 0.22, 0.85]], metal: [[142, SKIN, 0.11, 0.36]], noise: [[300, 2100, 0.025, 0.3]], room: [0.18, 0.18, false, 110, 3800] },
    { metal: [[560, SHEET, 0.9, 0.85]], noise: [[5500, 15000, 0.45, 0.28]], room: [0.28, 0.18, false, 300, 9500] }
  ],
  reggae: [
    { body: [[44, 2.3, 0.04, 0.3, 1]], metal: [[56, SKIN, 0.2, 0.42]], noise: [[220, 2000, 0.03, 0.4]], room: [0.5, 0.3, false, 50, 3500] },
    { body: [[170, 1.2, 0.035, 0.1, 0.25]], metal: [[225, SKIN, 0.08, 0.45]], noise: [[1400, 8500, 0.16, 0.8]], room: [0.5, 0.3, false, 350, 6500] },
    { claps: 3, noise: [[900, 6000, 0.1, 0.65]], room: [0.5, 0.3, false, 250, 6000] },
    { metal: [[540, BAR, 0.05, 0.62]], noise: [[1600, 6000, 0.025, 0.3]], room: [0.45, 0.28, false, 400, 5500] },
    { metal: [[4600, HAT, 0.055, 0.85]], noise: [[6100, 15000, 0.04, 0.18]], room: [0.4, 0.25, false, 1000, 8500] },
    { metal: [[4200, HAT, 0.36, 0.78]], noise: [[6100, 15000, 0.28, 0.22]], room: [0.55, 0.28, false, 800, 8500] },
    { body: [[105, 1.85, 0.06, 0.34, 0.85]], metal: [[102, SKIN, 0.16, 0.4]], noise: [[230, 1500, 0.035, 0.32]], room: [0.6, 0.3, false, 70, 3500] },
    { metal: [[400, SHEET, 1.35, 0.9]], noise: [[3600, 14000, 0.7, 0.3]], room: [0.75, 0.3, false, 200, 8500] }
  ],
  samba: [
    { body: [[50, 2, 0.035, 0.3, 1]], metal: [[66, SKIN, 0.2, 0.45]], noise: [[280, 2300, 0.03, 0.45]], room: [0.5, 0.28, false, 55, 4500] },
    { body: [[200, 1.15, 0.035, 0.09, 0.28]], metal: [[255, SKIN, 0.08, 0.6]], noise: [[1700, 10000, 0.17, 1]], room: [0.48, 0.28, false, 380, 7500] },
    { metal: [[5900, HAT, 0.075, 0.85]], noise: [[4500, 13000, 0.065, 0.5]], body: [[320, 1.4, 0.02, 0.06, 0.25]], room: [0.45, 0.26, false, 400, 7500] },
    { metal: [[620, BAR, 0.09, 0.7], [880, BAR, 0.07, 0.5]], noise: [[1700, 6500, 0.02, 0.25]], room: [0.47, 0.27, false, 450, 6500] },
    { grain: 34, noise: [[3200, 11000, 0.09, 0.6]], metal: [[7000, HAT, 0.03, 0.25]], room: [0.4, 0.24, false, 900, 8500] },
    { metal: [[4800, HAT, 0.3, 0.82]], noise: [[6000, 15000, 0.24, 0.22]], room: [0.5, 0.26, false, 850, 9000] },
    { body: [[240, 1.7, 0.03, 0.12, 0.8]], metal: [[260, SKIN, 0.055, 0.55]], noise: [[900, 6500, 0.035, 0.65]], room: [0.32, 0.22, false, 500, 6500] },
    { metal: [[520, SHEET, 1.3, 0.88]], noise: [[4800, 15000, 0.6, 0.3]], room: [0.55, 0.26, false, 250, 9000] }
  ],
  cuba: [
    { body: [[86, 1.9, 0.035, 0.26, 1]], metal: [[92, SKIN, 0.15, 0.45]], noise: [[350, 2600, 0.025, 0.4]], room: [0.5, 0.28, false, 60, 5000] },
    { body: [[210, 1.6, 0.02, 0.08, 0.65]], metal: [[230, SKIN, 0.06, 0.55]], noise: [[1600, 9000, 0.055, 0.95]], room: [0.48, 0.28, false, 450, 7500] },
    { claps: 4, noise: [[1100, 6800, 0.085, 0.85]], room: [0.55, 0.28, false, 300, 7000] },
    { metal: [[1250, PIPE, 0.07, 0.8]], noise: [[2500, 8000, 0.02, 0.25]], room: [0.5, 0.26, false, 700, 7500] },
    { grain: 36, noise: [[3500, 12000, 0.11, 0.65]], metal: [[6800, HAT, 0.025, 0.2]], room: [0.45, 0.25, false, 1000, 9000] },
    { metal: [[4900, HAT, 0.27, 0.8]], noise: [[6200, 15000, 0.22, 0.2]], room: [0.52, 0.26, false, 850, 9000] },
    { body: [[132, 1.75, 0.04, 0.22, 0.9]], metal: [[136, SKIN, 0.13, 0.42]], noise: [[320, 2300, 0.028, 0.36]], room: [0.52, 0.28, false, 80, 4500] },
    { metal: [[465, SHEET, 1.25, 0.86]], noise: [[4300, 15000, 0.55, 0.28]], room: [0.6, 0.27, false, 240, 9000] }
  ],
  afro: [
    { body: [[58, 2.2, 0.04, 0.32, 1]], metal: [[74, SKIN, 0.2, 0.48]], noise: [[300, 2400, 0.03, 0.45]], room: [0.85, 0.32, false, 50, 4200] },
    { body: [[235, 1.5, 0.02, 0.07, 0.55]], metal: [[248, SKIN, 0.055, 0.58]], noise: [[1900, 10000, 0.06, 1]], room: [0.82, 0.3, false, 500, 7500] },
    { claps: 5, noise: [[1200, 7600, 0.09, 0.85]], room: [0.9, 0.32, false, 300, 7000] },
    { metal: [[560, BAR, 0.1, 0.75], [820, BAR, 0.08, 0.55]], noise: [[1700, 6500, 0.02, 0.25]], room: [0.8, 0.3, false, 450, 6500] },
    { grain: 30, noise: [[3000, 11500, 0.1, 0.62]], metal: [[6600, HAT, 0.03, 0.22]], room: [0.75, 0.28, false, 950, 8500] },
    { metal: [[4500, HAT, 0.34, 0.78]], noise: [[6000, 15000, 0.26, 0.2]], room: [0.88, 0.3, false, 800, 8500] },
    { body: [[118, 1.9, 0.06, 0.34, 0.95]], metal: [[124, SKIN, 0.17, 0.45]], noise: [[340, 2400, 0.035, 0.42]], room: [1, 0.32, false, 70, 4200] },
    { metal: [[410, SHEET, 1.5, 0.9]], noise: [[3900, 14500, 0.8, 0.32]], room: [1.2, 0.34, false, 180, 9000] }
  ],
  orient: [
    { body: [[68, 2.1, 0.04, 0.3, 1]], metal: [[84, SKIN, 0.18, 0.42]], noise: [[320, 2500, 0.03, 0.42]], room: [0.55, 0.26, false, 65, 4500] },
    { body: [[260, 1.45, 0.018, 0.055, 0.55]], metal: [[250, SKIN, 0.05, 0.6]], noise: [[2300, 11000, 0.05, 1]], room: [0.5, 0.26, false, 550, 8000] },
    { claps: 4, noise: [[1400, 8000, 0.075, 0.78]], room: [0.52, 0.25, false, 350, 7500] },
    { metal: [[680, PIPE, 0.08, 0.78]], noise: [[2000, 7500, 0.02, 0.25]], room: [0.5, 0.25, false, 600, 7000] },
    { metal: [[7200, HAT, 0.06, 0.85]], noise: [[5500, 14000, 0.05, 0.3]], room: [0.45, 0.24, false, 1200, 9500] },
    { metal: [[5200, HAT, 0.26, 0.82]], noise: [[6200, 15000, 0.21, 0.22]], room: [0.55, 0.26, false, 900, 9500] },
    { metal: [[6100, HAT, 0.12, 0.8]], noise: [[4700, 13500, 0.1, 0.45]], body: [[300, 1.3, 0.02, 0.05, 0.25]], room: [0.6, 0.27, false, 380, 8000] },
    { metal: [[450, SHEET, 1.35, 0.86]], noise: [[4300, 15000, 0.65, 0.3]], room: [0.7, 0.28, false, 240, 9500] }
  ],
  country: [
    { body: [[56, 2.05, 0.03, 0.25, 1]], metal: [[72, SKIN, 0.16, 0.38]], noise: [[330, 2500, 0.026, 0.45]], room: [0.3, 0.24, false, 75, 3200] },
    { body: [[188, 1.18, 0.038, 0.09, 0.28]], metal: [[244, SKIN, 0.085, 0.62]], noise: [[1650, 9500, 0.19, 0.97]], room: [0.32, 0.25, false, 420, 7200] },
    { metal: [[6200, HAT, 0.085, 0.78]], noise: [[5000, 13500, 0.075, 0.42]], room: [0.3, 0.23, false, 450, 8000] },
    { metal: [[510, PIPE, 0.026, 0.68]], noise: [[1900, 7200, 0.018, 0.48]], body: [[730, 1.1, 0.009, 0.022, 0.18]], room: [0.26, 0.2, false, 550, 6000] },
    { metal: [[5400, HAT, 0.042, 0.95]], noise: [[6400, 15000, 0.03, 0.17]], room: [0.24, 0.19, false, 1150, 9000] },
    { metal: [[4950, HAT, 0.25, 0.85]], noise: [[6400, 15000, 0.2, 0.22]], room: [0.36, 0.21, false, 850, 9000] },
    { body: [[120, 1.72, 0.055, 0.29, 0.88]], metal: [[116, SKIN, 0.15, 0.38]], noise: [[270, 1800, 0.032, 0.34]], room: [0.4, 0.24, false, 85, 3500] },
    { metal: [[470, SHEET, 1.2, 0.9]], noise: [[4600, 15000, 0.6, 0.3]], room: [0.48, 0.24, false, 260, 9000] }
  ],
};
export const DRUM_LEVEL = [1, 0.86, 0.74, 0.55, 0.42, 0.4, 0.82, 0.46]; // how loud each of the eight stands in a mix

// the sound of one drum. tune in semitones; decay and bright: 1 is the kit as it is
export function drumVoice(kit: DrumKitId, ch: number, tune: number, decay: number, bright: number, sr: number): [Float32Array, Float32Array] {
  const v = KITS[kit][ch], up = 2 ** (tune / 12), longest = Math.max(...(v.body ?? []).map((b) => b[3]), ...(v.noise ?? []).map((n) => n[2] * 1.15), ...(v.metal ?? []).map((m) => m[2] * 1.2)) * decay, n = Math.min(sr * 4, Math.ceil(sr * Math.max(0.05, longest * 1.7 + 0.02, (v.room?.[0] ?? 0) * (v.room?.[2] ? 1.15 : 1.6))));
  let seed = 7 + ch * 131 + kit.length * 977 + kit.charCodeAt(0); const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 1073741823.5 - 1; };
  const dry = new Float32Array(n), side = new Float32Array(n), fall = (sec: number) => Math.exp(-6.9 / (sec * 1.55 * sr)); // sec: when it has almost gone
  for (const [hz, start, sweep, dec, level, shape = 0] of v.body ?? []) {
    const f = hz * up, k = fall(dec * decay), s = Math.exp(-1 / (sweep * sr)); let e = level, ph = 0, extra = f * (start - 1);
    for (let i = 0; i < n; i++) { ph += (f + extra) / sr; extra *= s; const q = ph - Math.floor(ph), x = shape === 2 ? Math.tanh(6 * Math.sin(6.2832 * q)) * 0.75 : shape === 1 ? 4 * Math.abs(q - 0.5) - 1 : Math.sin(6.2832 * q); dry[i] += x * e * Math.min(1, (i + 1) / (sr * 0.0006)); e *= k; }
  }
  const hiss = (out: Float32Array, low: number, high: number, env: (i: number) => number, to?: number) => { // two poles each side
    let a = 0, b = 0, c = 0, d = 0; const lo = 1 - Math.exp((-2 * Math.PI * low * Math.min(1.6, Math.sqrt(up))) / sr), top = Math.min(high * Math.min(1.5, 0.5 + 0.5 * bright), sr * 0.46);
    for (let i = 0; i < n; i++) { const e = env(i); const h = to ? to + (top - to) * Math.exp(-i / (sr * 0.12)) : top, hi = 1 - Math.exp((-2 * Math.PI * h) / sr); if (e < 1e-5 && i > sr * 0.05) break; const x = rnd(); a += (x - a) * hi; b += (a - b) * hi; c += (b - c) * lo; d += (b - c - d) * lo; out[i] += (b - c - d) * e * 1.7; }
  };
  for (const [low, high, dec, level, to] of v.noise ?? []) {
    const k = fall(dec * decay), at = v.claps ? Array.from({ length: v.claps }, (_, i) => Math.round(sr * (i * 0.0095 + (i ? 0.0016 * rnd() : 0)))) : [0], q = Math.exp(-1 / (sr * 0.0036)); let e = 0, last = 0, g = 1;
    hiss(dry, low, high, (i) => { const c = at.indexOf(i); if (c >= 0) { e = level * (c === at.length - 1 ? 1 : 0.8); last = c; } if (v.grain && i % Math.round(sr / v.grain) === 0) g = 0.25 + 0.75 * Math.abs(rnd()); const y = e * g; e *= last === at.length - 1 ? k : q; return y; }, to);
  }
  for (const [hz, ratios, dec, level] of v.metal ?? []) ratios.forEach((r, i) => {
    const f = hz * up * r; if (f > sr * 0.45) return;
    const k = fall((dec * decay) / (1 + i * 0.22)), w = (2 * Math.PI * f) / sr, c = 2 * Math.cos(w) * k, d = k * k, ph = rnd() * 3, g = (level * bright ** (i * 0.12)) / Math.sqrt(ratios.length) / (1 + i * 0.1), pan = 0.25 * rnd(); let y1 = Math.sin(ph - w) / k, y2 = Math.sin(ph - 2 * w) / d;
    for (let j = 0; j < n; j++) { const y = c * y1 - d * y2; y2 = y1; y1 = y; dry[j] += y * g; side[j] += y * g * pan; }
  });
  const l = new Float32Array(n), r = new Float32Array(n), m = v.drive ?? 0, bits = v.bits ? 2 ** (v.bits - 1) : 0, hold = v.hold ?? 1; let kept = 0;
  if (v.room) { // the room: always the same loudness then cut, or dying away
    const [sec, level, gated, low, high] = v.room, end = sec * sr, k = Math.exp(-5 / (sec * 1.5 * sr)), env = (i: number) => level * 0.55 * Math.min(1, i / (sr * 0.004)) * (gated ? (i < end ? 1 - 0.35 * (i / end) : Math.exp(-(i - end) / (sr * 0.008))) : k ** i);
    hiss(l, low, high, env); hiss(r, low, high, env);
  }
  let top = 1e-6;
  for (let i = 0; i < n; i++) {
    let x = dry[i]; if (m) x = Math.tanh(x * (1 + 3 * m)) / Math.tanh(1 + 3 * m) * 0.95; if (hold > 1) { if (i % hold) x = kept; else kept = x; } if (bits) x = Math.round(x * bits) / bits;
    l[i] += x + side[i]; r[i] += x - side[i]; top = Math.max(top, Math.abs(l[i]), Math.abs(r[i]));
  }
  const g = (0.92 / top) * DRUM_LEVEL[ch], out = Math.round(Math.min(n / 3, sr * 0.02)); for (let i = 0; i < n; i++) { const e = g * Math.min(1, (n - 1 - i) / out); l[i] *= e; r[i] *= e; }
  return [l, r];
}
export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`drumVoices: ${m}`); }, sr = 24000, seen: { id: string; s: Float32Array }[] = [];
  for (const { id } of DRUM_KITS) for (let ch = 0; ch < 8; ch++) {
    const [l, r] = drumVoice(id, ch, 0, 1, 1, sr), top = l.reduce((a, x) => Math.max(a, Math.abs(x)), 0); // a not-a-number stays a not-a-number
    ok(l.every(Number.isFinite) && r.every(Number.isFinite) && top > 0.25 && top <= 0.93, `${id} ${ch}: ${top}`);
    ok(Math.abs(l[l.length - 1]) < 1e-3 && l.length < sr * 4.1, `${id} ${ch} ends in silence`);
    const e = (a: number, b: number) => { let s = 0; for (let i = Math.round(a * sr); i < Math.min(l.length, b * sr); i++) s += l[i] ** 2; return s; }; ok(e(0, 0.12) > e(0.12, 0.24) * (ch > 4 ? 0.8 : 1.05), `${id} ${ch} is struck, not blown`);
    for (const o of seen.filter((o) => o.id.endsWith(`:${ch}`))) { let ab = 0, aa = 1e-9, bb = 1e-9; const n = Math.min(o.s.length, l.length, sr / 5); for (let i = 0; i < n; i++) { ab += o.s[i] * l[i]; aa += o.s[i] ** 2; bb += l[i] ** 2; } ok(ab / Math.sqrt(aa * bb) < 0.97, `${id} and ${o.id} are the same sound`); }
    seen.push({ id: `${id}:${ch}`, s: l });
  }
  const len = (d: number) => drumVoice("808", 0, 0, d, 1, sr)[0].length; ok(len(2) > len(1) * 1.7, "decay");
}
