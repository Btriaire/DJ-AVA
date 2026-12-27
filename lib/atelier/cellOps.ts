import type { Region } from "./types";
import * as se from "./stemEdit";
import * as ed from "./edit";
import * as fx from "./cellFx";
import * as vx from "./voiceFx";
import * as tune from "./autotune";

export type ToolGroup = "voix" | "decoupe" | "dynamique" | "temps" | "hauteur" | "couleur";

export const GROUP_FR: Record<ToolGroup, string> = {
  voix: "Voix",
  decoupe: "Découpe",
  dynamique: "Dynamique",
  temps: "Temps & rythme",
  hauteur: "Hauteur",
  couleur: "Couleur & espace"
};

export interface ParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  def: number;
  unit?: string;
  choices?: { v: number; label: string }[];
}

export interface ToolCtx {
  bpm: number;
}

export interface CellTool {
  id: string;
  label: string;
  group: ToolGroup;
  hint: string;
  params: ParamDef[];
  whole?: boolean;
  run: (buf: AudioBuffer, r: Region, p: Record<string, number>, c: ToolCtx) => Promise<AudioBuffer>;
}

export function defaults(t: CellTool): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of t.params) {
    out[p.key] = p.def;
  }
  return out;
}

// Helpers
function toCh(buf: AudioBuffer): Float32Array[] {
  const chs: Float32Array[] = [];
  for (let i = 0; i < buf.numberOfChannels; i++) {
    chs.push(new Float32Array(buf.getChannelData(i)));
  }
  return chs;
}

function fromCh(ch: Float32Array[], sr: number): AudioBuffer {
  const len = ch[0].length;
  const buf = new AudioBuffer({
    numberOfChannels: ch.length,
    length: len,
    sampleRate: sr
  });
  for (let i = 0; i < ch.length; i++) {
    buf.getChannelData(i).set(ch[i]);
  }
  return buf;
}

function dsp(buf: AudioBuffer, r: Region, f: (ch: Float32Array[], sr: number) => Float32Array[]): Promise<AudioBuffer> {
  return se.withRegion(buf, r, (part) => fromCh(f(toCh(part), part.sampleRate), part.sampleRate));
}

function mixInto(a: AudioBuffer, b: AudioBuffer, gainB: number): AudioBuffer {
  const len = a.length;
  const sr = a.sampleRate;
  const out = new AudioBuffer({
    numberOfChannels: a.numberOfChannels,
    length: len,
    sampleRate: sr
  });
  for (let i = 0; i < a.numberOfChannels; i++) {
    const da = a.getChannelData(i);
    const db = b.numberOfChannels > i ? b.getChannelData(i) : new Float32Array(len);
    const do_ = out.getChannelData(i);
    for (let j = 0; j < len; j++) {
      const valB = j < db.length ? db[j] : 0;
      do_[j] = da[j] + valB * gainB;
    }
  }
  return out;
}

async function formant(part: AudioBuffer, semis: number): Promise<AudioBuffer> {
  const y = await ed.repitch(part, semis);
  const z = await ed.pitchKeep(y, -semis);
  const w = await ed.tempo(z, part.length / z.length);
  return fromCh(se.coreFitLength(toCh(w), part.length), part.sampleRate);
}

export const CELL_TOOLS: CellTool[] = [
  // VOIX
  {
    id: "deess",
    label: "Dé-esser",
    group: "voix",
    hint: "Réduit les sibilances (s, ch, t) pour une voix plus douce.",
    params: [
      { key: "threshold", label: "Seuil", min: -50, max: -10, step: 1, def: -32, unit: "dB" },
      { key: "reduction", label: "Réduction", min: 0, max: 18, step: 1, def: 9, unit: "dB" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.deEss(ch, sr, p.threshold, p.reduction))
  },
  {
    id: "breath",
    label: "Retirer les respirations",
    group: "voix",
    hint: "Atténue les bruits de respiration en dessous d'un seuil.",
    params: [
      { key: "threshold", label: "Seuil", min: -60, max: -20, step: 1, def: -42, unit: "dB" },
      { key: "floor", label: "Plancher", min: -60, max: 0, step: 1, def: -30, unit: "dB" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.breathCut(ch, sr, p.threshold, p.floor))
  },
  {
    id: "level",
    label: "Niveler la voix",
    group: "voix",
    hint: "Compense les variations de volume pour une amplitude constante.",
    params: [
      { key: "target", label: "Cible", min: -30, max: -8, step: 1, def: -18, unit: "dB" },
      { key: "max", label: "Écart max", min: 0, max: 18, step: 1, def: 9, unit: "dB" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.leveler(ch, sr, p.target, p.max))
  },
  {
    id: "presence",
    label: "Présence",
    group: "voix",
    hint: "Accentue les fréquences moyennes pour plus de clarté.",
    params: [
      { key: "db", label: "Gain", min: -12, max: 12, step: 1, def: 4, unit: "dB" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.presence(ch, sr, p.db))
  },
  {
    id: "warmth",
    label: "Chaleur",
    group: "voix",
    hint: "Ajoute des basses fréquences pour un son plus rond.",
    params: [
      { key: "db", label: "Gain", min: -12, max: 12, step: 1, def: 3, unit: "dB" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.warmth(ch, sr, p.db))
  },
  {
    id: "double",
    label: "Doubler (large)",
    group: "voix",
    hint: "Crée un doublement léger avec un décalage temporel et de hauteur.",
    params: [
      { key: "ms", label: "Décalage", min: 8, max: 40, step: 1, def: 18, unit: "ms" },
      { key: "cents", label: "Détune", min: 0, max: 40, step: 1, def: 12, unit: "cents" },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.6 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.doubler(ch, sr, p.ms, p.cents, p.mix))
  },
  {
    id: "harmony",
    label: "Harmonie",
    group: "voix",
    hint: "Ajoute une note harmonique à l'intervalle choisi.",
    params: [
      {
        key: "iv",
        label: "Intervalle",
        min: -12,
        max: 12,
        step: 1,
        def: 4,
        unit: "dt",
        choices: [
          { v: -12, label: "Octave -" },
          { v: -5, label: "Quarte -" },
          { v: -3, label: "Tierce m. -" },
          { v: 3, label: "Tierce m." },
          { v: 4, label: "Tierce M." },
          { v: 5, label: "Quarte" },
          { v: 7, label: "Quinte" },
          { v: 12, label: "Octave +" }
        ]
      },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.5 }
    ],
    run: async (buf, r, p) => {
      return se.withRegion(buf, r, async (part) => {
        const harm = await ed.pitchKeep(part, p.iv);
        return mixInto(part, harm, p.mix);
      });
    }
  },
  {
    id: "choir",
    label: "Chœur d'octaves",
    group: "voix",
    hint: "Crée un effet de chœur avec des octaves supérieures et inférieures.",
    params: [
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.5 }
    ],
    run: async (buf, r, p) => {
      return se.withRegion(buf, r, async (part) => {
        const up = await ed.pitchKeep(part, 12);
        const down = await ed.pitchKeep(part, -12);
        return fromCh(vx.octaveChoir(toCh(part), part.sampleRate, toCh(up), toCh(down), p.mix), part.sampleRate);
      });
    }
  },
  {
    id: "formant",
    label: "Timbre (formants)",
    group: "voix",
    hint: "Modifie le timbre (voix plus fine ou grave) sans changer la note.",
    params: [
      { key: "semis", label: "Demi-tons", min: -6, max: 6, step: 1, def: 3, unit: "dt" }
    ],
    run: async (buf, r, p) => {
      return se.withRegion(buf, r, async (part) => {
        return await formant(part, p.semis);
      });
    }
  },
  {
    id: "whisper",
    label: "Murmure",
    group: "voix",
    hint: "Transforme la voix en murmure en réduisant les basses fréquences.",
    params: [
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.7 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.whisper(ch, sr, p.mix, 1))
  },
  {
    id: "tune",
    label: "Justesse (autotune)",
    group: "voix",
    hint: "Ramène chaque note chantée sur la gamme ; vitesse 0 donne l'effet robotique, plus haut une correction naturelle.",
    params: [
      { key: "key", label: "Tonalité", min: -1, max: 11, step: 1, def: -1, choices: [{ v: -1, label: "Auto" }, { v: 0, label: "Do" }, { v: 1, label: "Do#" }, { v: 2, label: "Ré" }, { v: 3, label: "Mi♭" }, { v: 4, label: "Mi" }, { v: 5, label: "Fa" }, { v: 6, label: "Fa#" }, { v: 7, label: "Sol" }, { v: 8, label: "La♭" }, { v: 9, label: "La" }, { v: 10, label: "Si♭" }, { v: 11, label: "Si" }] },
      { key: "scale", label: "Gamme", min: 0, max: 2, step: 1, def: 0, choices: [{ v: 0, label: "Majeure" }, { v: 1, label: "Mineure" }, { v: 2, label: "Chromatique" }] },
      { key: "speed", label: "Vitesse", min: 0, max: 1, step: 0.01, def: 0.15 },
      { key: "amount", label: "Force", min: 0, max: 1, step: 0.01, def: 1 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => tune.autotune(ch, sr, { root: p.key < 0 ? null : p.key, scale: p.scale === 2 ? "chromatic" : p.scale === 1 ? "minor" : "major", speed: p.speed, amount: p.amount }))
  },
  {
    id: "phone",
    label: "Téléphone / radio",
    group: "voix",
    hint: "Simule un son de téléphone ou de radio avec une bande passante étroite.",
    params: [
      { key: "drive", label: "Drive", min: 0, max: 1, step: 0.01, def: 0.3 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => vx.telephone(ch, sr, p.drive))
  },
  {
    id: "robot",
    label: "Robot",
    group: "voix",
    hint: "Effet robotique combinant modulation en anneau et bitcrush.",
    params: [
      { key: "hz", label: "Fréquence", min: 20, max: 200, step: 1, def: 60, unit: "Hz" },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.8 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => {
      const mod = fx.ringMod(ch, sr, p.hz, p.mix);
      return fx.bitcrush(mod, sr, 10, 2);
    })
  },
  {
    id: "sylstutter",
    label: "Bégaiement de syllabe",
    group: "voix",
    hint: "Répète les syllabes détectées pour un effet de bégaiement.",
    params: [
      { key: "repeats", label: "Répétitions", min: 2, max: 8, step: 1, def: 3 }
    ],
    run: async (buf, r, p) => {
      return se.withRegion(buf, r, async (part) => {
        const onsets = ed.onsets(part, 0.5, 0.08);
        return fromCh(vx.syllableStutter(toCh(part), part.sampleRate, onsets, p.repeats), part.sampleRate);
      });
    }
  },
  {
    id: "sylshuffle",
    label: "Mélanger les syllabes",
    group: "voix",
    hint: "Mélange aléatoirement l'ordre des syllabes détectées.",
    params: [
      { key: "seed", label: "Graine", min: 1, max: 99, step: 1, def: 7 }
    ],
    run: async (buf, r, p) => {
      return se.withRegion(buf, r, async (part) => {
        const onsets = ed.onsets(part, 0.5, 0.08);
        return fromCh(vx.syllableShuffle(toCh(part), part.sampleRate, onsets, p.seed), part.sampleRate);
      });
    }
  },
  {
    id: "vchop",
    label: "Chop vocal en rythme",
    group: "voix",
    hint: "Découpe la voix en tranches rythmiques selon un motif.",
    params: [
      {
        key: "division",
        label: "Division",
        min: 8,
        max: 16,
        step: 1,
        def: 16,
        choices: [
          { v: 8, label: "Croches" },
          { v: 16, label: "Doubles" }
        ]
      },
      {
        key: "motif",
        label: "Motif",
        min: 0,
        max: 2,
        step: 1,
        def: 0,
        choices: [
          { v: 0, label: "Saccadé" },
          { v: 1, label: "Rebond" },
          { v: 2, label: "Glitch" }
        ]
      }
    ],
    run: (buf, r, p, c) => {
      const patterns: number[][] = [
        [0, -1, 0, -1, 2, 2, -1, 3],
        [0, 0, 1, -1, 0, 2, 1, -1],
        [0, 1, 0, 1, 3, 3, 3, -1, 5, -1, 5, 6, -1, 7, 7, -1]
      ];
      const pat = patterns[p.motif] || patterns[0];
      return dsp(buf, r, (ch, sr) => vx.vocalChop(ch, sr, c.bpm, p.division, pat));
    }
  },
  {
    id: "swell",
    label: "Souffle inversé",
    group: "voix",
    hint: "Crée un effet de souffle inversé avec une montée en volume.",
    params: [
      { key: "dur", label: "Durée", min: 0.3, max: 4, step: 0.1, def: 1.5, unit: "s" },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.7 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.reverseSwell(ch, sr, p.dur, p.mix))
  },
  {
    id: "vverb",
    label: "Réverb de voix",
    group: "voix",
    hint: "Ajoute une réverbération adaptée à la voix.",
    params: [
      { key: "decay", label: "Durée", min: 0.4, max: 6, step: 0.1, def: 2, unit: "s" },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.3 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.reverb(ch, sr, p.decay, p.mix))
  },

  // DECOUPE
  {
    id: "keep",
    label: "Garder la sélection",
    group: "decoupe",
    hint: "Garde uniquement la région sélectionnée et supprime le reste.",
    whole: true,
    params: [],
    run: (buf, r) => Promise.resolve(se.keepOnly(buf, r))
  },
  {
    id: "silence",
    label: "Silence",
    group: "decoupe",
    hint: "Met la région sélectionnée au silence.",
    params: [],
    run: (buf, r) => Promise.resolve(se.silence(buf, r))
  },
  {
    id: "fadein",
    label: "Fondu d'entrée",
    group: "decoupe",
    hint: "Applique un fondu d'entrée à la région sélectionnée.",
    params: [
      {
        key: "curve",
        label: "Courbe",
        min: 0,
        max: 3,
        step: 1,
        def: 0,
        choices: [
          { v: 0, label: "Linéaire" },
          { v: 1, label: "Exponentielle" },
          { v: 2, label: "Logarithmique" },
          { v: 3, label: "S" }
        ]
      }
    ],
    run: (buf, r, p) => {
      const curves = ["lin", "exp", "log", "s"] as const;
      return Promise.resolve(se.fade(buf, r, "in", curves[p.curve] || "lin"));
    }
  },
  {
    id: "fadeout",
    label: "Fondu de sortie",
    group: "decoupe",
    hint: "Applique un fondu de sortie à la région sélectionnée.",
    params: [
      {
        key: "curve",
        label: "Courbe",
        min: 0,
        max: 3,
        step: 1,
        def: 0,
        choices: [
          { v: 0, label: "Linéaire" },
          { v: 1, label: "Exponentielle" },
          { v: 2, label: "Logarithmique" },
          { v: 3, label: "S" }
        ]
      }
    ],
    run: (buf, r, p) => {
      const curves = ["lin", "exp", "log", "s"] as const;
      return Promise.resolve(se.fade(buf, r, "out", curves[p.curve] || "lin"));
    }
  },
  {
    id: "strip",
    label: "Retirer les silences",
    group: "decoupe",
    hint: "Supprime les silences du son entier pour le raccourcir.",
    whole: true,
    params: [
      { key: "threshold", label: "Seuil", min: -70, max: -20, step: 1, def: -50, unit: "dB" },
      { key: "min", label: "Min", min: 50, max: 1000, step: 10, def: 250, unit: "ms" }
    ],
    run: (buf, _r, p) => Promise.resolve(se.stripSilence(buf, p.threshold, p.min))
  },
  {
    id: "reverse",
    label: "Inverser",
    group: "decoupe",
    hint: "Inverse l'ordre des échantillons de la région sélectionnée.",
    params: [],
    run: (buf, r) => Promise.resolve(se.reverse(buf, r))
  },

  // DYNAMIQUE
  {
    id: "gain",
    label: "Gain",
    group: "dynamique",
    hint: "Ajuste le volume de la région sélectionnée.",
    params: [
      { key: "db", label: "Gain", min: -24, max: 24, step: 1, def: 3, unit: "dB" }
    ],
    run: (buf, r, p) => Promise.resolve(se.gain(buf, r, p.db))
  },
  {
    id: "norm",
    label: "Normaliser",
    group: "dynamique",
    hint: "Normalise le pic de la région à un niveau cible.",
    params: [
      { key: "peak", label: "Crête", min: -12, max: 0, step: 1, def: -1, unit: "dB" }
    ],
    run: (buf, r, p) => Promise.resolve(se.normalize(buf, r, p.peak))
  },
  {
    id: "comp",
    label: "Compresser",
    group: "dynamique",
    hint: "Compresse la dynamique de la région sélectionnée.",
    params: [
      { key: "threshold", label: "Seuil", min: -50, max: 0, step: 1, def: -20, unit: "dB" },
      { key: "ratio", label: "Ratio", min: 1, max: 20, step: 1, def: 4 },
      { key: "makeup", label: "Makeup", min: 0, max: 18, step: 1, def: 4, unit: "dB" }
    ],
    run: (buf, r, p) => se.compress(buf, r, {
      thresholdDb: p.threshold,
      ratio: p.ratio,
      attackMs: 5,
      releaseMs: 120,
      makeupDb: p.makeup
    })
  },
  {
    id: "limit",
    label: "Limiter",
    group: "dynamique",
    hint: "Limite le volume maximum de la région.",
    params: [
      { key: "ceiling", label: "Plafond", min: -12, max: 0, step: 1, def: -1, unit: "dB" }
    ],
    run: (buf, r, p) => Promise.resolve(se.limit(buf, r, p.ceiling))
  },
  {
    id: "gate",
    label: "Gate",
    group: "dynamique",
    hint: "Coupe les sons en dessous d'un seuil (noise gate).",
    params: [
      { key: "threshold", label: "Seuil", min: -70, max: -10, step: 1, def: -40, unit: "dB" }
    ],
    run: (buf, r, p) => Promise.resolve(se.gate(buf, r, p.threshold, 1, 10, 50))
  },
  {
    id: "punch",
    label: "Transitoires",
    group: "dynamique",
    hint: "Accentue ou atténue les transitoires (attaque et maintien).",
    params: [
      { key: "attack", label: "Attaque", min: -12, max: 12, step: 1, def: 4, unit: "dB" },
      { key: "sustain", label: "Maintien", min: -12, max: 12, step: 1, def: -2, unit: "dB" }
    ],
    run: (buf, r, p) => Promise.resolve(se.transient(buf, r, p.attack, p.sustain))
  },

  // TEMPS
  {
    id: "tempo",
    label: "Étirer",
    group: "temps",
    hint: "Étire ou comprime la durée du son entier sans changer la hauteur.",
    whole: true,
    params: [
      { key: "factor", label: "Facteur", min: 0.5, max: 2, step: 0.05, def: 1.25, unit: "x" }
    ],
    run: (buf, _r, p) => ed.tempo(buf, p.factor)
  },
  {
    id: "brepeat",
    label: "Beat repeat",
    group: "temps",
    hint: "Répète la région sélectionnée à une division rythmique.",
    params: [
      {
        key: "division",
        label: "Division",
        min: 2,
        max: 16,
        step: 1,
        def: 8,
        choices: [
          { v: 2, label: "2" },
          { v: 4, label: "4" },
          { v: 8, label: "8" },
          { v: 16, label: "16" }
        ]
      }
    ],
    run: (buf, r, p) => Promise.resolve(se.beatRepeat(buf, r, p.division as 2 | 4 | 8 | 16))
  },
  {
    id: "stutter",
    label: "Stutter",
    group: "temps",
    hint: "Répète une tranche de la région sélectionnée.",
    params: [
      { key: "slice", label: "Tranche", min: 20, max: 500, step: 10, def: 120, unit: "ms" },
      { key: "repeats", label: "Répétitions", min: 2, max: 16, step: 1, def: 4 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.stutter(ch, sr, p.slice / 1000, p.repeats))
  },
  {
    id: "tstop",
    label: "Arrêt de bande",
    group: "temps",
    hint: "Simule un arrêt de bande magnétique avec un ralentissement.",
    params: [
      { key: "start", label: "Départ", min: 0, max: 95, step: 1, def: 60, unit: "%" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.tapeStop(ch, sr, p.start / 100))
  },
  {
    id: "tstart",
    label: "Démarrage de bande",
    group: "temps",
    hint: "Simule un démarrage de bande magnétique avec un accélération.",
    params: [
      { key: "end", label: "Fin", min: 5, max: 100, step: 1, def: 30, unit: "%" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.tapeStart(ch, sr, p.end / 100))
  },
  {
    id: "freeze",
    label: "Gel",
    group: "temps",
    hint: "Gèle un grain de la région sélectionnée.",
    params: [
      { key: "pos", label: "Position", min: 0, max: 95, step: 1, def: 30, unit: "%" },
      { key: "grain", label: "Grain", min: 20, max: 300, step: 10, def: 80, unit: "ms" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.freeze(ch, sr, p.pos / 100, p.grain))
  },
  {
    id: "shuffle",
    label: "Mélanger les tranches",
    group: "temps",
    hint: "Mélange aléatoirement les tranches de la région sélectionnée.",
    params: [
      { key: "n", label: "Tranches", min: 2, max: 16, step: 1, def: 8 },
      { key: "seed", label: "Graine", min: 1, max: 99, step: 1, def: 3 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.shuffleSlices(ch, sr, p.n, p.seed))
  },
  {
    id: "tgate",
    label: "Trance gate",
    group: "temps",
    hint: "Applique un gate rythmique style trance.",
    params: [
      {
        key: "division",
        label: "Division",
        min: 4,
        max: 32,
        step: 1,
        def: 16,
        choices: [
          { v: 4, label: "4" },
          { v: 8, label: "8" },
          { v: 16, label: "16" },
          { v: 32, label: "32" }
        ]
      },
      { key: "duty", label: "Duty", min: 0.1, max: 0.9, step: 0.05, def: 0.5 },
      { key: "depth", label: "Profondeur", min: 0, max: 1, step: 0.05, def: 1 }
    ],
    run: (buf, r, p, c) => dsp(buf, r, (ch, sr) => fx.tranceGate(ch, sr, c.bpm, p.division, p.duty, p.depth))
  },

  // HAUTEUR
  {
    id: "pitch",
    label: "Transposer (durée gardée)",
    group: "hauteur",
    hint: "Change la hauteur sans modifier la durée.",
    params: [
      { key: "semis", label: "Demi-tons", min: -12, max: 12, step: 1, def: -5, unit: "dt" }
    ],
    run: (buf, r, p) => se.withRegion(buf, r, (part) => ed.pitchKeep(part, p.semis))
  },
  {
    id: "varispeed",
    label: "Varispeed",
    group: "hauteur",
    hint: "Change la vitesse et la hauteur du son entier.",
    whole: true,
    params: [
      { key: "semis", label: "Demi-tons", min: -12, max: 12, step: 1, def: -12, unit: "dt" }
    ],
    run: (buf, _r, p) => ed.repitch(buf, p.semis)
  },

  // COULEUR
  {
    id: "eq",
    label: "Égaliseur",
    group: "couleur",
    hint: "Ajuste les fréquences graves, médiums et aigus.",
    params: [
      { key: "low", label: "Graves", min: -12, max: 12, step: 1, def: 0, unit: "dB" },
      { key: "mid", label: "Médiums", min: -12, max: 12, step: 1, def: 0 }, { key: "high", label: "Aigus", min: -12, max: 12, step: 1, def: 0, unit: "dB" },
      { key: "hp", label: "Coupe-bas", min: 0, max: 800, step: 10, def: 0, unit: "Hz" },
      { key: "lp", label: "Coupe-haut", min: 1000, max: 20000, step: 100, def: 20000, unit: "Hz" }
    ],
    run: (buf, r, p) => se.withRegion(buf, r, (part) => ed.eq(part, { low: p.low, mid: p.mid, high: p.high, hp: p.hp, lp: p.lp }))
  },
  {
    id: "crush",
    label: "Bitcrush",
    group: "couleur",
    hint: "Réduit la profondeur de bits pour un son lo-fi.",
    params: [
      { key: "bits", label: "Bits", min: 2, max: 16, step: 1, def: 6 },
      { key: "hold", label: "Maintien", min: 1, max: 32, step: 1, def: 4 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.bitcrush(ch, sr, p.bits, p.hold))
  },
  {
    id: "ring",
    label: "Modulation en anneau",
    group: "couleur",
    hint: "Module le signal avec une onde sinusoïdale.",
    params: [
      { key: "hz", label: "Fréquence", min: 20, max: 2000, step: 10, def: 300, unit: "Hz" },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.5 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.ringMod(ch, sr, p.hz, p.mix))
  },
  {
    id: "verb",
    label: "Réverb",
    group: "couleur",
    hint: "Ajoute de la réverbération.",
    params: [
      { key: "decay", label: "Durée", min: 0.3, max: 8, step: 0.1, def: 2.5, unit: "s" },
      { key: "mix", label: "Mélange", min: 0, max: 1, step: 0.01, def: 0.35 }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.reverb(ch, sr, p.decay, p.mix))
  },
  {
    id: "wide",
    label: "Élargir",
    group: "couleur",
    hint: "Élargit la stéréo avec un effet Haas.",
    params: [
      { key: "ms", label: "Retard", min: 2, max: 30, step: 1, def: 12, unit: "ms" }
    ],
    run: (buf, r, p) => dsp(buf, r, (ch, sr) => fx.haas(ch, sr, p.ms))
  },
  {
    id: "mono",
    label: "Mono",
    group: "couleur",
    hint: "Convertit le son en mono.",
    params: [],
    run: async (buf, r) => se.mono(buf, r)
  },
  {
    id: "flip",
    label: "Inverser la polarité",
    group: "couleur",
    hint: "Inverse la polarité du signal.",
    params: [],
    run: async (buf, r) => se.invertPolarity(buf, r)
  }
];

export interface Chain { id: string; label: string; hint: string; voice: boolean; steps: { tool: string; p: Record<string, number> }[] }
export const CHAINS: Chain[] = [
  {
    id: "vclean",
    label: "Voix propre",
    hint: "Nettoie la voix en retirant les respirations et en nivelant le niveau.",
    voice: true,
    steps: [
      { tool: "breath", p: {} },
      { tool: "deess", p: {} },
      { tool: "level", p: {} },
      { tool: "presence", p: { db: 3 } },
      { tool: "warmth", p: { db: 2 } }
    ]
  },
  {
    id: "vtune",
    label: "Voix autotune",
    hint: "Justesse instantanée façon tube pop, doublée et réverbérée.",
    voice: true,
    steps: [
      { tool: "tune", p: { speed: 0, amount: 1 } },
      { tool: "double", p: { mix: 0.35 } },
      { tool: "vverb", p: { mix: 0.25 } }
    ]
  },
  {
    id: "vradio",
    label: "Voix radio",
    hint: "Effet voix radio avec compression et présence.",
    voice: true,
    steps: [
      { tool: "phone", p: { drive: 0.5 } },
      { tool: "comp", p: {} },
      { tool: "presence", p: { db: 6 } }
    ]
  },
  {
    id: "vghost",
    label: "Voix fantôme",
    hint: "Voix éthérée avec formants élevés et réverbération.",
    voice: true,
    steps: [
      { tool: "formant", p: { semis: 4 } },
      { tool: "whisper", p: { mix: 0.5 } },
      { tool: "swell", p: {} },
      { tool: "vverb", p: { decay: 4, mix: 0.5 } }
    ]
  },
  {
    id: "vgiant",
    label: "Voix de géant",
    hint: "Voix grave et puissante avec chaleur.",
    voice: true,
    steps: [
      { tool: "formant", p: { semis: -5 } },
      { tool: "warmth", p: { db: 6 } },
      { tool: "vverb", p: { decay: 1.2, mix: 0.2 } }
    ]
  },
  {
    id: "vwide",
    label: "Voix doublée large",
    hint: "Voix doublée avec harmonie et élargissement stéréo.",
    voice: true,
    steps: [
      { tool: "double", p: {} },
      { tool: "harmony", p: { iv: 12, mix: 0.25 } },
      { tool: "wide", p: { ms: 10 } }
    ]
  },
  {
    id: "vchoir",
    label: "Chœur céleste",
    hint: "Effet chœur avec harmonies et réverbération.",
    voice: true,
    steps: [
      { tool: "choir", p: { mix: 0.6 } },
      { tool: "harmony", p: { iv: 7, mix: 0.35 } },
      { tool: "vverb", p: { decay: 5, mix: 0.45 } }
    ]
  },
  {
    id: "vglitch",
    label: "Glitch vocal",
    hint: "Effet glitch avec chops rythmiques et bitcrush.",
    voice: true,
    steps: [
      { tool: "vchop", p: { motif: 2 } },
      { tool: "crush", p: { bits: 8, hold: 2 } },
      { tool: "stutter", p: { slice: 60, repeats: 6 } }
    ]
  },
  {
    id: "vrobot",
    label: "Voix machine",
    hint: "Effet robot avec modulation en anneau et téléphone.",
    voice: true,
    steps: [
      { tool: "robot", p: {} },
      { tool: "phone", p: { drive: 0.2 } },
      { tool: "double", p: { mix: 0.4 } }
    ]
  },
  {
    id: "dlofi",
    label: "Lo-fi",
    hint: "Effet lo-fi avec bitcrush et égaliseur.",
    voice: false,
    steps: [
      { tool: "crush", p: { bits: 8 } },
      { tool: "eq", p: { lp: 5000 } },
      { tool: "verb", p: { decay: 1.5, mix: 0.2 } }
    ]
  },
  {
    id: "dtape",
    label: "Fin sur bande",
    hint: "Effet fin de bande avec arrêt de bande et réverbération.",
    voice: false,
    steps: [
      { tool: "tstop", p: { start: 70 } },
      { tool: "verb", p: { decay: 2, mix: 0.25 } }
    ]
  }
];

export async function runChain(buf: AudioBuffer, r: Region, chain: Chain, c: ToolCtx): Promise<AudioBuffer> {
  let current = buf;
  for (const step of chain.steps) {
    const tool = toolById(step.tool);
    if (!tool) continue;
    const p = { ...defaults(tool), ...step.p };
    const region = tool.whole ? { a: 0, b: current.duration } : r;
    current = await tool.run(current, region, p, c);
  }
  return current;
}

export function toolById(id: string): CellTool | undefined {
  return CELL_TOOLS.find(t => t.id === id);
}
