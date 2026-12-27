import {
  BASS_VOICES,
  DEFAULT_BASS,
  foldMidi,
  bassFrequency,
  driveCurve,
  bassEnvelope,
  glideSeconds
} from "./tenebresBass";

export function tenebresBassTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) {
      fails.push(m);
    }
  };
  const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const close = (a: number, b: number, tolerance = 1e-3): boolean => Math.abs(a - b) <= tolerance;

  const expectedIds = ["decadent", "severe", "abyss", "cathedral", "fanfare"];
  const ids = BASS_VOICES.map((voice) => voice.id);
  check(BASS_VOICES.length === 5, "BASS_VOICES doit contenir 5 voix");
  check(new Set(ids).size === ids.length, "les ids des voix doivent être uniques");
  check(ids.join(",") === expectedIds.join(","), "ordre des ids incorrect");

  for (const voice of BASS_VOICES) {
    check(voice.label.trim().length > 0, `label vide pour ${voice.id}`);
    check(voice.hint.trim().length > 0, `hint vide pour ${voice.id}`);
    check(isNum(voice.detuneCents) && voice.detuneCents >= 0 && voice.detuneCents <= 30, `detuneCents hors bornes pour ${voice.id}`);
    check(isNum(voice.sub) && voice.sub >= 0 && voice.sub <= 1, `sub hors bornes pour ${voice.id}`);
    check(isNum(voice.drive) && voice.drive >= 0 && voice.drive <= 1, `drive hors bornes pour ${voice.id}`);
    check(isNum(voice.cutoffHz) && voice.cutoffHz >= 200 && voice.cutoffHz <= 2000, `cutoffHz hors bornes pour ${voice.id}`);
    check(isNum(voice.attackSec) && voice.attackSec >= 0.001 && voice.attackSec <= 0.2, `attackSec hors bornes pour ${voice.id}`);
    check(isNum(voice.releaseSec) && voice.releaseSec >= 0.05 && voice.releaseSec <= 2, `releaseSec hors bornes pour ${voice.id}`);
    check(isNum(voice.glideSec) && voice.glideSec >= 0 && voice.glideSec <= 0.5, `glideSec hors bornes pour ${voice.id}`);
  }

  check(DEFAULT_BASS.voice === "decadent", "DEFAULT_BASS.voice incorrect");
  check(DEFAULT_BASS.octave === 0, "DEFAULT_BASS.octave incorrect");
  check(DEFAULT_BASS.roughness === 0.5, "DEFAULT_BASS.roughness incorrect");
  check(DEFAULT_BASS.glide === 0.3, "DEFAULT_BASS.glide incorrect");
  check(DEFAULT_BASS.level === 0.8, "DEFAULT_BASS.level incorrect");

  check(foldMidi(33) === 33, "foldMidi(33) incorrect");
  check(foldMidi(69) === 45, "foldMidi(69) incorrect");
  check(foldMidi(12) === 24, "foldMidi(12) incorrect");
  check(foldMidi(100) === 52, "foldMidi(100) incorrect");
  check(foldMidi(Number.NaN) === 36, "foldMidi(NaN) incorrect");

  check(close(bassFrequency(33, 0), 55), "bassFrequency(33, 0) incorrect");
  check(close(bassFrequency(69, 0), 110), "bassFrequency(69, 0) incorrect");
  check(close(bassFrequency(12, 0), 32.70319566257483), "bassFrequency(12, 0) incorrect");
  check(close(bassFrequency(100, 0), 164.81377845643496), "bassFrequency(100, 0) incorrect");
  check(bassFrequency(33, -2) >= 16, "bassFrequency doit être au moins 16 Hz");
  check(close(bassFrequency(33, 5), bassFrequency(33, 0)), "octave doit être bornée à 0");
  check(close(bassFrequency(33, -9), bassFrequency(33, -2)), "octave doit être bornée à -2");

  const curve = driveCurve(0.5);
  check(curve.length === 257, "driveCurve doit retourner 257 valeurs par défaut");
  check(close(Number(curve[0]), -1), "driveCurve premier point incorrect");
  check(close(Number(curve[curve.length - 1]), 1), "driveCurve dernier point incorrect");

  const flatCurve = driveCurve(0, 5);
  check(flatCurve.length === 5, "driveCurve doit respecter la taille demandée");
  check(close(Number(flatCurve[2]), 0), "driveCurve(0) centre incorrect");

  const clampedCurve = driveCurve(5, 3);
  check(close(Number(clampedCurve[0]), -1), "driveCurve doit borner amount à 1");
  check(close(Number(clampedCurve[2]), 1), "driveCurve doit borner amount à 1");

  const nanCurve = driveCurve(Number.NaN, 3);
  check(close(Number(nanCurve[0]), -1) && close(Number(nanCurve[1]), 0) && close(Number(nanCurve[2]), 1), "driveCurve(NaN) doit équivaloir à amount 0");

  const firstVoice = BASS_VOICES[0];
  if (firstVoice) {
    const env = bassEnvelope(2, firstVoice);
    check(close(env.attack, firstVoice.attackSec), "bassEnvelope attack incorrect");
    check(close(env.sustainUntil, 2), "bassEnvelope sustainUntil incorrect");
    check(close(env.release, firstVoice.releaseSec), "bassEnvelope release incorrect");

    const shortEnv = bassEnvelope(-1, firstVoice);
    check(close(shortEnv.sustainUntil, firstVoice.attackSec + 0.02), "bassEnvelope durée négative incorrect");

    const nanEnv = bassEnvelope(Number.NaN, firstVoice);
    check(close(nanEnv.sustainUntil, firstVoice.attackSec + 0.02), "bassEnvelope durée non finie incorrect");

    check(close(glideSeconds(0, firstVoice), 0), "glideSeconds(0) incorrect");
    check(close(glideSeconds(1, firstVoice), 0.05 + firstVoice.glideSec), "glideSeconds(1) incorrect");
    check(close(glideSeconds(2, firstVoice), 0.05 + firstVoice.glideSec), "glideSeconds doit borner à 1");
    check(close(glideSeconds(Number.NaN, firstVoice), 0), "glideSeconds(NaN) incorrect");
    check(close(glideSeconds(-1, firstVoice), 0), "glideSeconds négatif incorrect");
  } else {
    check(false, "voix initiale absente");
  }

  return fails;
}
