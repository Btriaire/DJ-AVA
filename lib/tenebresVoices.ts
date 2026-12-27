import { rateJitter } from "./tenebresSamples";

export type VoiceKind = "chant" | "cri" | "hurlement" | "foule" | "angoisse";

export interface VoiceDef {
  id: VoiceKind;
  label: string;
  hint: string;
  variants: number;
  long: boolean;
}

export interface VoiceSettings {
  grave: number;
  autoCries: boolean;
  criesEverySec: number;
}

function clamp(v: number, min: number, max: number): number {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

function safeNumber(v: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

export const VOICES: VoiceDef[] = [
  {
    id: "chant",
    label: "Chant grave",
    hint: "Un chœur d'hommes qui psalmodie, grave et solennel.",
    variants: 6,
    long: true,
  },
  {
    id: "cri",
    label: "Cris",
    hint: "Des cris d'hommes, de la colère à l'effort.",
    variants: 8,
    long: false,
  },
  {
    id: "hurlement",
    label: "Hurlements",
    hint: "Des hurlements de terreur ou de douleur.",
    variants: 8,
    long: false,
  },
  {
    id: "foule",
    label: "Foule",
    hint: "Une foule qui crie, piétine et s'affole.",
    variants: 5,
    long: true,
  },
  {
    id: "angoisse",
    label: "Angoisse",
    hint: "Une nappe sombre qui serre la gorge.",
    variants: 5,
    long: true,
  },
];

export function voiceUrl(kind: VoiceKind, n: number): string {
  let def: VoiceDef | undefined;
  for (const v of VOICES) {
    if (v.id === kind) {
      def = v;
      break;
    }
  }
  if (!def) return "";
  const rounded = Math.round(safeNumber(n, 1));
  const index = clamp(rounded, 1, def.variants);
  return "/tenebres/voix/" + kind + "-" + String(index) + ".ogg";
}

export const DEFAULT_VOICE: VoiceSettings = {
  grave: 0.3,
  autoCries: false,
  criesEverySec: 25,
};

export function voiceRate(grave: number, rand: () => number): number {
  const g = clamp(safeNumber(grave, 0), 0, 1);
  const base = rateJitter(rand) * (1 - 0.45 * g);
  return clamp(base, 0.4, 1.3);
}

export function nextCryKind(rand: () => number): VoiceKind {
  const raw = clamp(safeNumber(rand(), 0), 0, 0.999999);
  if (raw < 0.55) return "cri";
  if (raw < 0.8) return "hurlement";
  return "foule";
}
