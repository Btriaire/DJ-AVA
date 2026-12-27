import {
  bellPeriodSec,
  clampTension,
  dissonanceRatio,
  heartBpm,
  infrasoundHz,
  scareGapSec,
  scareKind,
  silenceBeforeSec,
} from "./tenebresPeur";

export function tenebresPeurTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  check(clampTension(NaN) === 0.3, "clampTension(NaN) doit valoir 0.3");
  check(clampTension(4) === 1, "clampTension(4) doit valoir 1");
  check(heartBpm(0) === 52, "heartBpm(0) doit valoir 52");
  check(heartBpm(1) === 128, "heartBpm(1) doit valoir 128");
  check(infrasoundHz(0) === 24, "infrasoundHz(0) doit valoir 24");
  check(infrasoundHz(1) === 36, "infrasoundHz(1) doit valoir 36");
  check(dissonanceRatio(0.2) === 1.5, "dissonanceRatio(0.2) doit valoir 1.5");
  check(Math.abs(dissonanceRatio(0.9) - 1.4142) <= 1e-4, "dissonanceRatio(0.9) doit valoir 1.4142");
  check(scareGapSec(() => 0.5, 0) === 75, "scareGapSec(0.5, 0) doit valoir 75 secondes");
  check(scareGapSec(() => 0.5, 1) === 10, "scareGapSec(0.5, 1) doit valoir 10 secondes");
  check(silenceBeforeSec(1) === 0.2, "silenceBeforeSec(1) doit valoir 0.2 seconde");
  check(bellPeriodSec(0) === 40, "bellPeriodSec(0) doit valoir 40 secondes");
  check(scareKind(() => 0) === "sursaut-souffle", "scareKind(0) doit donner sursaut-souffle");
  check(scareKind(() => 0.999) === "sursaut-coup", "scareKind(0.999) doit donner sursaut-coup");

  const gap0 = scareGapSec(() => 0.5, 0);
  const gap5 = scareGapSec(() => 0.5, 0.5);
  const gap1 = scareGapSec(() => 0.5, 1);
  check(gap0 > gap5 && gap5 > gap1, "scareGapSec doit décroître quand la tension monte");

  const silence0 = silenceBeforeSec(0);
  const silence5 = silenceBeforeSec(0.5);
  const silence1 = silenceBeforeSec(1);
  check(silence0 > silence5 && silence5 > silence1, "silenceBeforeSec doit décroître quand la tension monte");

  return fails;
}
