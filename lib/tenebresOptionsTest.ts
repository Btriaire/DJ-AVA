import {
  DEFAULT_OPTIONS,
  SOURCE_CHOICES,
  ROOM_CHOICES,
  pickSource,
  roomSeconds,
  roomWet,
  varyRate,
  normalizeOptions,
} from "./tenebresOptions";

export function tenebresOptionsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) fails.push(m);
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9;

  // 1. listes de choix
  check(SOURCE_CHOICES.length === 3, "SOURCE_CHOICES : il faut exactement 3 entrees");
  check(
    SOURCE_CHOICES.map((choice) => choice.id).join(",") === "real,synth,mix",
    "SOURCE_CHOICES : ids attendus real, synth, mix dans cet ordre",
  );
  check(ROOM_CHOICES.length === 4, "ROOM_CHOICES : il faut exactement 4 entrees");
  check(
    ROOM_CHOICES.map((choice) => choice.id).join(",") === "dry,hall,church,cathedral",
    "ROOM_CHOICES : ids attendus dry, hall, church, cathedral dans cet ordre",
  );
  for (const choice of SOURCE_CHOICES) {
    check(choice.label.trim().length > 0, "SOURCE_CHOICES " + choice.id + " : label vide");
    check(choice.hint.trim().length > 0, "SOURCE_CHOICES " + choice.id + " : hint vide");
  }
  for (const choice of ROOM_CHOICES) {
    check(choice.label.trim().length > 0, "ROOM_CHOICES " + choice.id + " : label vide");
    check(choice.hint.trim().length > 0, "ROOM_CHOICES " + choice.id + " : hint vide");
  }

  // 2. options par defaut
  check(DEFAULT_OPTIONS.source === "mix", "DEFAULT_OPTIONS.source doit valoir mix");
  check(DEFAULT_OPTIONS.room === "hall", "DEFAULT_OPTIONS.room doit valoir hall");
  check(near(DEFAULT_OPTIONS.vary, 0.5), "DEFAULT_OPTIONS.vary doit valoir 0.5");

  // 3. choix de la source
  check(pickSource("synth", true, () => 0) === "synth", "pickSource : synth impose la synthese");
  check(
    pickSource("real", false, () => 0) === "synth",
    "pickSource : real sans enregistrement retombe sur synth",
  );
  check(
    pickSource("real", true, () => 0.99) === "real",
    "pickSource : real avec enregistrement doit donner real",
  );
  check(pickSource("mix", true, () => 0.2) === "real", "pickSource : mix avec rand 0.2 doit donner real");
  check(pickSource("mix", true, () => 0.8) === "synth", "pickSource : mix avec rand 0.8 doit donner synth");
  check(
    pickSource("mix", false, () => 0) === "synth",
    "pickSource : mix sans enregistrement doit donner synth",
  );
  check(
    pickSource("mix", true, () => Number.NaN) === "synth",
    "pickSource : rand non fini vaut 0.5 donc synth",
  );
  check(pickSource("mix", true, () => -3) === "real", "pickSource : rand negatif borne a 0 donc real");

  // 4. durees de salle et mouillage
  check(near(roomSeconds("dry"), 0), "roomSeconds : dry doit valoir 0");
  check(near(roomSeconds("hall"), 2.6), "roomSeconds : hall doit valoir 2.6");
  check(near(roomSeconds("church"), 4.5), "roomSeconds : church doit valoir 4.5");
  check(near(roomSeconds("cathedral"), 7), "roomSeconds : cathedral doit valoir 7");
  check(near(roomSeconds("inconnu" as never), 2.6), "roomSeconds : salle inconnue doit valoir 2.6");
  check(near(roomWet("dry"), 0), "roomWet : dry doit valoir 0");
  check(near(roomWet("hall"), 0.22), "roomWet : hall doit valoir 0.22");
  check(near(roomWet("church"), 0.35), "roomWet : church doit valoir 0.35");
  check(near(roomWet("cathedral"), 0.45), "roomWet : cathedral doit valoir 0.45");
  check(near(roomWet("inconnu" as never), 0.22), "roomWet : salle inconnue doit valoir 0.22");

  // 5. les salles sont ordonnees
  check(roomSeconds("hall") > roomSeconds("dry"), "roomSeconds doit croitre de dry a hall");
  check(roomSeconds("church") > roomSeconds("hall"), "roomSeconds doit croitre de hall a church");
  check(roomSeconds("cathedral") > roomSeconds("church"), "roomSeconds doit croitre de church a cathedral");
  check(roomWet("hall") > roomWet("dry"), "roomWet doit croitre de dry a hall");
  check(roomWet("church") > roomWet("hall"), "roomWet doit croitre de hall a church");
  check(roomWet("cathedral") > roomWet("church"), "roomWet doit croitre de church a cathedral");

  // 6. variation du taux
  check(near(varyRate(0, () => 0), 1), "varyRate : vary 0 avec rand 0 doit donner 1");
  check(near(varyRate(0, () => 0.9), 1), "varyRate : vary 0 doit ignorer le hasard");
  check(near(varyRate(1, () => 0), 0.9), "varyRate : vary 1 avec rand 0 doit donner 0.9");
  check(near(varyRate(1, () => 0.5), 1), "varyRate : vary 1 avec rand 0.5 doit donner 1");
  check(
    near(varyRate(1, () => 0.999999), 1.0999998),
    "varyRate : vary 1 avec rand 0.999999 doit donner 1.0999998",
  );
  check(varyRate(1, () => 0.999999) < 1.1, "varyRate : le taux doit rester sous 1.1");
  check(varyRate(1, () => 0) >= 0.9 - 1e-12, "varyRate : le taux doit rester au-dessus de 0.9");
  check(near(varyRate(0.5, () => 0), 0.95), "varyRate : vary 0.5 avec rand 0 doit donner 0.95");
  check(near(varyRate(1, () => 1), 1.1), "varyRate : rand 1 est borne sous 1, le taux plafonne a 1.1");

  // 7. bornes et valeurs non finies de la variation
  check(
    near(varyRate(Number.NaN, () => 0.5), 1),
    "varyRate : vary non fini vaut 0.5, avec rand 0.5 on obtient 1",
  );
  check(near(varyRate(1, () => Number.NaN), 1), "varyRate : rand non fini vaut 0.5, on obtient 1");
  check(near(varyRate(2, () => 0.5), 1), "varyRate : vary au-dessus de 1 borne a 1");
  check(near(varyRate(-4, () => 0.5), 1), "varyRate : vary negatif borne a 0");
  check(near(varyRate(Number.NaN, () => 0), 0.95), "varyRate : vary non fini vaut 0.5, rand 0 donne 0.95");

  // 8. normalisation des options
  const nullCase = normalizeOptions(null);
  check(
    nullCase.source === "mix" && nullCase.room === "hall" && near(nullCase.vary, 0.5),
    "normalizeOptions : null doit donner les valeurs par defaut",
  );
  const undefinedCase = normalizeOptions(undefined);
  check(
    undefinedCase.source === "mix" && undefinedCase.room === "hall" && near(undefinedCase.vary, 0.5),
    "normalizeOptions : undefined doit donner les valeurs par defaut",
  );
  const numberCase = normalizeOptions(42);
  check(
    numberCase.source === "mix" && numberCase.room === "hall" && near(numberCase.vary, 0.5),
    "normalizeOptions : un nombre doit donner les valeurs par defaut",
  );
  const textCase = normalizeOptions("mix");
  check(
    textCase.source === "mix" && textCase.room === "hall" && near(textCase.vary, 0.5),
    "normalizeOptions : une chaine doit donner les valeurs par defaut",
  );
  const emptyCase = normalizeOptions({});
  check(
    emptyCase.source === "mix" && emptyCase.room === "hall" && near(emptyCase.vary, 0.5),
    "normalizeOptions : un objet vide doit donner les valeurs par defaut",
  );
  const goodCase = normalizeOptions({ source: "real", room: "cathedral", vary: 0.1 });
  check(
    goodCase.source === "real" && goodCase.room === "cathedral" && near(goodCase.vary, 0.1),
    "normalizeOptions : un objet valide doit etre conserve tel quel",
  );
  const badSource = normalizeOptions({ source: "vinyle", room: "church", vary: 0.25 });
  check(
    badSource.source === "mix" && badSource.room === "church" && near(badSource.vary, 0.25),
    "normalizeOptions : source inconnue remplacee seule par le defaut",
  );
  const badRoom = normalizeOptions({ source: "synth", room: "grotte", vary: 1 });
  check(
    badRoom.source === "synth" && badRoom.room === "hall" && near(badRoom.vary, 1),
    "normalizeOptions : salle inconnue remplacee seule par le defaut",
  );
  const highVary = normalizeOptions({ source: "mix", room: "hall", vary: 3 });
  check(near(highVary.vary, 1), "normalizeOptions : vary au-dessus de 1 borne a 1");
  const lowVary = normalizeOptions({ source: "mix", room: "hall", vary: -2 });
  check(near(lowVary.vary, 0), "normalizeOptions : vary negatif borne a 0");
  const nanVary = normalizeOptions({ source: "mix", room: "hall", vary: Number.NaN });
  check(near(nanVary.vary, 0.5), "normalizeOptions : vary non fini remplace par le defaut");
  const textVary = normalizeOptions({ source: "mix", room: "hall", vary: "0.5" });
  check(near(textVary.vary, 0.5), "normalizeOptions : vary non numerique remplace par le defaut");
  const missing = normalizeOptions({ source: "real" });
  check(
    missing.source === "real" && missing.room === "hall" && near(missing.vary, 0.5),
    "normalizeOptions : champs absents completes par les defauts",
  );
  check(
    DEFAULT_OPTIONS.source === "mix" && DEFAULT_OPTIONS.room === "hall" && near(DEFAULT_OPTIONS.vary, 0.5),
    "normalizeOptions ne doit jamais modifier DEFAULT_OPTIONS",
  );

  return fails;
}
