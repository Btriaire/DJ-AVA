import { styleFit, bestStyles, matchesStyle } from "./prepStyleFit";
import type { StemProfile } from "./stemProfile";

const p = (coverage: number, steadiness: number, onsetRate = 0): StemProfile => ({ coverage, loudDb: -12, onsetRate, steadiness, tags: [] });

export function prepStyleFitTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  const A = { profiles: { drums: p(0.9, 0.2, 3), bass: p(1, 1), vocals: p(0.5, 1), other: p(0.9, 1) }, strips: { bass: [0, 0, 0, 0] } };
  const B = { profiles: { bass: p(0.8, 1), other: p(0.9, 1) }, strips: {} };

  const fa = styleFit(A, 124);
  const fb = styleFit(B);

  if (fa === null || fb === null) { fails.push("styleFit ne doit pas renvoyer null pour A et B"); return fails; }

  check(styleFit({ profiles: {}, strips: {} }, 120) === null, "styleFit({ profiles: {}, strips: {} }, 120) doit renvoyer null");

  check(fa.club === 100 && fa.house === 100 && fa.techno === 72 && fa.trance === 75 && fa.dnb === 24 && fa.dub === 60 && fa.hiphop === 50 && fa.lofi === 26 && fa.ambient === 39 && fa.trap >= 77 && fa.trap <= 78, "Les valeurs de fa ne correspondent pas aux attentes");

  check(fb.ambient === 100 && fb.lofi === 76, "Les valeurs de fb ne correspondent pas aux attentes");

  check(Object.values(fa).every(v => Number.isInteger(v) && v >= 0 && v <= 100), "Les valeurs de fa doivent être des entiers entre 0 et 100");
  check(Object.values(fb).every(v => Number.isInteger(v) && v >= 0 && v <= 100), "Les valeurs de fb doivent être des entiers entre 0 et 100");

  const bestStylesFa2 = bestStyles(fa, 2, 55);
  check(bestStylesFa2.length === 2 && bestStylesFa2[0].id === "club" && bestStylesFa2[1].id === "house", "bestStyles(fa, 2, 55) doit renvoyer les ids \"club\" et \"house\" dans cet ordre");

  check(bestStyles(fa, 3, 55)[2].id === "trap", "bestStyles(fa, 3, 55)[2].id doit être \"trap\"");

  check(bestStyles(fa, 10, 95).length === 2, "bestStyles(fa, 10, 95) doit renvoyer 2 éléments");
  check(bestStyles(fa, 10, 101).length === 0, "bestStyles(fa, 10, 101) doit renvoyer 0 élément");

  check(matchesStyle("all", null) === true, "matchesStyle(\"all\", null) doit renvoyer true");
  check(matchesStyle("club", null) === false, "matchesStyle(\"club\", null) doit renvoyer false");
  check(matchesStyle("club", fa) === true, "matchesStyle(\"club\", fa) doit renvoyer true");
  check(matchesStyle("dnb", fa) === false, "matchesStyle(\"dnb\", fa) doit renvoyer false");
  check(matchesStyle("trap", fa, 90) === false, "matchesStyle(\"trap\", fa, 90) doit renvoyer false");

  return fails;
}
