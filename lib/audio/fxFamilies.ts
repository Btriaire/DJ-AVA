import { FX_LIST, type FxName } from "./fxTypes";

export interface FxFamily {
  id: "space" | "color" | "cut" | "rise";
  label: string;
  hint: string;
  ids: FxName[];
}

export const FX_FAMILIES: FxFamily[] = [
  {
    id: "space",
    label: "Espace",
    hint: "Échos et réverbes : le son s'étire et se prolonge",
    ids: ["echo", "reverb", "dub", "tape", "freeze", "wash", "echoout"],
  },
  {
    id: "color",
    label: "Filtres & couleur",
    hint: "Le timbre change : filtres, modulations, grain",
    ids: ["sweep", "wobble", "flanger", "phaser", "vowel", "ring", "crush"],
  },
  {
    id: "cut",
    label: "Coupes & rythme",
    hint: "Le son est haché, freiné, renversé ou répété en mesure",
    ids: ["gate", "roll", "brake", "reverse", "pump", "pan", "scatter", "mash", "halftime", "double"],
  },
  {
    id: "rise",
    label: "Montées",
    hint: "Tension avant un drop : bruit, accélération, hauteur",
    ids: ["noise", "build", "rise", "pitch"],
  },
];

export function familyOf(id: FxName): FxFamily {
  const found = FX_FAMILIES.find((f) => f.ids.includes(id));
  return found ?? FX_FAMILIES[0];
}

export function fxFamiliesTest(): string[] {
  const failures: string[] = [];
  const allFxIds = new Set<FxName>(FX_LIST.map((fx) => fx.id));
  const seen = new Set<FxName>();

  for (const family of FX_FAMILIES) {
    for (const fxId of family.ids) {
      if (!allFxIds.has(fxId)) {
        failures.push(`family "${family.id}" contains unknown fx "${fxId}"`);
      }
      if (seen.has(fxId)) {
        failures.push(`fx "${fxId}" appears in multiple families`);
      }
      seen.add(fxId);
    }
  }

  for (const fxId of allFxIds) {
    if (!seen.has(fxId)) {
      failures.push(`fx "${fxId}" is not in any family`);
    }
  }

  if (familyOf("echo").id !== "space") {
    failures.push('familyOf("echo").id !== "space"');
  }

  return failures;
}
