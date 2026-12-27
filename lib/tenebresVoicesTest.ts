import { VOICES, voiceUrl, DEFAULT_VOICE, voiceRate, nextCryKind } from "./tenebresVoices";

export function tenebresVoicesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) fails.push(m);
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9;

  // 1. Catalogue VOICES
  const ids = VOICES.map((v) => v.id);
  const attendusIds = ["chant", "cri", "hurlement", "foule", "angoisse"];
  check(
    VOICES.length === 5,
    "VOICES doit contenir exactement 5 entrees, obtenu " + String(VOICES.length) + "."
  );
  check(
    ids.length === 5 && attendusIds.every((id, i) => ids[i] === id),
    "Les ids de VOICES doivent etre [chant, cri, hurlement, foule, angoisse] dans cet ordre, obtenu [" +
      ids.join(", ") +
      "]."
  );
  check(
    new Set(ids).size === ids.length,
    "Les ids de VOICES doivent etre uniques, obtenu [" + ids.join(", ") + "]."
  );
  const variants = VOICES.map((v) => v.variants);
  const attendusVariants = [6, 8, 8, 5, 5];
  check(
    variants.length === 5 && attendusVariants.every((n, i) => variants[i] === n),
    "Les variants de VOICES doivent etre [6, 8, 8, 5, 5], obtenu [" + variants.join(", ") + "]."
  );
  const longs = VOICES.map((v) => v.long);
  const attendusLongs = [true, false, false, true, true];
  check(
    longs.length === 5 && attendusLongs.every((b, i) => longs[i] === b),
    "Les drapeaux long de VOICES doivent etre [true, false, false, true, true], obtenu [" +
      longs.map((b) => String(b)).join(", ") +
      "]."
  );
  check(
    VOICES.every((v) => typeof v.label === "string" && v.label.trim().length > 0),
    "Chaque entree de VOICES doit avoir un label non vide."
  );
  check(
    VOICES.every((v) => typeof v.hint === "string" && v.hint.trim().length > 0),
    "Chaque entree de VOICES doit avoir un hint non vide."
  );

  // 2. voiceUrl
  check(
    voiceUrl("chant", 1) === "/tenebres/voix/chant-1.ogg",
    'voiceUrl("chant", 1) doit valoir "/tenebres/voix/chant-1.ogg", obtenu "' +
      voiceUrl("chant", 1) +
      '".'
  );
  check(
    voiceUrl("cri", 8) === "/tenebres/voix/cri-8.ogg",
    'voiceUrl("cri", 8) doit valoir "/tenebres/voix/cri-8.ogg", obtenu "' +
      voiceUrl("cri", 8) +
      '".'
  );
  check(
    voiceUrl("cri", 99) === "/tenebres/voix/cri-8.ogg",
    'voiceUrl("cri", 99) doit etre borne a la variante maximale et valoir "/tenebres/voix/cri-8.ogg", obtenu "' +
      voiceUrl("cri", 99) +
      '".'
  );
  check(
    voiceUrl("foule", 0) === "/tenebres/voix/foule-1.ogg",
    'voiceUrl("foule", 0) doit etre borne a 1 et valoir "/tenebres/voix/foule-1.ogg", obtenu "' +
      voiceUrl("foule", 0) +
      '".'
  );
  check(
    voiceUrl("angoisse", 3.4) === "/tenebres/voix/angoisse-3.ogg",
    'voiceUrl("angoisse", 3.4) doit arrondir a 3 et valoir "/tenebres/voix/angoisse-3.ogg", obtenu "' +
      voiceUrl("angoisse", 3.4) +
      '".'
  );
  check(
    voiceUrl("inconnu" as never, 1) === "",
    'voiceUrl avec un kind inconnu doit retourner une chaine vide, obtenu "' +
      voiceUrl("inconnu" as never, 1) +
      '".'
  );

  // 3. DEFAULT_VOICE
  check(
    DEFAULT_VOICE.grave === 0.3,
    "DEFAULT_VOICE.grave doit valoir 0.3, obtenu " + String(DEFAULT_VOICE.grave) + "."
  );
  check(
    DEFAULT_VOICE.autoCries === false,
    "DEFAULT_VOICE.autoCries doit valoir false, obtenu " + String(DEFAULT_VOICE.autoCries) + "."
  );
  check(
    DEFAULT_VOICE.criesEverySec === 25,
    "DEFAULT_VOICE.criesEverySec doit valoir 25, obtenu " + String(DEFAULT_VOICE.criesEverySec) + "."
  );

  // 4. voiceRate
  check(
    near(voiceRate(0, () => 0.5), 1),
    "voiceRate(0, 0.5) doit valoir 1 a 1e-9 pres, obtenu " + String(voiceRate(0, () => 0.5)) + "."
  );
  check(
    near(voiceRate(1, () => 0.5), 0.55),
    "voiceRate(1, 0.5) doit valoir 0.55 a 1e-9 pres, obtenu " + String(voiceRate(1, () => 0.5)) + "."
  );
  check(
    near(voiceRate(0, () => 0), 0.9),
    "voiceRate(0, 0) doit valoir 0.9 a 1e-9 pres, obtenu " + String(voiceRate(0, () => 0)) + "."
  );
  check(
    near(voiceRate(0, () => 1), 1.1),
    "voiceRate(0, 1) doit valoir 1.1 a 1e-9 pres, obtenu " + String(voiceRate(0, () => 1)) + "."
  );
  check(
    voiceRate(5, () => 0.5) === voiceRate(1, () => 0.5),
    "voiceRate(5, 0.5) doit egaler voiceRate(1, 0.5) car grave est borne a 1, obtenu " +
      String(voiceRate(5, () => 0.5)) +
      " contre " +
      String(voiceRate(1, () => 0.5)) +
      "."
  );
  check(
    voiceRate(Number.NaN, () => 0.5) === voiceRate(0, () => 0.5),
    "voiceRate(NaN, 0.5) doit egaler voiceRate(0, 0.5) car un grave non fini vaut 0, obtenu " +
      String(voiceRate(Number.NaN, () => 0.5)) +
      " contre " +
      String(voiceRate(0, () => 0.5)) +
      "."
  );
  check(
    near(voiceRate(1, () => 0), 0.495),
    "voiceRate(1, 0) doit valoir 0.495 a 1e-9 pres, obtenu " + String(voiceRate(1, () => 0)) + "."
  );

  // 5. nextCryKind
  check(
    nextCryKind(() => 0) === "cri",
    'nextCryKind(0) doit retourner "cri", obtenu "' + nextCryKind(() => 0) + '".'
  );
  check(
    nextCryKind(() => 0.54) === "cri",
    'nextCryKind(0.54) doit retourner "cri", obtenu "' + nextCryKind(() => 0.54) + '".'
  );
  check(
    nextCryKind(() => 0.55) === "hurlement",
    'nextCryKind(0.55) doit retourner "hurlement", obtenu "' + nextCryKind(() => 0.55) + '".'
  );
  check(
    nextCryKind(() => 0.79) === "hurlement",
    'nextCryKind(0.79) doit retourner "hurlement", obtenu "' + nextCryKind(() => 0.79) + '".'
  );
  check(
    nextCryKind(() => 0.8) === "foule",
    'nextCryKind(0.8) doit retourner "foule", obtenu "' + nextCryKind(() => 0.8) + '".'
  );
  check(
    nextCryKind(() => 0.999) === "foule",
    'nextCryKind(0.999) doit retourner "foule", obtenu "' + nextCryKind(() => 0.999) + '".'
  );
  check(
    nextCryKind(() => Number.NaN) === "cri",
    'nextCryKind(NaN) doit retourner "cri" car un tirage non fini vaut 0, obtenu "' +
      nextCryKind(() => Number.NaN) +
      '".'
  );

  return fails;
}
