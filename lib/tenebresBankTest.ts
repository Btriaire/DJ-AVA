import { THUNDERS, TENEBRES_PRESETS, DEFAULT_TENEBRES, pickVariant, distanceParams, nextAutoDelay } from "./tenebresBank";

export function tenebresBankTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, message: string): void => {
    if (!ok) fails.push(message);
  };

  const expectedThunderVariants = [4, 4, 3, 4, 3];
  const thunderIds = THUNDERS.map((entry) => entry.id);
  const uniqueThunderIds = new Set(thunderIds).size === thunderIds.length;
  const thunderVariantsMatch = THUNDERS.length === expectedThunderVariants.length && THUNDERS.every((entry, index) => entry.variants === expectedThunderVariants[index]);
  const thunderTextsPresent = THUNDERS.every((entry) => entry.label.trim().length > 0 && entry.hint.trim().length > 0);
  const thunderSecondsPositive = THUNDERS.every((entry) => entry.seconds > 0);
  check(
    THUNDERS.length === 5 && uniqueThunderIds && thunderVariantsMatch && thunderTextsPresent && thunderSecondsPositive,
    "Verification 1 echouee : THUNDERS doit contenir 5 entrees, avec des ids uniques, des variants [4, 4, 3, 4, 3] dans l'ordre, des labels et hints non vides, et des seconds > 0."
  );

  check(
    pickVariant(1, null, () => 0.5) === 0 && pickVariant(0, 3, () => 0.5) === 0,
    "Verification 2 echouee : pickVariant doit retourner 0 quand variants vaut 1 ou 0."
  );

  check(
    pickVariant(4, null, () => 0) === 0 && pickVariant(4, null, () => 0.99) === 3 && pickVariant(4, null, () => 1) === 3,
    "Verification 3 echouee : pickVariant sans last doit produire 0, 3 et 3 pour rand 0, 0.99 et 1 avec variants = 4."
  );

  check(
    pickVariant(4, 2, () => 0) === 0 &&
      pickVariant(4, 2, () => 0.99) === 3 &&
      pickVariant(4, 0, () => 0) === 1 &&
      pickVariant(4, 3, () => 0.99) === 2,
    "Verification 4 echouee : pickVariant avec last doit eviter last et respecter les valeurs attendues pour variants = 4."
  );

  let verification5Ok = true;
  let verification5Message = "Verification 5 echouee : pickVariant doit toujours retourner un entier dans l'intervalle valide et ne jamais retourner last.";
  const randomValues = [0, 0.2, 0.4, 0.6, 0.8, 0.99];
  for (let variantCount = 2; variantCount <= 6; variantCount += 1) {
    for (let lastIndex = 0; lastIndex < variantCount; lastIndex += 1) {
      for (const randomValue of randomValues) {
        const picked = pickVariant(variantCount, lastIndex, () => randomValue);
        const integerInRange = Number.isInteger(picked) && picked >= 0 && picked <= variantCount - 1;
        if (!integerInRange || picked === lastIndex) {
          verification5Ok = false;
          verification5Message = `Verification 5 echouee : pickVariant(${variantCount}, ${lastIndex}, rand=${randomValue}) a retourne ${picked}.`;
        }
      }
    }
  }
  check(verification5Ok, verification5Message);

  const sameDistanceParams = (first: ReturnType<typeof distanceParams>, second: ReturnType<typeof distanceParams>): boolean =>
    first.cutoffHz === second.cutoffHz && first.wet === second.wet && first.gainDb === second.gainDb && first.delayMs === second.delayMs;

  check(
    sameDistanceParams(distanceParams(0), { cutoffHz: 16000, wet: 0.1, gainDb: 0, delayMs: 0 }) &&
      sameDistanceParams(distanceParams(1), { cutoffHz: 700, wet: 0.7, gainDb: -14, delayMs: 1500 }) &&
      sameDistanceParams(distanceParams(5), distanceParams(1)) &&
      sameDistanceParams(distanceParams(-1), distanceParams(0)) &&
      sameDistanceParams(distanceParams(Number.NaN), distanceParams(0)),
    "Verification 6 echouee : distanceParams doit retourner les valeurs exactes pour 0 et 1, clamper 5 et -1, et traiter Number.NaN comme 0."
  );

  let verification7Ok = true;
  let previousDistanceParams: ReturnType<typeof distanceParams> | null = null;
  const monotonicSteps = [0, 0.25, 0.5, 0.75, 1];
  for (const step of monotonicSteps) {
    const currentDistanceParams = distanceParams(step);
    if (previousDistanceParams !== null) {
      if (
        !(
          currentDistanceParams.cutoffHz < previousDistanceParams.cutoffHz &&
          currentDistanceParams.wet > previousDistanceParams.wet &&
          currentDistanceParams.gainDb < previousDistanceParams.gainDb &&
          currentDistanceParams.delayMs > previousDistanceParams.delayMs
        )
      ) {
        verification7Ok = false;
      }
    }
    previousDistanceParams = currentDistanceParams;
  }
  check(
    verification7Ok,
    "Verification 7 echouee : entre d = 0, 0.25, 0.5, 0.75 et 1, cutoffHz et gainDb doivent strictement decroitre, wet et delayMs strictement croitre."
  );

  const middleDistanceParams = distanceParams(0.5);
  check(
    middleDistanceParams.cutoffHz >= 3000 &&
      middleDistanceParams.cutoffHz <= 3500 &&
      middleDistanceParams.wet === 0.4 &&
      middleDistanceParams.gainDb === -7 &&
      middleDistanceParams.delayMs === 750,
    "Verification 8 echouee : distanceParams(0.5) doit avoir cutoffHz entre 3000 et 3500, wet = 0.4, gainDb = -7 et delayMs = 750."
  );

  check(
    nextAutoDelay(10, () => 0) === 5 &&
      nextAutoDelay(10, () => 0.5) === 10 &&
      nextAutoDelay(1, () => 0) === 5 * 0.5 &&
      nextAutoDelay(Number.NaN, () => 0.5) === 20 &&
      nextAutoDelay(500, () => 0.5) === 120,
    "Verification 9 echouee : nextAutoDelay doit respecter les bornes et les valeurs exactes pour 10, 1, Number.NaN et 500."
  );

  const presetIds = TENEBRES_PRESETS.map((preset) => preset.id);
  const uniquePresetIds = new Set(presetIds).size === presetIds.length;
  const presetsInBounds = TENEBRES_PRESETS.every(
    (preset) =>
      preset.label.trim().length > 0 &&
      preset.hint.trim().length > 0 &&
      preset.s.level >= 0 &&
      preset.s.level <= 1 &&
      preset.s.distance >= 0 &&
      preset.s.distance <= 1 &&
      preset.s.intensity >= 0 &&
      preset.s.intensity <= 1 &&
      preset.s.rain >= 0 &&
      preset.s.rain <= 1 &&
      preset.s.autoEverySec >= 5 &&
      preset.s.autoEverySec <= 120
  );
  check(
    TENEBRES_PRESETS.length === 5 && uniquePresetIds && presetsInBounds && DEFAULT_TENEBRES.level === 0.8,
    "Verification 10 echouee : TENEBRES_PRESETS doit contenir 5 presets aux ids uniques, avec label et hint non vides, des champs dans leurs bornes, et DEFAULT_TENEBRES.level doit valoir 0.8."
  );

  return fails;
}
