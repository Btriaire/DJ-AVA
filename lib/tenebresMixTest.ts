import {
  MAX_SAMPLE_GAIN,
  MIN_SAMPLE_GAIN,
  MAX_BUS,
  BUS_BOOST,
  MAX_VOICES,
  MIN_VOICES,
  MAX_VOICES_LIMIT,
  sampleGain,
  busLevel,
  voiceCap,
  overflow,
} from "./tenebresMix";

export function tenebresMixTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) fails.push(m);
  };

  // Gains d'échantillon
  check(sampleGain(0) === 1, "sampleGain(0) doit valoir 1");
  check(sampleGain(Number.NaN) === 1, "sampleGain(NaN) doit valoir 1");
  check(sampleGain(0.18) === 1, "sampleGain(0.18) doit valoir 1");
  check(
    sampleGain(0.001) === MAX_SAMPLE_GAIN,
    "sampleGain(0.001) doit être plafonné à MAX_SAMPLE_GAIN",
  );
  check(
    sampleGain(10) === MIN_SAMPLE_GAIN,
    "sampleGain(10) doit être plancher à MIN_SAMPLE_GAIN",
  );

  // Niveaux de bus
  check(busLevel(0, true) === 0, "busLevel(0, true) doit valoir 0");
  check(busLevel(1, true) === MAX_BUS, "busLevel(1, true) doit atteindre MAX_BUS");
  check(busLevel(0.5, true) === 0.8, "busLevel(0.5, true) doit valoir 0.8");
  check(busLevel(0.5, false) === 0, "busLevel fermé doit valoir 0");
  check(
    busLevel(Number.NaN, true) === 0.8 * BUS_BOOST,
    "busLevel(NaN, true) doit valoir 0.8 * BUS_BOOST",
  );

  // Plafond de voix
  check(voiceCap(1) === MIN_VOICES, "voiceCap(1) doit valoir MIN_VOICES");
  check(
    voiceCap(999) === MAX_VOICES_LIMIT,
    "voiceCap(999) doit valoir MAX_VOICES_LIMIT",
  );
  check(voiceCap(Number.NaN) === MAX_VOICES, "voiceCap(NaN) doit valoir MAX_VOICES");

  // Dépassement de voix
  check(overflow(10, 24) === 0, "overflow(10, 24) doit valoir 0");
  check(overflow(30, 24) === 6, "overflow(30, 24) doit valoir 6");
  check(overflow(Number.NaN) === 0, "overflow(NaN) doit valoir 0");

  return fails;
}
