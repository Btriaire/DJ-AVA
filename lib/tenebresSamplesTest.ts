import {
  MAX_SAMPLE_VARIANTS,
  RAIN_URL,
  sampleUrl,
  rateJitter,
  pickSample,
} from "./tenebresSamples";

export function tenebresSamplesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) fails.push(m);
  };
  const approx = (a: number, b: number) => Math.abs(a - b) <= 1e-9;

  check(MAX_SAMPLE_VARIANTS === 4, "MAX_SAMPLE_VARIANTS doit valoir 4");
  check(RAIN_URL === "/tenebres/pluie.ogg", "RAIN_URL doit valoir /tenebres/pluie.ogg");

  check(
    sampleUrl("crack", 1) === "/tenebres/orage/crack-1.ogg",
    "sampleUrl crack 1 doit produire /tenebres/orage/crack-1.ogg",
  );
  check(
    sampleUrl("boom", 4) === "/tenebres/orage/boom-4.ogg",
    "sampleUrl boom 4 doit produire /tenebres/orage/boom-4.ogg",
  );
  check(
    sampleUrl("roll", 9) === "/tenebres/orage/roll-4.ogg",
    "sampleUrl roll 9 doit etre borne a /tenebres/orage/roll-4.ogg",
  );
  check(
    sampleUrl("roll", 0) === "/tenebres/orage/roll-1.ogg",
    "sampleUrl roll 0 doit etre borne a /tenebres/orage/roll-1.ogg",
  );
  check(
    sampleUrl("distant", 2.4) === "/tenebres/orage/distant-2.ogg",
    "sampleUrl distant 2.4 doit arrondir a /tenebres/orage/distant-2.ogg",
  );

  check(approx(rateJitter(() => 0), 0.9), "rateJitter avec 0 doit valoir 0.9");
  check(approx(rateJitter(() => 1), 1.1), "rateJitter avec 1 doit valoir 1.1");
  check(approx(rateJitter(() => 0.5), 1), "rateJitter avec 0.5 doit valoir 1");
  check(
    approx(rateJitter(() => Number.NaN), 1),
    "rateJitter avec une valeur non finie doit valoir 1",
  );
  check(approx(rateJitter(() => -3), 0.9), "rateJitter avec -3 doit valoir 0.9");
  check(approx(rateJitter(() => 7), 1.1), "rateJitter avec 7 doit valoir 1.1");

  check(pickSample(1, null, () => 0.5) === 0, "pickSample count 1 doit retourner 0");
  check(pickSample(0, 2, () => 0.5) === 0, "pickSample count 0 doit retourner 0");
  check(pickSample(4, null, () => 0.99) === 3, "pickSample sans dernier doit retourner 3");
  check(pickSample(4, 2, () => 0) === 0, "pickSample avec dernier 2 et rand 0 doit retourner 0");
  check(pickSample(4, 0, () => 0) === 1, "pickSample avec dernier 0 et rand 0 doit retourner 1");
  check(pickSample(4, 3, () => 0.99) === 2, "pickSample avec dernier 3 et rand 0.99 doit retourner 2");

  const randValues = [0, 0.2, 0.4, 0.6, 0.8, 0.99];
  for (let count = 2; count <= 4; count += 1) {
    for (let last = 0; last < count; last += 1) {
      for (const value of randValues) {
        const picked = pickSample(count, last, () => value);
        check(
          Number.isInteger(picked),
          `pickSample count=${count} last=${last} rand=${value} doit retourner un entier`,
        );
        check(
          picked >= 0 && picked < count,
          `pickSample count=${count} last=${last} rand=${value} doit rester dans [0, ${count - 1}]`,
        );
        check(
          picked !== last,
          `pickSample count=${count} last=${last} rand=${value} ne doit pas rejouer le dernier`,
        );
      }
    }
  }

  return fails;
}
