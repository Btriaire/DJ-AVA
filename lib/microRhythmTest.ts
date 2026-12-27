// Fixed contract of the rhythm rewriting: sixteen steps a row, deterministic by seed, each mood does what it says, never a bar without a kick
import { MOODS, density, dueSteps, euclid, moodFor, recreate, type Mood } from "./microRhythm";
import type { Groove } from "./microStems";

const row = (...on: number[]) => Array.from({ length: 16 }, (_, i) => on.includes(i));
const groove = (): Groove => ({ kick: row(0, 7, 10), snare: row(4, 12), hat: row(2, 6, 10, 14), open: row(15), perc: row() });

export function microRhythmTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const g = groove();
  const on = (r: boolean[]) => r.map((v, i) => (v ? i : -1)).filter((i) => i >= 0).join();

  check(MOODS.length === 5 && new Set(MOODS.map((m) => m.id)).size === 5, "five moods");
  for (const m of MOODS) {
    const r = recreate(g, m.id, 3);
    check(Object.values(r).every((x) => x.length === 16 && x.every((v) => typeof v === "boolean")), `${m.id}: sixteen booleans a row`);
    check(JSON.stringify(recreate(g, m.id, 3)) === JSON.stringify(r), `${m.id}: the same seed gives the same bar`);
    check(r.kick.some(Boolean), `${m.id}: a kick`);
  }
  const fid = recreate(g, "fidele");
  check(on(fid.kick) === "0,7,10" && on(fid.snare) === "4,12" && on(fid.hat) === "2,6,10,14" && on(fid.open) === "15", "fidele: the groove as it is");
  check(density(recreate(g, "epure")) < density(fid), "epure: fewer hits than the song");
  check(recreate(g, "epure").kick.every((v, i) => !v || i % 4 === 0), "epure: kicks on the beats only");
  check(density(recreate(g, "dense", 1)) > density(fid), "dense: more hits than the song");
  check(fid.snare.every((v, i) => !v || recreate(g, "dense", 1).snare[i]), "dense: the backbeat stays");
  const syn = recreate(g, "syncope", 2);
  check(syn.kick[0] && syn.snare[4] && syn.snare[12], "syncope: the downbeat and the backbeat stay");
  check(on(recreate(g, "dense", 1).hat) !== on(recreate(g, "dense", 2).hat) || on(recreate(g, "dense", 1).kick) !== on(recreate(g, "dense", 2).kick), "dense: another seed, another bar");
  check(on(euclid(4)) === "0,4,8,12" && euclid(0).every((v) => !v) && euclid(16).every(Boolean) && euclid(5).filter(Boolean).length === 5 && on(euclid(4, 2)) === "2,6,10,14", "euclid: evenly spread, k of 16, turned by rot");
  const empty: Groove = { kick: row(), snare: row(), hat: row(), open: row(), perc: row() };
  for (const m of MOODS.map((x) => x.id) as Mood[]) check(recreate(empty, m).kick.some(Boolean), `${m}: a song with no hits still gets a bar (four on the floor)`);
  check(on(recreate(empty, "fidele").kick) === "0,4,8,12", "no hits: four on the floor");
  check(moodFor("build") === "dense" && moodFor("break") === "epure" && moodFor("drop") === "fidele" && moodFor("verse") === "fidele" && moodFor("???") === "fidele", "what each role asks");
  const a = dueSteps(0, 0, 0.5, 0.125, 0);
  check(a.events.length === 4, "dueSteps length 4");
  check(a.events[0].step === 0, "dueSteps step 0");
  check(a.events[1].step === 1, "dueSteps step 1");
  check(a.events[2].step === 2, "dueSteps step 2");
  check(a.events[3].step === 3, "dueSteps step 3");
  check(a.nextStep === 4, "dueSteps nextStep 4");
  check(Math.abs(a.nextTime - 0.5) < 1e-9, "dueSteps nextTime 0.5");
  const b = dueSteps(0, 0, 0.5, 0.125, 0.2);
  check(Math.abs(b.events[1].at - 0.15) < 1e-9, "dueSteps swing step 1 at 0.15");
  check(Math.abs(b.events[0].at - 0) < 1e-9, "dueSteps swing step 0 at 0");
  const c = dueSteps(0, 15, 0.25, 0.125, 0);
  check(c.events.length === 2, "dueSteps wrap length 2");
  check(c.events[0].step === 15, "dueSteps wrap step 15");
  check(c.events[1].step === 0, "dueSteps wrap step 0");
  const d = dueSteps(1, 3, 5, 0, 0);
  check(d.events.length === 0, "dueSteps zero stepSec empty");
  return fails;
}
