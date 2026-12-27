import {
  BAR_BEATS,
  followsTempo,
  gridPeriod,
  heartPeriod,
  nextAligned,
} from "./tenebresGrid";

export function runTenebresGridTests(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, message: string): void => {
    if (!ok) fails.push(message);
  };
  const close = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

  check(
    close(gridPeriod(120, 1, 1), 0.5) &&
      close(gridPeriod(120, 1, 4), 2) &&
      close(gridPeriod(120, 2, 1), 0.25),
    "gridPeriod: valeurs nominales incorrectes (0.5 / 2 / 0.25 attendues)"
  );
  check(
    gridPeriod(0, 1, 1) === 0 &&
      gridPeriod(120, 0, 1) === 0 &&
      gridPeriod(NaN, 1, 1) === 0,
    "gridPeriod: bpm ou rate invalide doit retourner 0"
  );
  check(
    close(gridPeriod(120, 1, 100), gridPeriod(120, 1, 16)),
    "gridPeriod: beats doit etre borne a 16"
  );
  check(
    close(nextAligned(1.2, 0, 0.5), 1.5) &&
      close(nextAligned(1.5, 0, 0.5), 1.5) &&
      close(nextAligned(-0.1, 0, 0.5), 0) &&
      close(nextAligned(3, 10, 0.5), 3),
    "nextAligned: alignement ouest/est incorrect (dont k negatif avec origin > now)"
  );
  check(
    nextAligned(1.0, 0, 0) === 1.0 && nextAligned(1.0, 0, NaN) === 1.0,
    "nextAligned: periode invalide doit retourner now"
  );
  check(
    close(heartPeriod(0.2, 0.5), 0.5) &&
      close(heartPeriod(0.5, 0.5), 0.25) &&
      close(heartPeriod(1, 0.5), 0.25) &&
      close(heartPeriod(-3, 0.5), 0.5) &&
      close(heartPeriod(NaN, 0.5), 0.5) &&
      heartPeriod(0.9, 0) === 0,
    "heartPeriod: tension bornee ou beat invalide mal gere"
  );
  check(
    followsTempo(120, 1) === true &&
      followsTempo(0, 1) === false &&
      followsTempo(120, 0) === false &&
      followsTempo(NaN, 1) === false,
    "followsTempo: detection de tempo invalide incorrecte"
  );
  check(BAR_BEATS === 4, "BAR_BEATS doit valoir 4");

  return fails;
}
