export type ThunderKind = "crack" | "rumble" | "roll" | "distant" | "boom";

export interface ThunderDef {
  id: ThunderKind;
  label: string;
  hint: string;
  variants: number;
  seconds: number;
}

export const THUNDERS: ThunderDef[] = [
  {
    id: "crack",
    label: "Coup sec",
    hint: "Un craquement net, tout proche, comme une décharge qui claque au-dessus de la tête.",
    variants: 4,
    seconds: 1.2
  },
  {
    id: "rumble",
    label: "Grondement",
    hint: "Un grondement grave et profond qui s'éloigne lentement dans la nuit.",
    variants: 4,
    seconds: 4
  },
  {
    id: "roll",
    label: "Roulement",
    hint: "Un long roulement continu qui court d'un bout à l'autre du ciel.",
    variants: 3,
    seconds: 7
  },
  {
    id: "distant",
    label: "Lointain",
    hint: "Un orage lointain, sourd et filtré, à peine audible derrière la pluie.",
    variants: 4,
    seconds: 6
  },
  {
    id: "boom",
    label: "Tonnerre grave",
    hint: "Un coup de tonnerre très grave, presque un sub qui fait vibrer le sol.",
    variants: 3,
    seconds: 5
  }
];

export function pickVariant(variants: number, last: number | null, rand: () => number): number {
  if (!(typeof variants === "number" && Number.isFinite(variants)) || variants <= 1) {
    return 0;
  }

  const r = rand();

  if (
    last === null ||
    !(typeof last === "number" && Number.isFinite(last)) ||
    last < 0 ||
    last > variants - 1
  ) {
    return Math.min(Math.floor(r * variants), variants - 1);
  }

  const current = last;
  const i = Math.min(Math.floor(r * (variants - 1)), variants - 2);
  return i >= current ? i + 1 : i;
}

export interface Distance {
  cutoffHz: number;
  wet: number;
  gainDb: number;
  delayMs: number;
}

export function distanceParams(d: number): Distance {
  const value = typeof d === "number" && Number.isFinite(d) ? Math.min(1, Math.max(0, d)) : 0;
  const cutoffHz = Math.round(16000 * Math.pow(700 / 16000, value));
  const wet = Math.round((0.1 + 0.6 * value) * 1000) / 1000;
  const gainDbRaw = Math.round((-14 * value) * 10) / 10;
  const gainDb = gainDbRaw === 0 ? 0 : gainDbRaw;
  const delayMs = Math.round(1500 * value);

  return { cutoffHz, wet, gainDb, delayMs };
}

export interface TenebresSettings {
  level: number;
  distance: number;
  intensity: number;
  autoStorm: boolean;
  autoEverySec: number;
  rain: number;
}

export const DEFAULT_TENEBRES: TenebresSettings = {
  level: 0.8,
  distance: 0.3,
  intensity: 0.7,
  autoStorm: false,
  autoEverySec: 20,
  rain: 0
};

export interface TenebresPreset {
  id: string;
  label: string;
  hint: string;
  s: TenebresSettings;
}

export const TENEBRES_PRESETS: TenebresPreset[] = [
  {
    id: "orage-lointain",
    label: "Orage lointain",
    hint: "Un orage qui gronde loin derrière la pluie, plus atmosphère que menace.",
    s: {
      level: 0.7,
      distance: 0.8,
      intensity: 0.5,
      autoStorm: true,
      autoEverySec: 30,
      rain: 0.2
    }
  },
  {
    id: "siege",
    label: "Siège",
    hint: "Une pression continue, comme une armée qui encercle la nuit.",
    s: {
      level: 0.85,
      distance: 0.4,
      intensity: 0.8,
      autoStorm: true,
      autoEverySec: 15,
      rain: 0.1
    }
  },
  {
    id: "procession",
    label: "Procession",
    hint: "Un pas lourd et lent, traversé d'éclairs rares et de pluie fine.",
    s: {
      level: 0.7,
      distance: 0.5,
      intensity: 0.4,
      autoStorm: false,
      autoEverySec: 45,
      rain: 0.3
    }
  },
  {
    id: "champ-de-bataille",
    label: "Champ de bataille",
    hint: "Le ciel se déchire au-dessus du chaos, tonnerres rapprochés et pluie dense.",
    s: {
      level: 0.9,
      distance: 0.2,
      intensity: 1,
      autoStorm: true,
      autoEverySec: 8,
      rain: 0.4
    }
  },
  {
    id: "requiem",
    label: "Requiem",
    hint: "Une veillée funèbre sous un orage assourdi, presque recueilli.",
    s: {
      level: 0.6,
      distance: 0.6,
      intensity: 0.3,
      autoStorm: true,
      autoEverySec: 60,
      rain: 0.5
    }
  }
];

export function nextAutoDelay(everySec: number, rand: () => number): number {
  const e =
    typeof everySec === "number" && Number.isFinite(everySec)
      ? Math.min(120, Math.max(5, everySec))
      : 20;
  const r = rand();
  return Math.max(2, e * (0.5 + r));
}
