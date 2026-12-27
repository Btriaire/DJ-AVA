import { calmFromPrep, matchesCalmFilter } from "./prepCalm";
import type { StemProfile } from "./stemProfile";

const p = (coverage: number, steadiness: number, onsetRate = 0): StemProfile => ({
    coverage,
    loudDb: -12,
    onsetRate,
    steadiness,
    tags: []
});

export function prepCalmTest(): string[] {
    const fails: string[] = [];
    const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

    check(matchesCalmFilter("all", null) === true, "matchesCalmFilter(\"all\", null) devrait retourner true");
    check(matchesCalmFilter("all", 10) === true, "matchesCalmFilter(\"all\", 10) devrait retourner true");
    check(matchesCalmFilter("calm", null) === false, "matchesCalmFilter(\"calm\", null) devrait retourner false");
    check(matchesCalmFilter("mid", null) === false, "matchesCalmFilter(\"mid\", null) devrait retourner false");
    check(matchesCalmFilter("vif", null) === false, "matchesCalmFilter(\"vif\", null) devrait retourner false");
    check(matchesCalmFilter("calm", 75) === true, "matchesCalmFilter(\"calm\", 75) devrait retourner true");
    check(matchesCalmFilter("calm", 74) === false, "matchesCalmFilter(\"calm\", 74) devrait retourner false");
    check(matchesCalmFilter("mid", 74) === true, "matchesCalmFilter(\"mid\", 74) devrait retourner true");
    check(matchesCalmFilter("mid", 50) === true, "matchesCalmFilter(\"mid\", 50) devrait retourner true");
    check(matchesCalmFilter("mid", 49) === false, "matchesCalmFilter(\"mid\", 49) devrait retourner false");
    check(matchesCalmFilter("mid", 75) === false, "matchesCalmFilter(\"mid\", 75) devrait retourner false");
    check(matchesCalmFilter("vif", 49) === true, "matchesCalmFilter(\"vif\", 49) devrait retourner true");
    check(matchesCalmFilter("vif", 50) === false, "matchesCalmFilter(\"vif\", 50) devrait retourner false");
    check(matchesCalmFilter("vif", 0) === true, "matchesCalmFilter(\"vif\", 0) devrait retourner true");

    check(calmFromPrep({ profiles: {}, strips: {} }) === null, "calmFromPrep({ profiles: {}, strips: {} }) devrait retourner null");

    const calmProfiles = {
        drums: p(0.9, 0.2, 0),
        bass: p(0.9, 1),
        other: p(0.9, 1)
    };
    const calmStrips = { bass: [0, 0, 0, 0] };
    check(calmFromPrep({ profiles: calmProfiles, strips: calmStrips }) === 100, "calmFromPrep avec des profils calmes devrait retourner 100");

    const agitatedProfiles = {
        drums: p(0.9, 0.2, 6),
        bass: p(0.9, 0),
        other: p(0.9, 0)
    };
    const agitatedStrips = { bass: [0, -12, 0, -12] };
    check(calmFromPrep({ profiles: agitatedProfiles, strips: agitatedStrips }) === 0, "calmFromPrep avec des profils agités devrait retourner 0");

    const mediumProfiles = {
        drums: p(0.9, 0.2, 1.5),
        bass: p(0.9, 0.5)
    };
    const mediumStrips = { bass: [0, -3, 0, -3] };
    check(calmFromPrep({ profiles: mediumProfiles, strips: mediumStrips }) === 60, "calmFromPrep avec des profils moyens devrait retourner 60");

    const absentProfiles = {
        vocals: p(0.05, 0),
        bass: p(0.9, 1)
    };
    check(calmFromPrep({ profiles: absentProfiles, strips: {} }) === 100, "calmFromPrep avec une piste quasi absente devrait ignorer cette piste et retourner 100");

    const drumsProfiles = {
        drums: p(0.9, 0),
        bass: p(0.9, 1)
    };
    check(calmFromPrep({ profiles: drumsProfiles, strips: {} }) === 100, "calmFromPrep avec une batterie calme ne devrait pas compter dans le score final");

    const calmScore = calmFromPrep({ profiles: calmProfiles, strips: calmStrips });
    const mediumScore = calmFromPrep({ profiles: mediumProfiles, strips: mediumStrips });
    const agitatedScore = calmFromPrep({ profiles: agitatedProfiles, strips: agitatedStrips });
    check(calmScore !== null && mediumScore !== null && agitatedScore !== null && calmScore > mediumScore && mediumScore > agitatedScore, "Le score de calme devrait être strictement supérieur au score moyen, lui-même strictement supérieur au score agité");

    return fails;
}
