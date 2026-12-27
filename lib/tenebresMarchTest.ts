import {
  MARCH_VOICES,
  MARCH_PATTERNS,
  DEFAULT_MARCH,
  clampBpm,
  stepSeconds,
  velocityAt,
  humanizeOffset,
} from "./tenebresMarch";

export function tenebresMarchTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) {
      fails.push(m);
    }
  };
  const near = (a: number, b: number): boolean => {
    if (typeof a !== "number" || !Number.isFinite(a)) {
      return false;
    }
    return Math.abs(a - b) <= 1e-9;
  };

  check(MARCH_VOICES.length === 4, "MARCH_VOICES devrait contenir 4 voix");
  check(
    MARCH_VOICES[0] === "snare" && MARCH_VOICES[1] === "kick" && MARCH_VOICES[2] === "timp" && MARCH_VOICES[3] === "rim",
    "MARCH_VOICES devrait valoir snare,kick,timp,rim"
  );

  check(MARCH_PATTERNS.length === 12, "MARCH_PATTERNS devrait contenir 12 motifs");

  const expectedIds: string[] = ["marche", "cortege", "assaut", "tambours", "funebre", "glas", "militaire", "charge", "execution", "retraite", "roulement_funebre", "roulement_militaire"];
  const ids: string[] = MARCH_PATTERNS.map((p) => p.id);
  check(ids.length === 12, "il devrait y avoir exactement 12 identifiants de motif");
  for (let i = 0; i < expectedIds.length; i += 1) {
    check(ids[i] === expectedIds[i], "identifiant de motif inattendu à la position " + i);
  }
  const uniqueIds: string[] = [];
  for (const id of ids) {
    if (uniqueIds.indexOf(id) < 0) {
      uniqueIds.push(id);
    }
  }
  check(uniqueIds.length === ids.length, "les identifiants de motif devraient être uniques");

  for (const p of MARCH_PATTERNS) {
    check(p.steps === 16, "le motif " + p.id + " devrait compter 16 pas");
    check(typeof p.label === "string" && p.label.trim().length > 0, "label vide pour le motif " + p.id);
    check(typeof p.hint === "string" && p.hint.trim().length > 0, "hint vide pour le motif " + p.id);
    for (const voice of MARCH_VOICES) {
      const row: number[] = p.rows[voice];
      check(Array.isArray(row), "rangée absente pour " + voice + " dans le motif " + p.id);
      if (Array.isArray(row)) {
        check(row.length === 16, "la rangée " + voice + " du motif " + p.id + " devrait avoir 16 valeurs");
        for (let i = 0; i < row.length; i += 1) {
          const value = row[i];
          const valid =
            typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
          check(valid, "valeur invalide en " + voice + "[" + i + "] du motif " + p.id);
        }
      }
    }
  }

  const expectedBpms: number[] = [100, 56, 132, 84, 40, 36, 116, 150, 60, 84, 56, 120];
  for (let i = 0; i < expectedBpms.length; i += 1) {
    const p = MARCH_PATTERNS[i];
    check(p !== undefined, "motif absent à la position " + i);
    if (p !== undefined) {
      check(p.bpm === expectedBpms[i], "bpm inattendu pour le motif " + p.id);
    }
  }

  check(DEFAULT_MARCH.pattern === "marche", "DEFAULT_MARCH.pattern devrait valoir marche");
  check(DEFAULT_MARCH.bpm === 100, "DEFAULT_MARCH.bpm devrait valoir 100");
  check(near(DEFAULT_MARCH.level, 0.8), "DEFAULT_MARCH.level devrait valoir 0.8");
  check(near(DEFAULT_MARCH.humanize, 0.4), "DEFAULT_MARCH.humanize devrait valoir 0.4");
  check(DEFAULT_MARCH.follow === false, "DEFAULT_MARCH.follow devrait valoir false");

  check(clampBpm(100) === 100, "clampBpm(100) devrait valoir 100");
  check(clampBpm(10) === 30, "clampBpm(10) devrait valoir 30");
  check(clampBpm(500) === 160, "clampBpm(500) devrait valoir 160");
  check(clampBpm(Number.NaN) === 90, "clampBpm(NaN) devrait valoir 90");

  check(near(stepSeconds(120), 0.125), "stepSeconds(120) devrait valoir 0.125");
  check(near(stepSeconds(60), 0.25), "stepSeconds(60) devrait valoir 0.25");
  check(near(stepSeconds(1), 60 / 30 / 4), "stepSeconds(1) devrait valoir 60/30/4");

  let marche: (typeof MARCH_PATTERNS)[number] | undefined;
  for (const p of MARCH_PATTERNS) {
    if (p.id === "marche") {
      marche = p;
    }
  }

  if (marche === undefined) {
    check(false, "motif marche introuvable");
  } else {
    check(near(velocityAt(marche, "kick", 0), 1), "velocityAt(marche, kick, 0) devrait valoir 1");
    check(near(velocityAt(marche, "kick", 16), 1), "velocityAt(marche, kick, 16) devrait valoir 1");
    check(near(velocityAt(marche, "snare", -1), 0.5), "velocityAt(marche, snare, -1) devrait valoir 0.5");
    check(near(velocityAt(marche, "snare", 2), 0.5), "velocityAt(marche, snare, 2) devrait valoir 0.5");
    check(near(velocityAt(marche, "timp", 3), 0), "velocityAt(marche, timp, 3) devrait valoir 0");
    check(near(velocityAt(marche, "snare", Number.NaN), 1), "velocityAt(marche, snare, NaN) devrait valoir 1");
  }

  check(near(humanizeOffset(0, () => 0.5), 0), "humanizeOffset(0, 0.5) devrait valoir 0");
  check(near(humanizeOffset(0.4, () => 0.5), 0), "humanizeOffset(0.4, 0.5) devrait valoir 0");
  check(near(humanizeOffset(1, () => 0), -0.012), "humanizeOffset(1, 0) devrait valoir -0.012");
  check(near(humanizeOffset(1, () => 1), 0.012), "humanizeOffset(1, 1) devrait valoir 0.012");
  check(near(humanizeOffset(2, () => 1), 0.012), "humanizeOffset(2, 1) devrait valoir 0.012");
  check(near(humanizeOffset(1, () => 0.5), 0), "humanizeOffset(1, 0.5) devrait valoir 0");
  check(near(humanizeOffset(Number.NaN, () => 0), 0), "humanizeOffset(NaN, 0) devrait valoir 0");
  check(near(humanizeOffset(1, () => Number.NaN), 0), "humanizeOffset(1, NaN) devrait valoir 0");
  check(near(humanizeOffset(1, () => 3), 0.012), "humanizeOffset(1, 3) devrait valoir 0.012");
  check(near(humanizeOffset(1, () => -3), -0.012), "humanizeOffset(1, -3) devrait valoir -0.012");

  return fails;
}
