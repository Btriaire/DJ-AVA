// What each button of the sample view does (components/jam/SampleDesk.tsx): a zone of a synthesizer, cut, turned round, coloured, looped, laid on the keys.
import * as E from "./sampleEdit";
import type { Span, Wave } from "./sampleEdit";
import type { Sound, Zone, Turn } from "./audio/vstCuts";
import { turn } from "./audio/vstCuts";

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function copyZone(z: Zone): Zone {
  const out: Zone = { l: z.l, r: z.r, rate: z.rate, root: z.root };
  if (z.v !== undefined) out.v = z.v;
  if (z.hold !== undefined) out.hold = z.hold;
  if (z.lo !== undefined) out.lo = z.lo;
  if (z.hi !== undefined) out.hi = z.hi;
  if (z.from !== undefined) out.from = z.from;
  if (z.to !== undefined) out.to = z.to;
  if (z.xf !== undefined) out.xf = z.xf;
  return out;
}

function zoneSeconds(z: Zone): number {
  const from = z.from ?? 0;
  return Math.max(0, z.l.length - from) / z.rate;
}

export function toWave(z: Zone, loops: boolean): Wave {
  const from = Math.max(0, Math.floor(z.from ?? 0));
  const l = z.l.slice(from);
  const r = z.r.slice(from);
  const n = l.length;
  let ls = 0;
  let le = 0;
  if (z.to !== undefined) {
    ls = 0;
    le = clamp(Math.floor(z.to - from), 0, n);
  } else if (z.hold) {
    ls = clamp(Math.floor(z.hold.ls - from), 0, n);
    le = clamp(Math.floor(z.hold.le - from), 0, n);
  } else if (z.hold === undefined && loops) {
    ls = Math.floor(n * 0.3);
    le = Math.floor(n * 0.94);
  }
  if (le <= ls) {
    ls = 0;
    le = 0;
  }
  return { l, r, rate: z.rate, ls, le };
}

export function toZone(z: Zone, w: Wave): Zone {
  const hasLoop = w.le > 0;
  let hold: Turn | null = null;
  if (hasLoop) {
    let xf = Math.floor(Math.min(w.ls, (w.le - w.ls) * 0.4));
    let flat = false;
    const ref = toWave(z, false);
    if (z.hold && w.l.length === ref.l.length && w.ls === ref.ls && w.le === ref.le) {
      xf = z.hold.xf;
      flat = z.hold.flat;
    }
    hold = { ls: w.ls, le: w.le, xf, flat };
  }
  const out: Zone = { l: w.l, r: w.r, rate: z.rate, root: z.root, hold };
  if (z.v !== undefined) out.v = z.v;
  if (z.lo !== undefined) out.lo = z.lo;
  if (z.hi !== undefined) out.hi = z.hi;
  return out;
}

export function zonesOf(s: Sound): Zone[] {
  return [s, ...(s.more ?? [])];
}

export function withZones(s: Sound, zones: Zone[]): Sound {
  const first = zones[0] ?? s;
  const out: Sound = {
    ...copyZone(first),
    name: s.name,
    loop: zones.some((z) => z.hold != null),
    more: zones.length > 1 ? zones.slice(1) : undefined,
  };
  if (s.bands !== undefined) out.bands = s.bands;
  if (Math.abs(zoneSeconds(first) - zoneSeconds(s)) < 0.001) {
    if (s.beats !== undefined) out.beats = s.beats;
    if (s.bpm !== undefined) out.bpm = s.bpm;
    if (s.key !== undefined) out.key = s.key;
  }
  return out;
}

export type OpId =
  | "crop"
  | "cut"
  | "silence"
  | "tidy"
  | "halve"
  | "copy"
  | "paste"
  | "twice"
  | "four"
  | "reverse"
  | "mirror"
  | "stop"
  | "stutter"
  | "chop"
  | "swap"
  | "fadein"
  | "fadeout"
  | "up"
  | "down"
  | "normal"
  | "st_up"
  | "st_down"
  | "oct_up"
  | "oct_down"
  | "fast"
  | "slow"
  | "longer"
  | "shorter"
  | "bright"
  | "dark"
  | "warm"
  | "crush"
  | "wide"
  | "mono"
  | "loop"
  | "auto"
  | "noloop"
  | "slice"
  | "slice8"
  | "slice16";

type Op = readonly [OpId, string, string];
type OpGroup = {
  id: string;
  label: string;
  say: string;
  ops: readonly Op[];
};

export const OPS: readonly OpGroup[] = [
  {
    id: "couper",
    label: "Couper",
    say: "Découpe, répète ou colle.",
    ops: [
      ["crop", "Garder la sélection", "Ne garde que la sélection."],
      ["cut", "Couper", "Retire la sélection."],
      ["silence", "Silence", "Met la sélection à zéro."],
      ["tidy", "Enlever les blancs", "Supprime les silences aux bords."],
      ["halve", "Garder la moitié", "Ne garde que la première moitié."],
      ["copy", "Copier", "Copie la sélection."],
      ["paste", "Coller", "Insère le contenu copié."],
      ["twice", "Répéter 2 fois", "Répète la sélection deux fois."],
      ["four", "Répéter 4 fois", "Répète la sélection quatre fois."],
    ],
  },
  {
    id: "sens",
    label: "Sens",
    say: "Retourne, hache ou échange.",
    ops: [
      ["reverse", "Inverser", "Joue la sélection à l'envers."],
      ["mirror", "Aller-retour", "Ajoute le retour de la sélection."],
      ["stop", "Arrêt de bande", "Ralentit jusqu'à l'arrêt."],
      ["stutter", "Bégaiement", "Répète de courts fragments."],
      ["chop", "Haché", "Découpe en petits blocs."],
      ["swap", "Gauche ↔ droite", "Échange les canaux."],
    ],
  },
  {
    id: "niveau",
    label: "Niveau",
    say: "Volume, fondus et normalisation.",
    ops: [
      ["fadein", "Fondu d'entrée", "Monte le volume au début."],
      ["fadeout", "Fondu de sortie", "Baisse le volume à la fin."],
      ["up", "+3 dB", "Augmente de 3 dB."],
      ["down", "−3 dB", "Baisse de 3 dB."],
      ["normal", "Niveau maximum", "Normalise au maximum."],
    ],
  },
  {
    id: "hauteur",
    label: "Hauteur",
    say: "Hauteur, vitesse et durée.",
    ops: [
      ["st_up", "+1 demi-ton", "Monte d'un demi-ton."],
      ["st_down", "−1 demi-ton", "Baisse d'un demi-ton."],
      ["oct_up", "+1 octave", "Monte d'une octave."],
      ["oct_down", "−1 octave", "Baisse d'une octave."],
      ["fast", "Plus vite", "Accélère comme une bande."],
      ["slow", "Plus lent", "Ralentit comme une bande."],
      ["longer", "Deux fois plus long", "Étire le son deux fois."],
      ["shorter", "Deux fois plus court", "Réduit le son deux fois."],
    ],
  },
  {
    id: "couleur",
    label: "Couleur",
    say: "Timbre, saturation et stéréo.",
    ops: [
      ["bright", "Plus clair", "Renforce les aigus."],
      ["dark", "Plus sombre", "Renforce les graves."],
      ["warm", "Saturation", "Ajoute de la saturation."],
      ["crush", "Vieux sampler", "Réduit les bits et la fréquence."],
      ["wide", "Plus large", "Élargit la stéréo."],
      ["mono", "Mono", "Mixe en un seul canal."],
    ],
  },
  {
    id: "boucle",
    label: "Boucle",
    say: "Point de boucle du son.",
    ops: [
      ["loop", "Boucler la sélection", "Boucle sur la sélection."],
      ["auto", "Trouver la boucle", "Cherche une boucle propre."],
      ["noloop", "Sans boucle", "Retire la boucle."],
    ],
  },
  {
    id: "touches",
    label: "Touches",
    say: "Le son est découpé et chaque morceau se joue sur une touche",
    ops: [
      ["slice", "Une frappe par touche", "Découpe sur chaque frappe."],
      ["slice8", "8 parts égales", "Découpe en huit parts."],
      ["slice16", "16 parts égales", "Découpe en seize parts."],
    ],
  },
];

function resampleTape(w: Wave, factor: number): Wave {
  const len = w.l.length;
  if (len === 0) {
    return {
      l: new Float32Array(0),
      r: new Float32Array(0),
      rate: w.rate,
      ls: 0,
      le: 0,
    };
  }
  const n = Math.max(1, Math.round(len / factor));
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const src = i * factor;
    const j0 = Math.min(len - 1, Math.floor(src));
    const j1 = Math.min(len - 1, j0 + 1);
    const f = src - j0;
    l[i] = w.l[j0] * (1 - f) + w.l[j1] * f;
    r[i] = w.r[j0] * (1 - f) + w.r[j1] * f;
  }
  const scale = n / len;
  const ls = w.le ? clamp(Math.round(w.ls * scale), 0, n) : 0;
  const le = w.le ? clamp(Math.round(w.le * scale), 0, n) : 0;
  return {
    l,
    r,
    rate: w.rate,
    ls: le > ls ? ls : 0,
    le: le > ls ? le : 0,
  };
}

const snapped = (w: Wave, s: Span): Span => ({ a: E.zero(w, s.a), b: E.zero(w, s.b) }); // cut where the wave crosses zero: no click

export async function apply(
  id: OpId,
  w: Wave,
  s: Span,
  whole: boolean,
  stretch: (w: Wave, factor: number, semis: number) => Promise<Wave>,
  clip: Wave | null,
): Promise<Wave> {
  const len = w.l.length;
  switch (id) {
    case "crop":
      if (whole) throw new Error("Choisis d'abord un passage sur l'onde.");
      return E.crop(w, snapped(w, s));
    case "cut":
      if (whole) throw new Error("Choisis d'abord un passage sur l'onde.");
      return E.cut(w, snapped(w, s));
    case "silence":
      return E.silence(w, s);
    case "tidy":
      return E.tidy(w);
    case "halve": {
      const mid = Math.floor((s.a + s.b) / 2);
      return E.crop(w, { a: s.a, b: mid });
    }
    case "copy":
      return w;
    case "paste":
      if (!clip) return w;
      return E.paste(w, whole ? len : s.a, clip);
    case "twice":
      return E.repeat(w, s, 2);
    case "four":
      return E.repeat(w, s, 4);
    case "reverse":
      return E.reverse(w, s);
    case "mirror": {
      const part = E.crop(w, s);
      const all: Span = { a: 0, b: part.l.length };
      const rev = E.reverse(part, all);
      const joined = E.paste(part, part.l.length, rev);
      if (whole) return joined;
      const base = E.cut(w, s);
      return E.paste(base, s.a, joined);
    }
    case "stop":
      return E.tapeStop(w, s);
    case "stutter": {
      return E.stutter(w, s, Math.max(1, Math.round(Math.min(0.12 * w.rate, (s.b - s.a) / 4))));
    }
    case "chop":
      return E.chop(w, s, Math.round(0.125 * w.rate), 0.5);
    case "swap":
      return E.swap(w);
    case "fadein": {
      const sp: Span = whole ? { a: 0, b: Math.floor(len * 0.2) } : s;
      if (sp.b <= sp.a) return w;
      return E.fade(w, sp, "in", 1);
    }
    case "fadeout": {
      const sp: Span = whole ? { a: Math.floor(len * 0.7), b: len } : s;
      if (sp.b <= sp.a) return w;
      return E.fade(w, sp, "out", 1);
    }
    case "up":
      return E.gain(w, s, 3);
    case "down":
      return E.gain(w, s, -3);
    case "normal":
      return E.normalize(w, s);
    case "st_up":
      return stretch(w, 1, 1);
    case "st_down":
      return stretch(w, 1, -1);
    case "oct_up":
      return stretch(w, 1, 12);
    case "oct_down":
      return stretch(w, 1, -12);
    case "longer":
      return stretch(w, 2, 0);
    case "shorter":
      return stretch(w, 0.5, 0);
    case "fast":
      return resampleTape(w, Math.pow(2, 3 / 12));
    case "slow":
      return resampleTape(w, Math.pow(2, -3 / 12));
    case "bright":
      return E.tilt(w, s, 0.5);
    case "dark":
      return E.tilt(w, s, -0.5);
    case "warm":
      return E.drive(w, s, 0.6);
    case "crush":
      return E.crush(w, s, 8, 2);
    case "wide":
      return E.width(w, s, 1.5);
    case "mono":
      return E.width(w, s, 0);
    case "loop":
      if (whole) throw new Error("Choisis d'abord un passage sur l'onde.");
      return E.setLoop(w, snapped(w, s));
    case "auto": {
      const t = turn(w.l, w.r, w.rate);
      if (!t) {
        throw new Error(
          "Aucune boucle propre ici : le son est trop court ou trop changeant.",
        );
      }
      return E.setLoop(w, { a: t.ls, b: t.le });
    }
    case "noloop":
      return { l: w.l, r: w.r, rate: w.rate, ls: 0, le: 0 };
    case "slice":
    case "slice8":
    case "slice16":
      return w;
    default:
      return w;
  }
}

export function spansFor(id: "slice" | "slice8" | "slice16", w: Wave): Span[] {
  return id === "slice" ? E.between(w, E.hits(w, 0.5)) : E.parts(w, id === "slice8" ? 8 : 16);
}

export function slices(s: Sound, z: Zone, spans: Span[]): Sound {
  const base = toWave(z, false);
  const zs: Zone[] = spans.slice(0, 36).map((span, i) => {
    const c = E.crop(base, span);
    return { l: c.l, r: c.r, rate: c.rate, root: 48 + i, lo: 48 + i, hi: 48 + i, hold: null };
  });
  const first = zs[0];
  if (!first) throw new Error("Aucune frappe trouvée dans ce son.");
  return { ...first, name: s.name, loop: false, more: zs.slice(1) };
}

export async function selfTest(): Promise<void> {
  const fail = (msg: string): never => { throw new Error("sampleOps: " + msg); };
  const ok = (cond: boolean, msg: string): void => { if (!cond) fail(msg); };
  const hasNaN = (x: Wave): boolean => {
    for (const ch of [x.l, x.r] as ArrayLike<number>[]) {
      for (let i = 0; i < ch.length; i++) if (Number.isNaN(ch[i])) return true;
    }
    return false;
  };
  const sameSamples = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  const beatsOf = (x: Sound): number[] | undefined => (x as unknown as { beats?: number[] }).beats;

  const N = 44100;
  const l = new Float32Array(N);
  const r = new Float32Array(N);
  const firstHit = 5512;
  for (let i = 0; i < N; i++) {
    const t = i / 44100;
    let env = 0.12;
    for (let k = 0; k < 4; k++) {
      const d = i - (firstHit + k * 11025);
      if (d >= 0) env += 0.82 * Math.exp(-d / 900);
    }
    if (env > 1) env = 1;
    const v = env * Math.sin(2 * Math.PI * 220 * t);
    l[i] = v;
    r[i] = v;
  }
  const w: Wave = { l, r, rate: 44100, ls: 0, le: 0 };
  const origL = new Float32Array(w.l);
  const origR = new Float32Array(w.r);
  const z0: Zone = { l: w.l, r: w.r, rate: w.rate, root: 60, lo: 0, hi: 127, hold: null };
  const s0: Sound = { ...z0, name: "test", loop: false, more: [] };

  const hits = E.hits(w, 0.5).filter((h) => h > 0); // the sine that starts the wave counts too
  ok(hits.length === 4, "hits: 4 frappes attendues, obtenu " + hits.length);

  const tw0 = toWave(z0, false);
  ok(tw0.l.length === N && tw0.r.length === N, "toWave: longueur");
  ok(tw0.rate === 44100, "toWave: rate");

  const wLoop: Wave = { l: w.l, r: w.r, rate: w.rate, ls: 11025, le: 33075 };
  const zLoop = toZone(z0, wLoop);
  const twLoop = toWave(zLoop, true);
  ok(twLoop.le > twLoop.ls, "toWave: boucle absente");
  ok(twLoop.le - twLoop.ls === wLoop.le - wLoop.ls, "toZone/toWave: boucle différente");

  const zNo = toZone(z0, { l: w.l, r: w.r, rate: w.rate, ls: 0, le: 0 });
  ok(zNo.hold === null, "toZone: hold non null sans boucle");

  const sBeats = Object.assign({}, s0, { beats: [0, 11025, 22050, 33075] }) as Sound;
  const b0 = beatsOf(sBeats);
  ok(!!b0 && b0.length === 4, "beats initiaux");
  const sSame = withZones(sBeats, [{ ...z0 }]);
  const bSame = beatsOf(sSame);
  ok(!!bSame && bSame.length === 4 && bSame[0] === 0, "withZones: beats perdus à longueur égale");
  const shortZ: Zone = { ...z0, l: w.l.slice(0, 1000), r: w.r.slice(0, 1000) };
  const sDiff = withZones(sBeats, [shortZ]);
  const bDiff = beatsOf(sDiff);
  ok(!bDiff || bDiff.length === 0, "withZones: beats conservés à longueur changée");

  let noSpan = false;
  try { slices(s0, z0, []); } catch (e: unknown) {
    noSpan = e instanceof Error && e.message === "Aucune frappe trouvée dans ce son.";
  }
  ok(noSpan, "slices: erreur sans frappe");

  const spans8 = spansFor("slice8", w);
  ok(spans8.length === 8, "spansFor slice8");
  ok(spansFor("slice16", w).length === 16, "spansFor slice16");
  ok(spansFor("slice", w).length >= 1, "spansFor slice");
  const sl = slices(s0, z0, spans8);
  const zs = zonesOf(sl);
  ok(zs.length === 8, "slices: 8 zones");
  ok(sl.name === s0.name && sl.loop === false, "slices: nom/loop");
  for (let i = 0; i < 8; i++) {
    const zi = zs[i];
    ok(!!zi && zi.root === 48 + i && zi.lo === 48 + i && zi.hi === 48 + i && zi.hold === null, "slices: clés " + i);
  }

  const span: Span = { a: 11025, b: 22050 };
  const spanLen = span.b - span.a;
  const stretchCalls: { factor: number; len: number }[] = [];
  const stretch = async (x: Wave, factor: number): Promise<Wave> => {
    stretchCalls.push({ factor, len: x.l.length });
    const n = Math.max(1, Math.round(x.l.length * factor));
    return { l: new Float32Array(n), r: new Float32Array(n), rate: x.rate, ls: 0, le: 0 };
  };
  const clip: Wave = { l: new Float32Array(2000), r: new Float32Array(2000), rate: 44100, ls: 0, le: 0 };

  const cropped = await apply("crop", w, span, false, stretch, clip);
  ok(Math.abs(cropped.l.length - spanLen) <= 441 && cropped.r.length === cropped.l.length, "crop: longueur du span");

  let cropRejected = false;
  try { await apply("crop", w, span, true, stretch, clip); } catch (e: unknown) {
    cropRejected = e instanceof Error;
  }
  ok(cropRejected, "crop whole=true: doit rejeter");

  const twice = await apply("twice", w, span, false, stretch, clip);
  ok(twice.l.length === N + spanLen, "twice: longueur");

  const rev = await apply("reverse", w, span, false, stretch, clip);
  ok(rev.l.length === N, "reverse: longueur");

  stretchCalls.length = 0;
  const longer = await apply("longer", w, span, false, stretch, clip);
  const lc = stretchCalls[0];
  ok(!!lc && lc.factor === 2 && lc.len === N, "longer: stretch facteur 2");
  ok(longer.l.length === N * 2, "longer: longueur");

  stretchCalls.length = 0;
  const fast = await apply("fast", w, span, false, stretch, clip);
  const expectedFast = Math.round(N / Math.pow(2, 3 / 12));
  ok(Math.abs(fast.l.length - expectedFast) <= 2, "fast: longueur " + fast.l.length);

  const pasted = await apply("paste", w, span, false, stretch, clip);
  ok(pasted.l.length === N + clip.l.length, "paste: longueur");

  for (const id of OPS.flatMap((g) => g.ops.map((o) => o[0]))) {
    try {
      const res = await apply(id, w, span, false, stretch, clip);
      ok(!hasNaN(res), "apply " + id + ": NaN");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "";
      if (id === "loop" || id === "auto") {
        ok(e instanceof Error && /[éèêëàâùûç]/i.test(msg), "apply " + id + ": erreur française attendue");
      } else {
        fail("apply " + id + ": " + msg);
      }
    }
  }

  ok(sameSamples(w.l, origL) && sameSamples(w.r, origR), "entrée modifiée");
}
