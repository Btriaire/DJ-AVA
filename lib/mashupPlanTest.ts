// Fixed contract of the mashup: tempo match, key shift of the voice, bar alignment (no audio here)
import { barPhase, mashupCompat, phaseDelta, voiceSeek } from "./mashupPlan";
import { camelotOf, keyName, type KeyResult } from "./audio/key";

const key = (pitchClass: number, mode: "major" | "minor"): KeyResult => ({ pitchClass, mode, name: keyName(pitchClass, mode), camelot: camelotOf(pitchClass, mode) });

export function mashupPlanTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

  // tempo: the voice deck takes the pitch that brings its bpm to the instrumental's
  const c = mashupCompat({ bpm: 120, key: key(0, "major") }, { bpm: 126, key: key(0, "major") });
  check(near(c.tempoPct, 5), `126 over 120: +5 %, got ${c.tempoPct}`);
  check(c.shift === 0 && c.compat?.level === 3, "same key: no shift");
  check(c.warnings.length === 0, `no warning here: ${c.warnings.join(" / ")}`);
  check(mashupCompat({ bpm: 100, key: null }, { bpm: 120, key: null }).warnings.some((w) => /tempo/i.test(w)), "20 % apart: a tempo warning");
  check(mashupCompat({ bpm: 100, key: null }, { bpm: 120, key: null }).warnings.some((w) => /tonalit/i.test(w)), "unknown key: a key warning");
  check(mashupCompat({ bpm: 0, key: null }, { bpm: 120, key: null }).tempoPct === 0, "unknown tempo: no pitch change");
  check(near(mashupCompat({ bpm: 60, key: null }, { bpm: 130, key: null }).tempoPct, 50), "the pitch is capped at +50 %");
  // key: C major voice on G major (one step on the wheel) stays; on F# major it moves by the smallest shift
  check(mashupCompat({ bpm: 120, key: key(0, "major") }, { bpm: 120, key: key(7, "major") }).shift === 0, "a neighbour key needs no shift");
  const far = mashupCompat({ bpm: 120, key: key(0, "major") }, { bpm: 120, key: key(6, "major") });
  check(far.shift !== 0 && Math.abs(far.shift) <= 6, `far key: shifted by ${far.shift}`);
  check(mashupCompat({ bpm: 120, key: key(0, "major") }, { bpm: 120, key: key(3, "major") }).warnings.some((w) => /transpos/i.test(w)) === (Math.abs(mashupCompat({ bpm: 120, key: key(0, "major") }, { bpm: 120, key: key(3, "major") }).shift) > 2), "a shift over 2 semitones warns");
  check(mashupCompat({ bpm: 120, key: key(0, "minor") }, { bpm: 120, key: key(3, "major") }).compat?.level === 3, "relative major/minor");

  // phase: where in the bar (0..4 beats)
  check(near(barPhase(10, 0, 120), 0), "on a downbeat");
  check(near(barPhase(10.5, 0, 120), 1), "one beat in");
  check(near(barPhase(11.75, 0, 120), 3.5), "three and a half beats in");
  check(near(barPhase(0.25, 0.5, 120), 3.5), "before the grid offset: counted back from it");
  check(near(barPhase(5, 0, 0), 2), "unknown tempo: 0.5 s a beat");

  // the shortest move, in beats, from the voice's phase to the instrumental's
  check(near(phaseDelta(1, 0), 1) && near(phaseDelta(0, 1), -1), "one beat either way");
  check(near(phaseDelta(3.5, 0), -0.5), "3.5 ahead is half a beat back");
  check(near(phaseDelta(2, 0), -2), "two beats: back, never forward");
  check(near(phaseDelta(0.2, 0.2), 0), "already aligned");

  // the seek that puts the voice deck on the instrumental's bar phase, in the voice song's own time
  const v = { pos: 30, offset: 0, bpm: 120 }; // phase 0
  const i = { pos: 20.5, offset: 0, bpm: 100 }; // beat 0.6 s: phase 34.17 beats -> 2.167 in the bar
  const s = voiceSeek(v, i);
  check(near(barPhase(s, v.offset, v.bpm), barPhase(i.pos, i.offset, i.bpm), 1e-6), `after the seek the phases match: ${barPhase(s, v.offset, v.bpm)} vs ${barPhase(i.pos, i.offset, i.bpm)}`);
  check(Math.abs(s - v.pos) <= 2 * 0.5 + 1e-9, "never more than two beats away");
  check(voiceSeek({ pos: 0.1, offset: 0, bpm: 120 }, { pos: 1.4, offset: 0, bpm: 120 }) >= 0, "never before the start");
  return fails;
}
