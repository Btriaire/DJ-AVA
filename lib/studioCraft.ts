// AVA Music Studio: AudioCraft track replacement, passage punch-out, seamless loop tiling & recipes.
import type { Stereo } from "./studioSong";

export type CraftMode = "replace" | "layer" | "follow";

export interface CraftRecipe {
  id: string;
  label: string;
  hint: string;
  mode: CraftMode;
  target: string;
  kind: string;
  defaultSec: number;
}

export const CRAFT_RECIPES: readonly CraftRecipe[] = [
  {
    id: "replace-drums",
    label: "Remplacer la batterie",
    hint: "Génère une nouvelle batterie qui remplace exactement le passage sélectionné.",
    mode: "replace",
    target: "drums",
    kind: "drums only",
    defaultSec: 10,
  },
  {
    id: "replace-bass",
    label: "Remplacer la basse",
    hint: "Génère une nouvelle basse qui remplace exactement le passage sélectionné.",
    mode: "replace",
    target: "bass",
    kind: "deep bassline",
    defaultSec: 10,
  },
  {
    id: "replace-other",
    label: "Remplacer mélodie / nappes",
    hint: "Génère une nouvelle mélodie ou nappe qui remplace le passage sélectionné.",
    mode: "replace",
    target: "other",
    kind: "synth lead melody",
    defaultSec: 15,
  },
  {
    id: "layer-perc",
    label: "Ajouter des percussions",
    hint: "Génère des percussions qui s'ajoutent en superposition sur le passage.",
    mode: "layer",
    target: "",
    kind: "percussion loop",
    defaultSec: 10,
  },
  {
    id: "layer-acid",
    label: "Ajouter une ligne Acid 303",
    hint: "Génère une ligne Acid 303 qui s'ajoute en superposition sur le passage.",
    mode: "layer",
    target: "",
    kind: "acid 303 bassline",
    defaultSec: 10,
  },
  {
    id: "follow-next",
    label: "Inventer la suite",
    hint: "Génère la suite du morceau en gardant le même groove et les mêmes instruments.",
    mode: "follow",
    target: "",
    kind: "same groove, same instruments, evolving",
    defaultSec: 15,
  },
];

export function tileStereo(
  s: Stereo,
  targetSamples: number,
  fadeSamples = 96 // two thousandths of a second: longer, each repeat lost the attack of its first kick
): Stereo {
  const [left, right] = s;
  const len = left.length;

  if (len === 0 || targetSamples <= 0) {
    return [new Float32Array(0), new Float32Array(0)];
  }

  const outL = new Float32Array(targetSamples);
  const outR = new Float32Array(targetSamples);

  if (targetSamples <= len) {
    // Troncature avec court fade-out de sortie (borné à 1/4 de la longueur)
    const fade = Math.min(fadeSamples, Math.floor(targetSamples / 4));
    const fadeStart = targetSamples - fade;
    for (let i = 0; i < targetSamples; i++) {
      let gain = 1.0;
      if (fade > 0 && i >= fadeStart) {
        gain = 1.0 - (i - fadeStart) / fade;
      }
      outL[i] = left[i] * gain;
      outR[i] = right[i] * gain;
    }
  } else {
    // Extension par répétition avec crossfade doux aux jonctions
    const fade = Math.min(fadeSamples, Math.floor(len / 4));
    for (let i = 0; i < targetSamples; i++) {
      const srcIdx = i % len;
      const cycleStart = Math.floor(i / len) * len;
      const posInCycle = i - cycleStart;

      let gain = 1.0;
      if (fade > 0 && cycleStart > 0 && posInCycle < fade) {
        gain = posInCycle / fade;
      }
      if (fade > 0 && posInCycle >= len - fade && cycleStart + len < targetSamples) {
        const fadeOutGain = (len - posInCycle) / fade;
        gain = Math.min(gain, fadeOutGain);
      }

      outL[i] = left[srcIdx] * gain;
      outR[i] = right[srcIdx] * gain;
    }
  }

  return [outL, outR];
}

export function punchOutPassage(
  s: Stereo,
  fromSample: number,
  toSample: number,
  fadeSamples = 960
): Stereo {
  const [left, right] = s;
  const len = left.length;

  const outL = new Float32Array(len);
  const outR = new Float32Array(len);

  // Copie initiale
  outL.set(left);
  outR.set(right);

  const from = Math.max(0, Math.min(fromSample, len));
  const to = Math.max(0, Math.min(toSample, len));

  if (from >= to) {
    return [outL, outR];
  }

  // Zone de silence
  for (let i = from; i < to; i++) {
    outL[i] = 0;
    outR[i] = 0;
  }

  // Fondu sortant juste avant fromSample (ou au début de la zone)
  const fadeOutStart = Math.max(0, from - fadeSamples);
  for (let i = fadeOutStart; i < from; i++) {
    const t = (i - fadeOutStart) / (from - fadeOutStart);
    const gain = 1.0 - t;
    outL[i] = left[i] * gain;
    outR[i] = right[i] * gain;
  }

  // Fondu entrant à la sortie de toSample
  const fadeInEnd = Math.min(len, to + fadeSamples);
  for (let i = to; i < fadeInEnd; i++) {
    const t = (i - to) / (fadeInEnd - to);
    const gain = t;
    outL[i] = left[i] * gain;
    outR[i] = right[i] * gain;
  }

  return [outL, outR];
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function craftSummary(args: {
  mode: CraftMode;
  targetLabel: string;
  kindLabel: string;
  fromSec: number;
  toSec: number;
  genSec: number;
  fillPassage: boolean;
}): string {
  const { mode, targetLabel, kindLabel, fromSec, toSec, genSec, fillPassage } = args;
  const fromStr = formatTime(fromSec);
  const toStr = formatTime(toSec);

  if (mode === "replace") {
    const fillNote = fillPassage
      ? ` (boucle de ${genSec} s étendue au passage)`
      : ` (génération de ${genSec} s)`;
    return `Remplace « ${targetLabel} » de ${fromStr} à ${toStr}${fillNote}. Le reste de la piste ne change pas.`;
  }

  if (mode === "layer") {
    return `Ajoute « ${kindLabel} » en superposition de ${fromStr} à ${toStr} (${genSec} s générées). Les pistes existantes restent intactes.`;
  }

  // follow
  return `Invente la suite à partir de ${toStr} : ${genSec} s de « ${kindLabel} » en gardant le même groove et les mêmes instruments.`;
}

export function selfTest(): void {
  const is = (ok: boolean, m: string) => {
    if (!ok) throw new Error("studioCraft " + m);
  };

  // --- tileStereo tests ---

  // Cas vide
  const empty: Stereo = [new Float32Array(0), new Float32Array(0)];
  const emptyResult = tileStereo(empty, 100);
  is(emptyResult[0].length === 0 && emptyResult[1].length === 0, "tileStereo empty input");

  // Cas targetSamples <= 0
  const small: Stereo = [new Float32Array([1, 2, 3]), new Float32Array([4, 5, 6])];
  const zeroResult = tileStereo(small, 0);
  is(zeroResult[0].length === 0 && zeroResult[1].length === 0, "tileStereo targetSamples <= 0");

  // Troncature : 1000 échantillons -> 500
  const longL = new Float32Array(1000);
  const longR = new Float32Array(1000);
  for (let i = 0; i < 1000; i++) {
    longL[i] = 0.5;
    longR[i] = -0.5;
  }
  const truncated = tileStereo([longL, longR], 500, 960);
  is(truncated[0].length === 500, "tileStereo truncation length");
  is(truncated[1].length === 500, "tileStereo truncation length R");
  // Pas de NaN
  for (let i = 0; i < 500; i++) {
    is(!Number.isNaN(truncated[0][i]), "tileStereo truncation NaN L");
    is(!Number.isNaN(truncated[1][i]), "tileStereo truncation NaN R");
  }
  // Le début doit être intact (avant le fade-out)
  is(truncated[0][0] === 0.5, "tileStereo truncation start value");

  // Extension : 100 échantillons -> 300 avec crossfade
  const shortL = new Float32Array(100).fill(0.5);
  const shortR = new Float32Array(100).fill(-0.5);
  const ext = tileStereo([shortL, shortR], 300, 10);
  is(ext[0].length === 300 && ext[1].length === 300, "tileStereo extension length");
  is(ext[0][50] === 0.5 && ext[0][150] === 0.5 && ext[0][250] === 0.5, "tileStereo extension body");

  // --- punchOutPassage tests ---
  const ones: Stereo = [new Float32Array(1000).fill(1), new Float32Array(1000).fill(1)];
  const punched = punchOutPassage(ones, 300, 700, 20);
  is(punched[0][100] === 1 && punched[0][500] === 0 && punched[0][900] === 1, "punchOutPassage core");
  is(punched[0][290] > 0 && punched[0][290] < 1, "punchOutPassage fade out");
  is(punched[0][710] > 0 && punched[0][710] < 1, "punchOutPassage fade in");

  // --- craftSummary tests ---
  const s1 = craftSummary({ mode: "replace", targetLabel: "Batterie", kindLabel: "Batterie seule", fromSec: 16, toSec: 32, genSec: 10, fillPassage: true });
  const s2 = craftSummary({ mode: "layer", targetLabel: "", kindLabel: "Percussions", fromSec: 0, toSec: 10, genSec: 10, fillPassage: false });
  const s3 = craftSummary({ mode: "follow", targetLabel: "", kindLabel: "Suite", fromSec: 20, toSec: 30, genSec: 15, fillPassage: false });
  is(s1.includes("Batterie") && s1.includes("0:16") && s2.includes("superposition") && s3.includes("0:30"), "craftSummary");
}
