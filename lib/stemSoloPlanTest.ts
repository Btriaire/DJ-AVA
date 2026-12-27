// Fixed contract of the solos: which stem stays, how long the fade lasts, when the next refrain comes (no audio here)
import { fadeSeconds, nextRefrainAfter, soloTargets } from "./stemSoloPlan";

export function stemSoloPlanTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const names = ["drums", "bass", "other", "vocals"];
  check(soloTargets(names, null, false).join() === "1,1,1,1", "no solo: every stem at 1");
  check(soloTargets(names, "vocals", false).join() === "0,0,0,1", `voice alone: ${soloTargets(names, "vocals", false).join()}`);
  check(soloTargets(names, "vocals", true).join() === "1,1,1,0", `everything but the voice: ${soloTargets(names, "vocals", true).join()}`);
  check(soloTargets(names, "drums", false).join() === "1,0,0,0", "drums alone");
  check(soloTargets(names, "piano", false).join() === "1,1,1,1", "a stem this song does not have: nothing changes");
  check(soloTargets(["drums", "bass", "other", "vocals", "guitar", "piano"], "guitar", false).join() === "0,0,0,0,1,0", "six stems");
  check(soloTargets([], "vocals", false).length === 0, "no stems");

  // bars at the song's tempo, slowed or sped by the pitch fader; 0.5 s per beat when the tempo is unknown
  check(Math.abs(fadeSeconds(4, 120, 1) - 8) < 1e-9, `4 bars at 120: 8 s, got ${fadeSeconds(4, 120, 1)}`);
  check(Math.abs(fadeSeconds(2, 120, 2) - 2) < 1e-9, "twice as fast: half the time");
  check(Math.abs(fadeSeconds(1, 0, 1) - 2) < 1e-9, "unknown tempo: 2 s a bar");
  check(fadeSeconds(4, 120, 0) === fadeSeconds(4, 120, 0.25), "the rate is floored at 0.25");

  // the next refrain strictly after t, -1 when none; refrains touching each other are one
  const r = [{ start: 30, end: 45 }, { start: 46, end: 60 }, { start: 100, end: 110 }];
  check(nextRefrainAfter(r, 10)?.start === 30, "first refrain");
  check(nextRefrainAfter(r, 30)?.start === 46, "a refrain that already started is skipped");
  check(nextRefrainAfter(r, 120) === null, "none left");
  check(nextRefrainAfter([], 0) === null, "no refrains");
  return fails;
}
