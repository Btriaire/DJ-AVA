export type MarchVoice = "snare" | "kick" | "timp" | "rim";

export const MARCH_VOICES: MarchVoice[] = ["snare", "kick", "timp", "rim"];

export interface MarchPattern {
  id: string;
  label: string;
  hint: string;
  steps: number;
  bpm: number;
  rows: Record<MarchVoice, number[]>;
  // when true, each snare step is played as a fast roll of four strokes
  roll?: boolean;
}

export interface MarchSettings {
  pattern: string;
  bpm: number;
  level: number;
  humanize: number;
  follow: boolean;
}

function zeros(): number[] {
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
}

export const MARCH_PATTERNS: MarchPattern[] = [
  {
    id: "marche",
    label: "Marche",
    hint: "Une marche à deux temps, sèche et régulière",
    steps: 16,
    bpm: 100,
    rows: {
      snare: [1, 0, 0.5, 0, 1, 0, 0.5, 0, 1, 0, 0.5, 0, 1, 0.5, 1, 0.5],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      timp: zeros(),
      rim: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    },
  },
  {
    id: "cortege",
    label: "Cortège funèbre",
    hint: "Très lent : une caisse voilée et une timbale sourde",
    steps: 16,
    bpm: 56,
    rows: {
      snare: [0.6, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      timp: [0.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0],
      rim: zeros(),
    },
  },
  {
    id: "assaut",
    label: "Assaut",
    hint: "Un roulement nerveux qui pousse en avant",
    steps: 16,
    bpm: 132,
    rows: {
      snare: [1, 0.6, 0.8, 0.6, 1, 0.6, 0.8, 0.6, 1, 0.6, 0.8, 0.6, 1, 0.8, 1, 0.8],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      timp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0],
      rim: zeros(),
    },
  },
  {
    id: "tambours",
    label: "Grands tambours",
    hint: "Des timbales lourdes, comme une armée qui approche",
    steps: 16,
    bpm: 84,
    rows: {
      snare: zeros(),
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      timp: [1, 0, 0.6, 0, 0, 0.6, 0, 0.8, 1, 0, 0.6, 0, 0, 0.6, 0.8, 0.8],
      rim: zeros(),
    },
  },
  {
    id: "funebre",
    label: "Marche funèbre",
    hint: "Lente et grave, des pas qui pèsent, un tambour voilé sur chaque temps",
    steps: 16,
    bpm: 40,
    rows: {
      snare: [0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      timp: [0.7, 0, 0, 0, 0.7, 0, 0, 0, 0.7, 0, 0, 0, 0.7, 0, 0, 0],
      rim: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }
  },
  {
    id: "glas",
    label: "Glas des tambours",
    hint: "Un coup isolé, long silence, comme une cloche qui tinte pour un mort",
    steps: 16,
    bpm: 36,
    rows: {
      snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0],
      timp: [0.9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rim: [0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }
  },
  {
    id: "militaire",
    label: "Marche au pas",
    hint: "Pas de parade cadencés, claquement net à chaque temps fort",
    steps: 16,
    bpm: 116,
    rows: {
      snare: [0.9, 0.4, 0.9, 0.4, 0.9, 0.4, 0.9, 0.4, 0.9, 0.4, 0.9, 0.4, 0.9, 0.4, 0.9, 0.4],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      timp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rim: [0.7, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0]
    }
  },
  {
    id: "charge",
    label: "Pas de charge",
    hint: "Rapide et serré, les tambours poussent la troupe en avant",
    steps: 16,
    bpm: 150,
    rows: {
      snare: [0.5, 0.3, 0.7, 0.3, 0.9, 0.3, 0.7, 0.3, 0.9, 0.3, 0.7, 0.3, 1, 0.5, 1, 0.9],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      timp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0],
      rim: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }
  },
  {
    id: "execution",
    label: "Roulement d'exécution",
    hint: "Un roulement qui monte puis s'arrête net, pour les condamnés",
    steps: 16,
    bpm: 60,
    rows: {
      snare: [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 1],
      kick: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      timp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rim: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }
  },
  {
    id: "retraite",
    label: "Retraite",
    hint: "Une marche qui s'éloigne et se fait plus discrète à chaque mesure",
    steps: 16,
    bpm: 84,
    rows: {
      snare: [0.8, 0, 0, 0, 0.6, 0, 0, 0, 0.4, 0, 0, 0, 0.2, 0, 0, 0],
      kick: [0.9, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0],
      timp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0],
      rim: [0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3, 0]
    }
  },
  {
    id: "roulement_funebre",
    label: "Roulement funèbre",
    hint: "Un roulement sourd et continu, qui gonfle lentement",
    steps: 16,
    bpm: 56,
    roll: true,
    rows: {
      snare: [0.4, 0.5, 0.6, 0.6, 0.7, 0.7, 0.8, 0.8, 0.9, 0.9, 1, 1, 1, 0.9, 0.7, 0.5],
      kick: [0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0],
      timp: [0.6, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0],
      rim: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
  },
  {
    id: "roulement_militaire",
    label: "Roulement militaire",
    hint: "Un roulement vif et régulier, accentué sur les temps forts",
    steps: 16,
    bpm: 120,
    roll: true,
    rows: {
      snare: [1, 0.5, 0.7, 0.5, 1, 0.5, 0.7, 0.5, 1, 0.5, 0.7, 0.5, 1, 0.6, 0.8, 1],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      timp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rim: [0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0],
    },
  },
];

export const DEFAULT_MARCH: MarchSettings = {
  pattern: "marche",
  bpm: 100,
  level: 0.8,
  humanize: 0.4,
  follow: false,
};

export function clampBpm(bpm: number): number {
  if (typeof bpm !== "number" || !Number.isFinite(bpm)) {
    return 90;
  }
  if (bpm < 30) {
    return 30;
  }
  if (bpm > 160) {
    return 160;
  }
  return bpm;
}

export function stepSeconds(bpm: number): number {
  return 60 / clampBpm(bpm) / 4;
}

export function velocityAt(p: MarchPattern, voice: MarchVoice, step: number): number {
  const rounded: number = typeof step === "number" && Number.isFinite(step) ? Math.round(step) : 0;
  const steps: number = typeof p.steps === "number" && Number.isFinite(p.steps) && p.steps > 0 ? p.steps : 16;
  const s: number = ((rounded % steps) + steps) % steps;
  const row: number[] | undefined = p.rows[voice];
  if (!row) {
    return 0;
  }
  const value: number | undefined = row[s];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return value;
}

export function humanizeOffset(humanize: number, rand: () => number): number {
  let h: number = typeof humanize === "number" && Number.isFinite(humanize) ? humanize : 0;
  if (h < 0) {
    h = 0;
  }
  if (h > 1) {
    h = 1;
  }
  const drawn: number = rand();
  let r: number = typeof drawn === "number" && Number.isFinite(drawn) ? drawn : 0.5;
  if (r < 0) {
    r = 0;
  }
  if (r > 1) {
    r = 1;
  }
  return (2 * r - 1) * 0.012 * h;
}
