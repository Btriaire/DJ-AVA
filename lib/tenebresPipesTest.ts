import { PIPE_TUNES, DEFAULT_PIPES, clampBpmPipes, pipeFrequency, noteSeconds, tuneSeconds, droneMidis, noteAt, normalizePipes } from "./tenebresPipes";

export function tenebresPipesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string): void => {
    if (!ok) {
      fails.push(m);
    }
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6;

  check(PIPE_TUNES.length === 3, "PIPE_TUNES doit contenir exactement 3 morceaux");
  const ids = PIPE_TUNES.map((tune) => tune.id);
  check(new Set(ids).size === ids.length, "Les identifiants de PIPE_TUNES doivent etre uniques");
  check(ids[0] === "lament" && ids[1] === "march" && ids[2] === "retreat", "Les identifiants doivent etre lament, march, retreat dans cet ordre");

  for (const tune of PIPE_TUNES) {
    check(tune.label.trim().length > 0, `Le label de ${tune.id} doit etre non vide`);
    check(tune.hint.trim().length > 0, `Le hint de ${tune.id} doit etre non vide`);
    check(tune.notes.length > 0, `Les notes de ${tune.id} doivent etre non vides`);
    for (const note of tune.notes) {
      check(note.midi >= 55 && note.midi <= 69, `MIDI hors bornes dans ${tune.id}: ${note.midi}`);
      check(note.beats === 1 || note.beats === 2 || note.beats === 4, `Beats invalide dans ${tune.id}: ${note.beats}`);
    }
  }

  const lament = PIPE_TUNES.find((tune) => tune.id === "lament");
  check(lament !== undefined, "Le morceau lament doit exister");
  if (lament !== undefined) {
    check(lament.bpm === 60, "Le bpm de lament doit etre 60");
    check(lament.notes.length === 16, "lament doit avoir 16 notes");
    const totalBeats = lament.notes.reduce((sum, note) => sum + note.beats, 0);
    check(totalBeats >= 16 && totalBeats <= 24, "lament doit totaliser entre 16 et 24 temps");
    check(near(tuneSeconds(lament), 22), "tuneSeconds(lament) doit valoir 22");
  }

  const march = PIPE_TUNES.find((tune) => tune.id === "march");
  check(march !== undefined, "Le morceau march doit exister");
  if (march !== undefined) {
    check(march.bpm === 84, "Le bpm de march doit etre 84");
    check(march.notes.length === 12, "march doit avoir 12 notes");
    for (const note of march.notes) {
      check(note.midi >= 57 && note.midi <= 69, `MIDI hors bornes dans march: ${note.midi}`);
      check(note.beats === 1 || note.beats === 2, `Beats invalide dans march: ${note.beats}`);
    }
  }

  const retreat = PIPE_TUNES.find((tune) => tune.id === "retreat");
  check(retreat !== undefined, "Le morceau retreat doit exister");
  if (retreat !== undefined) {
    check(retreat.bpm === 96, "Le bpm de retreat doit etre 96");
    check(retreat.notes.length === 10, "retreat doit avoir 10 notes");
    for (const note of retreat.notes) {
      check(note.midi >= 55 && note.midi <= 69, `MIDI hors bornes dans retreat: ${note.midi}`);
      check(note.beats === 1 || note.beats === 2, `Beats invalide dans retreat: ${note.beats}`);
    }
    for (let i = 1; i < retreat.notes.length; i += 1) {
      const previous = retreat.notes[i - 1];
      const current = retreat.notes[i];
      if (previous !== undefined && current !== undefined) {
        check(current.midi <= previous.midi, `retreat doit descendre a l'index ${i}`);
      }
    }
  }

  check(DEFAULT_PIPES.tune === "lament", "DEFAULT_PIPES.tune doit valoir lament");
  check(DEFAULT_PIPES.drone === true, "DEFAULT_PIPES.drone doit valoir true");
  check(DEFAULT_PIPES.root === 0, "DEFAULT_PIPES.root doit valoir 0");
  check(DEFAULT_PIPES.level === 0.7, "DEFAULT_PIPES.level doit valoir 0.7");
  check(DEFAULT_PIPES.breath === 0.3, "DEFAULT_PIPES.breath doit valoir 0.3");

  check(clampBpmPipes(60) === 60, "clampBpmPipes(60) doit valoir 60");
  check(clampBpmPipes(5) === 30, "clampBpmPipes(5) doit valoir 30");
  check(clampBpmPipes(500) === 160, "clampBpmPipes(500) doit valoir 160");
  check(clampBpmPipes(Number.NaN) === 60, "clampBpmPipes(NaN) doit valoir 60");

  check(pipeFrequency(69) === 440, "pipeFrequency(69) doit valoir 440");
  check(near(pipeFrequency(81), 880), "pipeFrequency(81) doit valoir environ 880");
  check(near(pipeFrequency(57), 220), "pipeFrequency(57) doit valoir environ 220");

  check(noteSeconds(2, 60) === 2, "noteSeconds(2, 60) doit valoir 2");
  check(noteSeconds(1, 120) === 0.5, "noteSeconds(1, 120) doit valoir 0.5");
  check(noteSeconds(1, 5) === 2, "noteSeconds(1, 5) doit valoir 2");
  check(noteSeconds(Number.NaN, 60) === 1, "noteSeconds(NaN, 60) doit valoir 1");
  check(noteSeconds(20, 60) === 16, "noteSeconds(20, 60) doit valoir 16");
  check(noteSeconds(-5, 60) === 0, "noteSeconds(-5, 60) doit valoir 0");

  for (const tune of PIPE_TUNES) {
    const expected = tune.notes.reduce((sum, note) => sum + noteSeconds(note.beats, tune.bpm), 0);
    check(near(tuneSeconds(tune), expected), `tuneSeconds incorrect pour ${tune.id}`);
  }

  const drone0 = droneMidis(0);
  check(drone0.length === 2 && drone0[0] === 50 && drone0[1] === 57, "droneMidis(0) doit valoir [50, 57]");
  const drone5 = droneMidis(5);
  check(drone5.length === 2 && drone5[0] === 55 && drone5[1] === 62, "droneMidis(5) doit valoir [55, 62]");
  const droneClamp = droneMidis(20);
  check(droneClamp.length === 2 && droneClamp[0] === 61 && droneClamp[1] === 68, "droneMidis(20) doit valoir [61, 68]");
  const droneNan = droneMidis(Number.NaN);
  check(droneNan.length === 2 && droneNan[0] === 50 && droneNan[1] === 57, "droneMidis(NaN) doit valoir [50, 57]");
  const droneRound = droneMidis(5.6);
  check(droneRound.length === 2 && droneRound[0] === 56 && droneRound[1] === 63, "droneMidis(5.6) doit valoir [56, 63]");

  const firstTune = PIPE_TUNES[0];
  if (firstTune === undefined) {
    check(false, "PIPE_TUNES[0] doit exister");
  } else {
    const firstNote = firstTune.notes[0];
    check(noteAt(firstTune, 0) === firstNote, "noteAt doit retourner la premiere note");
    check(noteAt(firstTune, -1) === null, "noteAt(-1) doit retourner null");
    check(noteAt(firstTune, firstTune.notes.length) === null, "noteAt(trop grand) doit retourner null");
    check(noteAt(firstTune, 1.5) === null, "noteAt(index non entier) doit retourner null");
    check(noteAt(firstTune, Number.NaN) === null, "noteAt(NaN) doit retourner null");
  }

  const valid = normalizePipes({ tune: "march", drone: false, root: 5, level: 0.25, breath: 0.75 });
  check(valid.tune === "march", "normalizePipes doit conserver un tune valide");
  check(valid.drone === false, "normalizePipes doit conserver un drone booleen");
  check(valid.root === 5, "normalizePipes doit conserver un root valide");
  check(valid.level === 0.25, "normalizePipes doit conserver un level valide");
  check(valid.breath === 0.75, "normalizePipes doit conserver un breath valide");

  const invalid = normalizePipes(null);
  check(invalid.tune === DEFAULT_PIPES.tune, "normalizePipes(null) doit utiliser le tune par defaut");
  check(invalid.drone === DEFAULT_PIPES.drone, "normalizePipes(null) doit utiliser le drone par defaut");
  check(invalid.root === DEFAULT_PIPES.root, "normalizePipes(null) doit utiliser le root par defaut");
  check(invalid.level === DEFAULT_PIPES.level, "normalizePipes(null) doit utiliser le level par defaut");
  check(invalid.breath === DEFAULT_PIPES.breath, "normalizePipes(null) doit utiliser le breath par defaut");

  const partial = normalizePipes({ tune: "nope", drone: "yes", root: 99, level: 2, breath: -1 });
  check(partial.tune === DEFAULT_PIPES.tune, "normalizePipes doit rejeter un tune inconnu");
  check(partial.drone === DEFAULT_PIPES.drone, "normalizePipes doit rejeter un drone non booleen");
  check(partial.root === 11, "normalizePipes doit borner un root trop grand");
  check(partial.level === 1, "normalizePipes doit borner un level trop grand");
  check(partial.breath === 0, "normalizePipes doit borner un breath trop petit");

  const badNumbers = normalizePipes({ level: Number.NaN, breath: Number.POSITIVE_INFINITY, root: "5" });
  check(badNumbers.root === DEFAULT_PIPES.root, "normalizePipes doit rejeter un root non numerique");
  check(badNumbers.level === DEFAULT_PIPES.level, "normalizePipes doit rejeter un level non fini");
  check(badNumbers.breath === DEFAULT_PIPES.breath, "normalizePipes doit rejeter un breath non fini");

  return fails;
}
