import type { VstKind } from "./vstPresets";

export type Lch = readonly [l: number, c: number, h: number]; // OKLCH

export interface Skin {
  face: Lch;
  ink: Lch;
  mat: "paint" | "alu" | "plastic" | "glass" | "tolex";
  cheek: "wood" | "alu" | "paint" | "none";
  side: Lch;
  trim: readonly Lch[];
  knob: Knob;
  type: "wide" | "heavy" | "thin" | "slant";
}

export type Knob =
  | "alu"
  | "noir"
  | "moog"
  | "korg"
  | "ivoire"
  | "sable"
  | "orange"
  | "bleu"
  | "azur"
  | "rouge"
  | "rubis"
  | "carmin"
  | "citron"
  | "roue";

export const SKINS: Record<VstKind, Skin> = {
  serum: {
    face: [0.24, 0.06, 255],
    ink: [0.97, 0.01, 250],
    mat: "glass",
    cheek: "none",
    side: [0.18, 0.02, 250],
    trim: [
      [0.75, 0.12, 230],
      [0.85, 0.08, 180],
    ],
    knob: "azur",
    type: "wide",
  },
  juno: {
    face: [0.28, 0.01, 250],
    ink: [0.98, 0.01, 250],
    mat: "plastic",
    cheek: "paint",
    side: [0.20, 0.01, 250],
    trim: [
      [0.62, 0.18, 28],
      [0.55, 0.14, 250],
    ],
    knob: "noir",
    type: "wide",
  },
  moog: {
    face: [0.16, 0.01, 70],
    ink: [0.98, 0.01, 80],
    mat: "paint",
    cheek: "wood",
    side: [0.40, 0.075, 52],
    trim: [[0.72, 0.10, 85]],
    knob: "moog",
    type: "heavy",
  },
  alchemy: {
    face: [0.26, 0.05, 185],
    ink: [0.97, 0.01, 190],
    mat: "glass",
    cheek: "none",
    side: [0.16, 0.03, 190],
    trim: [
      [0.68, 0.12, 185],
      [0.80, 0.10, 160],
    ],
    knob: "bleu",
    type: "wide",
  },
  tb303: {
    face: [0.78, 0.01, 250],
    ink: [0.12, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.55, 0.01, 250],
    trim: [[0.64, 0.16, 55]],
    knob: "orange",
    type: "thin",
  },
  fm8: {
    face: [0.22, 0.025, 60],
    ink: [0.97, 0.01, 80],
    mat: "plastic",
    cheek: "none",
    side: [0.16, 0.02, 60],
    trim: [[0.68, 0.11, 185]],
    knob: "noir",
    type: "wide",
  },
  organ: {
    face: [0.20, 0.03, 50],
    ink: [0.98, 0.01, 80],
    mat: "paint",
    cheek: "wood",
    side: [0.36, 0.08, 50],
    trim: [
      [0.82, 0.04, 85],
      [0.12, 0.005, 250],
    ],
    knob: "ivoire",
    type: "heavy",
  },
  pluck: {
    face: [0.86, 0.03, 85],
    ink: [0.12, 0.02, 70],
    mat: "plastic",
    cheek: "wood",
    side: [0.45, 0.07, 55],
    trim: [
      [0.45, 0.06, 55],
      [0.20, 0.01, 250],
    ],
    knob: "sable",
    type: "wide",
  },
  prophet: {
    face: [0.24, 0.015, 240],
    ink: [0.98, 0.01, 250],
    mat: "paint",
    cheek: "wood",
    side: [0.42, 0.08, 50],
    trim: [
      [0.55, 0.14, 250],
      [0.62, 0.16, 28],
      [0.75, 0.13, 95],
    ],
    knob: "noir",
    type: "wide",
  },
  obxa: {
    face: [0.18, 0.01, 250],
    ink: [0.98, 0.01, 250],
    mat: "paint",
    cheek: "none",
    side: [0.12, 0.01, 250],
    trim: [
      [0.55, 0.15, 250],
      [0.68, 0.10, 230],
    ],
    knob: "noir",
    type: "slant",
  },
  cs80: {
    face: [0.30, 0.01, 250],
    ink: [0.97, 0.01, 250],
    mat: "paint",
    cheek: "wood",
    side: [0.38, 0.07, 55],
    trim: [
      [0.60, 0.10, 250],
      [0.78, 0.01, 250],
    ],
    knob: "noir",
    type: "heavy",
  },
  solina: {
    face: [0.80, 0.015, 220],
    ink: [0.12, 0.01, 220],
    mat: "alu",
    cheek: "wood",
    side: [0.44, 0.08, 50],
    trim: [
      [0.18, 0.01, 250],
      [0.55, 0.10, 240],
    ],
    knob: "alu",
    type: "wide",
  },
  arp2600: {
    face: [0.32, 0.035, 250],
    ink: [0.97, 0.01, 250],
    mat: "paint",
    cheek: "none",
    side: [0.16, 0.01, 250],
    trim: [[0.68, 0.15, 55]],
    knob: "orange",
    type: "heavy",
  },
  stage73: {
    face: [0.20, 0.005, 250],
    ink: [0.98, 0.01, 250],
    mat: "tolex",
    cheek: "none",
    side: [0.14, 0.005, 250],
    trim: [
      [0.78, 0.01, 250],
      [0.55, 0.12, 250],
    ],
    knob: "ivoire",
    type: "wide",
  },
  ms20: {
    face: [0.22, 0.01, 250],
    ink: [0.97, 0.01, 250],
    mat: "plastic",
    cheek: "paint",
    side: [0.18, 0.01, 250],
    trim: [
      [0.88, 0.01, 250],
      [0.60, 0.17, 28],
    ],
    knob: "noir",
    type: "slant",
  },
  buchla: {
    face: [0.82, 0.015, 230],
    ink: [0.12, 0.01, 230],
    mat: "alu",
    cheek: "alu",
    side: [0.68, 0.01, 230],
    trim: [[0.52, 0.14, 250]],
    knob: "bleu",
    type: "wide",
  },
  jupiter8: {
    face: [0.20, 0.01, 250],
    ink: [0.98, 0.01, 250],
    mat: "paint",
    cheek: "wood",
    side: [0.40, 0.07, 55],
    trim: [
      [0.68, 0.15, 55],
      [0.55, 0.14, 250],
      [0.62, 0.14, 145],
    ],
    knob: "noir",
    type: "wide",
  },
  synclavier: {
    face: [0.18, 0.02, 30],
    ink: [0.98, 0.01, 80],
    mat: "paint",
    cheek: "wood",
    side: [0.34, 0.085, 45],
    trim: [
      [0.55, 0.16, 28],
      [0.72, 0.10, 85],
    ],
    knob: "rubis",
    type: "heavy",
  },
  emulator: {
    face: [0.80, 0.025, 240],
    ink: [0.13, 0.01, 240],
    mat: "paint",
    cheek: "paint",
    side: [0.42, 0.02, 240],
    trim: [
      [0.55, 0.12, 250],
      [0.62, 0.14, 28],
    ],
    knob: "sable",
    type: "wide",
  },
  mellotron: {
    face: [0.90, 0.02, 90],
    ink: [0.10, 0.01, 70],
    mat: "paint",
    cheek: "wood",
    side: [0.42, 0.07, 52],
    trim: [
      [0.58, 0.16, 25],
      [0.15, 0.01, 250],
    ],
    knob: "ivoire",
    type: "wide",
  },
  pigments: {
    face: [0.25, 0.05, 260],
    ink: [0.97, 0.01, 250],
    mat: "glass",
    cheek: "none",
    side: [0.16, 0.03, 260],
    trim: [
      [0.68, 0.16, 30],
      [0.80, 0.10, 50],
    ],
    knob: "orange",
    type: "wide",
  },
  wavestation: {
    face: [0.16, 0.005, 250],
    ink: [0.98, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.12, 0.005, 250],
    trim: [
      [0.55, 0.13, 240],
      [0.62, 0.12, 150],
    ],
    knob: "korg",
    type: "wide",
  },
  ppgwave: {
    face: [0.30, 0.06, 245],
    ink: [0.97, 0.01, 250],
    mat: "paint",
    cheek: "none",
    side: [0.20, 0.03, 245],
    trim: [
      [0.78, 0.08, 230],
      [0.55, 0.14, 250],
    ],
    knob: "bleu",
    type: "wide",
  },
  basildon: {
    face: [0.22, 0.04, 255],
    ink: [0.98, 0.01, 250],
    mat: "paint",
    cheek: "none",
    side: [0.16, 0.02, 255],
    trim: [
      [0.58, 0.13, 250],
      [0.82, 0.01, 250],
    ],
    knob: "azur",
    type: "slant",
  },
  hansa: {
    face: [0.28, 0.005, 250],
    ink: [0.97, 0.01, 250],
    mat: "paint",
    cheek: "none",
    side: [0.18, 0.005, 250],
    trim: [[0.72, 0.13, 75]],
    knob: "noir",
    type: "heavy",
  },
  violator: {
    face: [0.12, 0.005, 250],
    ink: [0.98, 0.01, 250],
    mat: "glass",
    cheek: "paint",
    side: [0.10, 0.005, 250],
    trim: [[0.58, 0.18, 20]],
    knob: "rouge",
    type: "slant",
  },
  subtractor: {
    face: [0.79, 0.012, 235],
    ink: [0.13, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.55, 0.01, 250],
    trim: [
      [0.68, 0.15, 55],
      [0.55, 0.12, 250],
    ],
    knob: "orange",
    type: "wide",
  },
  malstrom: {
    face: [0.80, 0.04, 145],
    ink: [0.12, 0.02, 145],
    mat: "plastic",
    cheek: "none",
    side: [0.55, 0.03, 145],
    trim: [
      [0.58, 0.13, 145],
      [0.55, 0.12, 250],
    ],
    knob: "alu",
    type: "wide",
  },
  thor: {
    face: [0.34, 0.01, 250],
    ink: [0.97, 0.01, 250],
    mat: "alu",
    cheek: "none",
    side: [0.22, 0.01, 250],
    trim: [
      [0.62, 0.08, 240],
      [0.80, 0.01, 250],
    ],
    knob: "alu",
    type: "heavy",
  },
  nnxt: {
    face: [0.84, 0.025, 80],
    ink: [0.12, 0.02, 70],
    mat: "plastic",
    cheek: "none",
    side: [0.55, 0.02, 80],
    trim: [
      [0.48, 0.06, 55],
      [0.55, 0.10, 250],
    ],
    knob: "sable",
    type: "wide",
  },
  europa: {
    face: [0.34, 0.05, 220],
    ink: [0.97, 0.01, 230],
    mat: "glass",
    cheek: "none",
    side: [0.22, 0.03, 220],
    trim: [
      [0.68, 0.10, 200],
      [0.80, 0.07, 230],
    ],
    knob: "azur",
    type: "wide",
  },
  grain: {
    face: [0.23, 0.012, 255],
    ink: [0.98, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.15, 0.01, 250],
    trim: [[0.82, 0.15, 95]],
    knob: "citron",
    type: "wide",
  },
  humana: {
    face: [0.88, 0.03, 85],
    ink: [0.12, 0.02, 70],
    mat: "paint",
    cheek: "none",
    side: [0.62, 0.03, 85],
    trim: [[0.45, 0.06, 55]],
    knob: "ivoire",
    type: "thin",
  },
  sh101: {
    face: [0.77, 0.008, 250],
    ink: [0.13, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.55, 0.01, 250],
    trim: [
      [0.55, 0.13, 250],
      [0.62, 0.16, 28],
    ],
    knob: "noir",
    type: "wide",
  },
  sys100: {
    face: [0.20, 0.02, 160],
    ink: [0.97, 0.01, 160],
    mat: "paint",
    cheek: "none",
    side: [0.14, 0.015, 160],
    trim: [[0.58, 0.13, 150]],
    knob: "noir",
    type: "heavy",
  },
  vp330: {
    face: [0.16, 0.005, 250],
    ink: [0.98, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.12, 0.005, 250],
    trim: [
      [0.60, 0.14, 145],
      [0.78, 0.08, 150],
    ],
    knob: "korg",
    type: "wide",
  },
  d50: {
    face: [0.18, 0.005, 250],
    ink: [0.98, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.13, 0.005, 250],
    trim: [[0.62, 0.04, 240]],
    knob: "noir",
    type: "wide",
  },
  jd800: {
    face: [0.32, 0.01, 250],
    ink: [0.97, 0.01, 250],
    mat: "paint",
    cheek: "none",
    side: [0.20, 0.01, 250],
    trim: [[0.62, 0.13, 145]],
    knob: "noir",
    type: "heavy",
  },
  jp8000: {
    face: [0.26, 0.05, 255],
    ink: [0.97, 0.01, 250],
    mat: "plastic",
    cheek: "none",
    side: [0.17, 0.03, 255],
    trim: [
      [0.55, 0.14, 250],
      [0.72, 0.10, 220],
    ],
    knob: "azur",
    type: "wide",
  },
  gtrelec: {
    face: [0.38, 0.12, 28],
    ink: [0.97, 0.01, 80],
    mat: "glass",
    cheek: "none",
    side: [0.25, 0.09, 28],
    trim: [[0.86, 0.04, 85]],
    knob: "ivoire",
    type: "slant",
  },
  gtrfolk: {
    face: [0.82, 0.05, 75],
    ink: [0.12, 0.02, 70],
    mat: "paint",
    cheek: "wood",
    side: [0.40, 0.08, 50],
    trim: [[0.38, 0.07, 50]],
    knob: "sable",
    type: "wide",
  },
  strings: { face: [0.2, 0.006, 60], ink: [0.97, 0.01, 85], mat: "paint", cheek: "none", side: [0.15, 0.006, 60], trim: [[0.6, 0.1, 55]], knob: "noir", type: "wide" },
  gtrbass: {
    face: [0.30, 0.04, 55],
    ink: [0.97, 0.01, 80],
    mat: "glass",
    cheek: "none",
    side: [0.12, 0.01, 250],
    trim: [
      [0.12, 0.005, 250],
      [0.70, 0.12, 75],
    ],
    knob: "noir",
    type: "heavy",
  },
};

export const css = (c: Lch, a = 1): string =>
  `oklch(${c[0]} ${c[1]} ${c[2]}${a < 1 ? ` / ${a}` : ""})`;

export function selfTest(): void {
  const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

  const oklchToLinearRgb = (c: Lch): readonly [number, number, number] => {
    const [L, C, H] = c;
    const h = (H * Math.PI) / 180;
    const a = C * Math.cos(h);
    const b = C * Math.sin(h);

    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const bb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

    return [clamp01(r), clamp01(g), clamp01(bb)];
  };

  const luminance = (c: Lch): number => {
    const [r, g, b] = oklchToLinearRgb(c);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const contrast = (a: Lch, b: Lch): number => {
    const la = luminance(a);
    const lb = luminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  };

  const normalizedHue = (h: number): number => ((h % 360) + 360) % 360;

  const isViolet = (c: Lch): boolean => {
    const h = normalizedHue(c[2]);
    return c[1] > 0.03 && h >= 280 && h <= 330;
  };

  const checkViolet = (c: Lch, label: string): void => {
    if (isViolet(c)) {
      throw new Error(`Teinte violette interdite dans ${label}: ${JSON.stringify(c)}`);
    }
  };

  const keys = Object.keys(SKINS) as VstKind[];

  for (const key of keys) {
    const skin = SKINS[key];
    const ratio = contrast(skin.ink, skin.face);
    if (ratio < 7) {
      throw new Error(
        `Contraste insuffisant pour ${key}: ${ratio.toFixed(3)} (< 7)`,
      );
    }

    checkViolet(skin.face, `${key}.face`);
    checkViolet(skin.ink, `${key}.ink`);
    checkViolet(skin.side, `${key}.side`);
    skin.trim.forEach((trim, index) => {
      checkViolet(trim, `${key}.trim[${index}]`);
    });
  }

  const sameLch = (a: Lch, b: Lch): boolean =>
    a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  const sameTrim = (a: readonly Lch[], b: readonly Lch[]): boolean => {
    if (a.length !== b.length) return false;
    return a.every((x, index) => {
      const y = b[index];
      return y !== undefined && sameLch(x, y);
    });
  };

  for (let i = 0; i < keys.length; i += 1) {
    for (let j = i + 1; j < keys.length; j += 1) {
      const ka = keys[i];
      const kb = keys[j];
      if (ka === undefined || kb === undefined) continue;

      const a = SKINS[ka];
      const b = SKINS[kb];

      if (
        sameLch(a.face, b.face) &&
        a.cheek === b.cheek &&
        sameTrim(a.trim, b.trim)
      ) {
        throw new Error(
          `Facades identiques: ${ka} et ${kb} (face, cheek et trim égaux)`,
        );
      }
    }
  }
}
